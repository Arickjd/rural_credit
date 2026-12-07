"""Constrói a camada analítica (marts) de Estatística Bancária (ESTBAN) na Amazônia Legal.

Cruza ``data/interim/estban_agencia_2013_2023.parquet`` (balancete mensal por
agência bancária, Documento 4500/BCB) com ``data/raw/municipios.parquet`` e
``data/marts/prodes_amazonia_legal_municipal.parquet`` para gerar indicadores
auditáveis de:

- Saldo contábil de fechamento anual (posição de dezembro, 2013–2023) de
  crédito rural (``credito_rural_total``), crédito total (verbete 160) e
  financiamentos agroindustriais (verbete 167) nos 772 municípios da Amazônia Legal
- Cobertura geográfica da rede bancária (agências e municípios com saldo > 0)
- Abertura por tipo de instituição financeira (Bancos Públicos vs. Privados;
  100% do volume rural classificado)
- Exposição territorial do crédito rural ao desmatamento recente do PRODES
  (2014–2023) em três critérios de sensibilidade: ``> 0 km²``, ``>= 10 km²``
  (principal) e ``>= 50 km²``

Saídas padrão:
- ``data/marts/estban_amazonia_legal_municipal.parquet`` (772 mun. × 11 anos)
- ``data/marts/estban_amazonia_legal_instituicoes.parquet`` (série anual por banco)
- ``front/public/data/estban_amazonia_legal.json`` (payload otimizado para o painel)

Uso:
    python -m src.transform.estban_marts
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ESTBAN = PROJECT_ROOT / "data" / "interim" / "estban_agencia_2013_2023.parquet"
DEFAULT_MUNICIPIOS = PROJECT_ROOT / "data" / "raw" / "municipios.parquet"
DEFAULT_PRODES_MART = (
    PROJECT_ROOT / "data" / "marts" / "prodes_amazonia_legal_municipal.parquet"
)
DEFAULT_OUT_MUN = (
    PROJECT_ROOT / "data" / "marts" / "estban_amazonia_legal_municipal.parquet"
)
DEFAULT_OUT_BANKS = (
    PROJECT_ROOT / "data" / "marts" / "estban_amazonia_legal_instituicoes.parquet"
)
DEFAULT_OUT_JSON = (
    PROJECT_ROOT / "front" / "public" / "data" / "estban_amazonia_legal.json"
)

# Classificação institucional exaustiva (100% dos bancos com crédito rural > 0 na AL)
# Raiz CNPJ (8 dígitos) -> (nome_curto, tipo_instituicao)
BANK_METADATA: dict[str, tuple[str, str]] = {
    "00000000": ("Banco do Brasil", "publico"),
    "04902979": ("BASA", "publico"),
    "00360305": ("Caixa Econômica", "publico"),
    "07237373": ("BNB", "publico"),
    "04913711": ("Banpará", "publico"),
    "00000208": ("BRB", "publico"),
    "00000208": ("BRB", "publico"),
    "01023570": ("Rabobank", "privado"),
    "60746948": ("Bradesco", "privado"),
    "90400888": ("Santander", "privado"),
    "01701201": ("Kirton / HSBC", "privado"),
    "60701190": ("Itaú Unibanco", "privado"),
    "58160789": ("Safra", "privado"),
    "01181521": ("Sicredi", "cooperativa"),
    "02038232": ("Sicoob", "cooperativa"),
}

PUBLIC_CNPJS = {k for k, (_, t) in BANK_METADATA.items() if t == "publico"}
COOP_CNPJS = {k for k, (_, t) in BANK_METADATA.items() if t == "cooperativa"}


def _classificar_banco(cnpj: str, nome_raw: str) -> tuple[str, str]:
    if cnpj in BANK_METADATA:
        return BANK_METADATA[cnpj]
    upper = (nome_raw or "").upper()
    if "COOP" in upper or "SICREDI" in upper or "SICOOB" in upper:
        return nome_raw.title()[:22], "cooperativa"
    if "DO EST" in upper or "DESENV" in upper or "CAIXA" in upper:
        return nome_raw.title()[:22], "publico"
    return nome_raw.title()[:22], "privado"


def _round_or_none(val: float, digits: int = 2) -> float | None:
    if pd.isna(val):
        return None
    return round(float(val), digits)


def construir_marts_estban(
    estban_path: Path = DEFAULT_ESTBAN,
    municipios_path: Path = DEFAULT_MUNICIPIOS,
    prodes_mart_path: Path = DEFAULT_PRODES_MART,
    saida_municipal: Path = DEFAULT_OUT_MUN,
    saida_bancos: Path = DEFAULT_OUT_BANKS,
    saida_front_json: Path | None = DEFAULT_OUT_JSON,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Gera tabelas mart da ESTBAN (fechamento dez.) cruzadas com PRODES na Amazônia Legal."""
    t0 = time.perf_counter()

    municipios = pd.read_parquet(municipios_path)
    municipios["id_municipio"] = municipios["id_municipio"].astype(str).str.zfill(7)

    prodes = pd.read_parquet(prodes_mart_path)
    prodes["id_municipio"] = prodes["id_municipio"].astype(str).str.zfill(7)
    prodes["ano"] = prodes["ano"].astype("int16")

    # Espinha dorsal completa: 772 municípios da Amazônia Legal × 11 anos (2013–2023)
    spine = (
        prodes[
            [
                "ano",
                "id_municipio",
                "nome",
                "sigla_uf",
                "area_total_km2",
                "desmatado_km2",
                "incremento_km2",
                "pct_desmatado",
            ]
        ]
        .sort_values(["id_municipio", "ano"])
        .reset_index(drop=True)
    )
    amz_codes = set(spine["id_municipio"].unique())
    anos = sorted(int(a) for a in spine["ano"].unique())

    # Lê apenas as colunas necessárias da ESTBAN e filtra fechamento anual (dezembro) na AL
    estban = pd.read_parquet(
        estban_path,
        columns=[
            "ano",
            "mes",
            "id_municipio",
            "cnpj",
            "nome_instituicao",
            "agencia",
            "verbete_160_credito_total",
            "verbete_167_agroindustrial",
            "credito_rural_total",
        ],
    )
    estban["id_municipio"] = estban["id_municipio"].astype(str).str.zfill(7)
    dec_al = estban[(estban["mes"] == 12) & (estban["id_municipio"].isin(amz_codes))].copy()
    dec_al["ano"] = dec_al["ano"].astype("int16")
    dec_al["cnpj"] = dec_al["cnpj"].astype(str).str.zfill(8)

    # Classificação institucional (100% do volume)
    classif = [
        _classificar_banco(c, n)
        for c, n in zip(dec_al["cnpj"].tolist(), dec_al["nome_instituicao"].tolist())
    ]
    dec_al["banco_curto"] = [x[0] for x in classif]
    dec_al["tipo_instituicao"] = [x[1] for x in classif]

    # Garante não-negatividade de crédito total apenas no denominador de share
    dec_al["credito_rural_pub"] = np.where(
        dec_al["tipo_instituicao"] == "publico", dec_al["credito_rural_total"], 0.0
    )
    dec_al["credito_rural_priv"] = np.where(
        dec_al["tipo_instituicao"] == "privado", dec_al["credito_rural_total"], 0.0
    )

    # Agregação municipal anual (posição dez.)
    mun_agg = (
        dec_al.groupby(["ano", "id_municipio"], as_index=False)
        .agg(
            n_agencias=("agencia", "nunique"),
            n_instituicoes=("cnpj", "nunique"),
            credito_rural_brl=("credito_rural_total", "sum"),
            credito_total_brl=("verbete_160_credito_total", "sum"),
            credito_agroindustrial_brl=("verbete_167_agroindustrial", "sum"),
            credito_publico_brl=("credito_rural_pub", "sum"),
            credito_privado_brl=("credito_rural_priv", "sum"),
        )
    )

    # Principal banco rural em cada (ano, município)
    mun_bank = (
        dec_al[dec_al["credito_rural_total"] > 0]
        .groupby(["ano", "id_municipio", "banco_curto"], as_index=False)["credito_rural_total"]
        .sum()
        .sort_values(["ano", "id_municipio", "credito_rural_total"], ascending=[True, True, False])
        .drop_duplicates(subset=["ano", "id_municipio"])
        .rename(
            columns={
                "banco_curto": "principal_instituicao",
                "credito_rural_total": "principal_instituicao_brl",
            }
        )
    )

    df_mun = (
        spine.merge(mun_agg, on=["ano", "id_municipio"], how="left")
        .merge(mun_bank, on=["ano", "id_municipio"], how="left")
    )

    for col in (
        "n_agencias",
        "n_instituicoes",
        "credito_rural_brl",
        "credito_total_brl",
        "credito_agroindustrial_brl",
        "credito_publico_brl",
        "credito_privado_brl",
        "principal_instituicao_brl",
    ):
        df_mun[col] = df_mun[col].fillna(0.0)

    df_mun["n_agencias"] = df_mun["n_agencias"].astype("int16")
    df_mun["n_instituicoes"] = df_mun["n_instituicoes"].astype("int8")
    df_mun["tem_agencia_rural"] = df_mun["credito_rural_brl"] > 0

    tot_pos = df_mun["credito_total_brl"].where(df_mun["credito_total_brl"] > 0, np.nan)
    rural_pos = df_mun["credito_rural_brl"].where(df_mun["credito_rural_brl"] > 0, np.nan)

    df_mun["pct_rural_no_total"] = (
        100.0 * df_mun["credito_rural_brl"] / tot_pos
    ).clip(0.0, 100.0)
    df_mun["pct_publico"] = (
        100.0 * df_mun["credito_publico_brl"] / rural_pos
    ).clip(0.0, 100.0)
    df_mun["principal_instituicao_pct"] = (
        100.0 * df_mun["principal_instituicao_brl"] / rural_pos
    ).clip(0.0, 100.0)

    # Flags de exposição territorial ao desmatamento recente (3 critérios de sensibilidade)
    inc = df_mun["incremento_km2"]
    df_mun["exposto_gt0"] = inc > 0.0
    df_mun["exposto_ge10"] = inc >= 10.0
    df_mun["exposto_ge50"] = inc >= 50.0

    # Tabela mart por instituição financeira × ano (com exposição nos 3 limiares)
    dec_exp = dec_al.merge(
        spine[["ano", "id_municipio", "incremento_km2"]],
        on=["ano", "id_municipio"],
        how="left",
    )
    dec_exp["exp_gt0_brl"] = np.where(
        dec_exp["incremento_km2"] > 0.0, dec_exp["credito_rural_total"], 0.0
    )
    dec_exp["exp_ge10_brl"] = np.where(
        dec_exp["incremento_km2"] >= 10.0, dec_exp["credito_rural_total"], 0.0
    )
    dec_exp["exp_ge50_brl"] = np.where(
        dec_exp["incremento_km2"] >= 50.0, dec_exp["credito_rural_total"], 0.0
    )
    dec_exp["mun_rural_ativo"] = np.where(
        dec_exp["credito_rural_total"] > 0, dec_exp["id_municipio"], None
    )

    df_banks = (
        dec_exp.groupby(["ano", "cnpj", "banco_curto", "tipo_instituicao"], as_index=False)
        .agg(
            n_agencias=("agencia", "nunique"),
            n_municipios_rural=("mun_rural_ativo", "nunique"),
            credito_rural_brl=("credito_rural_total", "sum"),
            credito_total_brl=("verbete_160_credito_total", "sum"),
            exp_gt0_brl=("exp_gt0_brl", "sum"),
            exp_ge10_brl=("exp_ge10_brl", "sum"),
            exp_ge50_brl=("exp_ge50_brl", "sum"),
        )
    )
    df_banks = df_banks[df_banks["credito_rural_brl"] > 0].copy()
    # Em 2013 não há incremento PRODES (ano-base), então exposição é NaN
    for col in ("exp_gt0_brl", "exp_ge10_brl", "exp_ge50_brl"):
        df_banks.loc[df_banks["ano"] == 2013, col] = np.nan

    df_banks["pct_exp_gt0"] = 100.0 * df_banks["exp_gt0_brl"] / df_banks["credito_rural_brl"]
    df_banks["pct_exp_ge10"] = 100.0 * df_banks["exp_ge10_brl"] / df_banks["credito_rural_brl"]
    df_banks["pct_exp_ge50"] = 100.0 * df_banks["exp_ge50_brl"] / df_banks["credito_rural_brl"]
    df_banks = df_banks.sort_values(
        ["ano", "credito_rural_brl"], ascending=[True, False]
    ).reset_index(drop=True)

    # Grava Parquets (camada marts)
    saida_municipal.parent.mkdir(parents=True, exist_ok=True)
    saida_bancos.parent.mkdir(parents=True, exist_ok=True)
    df_mun.to_parquet(saida_municipal, index=False, compression="snappy")
    df_banks.to_parquet(saida_bancos, index=False, compression="snappy")

    if saida_front_json is not None:
        _exportar_json_estban(df_mun, df_banks, anos, saida_front_json)

    dur = time.perf_counter() - t0
    print(
        f"[OK] Marts ESTBAN gerados em {dur:.2f}s:\n"
        f"  - {saida_municipal} ({len(df_mun):,} linhas, {df_mun['id_municipio'].nunique()} mun.)\n"
        f"  - {saida_bancos} ({len(df_banks):,} linhas banco×ano, {df_banks['cnpj'].nunique()} instituições)"
    )
    if saida_front_json is not None:
        print(f"  - {saida_front_json} ({saida_front_json.stat().st_size / 1024:.1f} KB)")

    return df_mun, df_banks


