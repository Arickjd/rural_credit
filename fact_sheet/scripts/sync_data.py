"""Sincroniza dados oficiais do pipeline PICD -> LaTeX (metrics.tex, tables/*.tex, snapshot.json).

Executa com Python 3 stdlib pura (sem dependências externas), garantindo que o
Fact Sheet seja atualizado automaticamente em qualquer ambiente (local, cron ou CI)
sempre que `front/public/data/*.json` for regenerado pelo pipeline principal.

Uso:
    python fact_sheet/scripts/sync_data.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from config import (
    ESTBAN_JSON,
    GENERATED_DATA_DIR,
    GENERATED_TABLES_DIR,
    MDCR_ANALYTICS_JSON,
    METRICS_TEX,
    PRODES_JSON,
    SNAPSHOT_JSON,
)

MONTHS_PT = {
    1: "jan",
    2: "fev",
    3: "mar",
    4: "abr",
    5: "mai",
    6: "jun",
    7: "jul",
    8: "ago",
    9: "set",
    10: "out",
    11: "nov",
    12: "dez",
}


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _combined_hash(paths: list[Path]) -> str:
    h = hashlib.sha256()
    for p in sorted(paths, key=lambda x: x.name):
        h.update(p.name.encode("utf-8"))
        h.update(_sha256_file(p).encode("ascii"))
    return h.hexdigest()


def fmt_pt_number(value: float | int, decimals: int = 1) -> str:
    """Formata número no padrão brasileiro (ponto milhar, vírgula decimal)."""
    if decimals == 0:
        return f"{int(round(value)):,}".replace(",", ".")
    raw = f"{float(value):,.{decimals}f}"
    return raw.replace(",", "_").replace(".", ",").replace("_", ".")


def fmt_pt_pct(value: float, decimals: int = 1) -> str:
    """Formata percentual seguro para LaTeX (ex.: 57,5\\%)."""
    return f"{fmt_pt_number(value, decimals)}\\%"


def fmt_pt_delta_pp(value: float, decimals: int = 1) -> str:
    """Formata variação em pontos percentuais (ex.: +39,4 p.p.)."""
    sign = "+" if value >= 0 else "-"
    return f"{sign}{fmt_pt_number(abs(value), decimals)}\\,p.p."


_LATEX_MAP: dict[str, str] = {
    "\\": r"\textbackslash{}",
    "&": r"\&",
    "%": r"\%",
    "$": r"\$",
    "#": r"\#",
    "_": r"\_",
    "≥ ": r"\ensuremath{\ge}\,",
    "≤ ": r"\ensuremath{\le}\,",
    "> ": r"\ensuremath{>}\,",
    "≥": r"\ensuremath{\ge}",
    "≤": r"\ensuremath{\le}",
    ">": r"\ensuremath{>}",
    "×": r"\ensuremath{\times}",
    "–": "--",
    "—": "---",
    "km²": r"km\textsuperscript{2}",
}
_LATEX_PATTERN = re.compile("|".join(re.escape(k) for k in sorted(_LATEX_MAP, key=len, reverse=True)))


def latex_escape(text: str) -> str:
    """Escapa caracteres especiais comuns para texto LaTeX portátil em passagem única."""
    return _LATEX_PATTERN.sub(lambda m: _LATEX_MAP[m.group(0)], text)


def _find_by_key(items: list[dict[str, Any]], key: str, value: Any) -> dict[str, Any]:
    for item in items:
        if item.get(key) == value:
            return item
    raise KeyError(f"Registro com {key}={value!r} não encontrado no payload analítico.")


def _define_macro(name: str, value: str) -> str:
    return f"\\providecommand{{\\{name}}}{{}}\n\\renewcommand{{\\{name}}}{{{value}}}"


def build_snapshot() -> dict[str, Any]:
    """Lê os JSONs oficiais da camada analítica e consolida o snapshot normalizado."""
    source_files = [MDCR_ANALYTICS_JSON, ESTBAN_JSON, PRODES_JSON]
    missing = [str(p) for p in source_files if not p.exists()]
    if missing:
        raise FileNotFoundError(
            "Arquivos de entrada da camada analítica ausentes: " + ", ".join(missing)
        )

    mdcr = json.loads(MDCR_ANALYTICS_JSON.read_text(encoding="utf-8"))
    estban = json.loads(ESTBAN_JSON.read_text(encoding="utf-8"))
    prodes = json.loads(PRODES_JSON.read_text(encoding="utf-8"))

    meta = mdcr["meta"]
    prodes_cycles: list[int] = meta["prodesCycles"]
    calendar_years: list[int] = meta["calendarYears"]
    first_cal, last_cal = calendar_years[0], calendar_years[-1]
    first_prodes, last_prodes = prodes_cycles[0], prodes_cycles[-1]

    sens_list = mdcr["sensibilidade"]
    sens_gt0 = _find_by_key(sens_list, "id", "gt0")
    sens_ge10 = _find_by_key(sens_list, "id", "ge10")
    sens_ge50 = _find_by_key(sens_list, "id", "ge50")
    sens_rel = _find_by_key(sens_list, "id", "pct025")
    sens_3a = _find_by_key(sens_list, "id", "3a_ge10")

    pareto_marcos = {m["k"]: m for m in mdcr["pareto"]["marcos"]}

    fontes_anual = mdcr["fontesBiomas"]["fontesAnual"]
    fonte_first = fontes_anual[0]
    fonte_last = fontes_anual[-1]
    livres_first = float(fonte_first["lcaLivrePct"]) + float(fonte_first["outrasLivresPct"])
    livres_last = float(fonte_last["lcaLivrePct"]) + float(fonte_last["outrasLivresPct"])
    livres_delta = round(livres_last - livres_first, 1)

    estban_last_key = str(last_cal)
    estban_last = estban["annualSummary"][estban_last_key]
    estban_pub = _find_by_key(mdcr["instituicoes"]["estbanTipo"], "tipo", "Banco Público")
    estban_priv = _find_by_key(mdcr["instituicoes"]["estbanTipo"], "tipo", "Banco Privado")
    estban_basa = _find_by_key(mdcr["instituicoes"]["estbanBancos"], "banco", "BASA")
    estban_bb = _find_by_key(mdcr["instituicoes"]["estbanBancos"], "banco", "Banco do Brasil")

    mdcr_grupos = mdcr["instituicoes"]["mdcrGruposIf9Ufs"]
    mdcr_pub = _find_by_key(mdcr_grupos, "grupo", "Bancos Públicos")
    mdcr_priv = _find_by_key(mdcr_grupos, "grupo", "Bancos Privados e Financeiras")
    mdcr_coop = _find_by_key(mdcr_grupos, "grupo", "Cooperativas e Bancos Coop.")

    evolucao = mdcr["evolucaoAnual"]
    evo_first = evolucao[0]
    evo_last = evolucao[-1]
    evo_peak_desm = max(evolucao, key=lambda r: float(r["desmKm2"]))
    evo_min_exp = min(evolucao, key=lambda r: float(r["mdcrExpGe10Pct"]))
    evo_max_exp = max(evolucao, key=lambda r: float(r["mdcrExpGe10Pct"]))

    ativ_agr = _find_by_key(mdcr["finalidadeAtividade"]["atividades"], "atividade", "Agrícola")
    ativ_pec = _find_by_key(mdcr["finalidadeAtividade"]["atividades"], "atividade", "Pecuária")
    pronaf = _find_by_key(mdcr["porteFaixa"]["gruposPorte"], "grupo", "Pronaf (Familiar / Pequeno)")
    empresarial = _find_by_key(
        mdcr["porteFaixa"]["gruposPorte"], "grupo", "Sem Programa (Empresarial / Grande)"
    )

    faixas_9ufs = mdcr["porteFaixa"].get("faixasValor9Ufs", [])
    faixas_gt500 = [f for f in faixas_9ufs if f["faixa"] in {"R$ 500 mil a 2 mi", "R$ 2 mi a 5 mi", "Acima de R$ 5 mi"}]
    faixas_gt500_vol = round(sum(float(f["partVolumePct"]) for f in faixas_gt500), 1)
    faixas_gt500_qtd = round(sum(float(f["partContratosPct"]) for f in faixas_gt500), 1)

    biomas = mdcr["fontesBiomas"]["biomas"]
    bioma_amz = _find_by_key(biomas, "bioma", "Amazônia")
    bioma_cer = _find_by_key(biomas, "bioma", "Cerrado")
    regime_lca = _find_by_key(
        mdcr["fontesBiomas"]["regimesFonte"], "regime", "Não Controlada — LCA (Livre)"
    )
    regime_outras = _find_by_key(
        mdcr["fontesBiomas"]["regimesFonte"], "regime", "Não Controlada — Outras Livres"
    )

    prodes_last = prodes["annualTotals"][str(last_prodes)]
    desm_total_periodo = sum(
        float(prodes["annualTotals"][str(y)]["inc"])
        for y in prodes_cycles
        if str(y) in prodes["annualTotals"]
    )

    now_utc = datetime.now(timezone.utc)
    data_hash = _combined_hash(source_files)

    return {
        "generatedAtUtc": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "snapshotDateShort": now_utc.strftime("%Y-%m-%d"),
        "buildDatePt": f"{now_utc.day:02d}/{MONTHS_PT[now_utc.month]}/{now_utc.year}",
        "dataHash": data_hash,
        "dataHashShort": data_hash[:8],
        "sources": {
            p.name: {
                "path": str(p.relative_to(MDCR_ANALYTICS_JSON.parents[3])),
                "sha256": _sha256_file(p),
            }
            for p in source_files
        },
        "period": {
            "calendarStart": first_cal,
            "calendarEnd": last_cal,
            "prodesStart": first_prodes,
            "prodesEnd": last_prodes,
        },
        "kpis": {
            "municipiosTotalAL": int(meta["municipiosTotalAL"]),
            "municipiosAtivosMDCR": int(meta["municipiosAtivosMDCR"]),
            "municipiosAtivosESTBAN": int(meta["municipiosAtivosESTBAN"]),
            "mdcrVolumeProdesBi": float(meta["mdcrVolumeProdes1423Bi"]),
            "mdcrContratosTotal": int(meta["mdcrContratosProdes1423"]),
            "mdcrExpGtZeroPct": float(sens_gt0["mdcrValorExpostoPct"]),
            "mdcrExpGeDezPct": float(sens_ge10["mdcrValorExpostoPct"]),
            "mdcrExpGeCinquentaPct": float(sens_ge50["mdcrValorExpostoPct"]),
            "mdcrExpRelPct": float(sens_rel["mdcrValorExpostoPct"]),
            "mdcrExpTrienioPct": float(sens_3a["mdcrValorExpostoPct"]),
            "estbanExpGtZeroPct": float(sens_gt0["estbanSaldoExpostoPct"]),
            "estbanExpGeDezPct": float(sens_ge10["estbanSaldoExpostoPct"]),
            "estbanExpRelPct": float(sens_rel["estbanSaldoExpostoPct"]),
            "estbanExpGeCinquentaPct": float(sens_ge50["estbanSaldoExpostoPct"]),
            "sensGeDezDesmPct": float(sens_ge10["desmatamentoCapturadoPct"]),
            "sensGeDezContratosPct": float(sens_ge10["mdcrContratosExpostosPct"]),
            "estbanSaldoUltimoAnoBi": round(float(estban_last["ruralMi"]) / 1000.0, 2),
            "estbanAgenciasUltimoAno": int(estban_last["agencias"]),
            "estbanMunsUltimoAno": int(estban_last["munsRural"]),
            "prodesDesmUltimoAnoKm": round(float(prodes_last["inc"]), 1),
            "prodesDesmAcumuladoPeriodoKm": round(desm_total_periodo, 1),
            "paretoTopDezDesmPct": float(pareto_marcos[10]["desmPct"]),
            "paretoTopCinquentaDesmPct": float(pareto_marcos[50]["desmPct"]),
            "paretoTopCinquentaCredPct": float(pareto_marcos[50]["credExpPct"]),
            "paretoTopCemDesmPct": float(pareto_marcos[100]["desmPct"]),
            "paretoTopCemCredPct": float(pareto_marcos[100]["credExpPct"]),
            "fontesLivresPrimeiroAnoPct": round(livres_first, 1),
            "fontesLivresUltimoAnoPct": round(livres_last, 1),
            "fontesLivresDeltaPP": livres_delta,
            "lcaLivreUltimoAnoPct": float(fonte_last["lcaLivrePct"]),
            "lcaLivreExpGeDezPct": float(regime_lca["expGe10Pct"]),
            "outrasLivresExpGeDezPct": float(regime_outras["expGe10Pct"]),
            "cpiCarPct": float(meta["cpiReference"]["car2009_2023Pct"]),
            "cpiRecentePct": float(meta["cpiReference"]["car2020_2023Pct"]),
            "cpiGlebaPct": float(meta["cpiReference"]["gleba2020_2023Pct"]),
            "coopPartPeriodoPct": float(mdcr_coop["part1323Pct"]),
            "coopPartUltimoAnoPct": float(mdcr_coop["part2023Pct"]),
            "coopTotalInstituicoes": int(mdcr_coop["nInstituicoes"]),
            "bancosPublicosMdcrPeriodoPct": float(mdcr_pub["part1323Pct"]),
            "bancosPublicosMdcrUltimoAnoPct": float(mdcr_pub["part2023Pct"]),
            "bancosPrivadosMdcrPeriodoPct": float(mdcr_priv["part1323Pct"]),
            "bancosPublicosEstbanPct": float(estban_pub["partSaldoPct"]),
            "bancosPublicosEstbanExpGeDezPct": float(estban_pub["expGe10Pct"]),
            "bancosPrivadosEstbanExpGeDezPct": float(estban_priv["expGe10Pct"]),
            "basaEstbanExpGeDezPct": float(estban_basa["expGe10Pct"]),
            "bbEstbanExpGeDezPct": float(estban_bb["expGe10Pct"]),
            "evoFirstDesmKm": round(float(evo_first["desmKm2"]), 0),
            "evoPeakDesmAno": int(evo_peak_desm["ano"]),
            "evoPeakDesmKm": round(float(evo_peak_desm["desmKm2"]), 0),
            "evoMinExpGeDezPct": float(evo_min_exp["mdcrExpGe10Pct"]),
            "evoMinExpGeDezAno": int(evo_min_exp["ano"]),
            "evoMaxExpGeDezPct": float(evo_max_exp["mdcrExpGe10Pct"]),
            "evoMaxExpGeDezAno": int(evo_max_exp["ano"]),
            "evoLastExpGeDezPct": float(evo_last["mdcrExpGe10Pct"]),
            "evoFirstExpGeCinquentaPct": float(evo_first["mdcrExpGe50Pct"]),
            "evoLastExpGeCinquentaPct": float(evo_last["mdcrExpGe50Pct"]),
            "evoFirstVolBi": float(evo_first["mdcrTotalBi"]),
            "evoLastVolBi": float(evo_last["mdcrTotalBi"]),
            "agrExpGeCinquentaPct": float(ativ_agr["expGe50Pct"]),
            "pecExpGeCinquentaPct": float(ativ_pec["expGe50Pct"]),
            "agrExpRelPct": float(ativ_agr["expPct025Pct"]),
            "pecExpRelPct": float(ativ_pec["expPct025Pct"]),
            "pronafPartContratosPct": float(pronaf["partContratosPct"]),
            "pronafExpGeCinquentaPct": float(pronaf["expGe50Pct"]),
            "empresarialTicketMil": float(empresarial["ticketMedioMil"]),
            "pronafTicketMil": float(pronaf["ticketMedioMil"]),
            "faixasGtQuinhentosVolPct": faixas_gt500_vol,
            "faixasGtQuinhentosQtdPct": faixas_gt500_qtd,
            "cerradoPartMdcrPct": float(bioma_cer["partMdcrPct"]),
            "cerradoExpRelPct": float(bioma_cer["expPct025Pct"]),
            "amazoniaExpRelPct": float(bioma_amz["expPct025Pct"]),
            "cerradoNMuns": int(bioma_cer["nMunicipios"]),
        },
        "tables": {
            "sensibilidade": sens_list,
            "finalidades": mdcr["finalidadeAtividade"]["finalidades"],
            "atividades": mdcr["finalidadeAtividade"]["atividades"],
            "gruposPorte": mdcr["porteFaixa"]["gruposPorte"],
        },
    }


def write_metrics_tex(snapshot: dict[str, Any], out_path: Path) -> None:
    """Emite macros LaTeX seguras a partir do snapshot normalizado."""
    p = snapshot["period"]
    k = snapshot["kpis"]

    macros = [
        ("fsPeriodo", f"{p['calendarStart']}--{p['calendarEnd']}"),
        ("fsCiclosProdes", f"{p['prodesStart']}--{p['prodesEnd']}"),
        ("fsSnapshotDateShort", snapshot["snapshotDateShort"]),
        ("fsBuildDatePt", snapshot["buildDatePt"]),
        ("fsDataHashShort", snapshot["dataHashShort"]),
        ("fsMunicipiosTotalAL", fmt_pt_number(k["municipiosTotalAL"], 0)),
        ("fsMunicipiosAtivosMDCR", fmt_pt_number(k["municipiosAtivosMDCR"], 0)),
        ("fsMunicipiosAtivosESTBAN", fmt_pt_number(k["municipiosAtivosESTBAN"], 0)),
        ("fsMdcrVolumeBi", fmt_pt_number(k["mdcrVolumeProdesBi"], 2)),
        ("fsMdcrContratosTotal", fmt_pt_number(k["mdcrContratosTotal"], 0)),
        ("fsMdcrContratosMilhoes", fmt_pt_number(k["mdcrContratosTotal"] / 1_000_000.0, 2)),
        ("fsMdcrExpGtZeroPct", fmt_pt_pct(k["mdcrExpGtZeroPct"], 1)),
        ("fsMdcrExpGeDezPct", fmt_pt_pct(k["mdcrExpGeDezPct"], 1)),
        ("fsMdcrExpGeCinquentaPct", fmt_pt_pct(k["mdcrExpGeCinquentaPct"], 1)),
        ("fsMdcrExpRelPct", fmt_pt_pct(k["mdcrExpRelPct"], 1)),
        ("fsMdcrExpTrienioPct", fmt_pt_pct(k["mdcrExpTrienioPct"], 1)),
        ("fsEstbanExpGtZeroPct", fmt_pt_pct(k["estbanExpGtZeroPct"], 1)),
        ("fsEstbanExpGeDezPct", fmt_pt_pct(k["estbanExpGeDezPct"], 1)),
        ("fsEstbanExpRelPct", fmt_pt_pct(k["estbanExpRelPct"], 1)),
        ("fsEstbanExpGeCinquentaPct", fmt_pt_pct(k["estbanExpGeCinquentaPct"], 1)),
        ("fsSensGeDezDesmPct", fmt_pt_pct(k["sensGeDezDesmPct"], 1)),
        ("fsSensGeDezContratosPct", fmt_pt_pct(k["sensGeDezContratosPct"], 1)),
        ("fsEstbanSaldoUltimoAnoBi", fmt_pt_number(k["estbanSaldoUltimoAnoBi"], 2)),
        ("fsEstbanAgenciasUltimoAno", fmt_pt_number(k["estbanAgenciasUltimoAno"], 0)),
        ("fsEstbanMunsUltimoAno", fmt_pt_number(k["estbanMunsUltimoAno"], 0)),
        ("fsProdesUltimoAno", str(p["prodesEnd"])),
        ("fsProdesDesmUltimoAnoKm", fmt_pt_number(k["prodesDesmUltimoAnoKm"], 0)),
        ("fsProdesDesmAcumuladoPeriodoKm", fmt_pt_number(k["prodesDesmAcumuladoPeriodoKm"], 0)),
        ("fsParetoTopDezDesmPct", fmt_pt_pct(k["paretoTopDezDesmPct"], 1)),
        ("fsParetoTopCinquentaDesmPct", fmt_pt_pct(k["paretoTopCinquentaDesmPct"], 1)),
        ("fsParetoTopCinquentaCredPct", fmt_pt_pct(k["paretoTopCinquentaCredPct"], 1)),
        ("fsParetoTopCemDesmPct", fmt_pt_pct(k["paretoTopCemDesmPct"], 1)),
        ("fsParetoTopCemCredPct", fmt_pt_pct(k["paretoTopCemCredPct"], 1)),
        ("fsFontesLivresPrimeiroAnoPct", fmt_pt_pct(k["fontesLivresPrimeiroAnoPct"], 1)),
        ("fsFontesLivresUltimoAnoPct", fmt_pt_pct(k["fontesLivresUltimoAnoPct"], 1)),
        ("fsFontesLivresDeltaPP", fmt_pt_delta_pp(k["fontesLivresDeltaPP"], 1)),
        ("fsLcaLivreUltimoAnoPct", fmt_pt_pct(k["lcaLivreUltimoAnoPct"], 1)),
        ("fsLcaLivreExpGeDezPct", fmt_pt_pct(k["lcaLivreExpGeDezPct"], 1)),
        ("fsOutrasLivresExpGeDezPct", fmt_pt_pct(k["outrasLivresExpGeDezPct"], 1)),
        ("fsCpiCarPct", fmt_pt_pct(k["cpiCarPct"], 1)),
        ("fsCpiRecentePct", fmt_pt_pct(k["cpiRecentePct"], 1)),
        ("fsCpiGlebaPct", fmt_pt_pct(k["cpiGlebaPct"], 1)),
        ("fsCoopPartPeriodoPct", fmt_pt_pct(k["coopPartPeriodoPct"], 1)),
        ("fsCoopPartUltimoAnoPct", fmt_pt_pct(k["coopPartUltimoAnoPct"], 1)),
        ("fsCoopTotalInstituicoes", fmt_pt_number(k["coopTotalInstituicoes"], 0)),
        ("fsBancosPublicosMdcrPeriodoPct", fmt_pt_pct(k["bancosPublicosMdcrPeriodoPct"], 1)),
        ("fsBancosPublicosMdcrUltimoAnoPct", fmt_pt_pct(k["bancosPublicosMdcrUltimoAnoPct"], 1)),
        ("fsBancosPrivadosMdcrPeriodoPct", fmt_pt_pct(k["bancosPrivadosMdcrPeriodoPct"], 1)),
        ("fsBancosPublicosEstbanPct", fmt_pt_pct(k["bancosPublicosEstbanPct"], 1)),
        ("fsBancosPublicosEstbanExpGeDezPct", fmt_pt_pct(k["bancosPublicosEstbanExpGeDezPct"], 1)),
        ("fsBancosPrivadosEstbanExpGeDezPct", fmt_pt_pct(k["bancosPrivadosEstbanExpGeDezPct"], 1)),
        ("fsBasaEstbanExpGeDezPct", fmt_pt_pct(k["basaEstbanExpGeDezPct"], 1)),
        ("fsBbEstbanExpGeDezPct", fmt_pt_pct(k["bbEstbanExpGeDezPct"], 1)),
        ("fsEvoFirstDesmKm", fmt_pt_number(k["evoFirstDesmKm"], 0)),
        ("fsEvoPeakDesmAno", str(k["evoPeakDesmAno"])),
        ("fsEvoPeakDesmKm", fmt_pt_number(k["evoPeakDesmKm"], 0)),
        ("fsEvoMinExpGeDezPct", fmt_pt_pct(k["evoMinExpGeDezPct"], 1)),
        ("fsEvoMinExpGeDezAno", str(k["evoMinExpGeDezAno"])),
        ("fsEvoMaxExpGeDezPct", fmt_pt_pct(k["evoMaxExpGeDezPct"], 1)),
        ("fsEvoMaxExpGeDezAno", str(k["evoMaxExpGeDezAno"])),
        ("fsEvoLastExpGeDezPct", fmt_pt_pct(k["evoLastExpGeDezPct"], 1)),
        ("fsEvoFirstExpGeCinquentaPct", fmt_pt_pct(k["evoFirstExpGeCinquentaPct"], 1)),
        ("fsEvoLastExpGeCinquentaPct", fmt_pt_pct(k["evoLastExpGeCinquentaPct"], 1)),
        ("fsEvoFirstVolBi", fmt_pt_number(k["evoFirstVolBi"], 1)),
        ("fsEvoLastVolBi", fmt_pt_number(k["evoLastVolBi"], 1)),
        ("fsAgrExpGeCinquentaPct", fmt_pt_pct(k["agrExpGeCinquentaPct"], 1)),
        ("fsPecExpGeCinquentaPct", fmt_pt_pct(k["pecExpGeCinquentaPct"], 1)),
        ("fsAgrExpRelPct", fmt_pt_pct(k["agrExpRelPct"], 1)),
        ("fsPecExpRelPct", fmt_pt_pct(k["pecExpRelPct"], 1)),
        ("fsPronafPartContratosPct", fmt_pt_pct(k["pronafPartContratosPct"], 1)),
        ("fsPronafExpGeCinquentaPct", fmt_pt_pct(k["pronafExpGeCinquentaPct"], 1)),
        ("fsEmpresarialTicketMil", fmt_pt_number(k["empresarialTicketMil"], 0)),
        ("fsPronafTicketMil", fmt_pt_number(k["pronafTicketMil"], 0)),
        ("fsFaixasGtQuinhentosVolPct", fmt_pt_pct(k["faixasGtQuinhentosVolPct"], 1)),
        ("fsFaixasGtQuinhentosQtdPct", fmt_pt_pct(k["faixasGtQuinhentosQtdPct"], 1)),
        ("fsCerradoPartMdcrPct", fmt_pt_pct(k["cerradoPartMdcrPct"], 1)),
        ("fsCerradoExpRelPct", fmt_pt_pct(k["cerradoExpRelPct"], 1)),
        ("fsAmazoniaExpRelPct", fmt_pt_pct(k["amazoniaExpRelPct"], 1)),
        ("fsCerradoNMuns", fmt_pt_number(k["cerradoNMuns"], 0)),
    ]

    lines = [
        "% ==========================================================================",
        "% ARQUIVO GERADO AUTOMATICAMENTE POR fact_sheet/scripts/sync_data.py",
        f"% Gerado em (UTC): {snapshot['generatedAtUtc']} | Hash: {snapshot['dataHashShort']}",
        "% NÃO EDITE MANUALMENTE — alterações serão sobrescritas pelo pipeline.",
        "% ==========================================================================",
        "",
    ]
    for name, value in macros:
        lines.append(_define_macro(name, value))

    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def write_sensitivity_table(rows: list[dict[str, Any]], out_path: Path) -> None:
    """Gera tabela LaTeX booktabs compacta da matriz de sensibilidade."""
    body: list[str] = []
    for row in rows:
        is_main = row["id"] == "ge10"
        label = latex_escape(row["labelCurto"])
        desm = fmt_pt_pct(row["desmatamentoCapturadoPct"], 1)
        mdcr_v = fmt_pt_pct(row["mdcrValorExpostoPct"], 1)
        estban_v = fmt_pt_pct(row["estbanSaldoExpostoPct"], 1)

        if is_main:
            body.append(
                f"  \\rowcolor{{picdEmeraldTint}} "
                f"\\textbf{{\\textcolor{{picdForest}}{{{label} *}}}} & "
                f"\\textbf{{\\textcolor{{picdForest}}{{{desm}}}}} & "
                f"\\textbf{{\\textcolor{{picdForest}}{{{mdcr_v}}}}} & "
                f"\\textbf{{\\textcolor{{picdForest}}{{{estban_v}}}}} \\\\"
            )
        else:
            body.append(f"  {label} & {desm} & {mdcr_v} & {estban_v} \\\\")

    tex = "\n".join(
        [
            "% Gerado automaticamente por fact_sheet/scripts/sync_data.py",
            "{\\fsTableSetup",
            "\\begin{tabularx}{\\linewidth}{@{}Y r r r@{}}",
            "  \\toprule",
            "  \\textbf{\\textcolor{picdForest}{Critério}} & "
            "\\textbf{\\textcolor{picdForest}{Desm.}} & "
            "\\textbf{\\textcolor{picdForest}{MDCR}} & "
            "\\textbf{\\textcolor{picdForest}{ESTBAN}} \\\\",
            "  \\midrule",
            *body,
            "  \\bottomrule",
            "\\end{tabularx}}",
            "",
        ]
    )
    out_path.write_text(tex, encoding="utf-8")


def write_finalidade_table(rows: list[dict[str, Any]], out_path: Path) -> None:
    """Gera tabela LaTeX booktabs compacta por finalidade (MDCR)."""
    body: list[str] = []
    for row in rows:
        nome = latex_escape(row["finalidade"])
        vol = fmt_pt_number(row["volumeBi"], 1)
        part = fmt_pt_pct(row["partPct"], 1)
        exp10 = fmt_pt_pct(row["expGe10Pct"], 1)
        body.append(f"  {nome} & {vol} & {part} & \\textbf{{\\textcolor{{picdForest}}{{{exp10}}}}} \\\\")

    tex = "\n".join(
        [
            "% Gerado automaticamente por fact_sheet/scripts/sync_data.py",
            "{\\fsTableSetup",
            "\\begin{tabularx}{\\linewidth}{@{}Y r r r@{}}",
            "  \\toprule",
            "  \\textbf{\\textcolor{picdForest}{Finalidade}} & "
            "\\textbf{\\textcolor{picdForest}{R\\$ bi}} & "
            "\\textbf{\\textcolor{picdForest}{Part.}} & "
            "\\textbf{\\textcolor{picdForest}{Exp.}} \\\\",
            "  \\midrule",
            *body,
            "  \\bottomrule",
            "\\end{tabularx}}",
            "",
        ]
    )
    out_path.write_text(tex, encoding="utf-8")


def write_porte_table(rows: list[dict[str, Any]], out_path: Path) -> None:
    """Gera tabela LaTeX booktabs compacta por porte / programa (MDCR)."""
    short_names = {
        "Sem Programa (Empresarial / Grande)": "Empresarial",
        "Pronaf (Familiar / Pequeno)": "Pronaf (Peq.)",
        "Pronamp (Médio Produtor)": "Pronamp (Méd.)",
        "Outros Programas Empresariais (Moderfrota, PCA etc.)": "Outros Empr.",
        "Linhas Verdes (ABC / Renovagro)": "Linhas Verdes",
    }
    body: list[str] = []
    for row in rows:
        nome = latex_escape(short_names.get(row["grupo"], row["grupo"]))
        part = fmt_pt_pct(row["partVolumePct"], 1)
        exp10 = fmt_pt_pct(row["expGe10Pct"], 1)
        body.append(f"  {nome} & {part} & \\textbf{{\\textcolor{{picdForest}}{{{exp10}}}}} \\\\")

    tex = "\n".join(
        [
            "% Gerado automaticamente por fact_sheet/scripts/sync_data.py",
            "{\\fsTableSetup",
            "\\begin{tabularx}{\\linewidth}{@{}Y r r@{}}",
            "  \\toprule",
            "  \\textbf{\\textcolor{picdForest}{Porte / Prog.}} & "
            "\\textbf{\\textcolor{picdForest}{Vol.}} & "
            "\\textbf{\\textcolor{picdForest}{Exp. \\ensuremath{\\ge}10}} \\\\",
            "  \\midrule",
            *body,
            "  \\bottomrule",
            "\\end{tabularx}}",
            "",
        ]
    )
    out_path.write_text(tex, encoding="utf-8")


def sync_all() -> dict[str, Any]:
    """Executa a sincronização completa e grava snapshot.json, metrics.tex e tables/*.tex."""
    GENERATED_DATA_DIR.mkdir(parents=True, exist_ok=True)
    GENERATED_TABLES_DIR.mkdir(parents=True, exist_ok=True)

    snapshot = build_snapshot()

    SNAPSHOT_JSON.write_text(
        json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    write_metrics_tex(snapshot, METRICS_TEX)
    write_sensitivity_table(snapshot["tables"]["sensibilidade"], GENERATED_TABLES_DIR / "sensibilidade.tex")
    write_finalidade_table(snapshot["tables"]["finalidades"], GENERATED_TABLES_DIR / "finalidade.tex")
    write_porte_table(snapshot["tables"]["gruposPorte"], GENERATED_TABLES_DIR / "porte.tex")

    return snapshot


def main() -> None:
    parser = argparse.ArgumentParser(description="Sincroniza dados do PICD para macros e tabelas LaTeX.")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Apenas verifica se snapshot.json está sincronizado com o hash atual das fontes.",
    )
    args = parser.parse_args()

    if args.check:
        if not SNAPSHOT_JSON.exists():
            raise SystemExit("Snapshot ausente. Execute sync_data.py.")
        current = json.loads(SNAPSHOT_JSON.read_text(encoding="utf-8"))
        expected_hash = _combined_hash([MDCR_ANALYTICS_JSON, ESTBAN_JSON, PRODES_JSON])
        if current.get("dataHash") != expected_hash:
            raise SystemExit(
                f"Fact Sheet desatualizado: snapshot={current.get('dataHashShort')} != fontes={expected_hash[:8]}"
            )
        print(f"[OK] Snapshot atualizado ({expected_hash[:8]}).")
        return

    snap = sync_all()
    print(
        f"[OK] Dados sincronizados -> {METRICS_TEX.name}, 3 tabelas e {SNAPSHOT_JSON.name} "
        f"(hash {snap['dataHashShort']} | período {snap['period']['calendarStart']}-{snap['period']['calendarEnd']})"
    )


if __name__ == "__main__":
    main()
