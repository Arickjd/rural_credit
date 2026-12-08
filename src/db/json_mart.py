"""Adaptador leve (zero dependências externas) sobre os payloads JSON publicados.

Lê ``front/public/data/prodes_amazonia_legal.json``,
``front/public/data/estban_amazonia_legal.json`` e
``front/public/geo/municipios_lookup.json`` usando apenas a biblioteca padrão do
Python. Útil para desenvolvimento rápido, testes unitários sem stack pesada e
ambientes leves enquanto o PostgreSQL ainda não estiver provisionado.
"""

from __future__ import annotations

import json
import unicodedata
from collections import defaultdict
from pathlib import Path
from typing import Any

from src.db.config import PROJECT_ROOT
from src.db.errors import DatabaseConnectionError, QueryValidationError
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
    select_credit_by_bank_type,
    validate_year_range,
)
from src.db.repository import RuralCreditRepository


def _norm_text(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text.lower().strip())
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def _sort_key_numeric_last(val: Any, desc: bool) -> tuple[int, Any]:
    """Garante que valores ``None`` fiquem sempre no final da ordenação."""
    if val is None:
        return (1, 0)
    if isinstance(val, str):
        return (0, _norm_text(val))
    return (0, -val if desc else val)


class JsonMartRepository(RuralCreditRepository):
    """Implementação do repositório sobre os JSONs analíticos em ``front/public/``."""

    def __init__(
        self,
        public_data_dir: Path | None = None,
        geo_dir: Path | None = None,
    ) -> None:
        self._data_dir = Path(public_data_dir or (PROJECT_ROOT / "front" / "public" / "data"))
        self._geo_dir = Path(geo_dir or (PROJECT_ROOT / "front" / "public" / "geo"))
        self._prodes: dict[str, Any] | None = None
        self._estban: dict[str, Any] | None = None
        self._lookup: dict[str, list[Any]] | None = None

    @property
    def backend_name(self) -> str:
        return "json"

    def _load(self) -> tuple[dict[str, Any], dict[str, Any], dict[str, list[Any]]]:
        if self._prodes is not None and self._estban is not None and self._lookup is not None:
            return self._prodes, self._estban, self._lookup

        prodes_path = self._data_dir / "prodes_amazonia_legal.json"
        estban_path = self._data_dir / "estban_amazonia_legal.json"
        lookup_path = self._geo_dir / "municipios_lookup.json"

        missing = [str(p) for p in (prodes_path, estban_path, lookup_path) if not p.exists()]
        if missing:
            raise DatabaseConnectionError(
                f"Arquivos JSON analíticos ausentes: {', '.join(missing)}"
            )

        with prodes_path.open("r", encoding="utf-8") as fh:
            self._prodes = json.load(fh)
        with estban_path.open("r", encoding="utf-8") as fh:
            self._estban = json.load(fh)
        with lookup_path.open("r", encoding="utf-8") as fh:
            self._lookup = json.load(fh)

        return self._prodes, self._estban, self._lookup

    def health(self) -> BackendHealth:
        try:
            prodes, estban, lookup = self._load()
            return BackendHealth(
                backend=self.backend_name,
                status="ok",
                ready=True,
                details={
                    "prodesYears": prodes.get("meta", {}).get("years", []),
                    "estbanYears": estban.get("meta", {}).get("years", []),
                    "municipiosAmazoniaLegal": len(prodes.get("byMunicipio", {})),
                    "municipiosBrasil": len(lookup),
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
        prodes, _, lookup = self._load()
        prodes_muns = prodes.get("byMunicipio", {})
        query_norm = _norm_text(f.busca) if f.busca else None

        rows: list[MunicipioRecord] = []
        for code, info in lookup.items():
            nome, uf, amz_flag = str(info[0]), str(info[1]), bool(info[2])
            if f.uf is not None and uf != f.uf:
                continue
            if f.amazonia_legal is not None and amz_flag != f.amazonia_legal:
                continue
            if query_norm and query_norm not in _norm_text(nome) and query_norm not in code:
                continue

            p_entry = prodes_muns.get(code)
            area = float(p_entry["a"]) if p_entry and p_entry.get("a") is not None else None
            rows.append(
                MunicipioRecord(
                    id_municipio=code,
                    nome=nome,
                    sigla_uf=uf,
                    amazonia_legal=amz_flag,
                    area_total_km2=area,
                )
            )

        rows.sort(key=lambda r: (r.sigla_uf, _norm_text(r.nome)))
        total = len(rows)
        sliced = rows[f.offset : f.offset + f.limit]
        return PageResult(
            total=total,
            limit=f.limit,
            offset=f.offset,
            registros=sliced,
            meta={"backend": self.backend_name},
        )

    def get_municipio(self, id_municipio: str) -> MunicipioRecord | None:
        code = normalize_municipio_id(id_municipio)
        if code is None:
            return None
        prodes, _, lookup = self._load()
        info = lookup.get(code)
        if not info:
            return None
        p_entry = prodes.get("byMunicipio", {}).get(code)
        area = float(p_entry["a"]) if p_entry and p_entry.get("a") is not None else None
        return MunicipioRecord(
            id_municipio=code,
            nome=str(info[0]),
            sigla_uf=str(info[1]),
            amazonia_legal=bool(info[2]),
            area_total_km2=area,
        )

    # --- Camada PRODES --------------------------------------------------------

    def query_prodes(self, filtros: ProdesFilter | None = None) -> PageResult[ProdesRecord]:
        f = filtros or ProdesFilter()
        prodes, _, lookup = self._load()
        years: list[int] = [int(y) for y in prodes["meta"]["years"]]
        by_mun: dict[str, dict[str, Any]] = prodes["byMunicipio"]

        if f.bioma is not None:
            raise QueryValidationError(
                "Filtro por 'bioma' requer backend 'parquet' ou 'postgres' (o payload JSON "
                "compacto agrega todos os biomas por município)."
            )

        rows: list[ProdesRecord] = []
        for idx, year in enumerate(years):
            if f.ano_inicio is not None and year < f.ano_inicio:
                continue
            if f.ano_fim is not None and year > f.ano_fim:
                continue

            codes = [f.id_municipio] if f.id_municipio else by_mun.keys()
            for code in codes:
                entry = by_mun.get(code)
                if entry is None:
                    continue
                info = lookup.get(code, [code, "??", 1])
                nome, uf = str(info[0]), str(info[1])
                if f.uf is not None and uf != f.uf:
                    continue

                inc = entry["inc"][idx]
                inc_val = float(inc) if inc is not None else None
                if f.min_incremento_km2 is not None:
                    if inc_val is None or inc_val < f.min_incremento_km2:
                        continue

                rows.append(
                    ProdesRecord(
                        ano=year,
                        id_municipio=code,
                        municipio=nome,
                        uf=uf,
                        area_total_km2=float(entry["a"]),
                        desmatado_km2=float(entry["acum"][idx] or 0.0),
                        incremento_km2=inc_val,
                        pct_desmatado=float(entry["pct"][idx] or 0.0),
                    )
                )

        rows.sort(
            key=lambda r: _sort_key_numeric_last(getattr(r, f.order_by), f.order_desc)
        )
        if f.order_desc and f.order_by in {"uf", "municipio"}:
            rows.sort(key=lambda r: _norm_text(getattr(r, f.order_by)), reverse=True)

        total = len(rows)
        return PageResult(
            total=total,
            limit=f.limit,
            offset=f.offset,
            registros=rows[f.offset : f.offset + f.limit],
            meta={"backend": self.backend_name, "source": prodes["meta"]["source"]},
        )

    def query_prodes_anual(
        self,
        ano_inicio: int | None = None,
        ano_fim: int | None = None,
    ) -> list[ProdesAnnualRecord]:
        validate_year_range(ano_inicio, ano_fim)
        prodes, _, _ = self._load()
        muns_count = int(prodes["meta"].get("municipiosCount", len(prodes["byMunicipio"])))
        total_area = round(sum(float(v["a"]) for v in prodes["byMunicipio"].values()), 1)

        out: list[ProdesAnnualRecord] = []
        for year_str, row in sorted(prodes["annualTotals"].items(), key=lambda kv: int(kv[0])):
            year = int(year_str)
            if ano_inicio is not None and year < ano_inicio:
                continue
            if ano_fim is not None and year > ano_fim:
                continue
            out.append(
                ProdesAnnualRecord(
                    ano=year,
                    municipios_monitorados=muns_count,
                    area_total_km2=total_area,
                    desmatado_km2=float(row["acum"]),
                    incremento_km2=float(row["inc"]) if row["inc"] is not None else None,
                    pct_desmatado=float(row["pct"]),
                    incremento_amazonia_km2=(
                        float(row["incAmz"]) if row.get("incAmz") is not None else None
                    ),
                    incremento_cerrado_km2=(
                        float(row["incCer"]) if row.get("incCer") is not None else None
                    ),
                )
            )
        return out

    # --- Camada ESTBAN --------------------------------------------------------

    def query_estban(self, filtros: EstbanFilter | None = None) -> PageResult[EstbanRecord]:
        f = filtros or EstbanFilter()
        prodes, estban, lookup = self._load()
        years: list[int] = [int(y) for y in estban["meta"]["years"]]
        prodes_muns = prodes["byMunicipio"]
        estban_muns = estban["byMunicipio"]

        rows: list[EstbanRecord] = []
        for idx, year in enumerate(years):
            if f.ano_inicio is not None and year < f.ano_inicio:
                continue
            if f.ano_fim is not None and year > f.ano_fim:
                continue

            codes = [f.id_municipio] if f.id_municipio else prodes_muns.keys()
            for code in codes:
                if code not in prodes_muns:
                    continue
                info = lookup.get(code, [code, "??", 1])
                nome, uf = str(info[0]), str(info[1])
                if f.uf is not None and uf != f.uf:
                    continue

                e_entry = estban_muns.get(code)
                rural_brl = round(float(e_entry["r"][idx]) * 1e6, 2) if e_entry else 0.0
                if f.apenas_com_saldo and rural_brl <= 0.0:
                    continue

                pub_brl = round(float(e_entry["pub"][idx]) * 1e6, 2) if e_entry else 0.0
                priv_brl = round(float(e_entry["priv"][idx]) * 1e6, 2) if e_entry else 0.0
                pct_r = (
                    float(e_entry["pctR"][idx])
                    if e_entry and e_entry["pctR"][idx] is not None
                    else None
                )
                n_ag = int(e_entry["ag"][idx]) if e_entry else 0
                top_b = e_entry["topB"][idx] if e_entry else None

                rows.append(
                    EstbanRecord(
                        ano=year,
                        id_municipio=code,
                        municipio=nome,
                        uf=uf,
                        n_agencias=n_ag,
                        tem_agencia_rural=rural_brl > 0.0,
                        credito_rural_brl=rural_brl,
                        credito_publico_brl=pub_brl,
                        credito_privado_brl=priv_brl,
                        pct_rural_no_total=pct_r,
                        principal_instituicao=top_b,
                    )
                )

        rows.sort(
            key=lambda r: _sort_key_numeric_last(getattr(r, f.order_by), f.order_desc)
        )
        if f.order_desc and f.order_by in {"uf", "municipio"}:
            rows.sort(key=lambda r: _norm_text(getattr(r, f.order_by)), reverse=True)

        return PageResult(
            total=len(rows),
            limit=f.limit,
            offset=f.offset,
            registros=rows[f.offset : f.offset + f.limit],
            meta={"backend": self.backend_name, "source": estban["meta"]["source"]},
        )

    def query_instituicoes(
        self,
        filtros: InstituicaoFilter | None = None,
    ) -> PageResult[InstituicaoRecord]:
        f = filtros or InstituicaoFilter()
        _, estban, _ = self._load()

        rows: list[InstituicaoRecord] = []
        for year_str, banks in sorted(estban["banksByYear"].items(), key=lambda kv: int(kv[0])):
            year = int(year_str)
            if f.ano_inicio is not None and year < f.ano_inicio:
                continue
            if f.ano_fim is not None and year > f.ano_fim:
                continue
            for b in banks:
                tipo = str(b["tipo"])
                if f.tipo_instituicao != "todos" and tipo != f.tipo_instituicao:
                    continue
                cnpj = str(b["cnpj"]).zfill(8)
                if f.cnpj is not None and cnpj != f.cnpj:
                    continue
                rows.append(
                    InstituicaoRecord(
                        ano=year,
                        cnpj=cnpj,
                        nome=str(b["name"]),
                        tipo_instituicao=tipo,  # type: ignore[arg-type]
                        n_agencias=int(b["ag"]),
                        n_municipios_rural=int(b["muns"]),
                        credito_rural_brl=round(float(b["ruralMi"]) * 1e6, 2),
                        pct_exp_gt0=float(b["pctGt0"]) if b.get("pctGt0") is not None else None,
                        pct_exp_ge10=float(b["pctGe10"]) if b.get("pctGe10") is not None else None,
                        pct_exp_ge50=float(b["pctGe50"]) if b.get("pctGe50") is not None else None,
                    )
                )

        rows.sort(key=lambda r: (r.ano, -r.credito_rural_brl))
        return PageResult(
            total=len(rows),
            limit=f.limit,
            offset=f.offset,
            registros=rows[f.offset : f.offset + f.limit],
            meta={"backend": self.backend_name},
        )

    # --- Exposição e sensibilidade --------------------------------------------

    def _build_exposure_rows(self, f: ExposicaoFilter) -> list[ExposicaoRecord]:
        prodes, estban, lookup = self._load()
        years: list[int] = [int(y) for y in prodes["meta"]["years"]]
        prodes_muns = prodes["byMunicipio"]
        estban_muns = estban["byMunicipio"]

        rows: list[ExposicaoRecord] = []
        for idx, year in enumerate(years):
            if f.ano_inicio is not None and year < f.ano_inicio:
                continue
            if f.ano_fim is not None and year > f.ano_fim:
                continue

            codes = [f.id_municipio] if f.id_municipio else prodes_muns.keys()
            for code in codes:
                p_entry = prodes_muns.get(code)
                if p_entry is None:
                    continue
                info = lookup.get(code, [code, "??", 1])
                nome, uf = str(info[0]), str(info[1])
                if f.uf is not None and uf != f.uf:
                    continue

                e_entry = estban_muns.get(code)
                raw_rural = round(float(e_entry["r"][idx]) * 1e6, 2) if e_entry else 0.0
                pub_brl = round(float(e_entry["pub"][idx]) * 1e6, 2) if e_entry else 0.0
                priv_brl = round(float(e_entry["priv"][idx]) * 1e6, 2) if e_entry else 0.0
                selected_credit = select_credit_by_bank_type(
                    raw_rural, pub_brl, priv_brl, f.tipo_instituicao
                )

                if f.apenas_com_saldo and selected_credit <= 0.0:
                    continue

                inc = p_entry["inc"][idx]
                inc_val = float(inc) if inc is not None else None
                pct_desm = float(p_entry["pct"][idx] or 0.0)
                exposto = evaluate_exposure_flag(
                    incremento_km2=inc_val,
                    pct_desmatado=pct_desm,
                    limiar_km2=f.limiar_km2,
                    taxa_pct=f.taxa_pct,
                )

                if f.apenas_expostos and exposto is not True:
                    continue

                rows.append(
                    ExposicaoRecord(
                        ano=year,
                        id_municipio=code,
                        municipio=nome,
                        uf=uf,
                        credito_rural_brl=selected_credit,
                        credito_publico_brl=pub_brl,
                        credito_privado_brl=priv_brl,
                        n_agencias=int(e_entry["ag"][idx]) if e_entry else 0,
                        incremento_km2=inc_val,
                        desmatado_km2=float(p_entry["acum"][idx] or 0.0),
                        pct_desmatado=pct_desm,
                        area_total_km2=float(p_entry["a"]),
                        limiar_km2=f.limiar_km2,
                        taxa_pct=f.taxa_pct,
                        exposto_flag=exposto,
                        principal_instituicao=e_entry["topB"][idx] if e_entry else None,
                    )
                )
        return rows

    def query_exposicao(
        self,
        filtros: ExposicaoFilter | None = None,
    ) -> PageResult[ExposicaoRecord]:
        f = filtros or ExposicaoFilter()
        rows = self._build_exposure_rows(f)

        rows.sort(
            key=lambda r: _sort_key_numeric_last(getattr(r, f.order_by), f.order_desc)
        )
        if f.order_desc and f.order_by in {"uf", "municipio"}:
            rows.sort(key=lambda r: _norm_text(getattr(r, f.order_by)), reverse=True)

        total_credit = round(sum(r.credito_rural_brl for r in rows), 2)
        has_flag = any(r.exposto_flag is not None for r in rows)
        exposed_credit = (
            round(sum(r.credito_rural_brl for r in rows if r.exposto_flag is True), 2)
            if has_flag
            else None
        )
        pct_exposed = (
            round(100.0 * exposed_credit / total_credit, 2)
            if exposed_credit is not None and total_credit > 0
            else None
        )

        return PageResult(
            total=len(rows),
            limit=f.limit,
            offset=f.offset,
            registros=rows[f.offset : f.offset + f.limit],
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
        if "bioma" in filtros.agrupar_por:
            raise QueryValidationError(
                "Agrupamento por 'bioma' requer backend 'parquet' ou 'postgres'."
            )

        rows = self._build_exposure_rows(filtros)
        buckets: dict[tuple[Any, ...], list[ExposicaoRecord]] = defaultdict(list)
        for row in rows:
            key = tuple(getattr(row, dim) for dim in filtros.agrupar_por)
            buckets[key].append(row)

        groups: list[ExposicaoGroupRecord] = []
        for key, items in buckets.items():
            dims = {dim: val for dim, val in zip(filtros.agrupar_por, key)}
            total_credit = round(sum(r.credito_rural_brl for r in items), 2)
            has_flag = any(r.exposto_flag is not None for r in items)
            exposed_credit = (
                round(sum(r.credito_rural_brl for r in items if r.exposto_flag is True), 2)
                if has_flag
                else None
            )
            pct_exposed = (
                round(100.0 * exposed_credit / total_credit, 2)
                if exposed_credit is not None and total_credit > 0
                else None
            )
            incs = [r.incremento_km2 for r in items if r.incremento_km2 is not None]
            inc_sum = round(sum(incs), 2) if incs else None

            groups.append(
                ExposicaoGroupRecord(
                    dimensoes=dims,
                    n_registros=len(items),
                    n_municipios_com_saldo=sum(1 for r in items if r.credito_rural_brl > 0),
                    n_municipios_expostos=sum(
                        1 for r in items if r.credito_rural_brl > 0 and r.exposto_flag is True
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
        base_filter = ExposicaoFilter(
            ano_inicio=ano,
            ano_fim=ano,
            uf=uf_norm,
            tipo_instituicao=tipo_instituicao,
            limit=5000,
        )
        rows = self._build_exposure_rows(base_filter)
        total_credit = round(sum(r.credito_rural_brl for r in rows), 2)
        muns_with_credit = sum(1 for r in rows if r.credito_rural_brl > 0)
        has_inc = any(r.incremento_km2 is not None for r in rows)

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

            exposed_rows = [
                r
                for r in rows
                if evaluate_exposure_flag(r.incremento_km2, r.pct_desmatado, limiar) is True
            ]
            exp_credit = round(sum(r.credito_rural_brl for r in exposed_rows), 2)
            pct_exp = round(100.0 * exp_credit / total_credit, 2) if total_credit > 0 else 0.0
            muns_exp = sum(1 for r in exposed_rows if r.credito_rural_brl > 0)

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