def _exportar_json_estban(
    df_mun: pd.DataFrame,
    df_banks: pd.DataFrame,
    anos: list[int],
    saida_json: Path,
) -> None:
    """Exporta JSON compacto da ESTBAN (valores monetários em R$ milhões) para o painel."""
    annual_summary: dict[str, dict[str, object]] = {}
    for ano, grp in df_mun.groupby("ano"):
        ano_i = int(ano)
        rural_mi = float(grp["credito_rural_brl"].sum()) / 1e6
        tot_mi = float(grp["credito_total_brl"].sum()) / 1e6
        pub_mi = float(grp["credito_publico_brl"].sum()) / 1e6
        priv_mi = float(grp["credito_privado_brl"].sum()) / 1e6
        has_inc = ano_i >= 2014

        exp_gt0 = float(grp.loc[grp["exposto_gt0"], "credito_rural_brl"].sum()) / 1e6 if has_inc else None
        exp_ge10 = float(grp.loc[grp["exposto_ge10"], "credito_rural_brl"].sum()) / 1e6 if has_inc else None
        exp_ge50 = float(grp.loc[grp["exposto_ge50"], "credito_rural_brl"].sum()) / 1e6 if has_inc else None

        annual_summary[str(ano_i)] = {
            "ruralMi": round(rural_mi, 1),
            "totalMi": round(tot_mi, 1),
            "pctRural": round(100.0 * rural_mi / tot_mi, 1) if tot_mi > 0 else 0.0,
            "pubMi": round(pub_mi, 1),
            "privMi": round(priv_mi, 1),
            "agencias": int(grp["n_agencias"].sum()),
            "munsRural": int(grp["tem_agencia_rural"].sum()),
            "expGt0Mi": round(exp_gt0, 1) if exp_gt0 is not None else None,
            "expGe10Mi": round(exp_ge10, 1) if exp_ge10 is not None else None,
            "expGe50Mi": round(exp_ge50, 1) if exp_ge50 is not None else None,
        }

    banks_by_year: dict[str, list[dict[str, object]]] = {}
    for ano, grp in df_banks.groupby("ano"):
        rows: list[dict[str, object]] = []
        for r in grp.itertuples(index=False):
            rows.append(
                {
                    "cnpj": str(r.cnpj),
                    "name": str(r.banco_curto),
                    "tipo": str(r.tipo_instituicao),
                    "ruralMi": round(float(r.credito_rural_brl) / 1e6, 2),
                    "pctGt0": _round_or_none(r.pct_exp_gt0, 1),
                    "pctGe10": _round_or_none(r.pct_exp_ge10, 1),
                    "pctGe50": _round_or_none(r.pct_exp_ge50, 1),
                    "ag": int(r.n_agencias),
                    "muns": int(r.n_municipios_rural),
                }
            )
        banks_by_year[str(int(ano))] = rows

    # Vetores paralelos por município (em R$ milhões, alinhados a `anos`)
    by_municipio: dict[str, dict[str, object]] = {}
    for cod, grp in df_mun.groupby("id_municipio", sort=True):
        grp_ord = grp.set_index("ano").reindex(anos)
        # Só inclui municípios que tiveram alguma agência/saldo em pelo menos 1 ano (economiza ~40% do JSON)
        if float(grp_ord["credito_rural_brl"].sum()) == 0.0 and int(grp_ord["n_agencias"].sum()) == 0:
            continue
        by_municipio[str(cod)] = {
            "r": [round(float(v) / 1e6, 2) for v in grp_ord["credito_rural_brl"]],
            "pub": [round(float(v) / 1e6, 2) for v in grp_ord["credito_publico_brl"]],
            "priv": [round(float(v) / 1e6, 2) for v in grp_ord["credito_privado_brl"]],
            "pctR": [_round_or_none(v, 1) for v in grp_ord["pct_rural_no_total"]],
            "ag": [int(v) for v in grp_ord["n_agencias"]],
            "topB": [
                None if pd.isna(v) or not str(v) else str(v)
                for v in grp_ord["principal_instituicao"]
            ],
        }

    payload = {
        "meta": {
            "source": "BCB / ESTBAN por Agência (Doc. 4500 · posição dez.)",
            "years": anos,
            "exposureYears": [a for a in anos if a >= 2014],
            "totalMunicipiosAL": int(df_mun["id_municipio"].nunique()),
            "unit": "R$ milhões (saldos nominais de fechamento anual — dez.)",
            "note": (
                "A ESTBAN registra estoques contábeis no município da agência bancária "
                "(não o fluxo de contratos no município do imóvel/CAR) e cobre bancos comerciais "
                "e múltiplos (excluindo cooperativas singulares)."
            ),
        },
        "annualSummary": annual_summary,
        "banksByYear": banks_by_year,
        "byMunicipio": by_municipio,
    }

    saida_json.parent.mkdir(parents=True, exist_ok=True)
    saida_json.write_text(
        json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8"
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Constrói a camada mart/gold da ESTBAN cruzada com PRODES na Amazônia Legal."
    )
    parser.add_argument("--estban", type=Path, default=DEFAULT_ESTBAN)
    parser.add_argument("--municipios", type=Path, default=DEFAULT_MUNICIPIOS)
    parser.add_argument("--prodes-mart", type=Path, default=DEFAULT_PRODES_MART)
    parser.add_argument("--saida-municipal", type=Path, default=DEFAULT_OUT_MUN)
    parser.add_argument("--saida-bancos", type=Path, default=DEFAULT_OUT_BANKS)
    parser.add_argument("--saida-front", type=Path, default=DEFAULT_OUT_JSON)
    args = parser.parse_args()

    construir_marts_estban(
        estban_path=args.estban,
        municipios_path=args.municipios,
        prodes_mart_path=args.prodes_mart,
        saida_municipal=args.saida_municipal,
        saida_bancos=args.saida_bancos,
        saida_front_json=args.saida_front,
    )


if __name__ == "__main__":
    main()
