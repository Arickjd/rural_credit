"""Adaptador analítico local sobre os marts Parquet (``data/marts/*.parquet``).

Fornece precisão integral (reais exatos, abertura por bioma e crédito total)
enquanto o banco PostgreSQL não estiver ativo. Requer ``pandas`` e ``pyarrow``.
"""

from __future__ import annotations

import unicodedata
from pathlib import Path
from typing import Any

from src.db.config import PROJECT_ROOT
from src.db.errors import DatabaseConnectionError, DatabaseDependencyError, QueryValidationError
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
    evaluate_exposure_flag,
    normalize_municipio_id,
    normalize_uf,
    validate_year_range,
)
from src.db.repository import RuralCreditRepository


def _import_pandas() -> Any:
    try:
        import pandas as pd
    except ImportError as exc:
        raise DatabaseDependencyError(
            "O backend 'parquet' requer 'pandas' e 'pyarrow'. "
            "Instale com: pip install pandas pyarrow"
        ) from exc
    return pd


def _float_or_none(val: Any) -> float | None:
    if val is None:
        return None
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    return None if f != f else f  # NaN check without numpy


def _norm_text(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", str(text).lower().strip())
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


class ParquetRepository(RuralCreditRepository):
    """Implementação do repositório lendo diretamente ``data/marts/*.parquet``."""

    def __init__(self, marts_dir: Path | None = None) -> None:
        self._marts_dir = Path(marts_dir or (PROJECT_ROOT / "data" / "marts"))
        self._df_prodes: Any = None
        self._df_prodes_anual: Any = None
        self._df_estban: Any = None
        self._df_instituicoes: Any = None
        self._df_joined: Any = None

    @property
    def backend_name(self) -> str:
        return "parquet"

    def _load(self) -> tuple[Any, Any, Any, Any]:
        if self._df_prodes is not None:
            return (
                self._df_prodes,
                self._df_prodes_anual,
                self._df_estban,
                self._df_instituicoes,
            )

        pd = _import_pandas()
        paths = {
            "prodes": self._marts_dir / "prodes_amazonia_legal_municipal.parquet",
            "prodes_anual": self._marts_dir / "prodes_amazonia_legal_anual.parquet",
            "estban": self._marts_dir / "estban_amazonia_legal_municipal.parquet",
            "instituicoes": self._marts_dir / "estban_amazonia_legal_instituicoes.parquet",
        }
        missing = [str(p) for p in paths.values() if not p.exists()]
        if missing:
            raise DatabaseConnectionError(
                f"Arquivos Parquet da camada marts ausentes: {', '.join(missing)}"
            )

        self._df_prodes = pd.read_parquet(paths["prodes"])
        self._df_prodes_anual = pd.read_parquet(paths["prodes_anual"])
        self._df_estban = pd.read_parquet(paths["estban"])
        self._df_instituicoes = pd.read_parquet(paths["instituicoes"])

        for df in (self._df_prodes, self._df_estban):
            df["id_municipio"] = df["id_municipio"].astype(str).str.zfill(7)
            df["sigla_uf"] = df["sigla_uf"].astype(str)
        self._df_instituicoes["cnpj"] = self._df_instituicoes["cnpj"].astype(str).str.zfill(8)

        return (
            self._df_prodes,
            self._df_prodes_anual,
            self._df_estban,
            self._df_instituicoes,
        )

    def _joined(self) -> Any:
        if self._df_joined is not None:
            return self._df_joined
        df_p, _, df_e, _ = self._load()
        prodes_extra_cols = [
            c
            for c in (
                "ano",
                "id_municipio",
                "area_total_km2",
                "desmatado_km2",
                "pct_desmatado",
                "bioma_predominante",
            )
            if c in df_p.columns
        ]
        # Evita colisão de colunas já presentes em estban_amazonia_legal_municipal
        keep_from_p = ["ano", "id_municipio"] + [
            c for c in prodes_extra_cols if c not in ("ano", "id_municipio") and c not in df_e.columns
        ]
        self._df_joined = df_e.merge(df_p[keep_from_p], on=["ano", "id_municipio"], how="left")
        return self._df_joined

    def health(self) -> BackendHealth:
        try:
            df_p, _, df_e, df_b = self._load()
            return BackendHealth(
                backend=self.backend_name,
                status="ok",
                ready=True,
                details={
                    "martsDir": str(self._marts_dir),
                    "prodesRows": int(len(df_p)),
                    "estbanRows": int(len(df_e)),
                    "instituicoesRows": int(len(df_b)),
                },
            )
        except Exception as exc:
            return BackendHealth(
                backend=self.backend_name,
                status="error",
                ready=False,
                details={"error": str(exc)},
            )

    # --- Dimensão territorial -------------------------------------------------

    def list_municipios(self, filtros: MunicipioFilter | None = None) -> PageResult[MunicipioRecord]:
        f = filtros or MunicipioFilter()
        df_p, _, _, _ = self._load()

        latest = df_p.sort_values("ano").drop_duplicates("id_municipio", keep="last").copy()
        if f.amazonia_legal is False:
            return PageResult(
                total=0,
                limit=f.limit,
                offset=f.offset,
                registros=[],
                meta={
                    "backend": self.backend_name,
                    "note": "Os marts Parquet cobrem exclusivamente os 772 municípios da Amazônia Legal.",
                },
            )
        if f.uf is not None:
            latest = latest[latest["sigla_uf"] == f.uf]
        if f.busca:
            q = _norm_text(f.busca)
            mask = latest["nome"].map(_norm_text).str.contains(q, regex=False) | latest[
                "id_municipio"
            ].str.contains(q, regex=False)
            latest = latest[mask]

        latest = latest.sort_values(["sigla_uf", "nome"])
        total = int(len(latest))
        page_df = latest.iloc[f.offset : f.offset + f.limit]

        records = [
            MunicipioRecord(
                id_municipio=str(r.id_municipio),
                nome=str(r.nome),
                sigla_uf=str(r.sigla_uf),
                amazonia_legal=True,
                area_total_km2=_float_or_none(getattr(r, "area_total_km2", None)),
                bioma_predominante=(
                    str(r.bioma_predominante) if getattr(r, "bioma_predominante", None) else None
                ),
            )
            for r in page_df.itertuples(index=False)
        ]
        return PageResult(
            total=total,
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={"backend": self.backend_name},
        )

    def get_municipio(self, id_municipio: str) -> MunicipioRecord | None:
        code = normalize_municipio_id(id_municipio)
        if code is None:
            return None
        df_p, _, _, _ = self._load()
        sub = df_p[df_p["id_municipio"] == code].sort_values("ano")
        if sub.empty:
            return None
        r = sub.iloc[-1]
        return MunicipioRecord(
            id_municipio=str(r["id_municipio"]),
            nome=str(r["nome"]),
            sigla_uf=str(r["sigla_uf"]),
            amazonia_legal=True,
            area_total_km2=_float_or_none(r.get("area_total_km2")),
            bioma_predominante=(
                str(r["bioma_predominante"]) if r.get("bioma_predominante") else None
            ),
        )

    # --- Camada PRODES --------------------------------------------------------

    def query_prodes(self, filtros: ProdesFilter | None = None) -> PageResult[ProdesRecord]:
        f = filtros or ProdesFilter()
        df, _, _, _ = self._load()
        sub = df.copy()

        if f.ano_inicio is not None:
            sub = sub[sub["ano"] >= f.ano_inicio]
        if f.ano_fim is not None:
            sub = sub[sub["ano"] <= f.ano_fim]
        if f.uf is not None:
            sub = sub[sub["sigla_uf"] == f.uf]
        if f.id_municipio is not None:
            sub = sub[sub["id_municipio"] == f.id_municipio]
        if f.bioma is not None:
            q_bioma = _norm_text(f.bioma)
            sub = sub[sub["bioma_predominante"].astype(str).map(_norm_text) == q_bioma]
        if f.min_incremento_km2 is not None:
            sub = sub[sub["incremento_km2"] >= f.min_incremento_km2]

        order_col_map = {"uf": "sigla_uf", "municipio": "nome"}
        sort_col = order_col_map.get(f.order_by, f.order_by)
        sub = sub.sort_values(sort_col, ascending=not f.order_desc, na_position="last")

        total = int(len(sub))
        page_df = sub.iloc[f.offset : f.offset + f.limit]
        records = [
            ProdesRecord(
                ano=int(r.ano),
                id_municipio=str(r.id_municipio),
                municipio=str(r.nome),
                uf=str(r.sigla_uf),
                area_total_km2=float(r.area_total_km2),
                desmatado_km2=float(r.desmatado_km2),
                incremento_km2=_float_or_none(r.incremento_km2),
                pct_desmatado=float(r.pct_desmatado),
                vegetacao_natural_km2=_float_or_none(getattr(r, "vegetacao_natural_km2", None)),
                bioma_predominante=(
                    str(r.bioma_predominante) if getattr(r, "bioma_predominante", None) else None
                ),
                incremento_amazonia_km2=_float_or_none(getattr(r, "incremento_amazonia_km2", None)),
                incremento_cerrado_km2=_float_or_none(getattr(r, "incremento_cerrado_km2", None)),
            )
            for r in page_df.itertuples(index=False)
        ]
        return PageResult(
            total=total,
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={"backend": self.backend_name},
        )

    def query_prodes_anual(
        self,
        ano_inicio: int | None = None,
        ano_fim: int | None = None,
    ) -> list[ProdesAnnualRecord]:
        validate_year_range(ano_inicio, ano_fim)
        _, df_anual, _, _ = self._load()
        sub = df_anual.copy()
        if ano_inicio is not None:
            sub = sub[sub["ano"] >= ano_inicio]
        if ano_fim is not None:
            sub = sub[sub["ano"] <= ano_fim]
        sub = sub.sort_values("ano")

        return [
            ProdesAnnualRecord(
                ano=int(r.ano),
                municipios_monitorados=int(r.municipios_monitorados),
                area_total_km2=_float_or_none(r.area_total_km2),
                desmatado_km2=float(r.desmatado_km2),
                incremento_km2=_float_or_none(r.incremento_km2),
                pct_desmatado=float(r.pct_desmatado),
                incremento_amazonia_km2=_float_or_none(getattr(r, "incremento_amazonia_km2", None)),
                incremento_cerrado_km2=_float_or_none(getattr(r, "incremento_cerrado_km2", None)),
            )
            for r in sub.itertuples(index=False)
        ]

    # --- Camada ESTBAN --------------------------------------------------------

    def query_estban(self, filtros: EstbanFilter | None = None) -> PageResult[EstbanRecord]:
        f = filtros or EstbanFilter()
        _, _, df, _ = self._load()
        sub = df.copy()

        if f.ano_inicio is not None:
            sub = sub[sub["ano"] >= f.ano_inicio]
        if f.ano_fim is not None:
            sub = sub[sub["ano"] <= f.ano_fim]
        if f.uf is not None:
            sub = sub[sub["sigla_uf"] == f.uf]
        if f.id_municipio is not None:
            sub = sub[sub["id_municipio"] == f.id_municipio]
        if f.apenas_com_saldo:
            sub = sub[sub["credito_rural_brl"] > 0]

        order_col_map = {"uf": "sigla_uf", "municipio": "nome"}
        sort_col = order_col_map.get(f.order_by, f.order_by)
        sub = sub.sort_values(sort_col, ascending=not f.order_desc, na_position="last")

        total = int(len(sub))
        page_df = sub.iloc[f.offset : f.offset + f.limit]
        records = [
            EstbanRecord(
                ano=int(r.ano),
                id_municipio=str(r.id_municipio),
                municipio=str(r.nome),
                uf=str(r.sigla_uf),
                n_agencias=int(r.n_agencias),
                tem_agencia_rural=bool(r.tem_agencia_rural),
                credito_rural_brl=round(float(r.credito_rural_brl), 2),
                credito_publico_brl=round(float(r.credito_publico_brl), 2),
                credito_privado_brl=round(float(r.credito_privado_brl), 2),
                credito_total_brl=_float_or_none(getattr(r, "credito_total_brl", None)),
                pct_rural_no_total=_float_or_none(getattr(r, "pct_rural_no_total", None)),
                principal_instituicao=(
                    str(r.principal_instituicao)
                    if getattr(r, "principal_instituicao", None)
                    and str(r.principal_instituicao) != "nan"
                    else None
                ),
            )
            for r in page_df.itertuples(index=False)
        ]
        return PageResult(
            total=total,
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={"backend": self.backend_name},
        )

    def query_instituicoes(
        self,
        filtros: InstituicaoFilter | None = None,
    ) -> PageResult[InstituicaoRecord]:
        f = filtros or InstituicaoFilter()
        _, _, _, df = self._load()
        sub = df.copy()

        if f.ano_inicio is not None:
            sub = sub[sub["ano"] >= f.ano_inicio]
        if f.ano_fim is not None:
            sub = sub[sub["ano"] <= f.ano_fim]
        if f.tipo_instituicao != "todos":
            sub = sub[sub["tipo_instituicao"] == f.tipo_instituicao]
        if f.cnpj is not None:
            sub = sub[sub["cnpj"] == f.cnpj]

        sub = sub.sort_values(["ano", "credito_rural_brl"], ascending=[True, False])
        total = int(len(sub))
        page_df = sub.iloc[f.offset : f.offset + f.limit]

        records = [
            InstituicaoRecord(
                ano=int(r.ano),
                cnpj=str(r.cnpj).zfill(8),
                nome=str(r.banco_curto),
                tipo_instituicao=str(r.tipo_instituicao),  # type: ignore[arg-type]
                n_agencias=int(r.n_agencias),
                n_municipios_rural=int(r.n_municipios_rural),
                credito_rural_brl=round(float(r.credito_rural_brl), 2),
                pct_exp_gt0=_float_or_none(r.pct_exp_gt0),
                pct_exp_ge10=_float_or_none(r.pct_exp_ge10),
                pct_exp_ge50=_float_or_none(r.pct_exp_ge50),
            )
            for r in page_df.itertuples(index=False)
        ]
        return PageResult(
            total=total,
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={"backend": self.backend_name},
        )

    # --- Exposição & Sensibilidade --------------------------------------------

    def _filtered_exposure_df(self, f: ExposicaoFilter) -> Any:
        df = self._joined().copy()
        if f.ano_inicio is not None:
            df = df[df["ano"] >= f.ano_inicio]
        if f.ano_fim is not None:
            df = df[df["ano"] <= f.ano_fim]
        if f.uf is not None:
            df = df[df["sigla_uf"] == f.uf]
        if f.id_municipio is not None:
            df = df[df["id_municipio"] == f.id_municipio]

        credit_col = (
            "credito_publico_brl"
            if f.tipo_instituicao == "publico"
            else "credito_privado_brl"
            if f.tipo_instituicao == "privado"
            else "credito_rural_brl"
        )
        df["credito_selecionado_brl"] = df[credit_col].astype(float)
        if f.apenas_com_saldo:
            df = df[df["credito_selecionado_brl"] > 0.0]

        df["exposto_flag"] = [
            evaluate_exposure_flag(
                _float_or_none(inc),
                _float_or_none(pct),
                f.limiar_km2,
                f.taxa_pct,
            )
            for inc, pct in zip(df["incremento_km2"], df["pct_desmatado"])
        ]
        if f.apenas_expostos:
            df = df[df["exposto_flag"] == True]  # noqa: E712
        return df

    def query_exposicao(
        self,
        filtros: ExposicaoFilter | None = None,
    ) -> PageResult[ExposicaoRecord]:
        f = filtros or ExposicaoFilter()
        df = self._filtered_exposure_df(f)

        order_map = {
            "uf": "sigla_uf",
            "municipio": "nome",
            "credito_rural_brl": "credito_selecionado_brl",
        }
        sort_col = order_map.get(f.order_by, f.order_by)
        df = df.sort_values(sort_col, ascending=not f.order_desc, na_position="last")

        total_credit = round(float(df["credito_selecionado_brl"].sum()), 2)
        has_flag = df["exposto_flag"].notna().any()
        exposed_credit = (
            round(float(df.loc[df["exposto_flag"] == True, "credito_selecionado_brl"].sum()), 2)  # noqa: E712
            if has_flag
            else None
        )
        pct_exposed = (
            round(100.0 * exposed_credit / total_credit, 2)
            if exposed_credit is not None and total_credit > 0
            else None
        )

        page_df = df.iloc[f.offset : f.offset + f.limit]
        records = [
            ExposicaoRecord(
                ano=int(r.ano),
                id_municipio=str(r.id_municipio),
                municipio=str(r.nome),
                uf=str(r.sigla_uf),
                credito_rural_brl=round(float(r.credito_selecionado_brl), 2),
                credito_publico_brl=round(float(r.credito_publico_brl), 2),
                credito_privado_brl=round(float(r.credito_privado_brl), 2),
                n_agencias=int(r.n_agencias),
                incremento_km2=_float_or_none(r.incremento_km2),
                desmatado_km2=float(r.desmatado_km2),
                pct_desmatado=float(r.pct_desmatado),
                area_total_km2=float(r.area_total_km2),
                limiar_km2=f.limiar_km2,
                taxa_pct=f.taxa_pct,
                exposto_flag=None if r.exposto_flag is None else bool(r.exposto_flag),
                bioma_predominante=(
                    str(r.bioma_predominante) if getattr(r, "bioma_predominante", None) else None
                ),
                principal_instituicao=(
                    str(r.principal_instituicao)
                    if getattr(r, "principal_instituicao", None)
                    and str(r.principal_instituicao) != "nan"
                    else None
                ),
            )
            for r in page_df.itertuples(index=False)
        ]

        return PageResult(
            total=int(len(df)),
            limit=f.limit,
            offset=f.offset,
            registros=records,
            meta={
                "backend": self.backend_name,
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

        df = self._filtered_exposure_df(filtros)
        dim_to_col = {
            "ano": "ano",
            "uf": "sigla_uf",
            "bioma": "bioma_predominante",
            "exposto_flag": "exposto_flag",
        }
        group_cols = [dim_to_col[d] for d in filtros.agrupar_por]

        groups: list[ExposicaoGroupRecord] = []
        for keys, grp in df.groupby(group_cols, dropna=False):
            key_tuple = keys if isinstance(keys, tuple) else (keys,)
            dims = {
                dim: (None if val != val else val)
                for dim, val in zip(filtros.agrupar_por, key_tuple)
            }
            total_credit = round(float(grp["credito_selecionado_brl"].sum()), 2)
            has_flag = grp["exposto_flag"].notna().any()
            exposed_credit = (
                round(
                    float(grp.loc[grp["exposto_flag"] == True, "credito_selecionado_brl"].sum()),  # noqa: E712
                    2,
                )
                if has_flag
                else None
            )
            pct_exposed = (
                round(100.0 * exposed_credit / total_credit, 2)
                if exposed_credit is not None and total_credit > 0
                else None
            )
            inc_sum = (
                round(float(grp["incremento_km2"].sum()), 2)
                if grp["incremento_km2"].notna().any()
                else None
            )
            groups.append(
                ExposicaoGroupRecord(
                    dimensoes=dims,
                    n_registros=int(len(grp)),
                    n_municipios_com_saldo=int((grp["credito_selecionado_brl"] > 0).sum()),
                    n_municipios_expostos=int(
                        ((grp["credito_selecionado_brl"] > 0) & (grp["exposto_flag"] == True)).sum()  # noqa: E712
                    ),
                    credito_rural_brl=total_credit,
                    credito_exposto_brl=exposed_credit,
                    pct_credito_exposto=pct_exposed,
                    incremento_km2=inc_sum,
                )
            )

        groups.sort(key=lambda g: g.credito_rural_brl, reverse=True)
        return PageResult(
            total=len(groups),
            limit=filtros.limit,
            offset=filtros.offset,
            registros=groups[filtros.offset : filtros.offset + filtros.limit],
            meta={
                "backend": self.backend_name,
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
        df = self._filtered_exposure_df(
            ExposicaoFilter(
                ano_inicio=ano,
                ano_fim=ano,
                uf=uf_norm,
                tipo_instituicao=tipo_instituicao,
                limit=5000,
            )
        )
        total_credit = round(float(df["credito_selecionado_brl"].sum()), 2)
        muns_with_credit = int((df["credito_selecionado_brl"] > 0).sum())
        has_inc = df["incremento_km2"].notna().any()

        items: list[SensibilidadeLimiar] = []
        for limiar in limiares_km2:
            if limiar < 0:
                raise QueryValidationError(f"Limiar inválido: {limiar} (deve ser >= 0).")
            criterio = "> 0 km²" if limiar == 0.0 else f"≥ {limiar:g} km²"
            if not has_inc:
                items.append(
                    SensibilidadeLimiar(
                        criterio=criterio,
                        limiar_km2=limiar,
                        credito_rural_brl=total_credit,
                        credito_exposto_brl=None,
                        pct_credito_exposto=None,
                        municipios_expostos=0,
                        municipios_com_saldo=muns_with_credit,
                    )
                )
                continue

            mask = (
                df["incremento_km2"] > 0.0
                if limiar == 0.0
                else df["incremento_km2"] >= limiar
            )
            exp_credit = round(float(df.loc[mask, "credito_selecionado_brl"].sum()), 2)
            pct_exp = round(100.0 * exp_credit / total_credit, 2) if total_credit > 0 else 0.0
            muns_exp = int(((df["credito_selecionado_brl"] > 0) & mask).sum())

            items.append(
                SensibilidadeLimiar(
                    criterio=criterio,
                    limiar_km2=limiar,
                    credito_rural_brl=total_credit,
                    credito_exposto_brl=exp_credit,
                    pct_credito_exposto=pct_exp,
                    municipios_expostos=muns_exp,
                    municipios_com_saldo=muns_with_credit,
                )
            )

        return SensibilidadeResumo(
            ano=ano,
            uf=uf_norm,
            tipo_instituicao=tipo_instituicao,
            limiares=items,
        )
