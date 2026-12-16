"""Adaptador PostgreSQL (SQLAlchemy 2.0 + psycopg v3 / PostGIS-ready).

Implementa o contrato ``RuralCreditRepository`` contra o schema relacional
definido em ``sql/03_schema_postgres.sql``:

- ``<schema>.dim_municipio``
- ``<schema>.fato_prodes_municipal``
- ``<schema>.fato_prodes_anual``
- ``<schema>.fato_estban_municipal``
- ``<schema>.fato_estban_instituicao``
- ``<schema>.vw_exposicao_municipal``

Dependências opcionais (instaladas quando o banco PostgreSQL estiver ativo):
    pip install sqlalchemy "psycopg[binary]"
"""

from __future__ import annotations

from typing import Any

from src.db.config import DatabaseSettings, normalize_postgres_url, validate_schema_name
from src.db.errors import (
    DatabaseConfigurationError,
    DatabaseConnectionError,
    DatabaseDependencyError,
    QueryValidationError,
)
from src.db.models import (
    BackendHealth,
    BankTypeFilter,
    EstbanFilter,
    EstbanRecord,
    ExposicaoFilter,
    ExposicaoGroupRecord,
    ExposicaoRecord,
    InstituicaoFilter,
    InstituicaoRecord,
    MunicipioFilter,
    MunicipioRecord,
    PageResult,
    ProdesAnnualRecord,
    ProdesFilter,
    ProdesRecord,
    SensibilidadeLimiar,
    SensibilidadeResumo,
    normalize_municipio_id,
    normalize_uf,
    validate_year_range,
)
from src.db.repository import RuralCreditRepository


def _import_sqlalchemy() -> tuple[Any, Any]:
    try:
        from sqlalchemy import create_engine, text
    except ImportError as exc:
        raise DatabaseDependencyError(
            "O backend 'postgres' requer 'sqlalchemy' e 'psycopg'. "
            'Instale com: pip install sqlalchemy "psycopg[binary]"'
        ) from exc
    return create_engine, text


def _float_or_none(val: Any) -> float | None:
    return None if val is None else float(val)


def _credit_expr(tipo: BankTypeFilter) -> str:
    if tipo == "publico":
        return "credito_publico_brl"
    if tipo == "privado":
        return "credito_privado_brl"
    return "credito_rural_brl"


def _exposure_expr(limiar_km2: float, taxa_pct: float | None) -> tuple[str, dict[str, Any]]:
    """Retorna expressão booleana SQL (nullable) e parâmetros para ``exposto_flag``."""
    if taxa_pct is not None:
        return (
            "CASE WHEN pct_desmatado IS NULL THEN NULL ELSE pct_desmatado >= :taxa_pct END",
            {"taxa_pct": taxa_pct},
        )
    if limiar_km2 == 0.0:
        return (
            "CASE WHEN incremento_km2 IS NULL THEN NULL ELSE incremento_km2 > 0 END",
            {},
        )
    return (
        "CASE WHEN incremento_km2 IS NULL THEN NULL ELSE incremento_km2 >= :limiar_km2 END",
        {"limiar_km2": limiar_km2},
    )


class PostgresRepository(RuralCreditRepository):
    """Repositório de acesso ao banco PostgreSQL/PostGIS do PICD."""

    def __init__(
        self,
        database_url: str,
        schema: str = "marts",
        *,
        pool_size: int = 5,
        max_overflow: int = 10,
        pool_timeout: int = 30,
        echo_sql: bool = False,
        engine: Any | None = None,
    ) -> None:
        if not database_url or not database_url.strip():
            raise DatabaseConfigurationError(
                "DATABASE_URL é obrigatória para o backend PostgreSQL."
            )
        self._url = normalize_postgres_url(database_url)
        self._schema = validate_schema_name(schema)
        self._pool_size = pool_size
        self._max_overflow = max_overflow
        self._pool_timeout = pool_timeout
        self._echo_sql = echo_sql
        self._engine = engine

    @classmethod
    def from_settings(cls, settings: DatabaseSettings) -> PostgresRepository:
        if not settings.database_url:
            raise DatabaseConfigurationError(
                "Defina DATABASE_URL no .env para usar DATABASE_BACKEND=postgres."
            )
        return cls(
            database_url=settings.database_url,
            schema=settings.database_schema,
            pool_size=settings.pool_size,
            max_overflow=settings.max_overflow,
            pool_timeout=settings.pool_timeout,
            echo_sql=settings.echo_sql,
        )

    @property
    def backend_name(self) -> str:
        return "postgres"

    @property
    def schema(self) -> str:
        return self._schema

    @property
    def normalized_url(self) -> str:
        return self._url

    def _tbl(self, name: str) -> str:
        return f"{self._schema}.{name}"

    def _get_engine(self) -> Any:
        if self._engine is None:
            create_engine, _ = _import_sqlalchemy()
            self._engine = create_engine(
                self._url,
                pool_pre_ping=True,
                pool_size=self._pool_size,
                max_overflow=self._max_overflow,
                pool_timeout=self._pool_timeout,
                echo=self._echo_sql,
                future=True,
            )
        return self._engine

    def _fetch_all(self, sql: str, params: dict[str, Any]) -> list[dict[str, Any]]:
        _, text = _import_sqlalchemy()
        try:
            with self._get_engine().connect() as conn:
                result = conn.execute(text(sql), params)
                return [dict(row) for row in result.mappings().all()]
        except Exception as exc:
            raise DatabaseConnectionError(f"Erro ao executar consulta no PostgreSQL: {exc}") from exc

    def _fetch_one(self, sql: str, params: dict[str, Any]) -> dict[str, Any] | None:
        _, text = _import_sqlalchemy()
        try:
            with self._get_engine().connect() as conn:
                result = conn.execute(text(sql), params)
                row = result.mappings().first()
                return dict(row) if row is not None else None
        except Exception as exc:
            raise DatabaseConnectionError(f"Erro ao executar consulta no PostgreSQL: {exc}") from exc

    def close(self) -> None:
        if self._engine is not None:
            self._engine.dispose()
            self._engine = None

    def health(self) -> BackendHealth:
        try:
            row = self._fetch_one(
                "SELECT current_database() AS db, version() AS pg_version",
                {},
            )
            postgis = self._fetch_one(
                "SELECT extversion FROM pg_extension WHERE extname = 'postgis'",
                {},
            )
            populated = False
            municipios_count = 0
            try:
                cnt_row = self._fetch_one(
                    f"SELECT COUNT(*)::bigint AS total FROM {self._tbl('dim_municipio')}",
                    {},
                )
                municipios_count = int(cnt_row["total"]) if cnt_row and cnt_row.get("total") else 0
                populated = municipios_count > 0
            except Exception:
                populated = False

            return BackendHealth(
                backend=self.backend_name,
                status="ok",
                ready=True,
                details={
                    "schema": self._schema,
                    "database": row["db"] if row else None,
                    "postgisVersion": postgis["extversion"] if postgis else None,
                    "populated": populated,
                    "municipiosCount": municipios_count,
                },
            )
        except Exception as exc:
            return BackendHealth(
                backend=self.backend_name,
                status="error",
                ready=False,
                details={"schema": self._schema, "error": str(exc)},
            )

    # --- Construtores SQL auditáveis e testáveis ------------------------------

    def build_exposicao_sql(
        self,
        f: ExposicaoFilter,
    ) -> tuple[str, str, dict[str, Any]]:
        """Constrói SQL (dados + resumo/contagem) parametrizado para ``query_exposicao``."""
        credit_col = _credit_expr(f.tipo_instituicao)
        exp_expr, params = _exposure_expr(f.limiar_km2, f.taxa_pct)

        where: list[str] = ["1 = 1"]
        if f.ano_inicio is not None:
            where.append("ano >= :ano_inicio")
            params["ano_inicio"] = f.ano_inicio
        if f.ano_fim is not None:
            where.append("ano <= :ano_fim")
            params["ano_fim"] = f.ano_fim
        if f.uf is not None:
            where.append("sigla_uf = :uf")
            params["uf"] = f.uf
        if f.id_municipio is not None:
            where.append("id_municipio = :id_municipio")
            params["id_municipio"] = f.id_municipio
        if f.apenas_com_saldo:
            where.append(f"{credit_col} > 0")
        if f.apenas_expostos:
            where.append(f"({exp_expr}) IS TRUE")

        where_sql = " AND ".join(where)
        order_map = {
            "ano": "ano",
            "uf": "sigla_uf",
            "municipio": "municipio",
            "credito_rural_brl": credit_col,
            "incremento_km2": "incremento_km2",
            "desmatado_km2": "desmatado_km2",
            "pct_desmatado": "pct_desmatado",
            "n_agencias": "n_agencias",
        }
        order_col = order_map[f.order_by]
        direction = "DESC NULLS LAST" if f.order_desc else "ASC NULLS LAST"
        view = self._tbl("vw_exposicao_municipal")

        summary_sql = f"""
            SELECT
                COUNT(*)::bigint AS total,
                COALESCE(SUM({credit_col}), 0)::double precision AS credito_rural_total_brl,
                CASE
                    WHEN BOOL_OR(({exp_expr}) IS NOT NULL)
                    THEN COALESCE(SUM(CASE WHEN ({exp_expr}) IS TRUE THEN {credit_col} ELSE 0 END), 0)::double precision
                    ELSE NULL
                END AS credito_exposto_total_brl
            FROM {view}
            WHERE {where_sql}
        """.strip()

        data_sql = f"""
            SELECT
                ano,
                id_municipio,
                municipio,
                sigla_uf AS uf,
                {credit_col}::double precision AS credito_rural_brl,
                credito_publico_brl::double precision AS credito_publico_brl,
                credito_privado_brl::double precision AS credito_privado_brl,
                n_agencias,
                incremento_km2::double precision AS incremento_km2,
                desmatado_km2::double precision AS desmatado_km2,
                pct_desmatado::double precision AS pct_desmatado,
                area_total_km2::double precision AS area_total_km2,
                ({exp_expr}) AS exposto_flag,
                bioma_predominante,
                principal_instituicao
            FROM {view}
            WHERE {where_sql}
            ORDER BY {order_col} {direction}, id_municipio ASC
            LIMIT :limit OFFSET :offset
        """.strip()

        params["limit"] = f.limit
        params["offset"] = f.offset
        return data_sql, summary_sql, params

    # --- Dimensão territorial -------------------------------------------------

    def list_municipios(self, filtros: MunicipioFilter | None = None) -> PageResult[MunicipioRecord]:
        f = filtros or MunicipioFilter()
        where: list[str] = ["1 = 1"]
        params: dict[str, Any] = {"limit": f.limit, "offset": f.offset}
        if f.uf is not None:
            where.append("sigla_uf = :uf")
            params["uf"] = f.uf
        if f.amazonia_legal is not None:
            where.append("amazonia_legal = :amazonia_legal")
            params["amazonia_legal"] = f.amazonia_legal
        if f.busca:
            where.append("(nome ILIKE :busca OR id_municipio LIKE :busca)")
            params["busca"] = f"%{f.busca}%"

        tbl = self._tbl("dim_municipio")
        where_sql = " AND ".join(where)
        count_row = self._fetch_one(
            f"SELECT COUNT(*)::bigint AS total FROM {tbl} WHERE {where_sql}",
            params,
        )
        rows = self._fetch_all(
            f"""
            SELECT id_municipio, nome, sigla_uf, amazonia_legal, area_total_km2, bioma_predominante
            FROM {tbl}
            WHERE {where_sql}
            ORDER BY sigla_uf ASC, nome ASC
            LIMIT :limit OFFSET :offset
            """,
            params,
        )
        records = [
            MunicipioRecord(
                id_municipio=str(r["id_municipio"]).strip(),
                nome=str(r["nome"]),
                sigla_uf=str(r["sigla_uf"]),
                amazonia_legal=bool(r["amazonia_legal"]),
                area_total_km2=_float_or_none(r.get("area_total_km2")),
                bioma_predominante=r.get("bioma_predominante"),
            )
            for r in rows
        ]
        return PageResult(
            total=int(count_row["total"]) if count_row else 0,
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={"backend": self.backend_name, "schema": self._schema},
        )

    def get_municipio(self, id_municipio: str) -> MunicipioRecord | None:
        code = normalize_municipio_id(id_municipio)
        if code is None:
            return None
        row = self._fetch_one(
            f"""
            SELECT id_municipio, nome, sigla_uf, amazonia_legal, area_total_km2, bioma_predominante
            FROM {self._tbl("dim_municipio")}
            WHERE id_municipio = :code
            """,
            {"code": code},
        )
        if not row:
            return None
        return MunicipioRecord(
            id_municipio=str(row["id_municipio"]).strip(),
            nome=str(row["nome"]),
            sigla_uf=str(row["sigla_uf"]),
            amazonia_legal=bool(row["amazonia_legal"]),
            area_total_km2=_float_or_none(row.get("area_total_km2")),
            bioma_predominante=row.get("bioma_predominante"),
        )

    # --- Camada PRODES --------------------------------------------------------

    def query_prodes(self, filtros: ProdesFilter | None = None) -> PageResult[ProdesRecord]:
        f = filtros or ProdesFilter()
        where: list[str] = ["1 = 1"]
        params: dict[str, Any] = {"limit": f.limit, "offset": f.offset}
        if f.ano_inicio is not None:
            where.append("p.ano >= :ano_inicio")
            params["ano_inicio"] = f.ano_inicio
        if f.ano_fim is not None:
            where.append("p.ano <= :ano_fim")
            params["ano_fim"] = f.ano_fim
        if f.uf is not None:
            where.append("m.sigla_uf = :uf")
            params["uf"] = f.uf
        if f.id_municipio is not None:
            where.append("p.id_municipio = :id_municipio")
            params["id_municipio"] = f.id_municipio
        if f.bioma is not None:
            where.append("LOWER(p.bioma_predominante) = LOWER(:bioma)")
            params["bioma"] = f.bioma
        if f.min_incremento_km2 is not None:
            where.append("p.incremento_km2 >= :min_incremento_km2")
            params["min_incremento_km2"] = f.min_incremento_km2

        order_map = {
            "ano": "p.ano",
            "uf": "m.sigla_uf",
            "municipio": "m.nome",
            "incremento_km2": "p.incremento_km2",
            "desmatado_km2": "p.desmatado_km2",
            "pct_desmatado": "p.pct_desmatado",
            "area_total_km2": "p.area_total_km2",
        }
        direction = "DESC NULLS LAST" if f.order_desc else "ASC NULLS LAST"
        where_sql = " AND ".join(where)
        p_tbl = self._tbl("fato_prodes_municipal")
        m_tbl = self._tbl("dim_municipio")

        count_row = self._fetch_one(
            f"""
            SELECT COUNT(*)::bigint AS total
            FROM {p_tbl} p
            JOIN {m_tbl} m ON m.id_municipio = p.id_municipio
            WHERE {where_sql}
            """,
            params,
        )
        rows = self._fetch_all(
            f"""
            SELECT
                p.ano, p.id_municipio, m.nome AS municipio, m.sigla_uf AS uf,
                p.area_total_km2, p.desmatado_km2, p.incremento_km2, p.pct_desmatado,
                p.vegetacao_natural_km2, p.bioma_predominante,
                p.incremento_amazonia_km2, p.incremento_cerrado_km2
            FROM {p_tbl} p
            JOIN {m_tbl} m ON m.id_municipio = p.id_municipio
            WHERE {where_sql}
            ORDER BY {order_map[f.order_by]} {direction}, p.id_municipio ASC
            LIMIT :limit OFFSET :offset
            """,
            params,
        )
        records = [
            ProdesRecord(
                ano=int(r["ano"]),
                id_municipio=str(r["id_municipio"]).strip(),
                municipio=str(r["municipio"]),
                uf=str(r["uf"]),
                area_total_km2=float(r["area_total_km2"]),
                desmatado_km2=float(r["desmatado_km2"]),
                incremento_km2=_float_or_none(r["incremento_km2"]),
                pct_desmatado=float(r["pct_desmatado"]),
                vegetacao_natural_km2=_float_or_none(r.get("vegetacao_natural_km2")),
                bioma_predominante=r.get("bioma_predominante"),
                incremento_amazonia_km2=_float_or_none(r.get("incremento_amazonia_km2")),
                incremento_cerrado_km2=_float_or_none(r.get("incremento_cerrado_km2")),
            )
            for r in rows
        ]
        return PageResult(
            total=int(count_row["total"]) if count_row else 0,
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={"backend": self.backend_name, "schema": self._schema},
        )

    def query_prodes_anual(
        self,
        ano_inicio: int | None = None,
        ano_fim: int | None = None,
    ) -> list[ProdesAnnualRecord]:
        validate_year_range(ano_inicio, ano_fim)
        where: list[str] = ["1 = 1"]
        params: dict[str, Any] = {}
        if ano_inicio is not None:
            where.append("ano >= :ano_inicio")
            params["ano_inicio"] = ano_inicio
        if ano_fim is not None:
            where.append("ano <= :ano_fim")
            params["ano_fim"] = ano_fim

        rows = self._fetch_all(
            f"""
            SELECT
                ano, municipios_monitorados, area_total_km2, desmatado_km2,
                incremento_km2, pct_desmatado, incremento_amazonia_km2, incremento_cerrado_km2
            FROM {self._tbl("fato_prodes_anual")}
            WHERE {" AND ".join(where)}
            ORDER BY ano ASC
            """,
            params,
        )
        return [
            ProdesAnnualRecord(
                ano=int(r["ano"]),
                municipios_monitorados=int(r["municipios_monitorados"]),
                area_total_km2=_float_or_none(r.get("area_total_km2")),
                desmatado_km2=float(r["desmatado_km2"]),
                incremento_km2=_float_or_none(r["incremento_km2"]),
                pct_desmatado=float(r["pct_desmatado"]),
                incremento_amazonia_km2=_float_or_none(r.get("incremento_amazonia_km2")),
                incremento_cerrado_km2=_float_or_none(r.get("incremento_cerrado_km2")),
            )
            for r in rows
        ]

    # --- Camada ESTBAN --------------------------------------------------------

    def query_estban(self, filtros: EstbanFilter | None = None) -> PageResult[EstbanRecord]:
        f = filtros or EstbanFilter()
        where: list[str] = ["1 = 1"]
        params: dict[str, Any] = {"limit": f.limit, "offset": f.offset}
        if f.ano_inicio is not None:
            where.append("e.ano >= :ano_inicio")
            params["ano_inicio"] = f.ano_inicio
        if f.ano_fim is not None:
            where.append("e.ano <= :ano_fim")
            params["ano_fim"] = f.ano_fim
        if f.uf is not None:
            where.append("m.sigla_uf = :uf")
            params["uf"] = f.uf
        if f.id_municipio is not None:
            where.append("e.id_municipio = :id_municipio")
            params["id_municipio"] = f.id_municipio
        if f.apenas_com_saldo:
            where.append("e.credito_rural_brl > 0")

        order_map = {
            "ano": "e.ano",
            "uf": "m.sigla_uf",
            "municipio": "m.nome",
            "credito_rural_brl": "e.credito_rural_brl",
            "credito_publico_brl": "e.credito_publico_brl",
            "credito_privado_brl": "e.credito_privado_brl",
            "pct_rural_no_total": "e.pct_rural_no_total",
            "n_agencias": "e.n_agencias",
        }
        direction = "DESC NULLS LAST" if f.order_desc else "ASC NULLS LAST"
        where_sql = " AND ".join(where)
        e_tbl = self._tbl("fato_estban_municipal")
        m_tbl = self._tbl("dim_municipio")

        count_row = self._fetch_one(
            f"""
            SELECT COUNT(*)::bigint AS total
            FROM {e_tbl} e
            JOIN {m_tbl} m ON m.id_municipio = e.id_municipio
            WHERE {where_sql}
            """,
            params,
        )
        rows = self._fetch_all(
            f"""
            SELECT
                e.ano, e.id_municipio, m.nome AS municipio, m.sigla_uf AS uf,
                e.n_agencias, e.tem_agencia_rural, e.credito_rural_brl,
                e.credito_publico_brl, e.credito_privado_brl,
                e.credito_total_brl, e.pct_rural_no_total, e.principal_instituicao
            FROM {e_tbl} e
            JOIN {m_tbl} m ON m.id_municipio = e.id_municipio
            WHERE {where_sql}
            ORDER BY {order_map[f.order_by]} {direction}, e.id_municipio ASC
            LIMIT :limit OFFSET :offset
            """,
            params,
        )
        records = [
            EstbanRecord(
                ano=int(r["ano"]),
                id_municipio=str(r["id_municipio"]).strip(),
                municipio=str(r["municipio"]),
                uf=str(r["uf"]),
                n_agencias=int(r["n_agencias"]),
                tem_agencia_rural=bool(r["tem_agencia_rural"]),
                credito_rural_brl=round(float(r["credito_rural_brl"]), 2),
                credito_publico_brl=round(float(r["credito_publico_brl"]), 2),
                credito_privado_brl=round(float(r["credito_privado_brl"]), 2),
                credito_total_brl=_float_or_none(r.get("credito_total_brl")),
                pct_rural_no_total=_float_or_none(r.get("pct_rural_no_total")),
                principal_instituicao=r.get("principal_instituicao"),
            )
            for r in rows
        ]
        return PageResult(
            total=int(count_row["total"]) if count_row else 0,
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={"backend": self.backend_name, "schema": self._schema},
        )

    def query_instituicoes(
        self,
        filtros: InstituicaoFilter | None = None,
    ) -> PageResult[InstituicaoRecord]:
        f = filtros or InstituicaoFilter()
        where: list[str] = ["1 = 1"]
        params: dict[str, Any] = {"limit": f.limit, "offset": f.offset}
        if f.ano_inicio is not None:
            where.append("ano >= :ano_inicio")
            params["ano_inicio"] = f.ano_inicio
        if f.ano_fim is not None:
            where.append("ano <= :ano_fim")
            params["ano_fim"] = f.ano_fim
        if f.tipo_instituicao != "todos":
            where.append("tipo_instituicao = :tipo_instituicao")
            params["tipo_instituicao"] = f.tipo_instituicao
        if f.cnpj is not None:
            where.append("cnpj = :cnpj")
            params["cnpj"] = f.cnpj

        tbl = self._tbl("fato_estban_instituicao")
        where_sql = " AND ".join(where)
        count_row = self._fetch_one(
            f"SELECT COUNT(*)::bigint AS total FROM {tbl} WHERE {where_sql}",
            params,
        )
        rows = self._fetch_all(
            f"""
            SELECT
                ano, cnpj, banco_curto AS nome, tipo_instituicao,
                n_agencias, n_municipios_rural, credito_rural_brl,
                pct_exp_gt0, pct_exp_ge10, pct_exp_ge50
            FROM {tbl}
            WHERE {where_sql}
            ORDER BY ano ASC, credito_rural_brl DESC
            LIMIT :limit OFFSET :offset
            """,
            params,
        )
        records = [
            InstituicaoRecord(
                ano=int(r["ano"]),
                cnpj=str(r["cnpj"]).strip().zfill(8),
                nome=str(r["nome"]),
                tipo_instituicao=str(r["tipo_instituicao"]),  # type: ignore[arg-type]
                n_agencias=int(r["n_agencias"]),
                n_municipios_rural=int(r["n_municipios_rural"]),
                credito_rural_brl=round(float(r["credito_rural_brl"]), 2),
                pct_exp_gt0=_float_or_none(r.get("pct_exp_gt0")),
                pct_exp_ge10=_float_or_none(r.get("pct_exp_ge10")),
                pct_exp_ge50=_float_or_none(r.get("pct_exp_ge50")),
            )
            for r in rows
        ]
        return PageResult(
            total=int(count_row["total"]) if count_row else 0,
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={"backend": self.backend_name, "schema": self._schema},
        )

    # --- Exposição & Sensibilidade --------------------------------------------

    def query_exposicao(
        self,
        filtros: ExposicaoFilter | None = None,
    ) -> PageResult[ExposicaoRecord]:
        f = filtros or ExposicaoFilter()
        data_sql, summary_sql, params = self.build_exposicao_sql(f)
        summary = self._fetch_one(summary_sql, params) or {}
        rows = self._fetch_all(data_sql, params)

        total_credit = round(float(summary.get("credito_rural_total_brl") or 0.0), 2)
        exp_raw = summary.get("credito_exposto_total_brl")
        exposed_credit = round(float(exp_raw), 2) if exp_raw is not None else None
        pct_exposed = (
            round(100.0 * exposed_credit / total_credit, 2)
            if exposed_credit is not None and total_credit > 0
            else None
        )

        records = [
            ExposicaoRecord(
                ano=int(r["ano"]),
                id_municipio=str(r["id_municipio"]).strip(),
                municipio=str(r["municipio"]),
                uf=str(r["uf"]),
                credito_rural_brl=round(float(r["credito_rural_brl"]), 2),
                credito_publico_brl=round(float(r["credito_publico_brl"]), 2),
                credito_privado_brl=round(float(r["credito_privado_brl"]), 2),
                n_agencias=int(r["n_agencias"]),
                incremento_km2=_float_or_none(r["incremento_km2"]),
                desmatado_km2=float(r["desmatado_km2"]),
                pct_desmatado=float(r["pct_desmatado"]),
                area_total_km2=float(r["area_total_km2"]),
                limiar_km2=f.limiar_km2,
                taxa_pct=f.taxa_pct,
                exposto_flag=None if r["exposto_flag"] is None else bool(r["exposto_flag"]),
                bioma_predominante=r.get("bioma_predominante"),
                principal_instituicao=r.get("principal_instituicao"),
            )
            for r in rows
        ]
        return PageResult(
            total=int(summary.get("total") or 0),
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={
                "backend": self.backend_name,
                "schema": self._schema,
                "limiar_km2": f.limiar_km2,
                "taxa_pct": f.taxa_pct,
                "tipo_instituicao": f.tipo_instituicao,
                "credito_rural_total_brl": total_credit,
                "credito_exposto_total_brl": exposed_credit,
                "pct_credito_exposto": pct_exposed,
            },
        )

    def query_exposicao_agregada(
        self,
        filtros: ExposicaoFilter,
    ) -> PageResult[ExposicaoGroupRecord]:
        if not filtros.agrupar_por:
            raise QueryValidationError("Informe ao menos uma dimensão em 'agrupar_por'.")

        credit_col = _credit_expr(filtros.tipo_instituicao)
        exp_expr, params = _exposure_expr(filtros.limiar_km2, filtros.taxa_pct)

        dim_exprs = {
            "ano": "ano",
            "uf": "sigla_uf",
            "bioma": "bioma_predominante",
            "exposto_flag": f"({exp_expr})",
        }
        select_dims = ", ".join(f"{dim_exprs[d]} AS {d}" for d in filtros.agrupar_por)
        group_cols = ", ".join(dim_exprs[d] for d in filtros.agrupar_por)

        where: list[str] = ["1 = 1"]
        if filtros.ano_inicio is not None:
            where.append("ano >= :ano_inicio")
            params["ano_inicio"] = filtros.ano_inicio
        if filtros.ano_fim is not None:
            where.append("ano <= :ano_fim")
            params["ano_fim"] = filtros.ano_fim
        if filtros.uf is not None:
            where.append("sigla_uf = :uf")
            params["uf"] = filtros.uf
        if filtros.id_municipio is not None:
            where.append("id_municipio = :id_municipio")
            params["id_municipio"] = filtros.id_municipio
        if filtros.apenas_com_saldo:
            where.append(f"{credit_col} > 0")
        if filtros.apenas_expostos:
            where.append(f"({exp_expr}) IS TRUE")

        where_sql = " AND ".join(where)
        view = self._tbl("vw_exposicao_municipal")

        rows = self._fetch_all(
            f"""
            SELECT
                {select_dims},
                COUNT(*)::bigint AS n_registros,
                COUNT(*) FILTER (WHERE {credit_col} > 0)::bigint AS n_municipios_com_saldo,
                COUNT(*) FILTER (WHERE {credit_col} > 0 AND ({exp_expr}) IS TRUE)::bigint AS n_municipios_expostos,
                COALESCE(SUM({credit_col}), 0)::double precision AS credito_rural_brl,
                CASE
                    WHEN BOOL_OR(({exp_expr}) IS NOT NULL)
                    THEN COALESCE(SUM(CASE WHEN ({exp_expr}) IS TRUE THEN {credit_col} ELSE 0 END), 0)::double precision
                    ELSE NULL
                END AS credito_exposto_brl,
                SUM(incremento_km2)::double precision AS incremento_km2
            FROM {view}
            WHERE {where_sql}
            GROUP BY {group_cols}
            ORDER BY credito_rural_brl DESC
            """,
            params,
        )

        groups: list[ExposicaoGroupRecord] = []
        for r in rows:
            dims = {d: r[d] for d in filtros.agrupar_por}
            total_credit = round(float(r["credito_rural_brl"]), 2)
            exp_credit = (
                round(float(r["credito_exposto_brl"]), 2)
                if r["credito_exposto_brl"] is not None
                else None
            )
            pct_exp = (
                round(100.0 * exp_credit / total_credit, 2)
                if exp_credit is not None and total_credit > 0
                else None
            )
            groups.append(
                ExposicaoGroupRecord(
                    dimensoes=dims,
                    n_registros=int(r["n_registros"]),
                    n_municipios_com_saldo=int(r["n_municipios_com_saldo"]),
                    n_municipios_expostos=int(r["n_municipios_expostos"]),
                    credito_rural_brl=total_credit,
                    credito_exposto_brl=exp_credit,
                    pct_credito_exposto=pct_exp,
                    incremento_km2=_float_or_none(r["incremento_km2"]),
                )
            )

        return PageResult(
            total=len(groups),
            limit=filtros.limit,
            offset=filtros.offset,
            registros=groups[filtros.offset : filtros.offset + filtros.limit],
            meta={
                "backend": self.backend_name,
                "schema": self._schema,
                "agrupar_por": list(filtros.agrupar_por),
                "limiar_km2": filtros.limiar_km2,
                "taxa_pct": filtros.taxa_pct,
                "tipo_instituicao": filtros.tipo_instituicao,
            },
        )

    def query_sensibilidade(
        self,
        ano: int,
        uf: str | None = None,
        tipo_instituicao: BankTypeFilter = "todos",
        limiares_km2: tuple[float, ...] = (0.0, 10.0, 50.0),
    ) -> SensibilidadeResumo:
        uf_norm = normalize_uf(uf)
        credit_col = _credit_expr(tipo_instituicao)
        view = self._tbl("vw_exposicao_municipal")

        where = ["ano = :ano"]
        base_params: dict[str, Any] = {"ano": ano}
        if uf_norm is not None:
            where.append("sigla_uf = :uf")
            base_params["uf"] = uf_norm
        where_sql = " AND ".join(where)

        items: list[SensibilidadeLimiar] = []
        for limiar in limiares_km2:
            if limiar < 0:
                raise QueryValidationError(f"Limiar inválido: {limiar} (deve ser >= 0).")
            criterio = "> 0 km²" if limiar == 0.0 else f"≥ {limiar:g} km²"
            exp_expr, exp_params = _exposure_expr(limiar, None)
            row = self._fetch_one(
                f"""
                SELECT
                    COALESCE(SUM({credit_col}), 0)::double precision AS credito_rural_brl,
                    COUNT(*) FILTER (WHERE {credit_col} > 0)::bigint AS municipios_com_saldo,
                    BOOL_OR(incremento_km2 IS NOT NULL) AS has_inc,
                    COALESCE(SUM(CASE WHEN ({exp_expr}) IS TRUE THEN {credit_col} ELSE 0 END), 0)::double precision AS credito_exposto_brl,
                    COUNT(*) FILTER (WHERE {credit_col} > 0 AND ({exp_expr}) IS TRUE)::bigint AS municipios_expostos
                FROM {view}
                WHERE {where_sql}
                """,
                {**base_params, **exp_params},
            ) or {}
            total_credit = round(float(row.get("credito_rural_brl") or 0.0), 2)
            has_inc = bool(row.get("has_inc"))
            exp_credit = round(float(row.get("credito_exposto_brl") or 0.0), 2) if has_inc else None
            pct_exp = (
                round(100.0 * exp_credit / total_credit, 2)
                if exp_credit is not None and total_credit > 0
                else (0.0 if has_inc else None)
            )
            items.append(
                SensibilidadeLimiar(
                    criterio=criterio,
                    limiar_km2=limiar,
                    credito_rural_brl=total_credit,
                    credito_exposto_brl=exp_credit,
                    pct_credito_exposto=pct_exp,
                    municipios_expostos=int(row.get("municipios_expostos") or 0) if has_inc else 0,
                    municipios_com_saldo=int(row.get("municipios_com_saldo") or 0),
                )
            )

        return SensibilidadeResumo(
            ano=ano,
            uf=uf_norm,
            tipo_instituicao=tipo_instituicao,
            limiares=items,
        )
