"""Constrói a camada analítica integrada MDCR × ESTBAN × PRODES (Amazônia Legal, 2014–2023).

Materializa em artefatos auditáveis e otimizados todas as análises consolidadas em
``notebooks/credito_rural_estban_mdcr.ipynb``:

1. Alinhamento temporal ao **Ano PRODES** (ago/t-1 a jul/t -> ciclos 2014–2023)
2. Matriz de sensibilidade (7 critérios: >0, >=1, >=10, >=25, >=50 km², >=0,25% área,
   janela móvel 3 anos >=10 km²) comparando **MDCR (empreendimento)** vs. **ESTBAN (agência)**
   vs. referência **CPI (36% CAR)**
3. **Curva de Pareto / concentração espacial** (crédito MDCR exposto >=10 km² vs.
   desmatamento PRODES entre os 772 municípios) + Top 15 municípios
4. Exposição por **Finalidade**, **Atividade (Agrícola vs. Pecuária)** e **Top Produtos**
   (Custeio e Investimento)
5. Exposição por **Porte do Produtor** (Pronaf, Pronamp, Linhas Verdes ABC/Renovagro,
   Empresarial) e distribuição por **faixa de valor de contrato** (9 UFs)
6. Análise institucional combinada: **ESTBAN** (bancos públicos vs. privados) +
   **MDCR segmento_if_uf** (incluindo avanço das **cooperativas de crédito**, 2013–2023)
7. Reconciliação auditada de **Fontes de Recursos** (Controladas vs. Não Controladas / LCA)
   e recorte por **Bioma Predominante** (Amazônia vs. Cerrado na Amazônia Legal)

Saídas padrão:
- ``data/marts/mdcr_amazonia_legal_municipal.parquet`` (772 mun. × 10 anos PRODES)
- ``front/public/data/mdcr_analytics_amazonia_legal.json`` (payload para o Estúdio Analítico,
  Agente IA, API REST v1 e Servidor MCP)

Uso:
    python -m src.transform.mdcr_marts
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = PROJECT_ROOT / "data" / "raw"
INTERIM_DIR = PROJECT_ROOT / "data" / "interim"
MARTS_DIR = PROJECT_ROOT / "data" / "marts"
DEFAULT_OUT_PARQUET = MARTS_DIR / "mdcr_amazonia_legal_municipal.parquet"
DEFAULT_OUT_JSON = PROJECT_ROOT / "front" / "public" / "data" / "mdcr_analytics_amazonia_legal.json"
DEFAULT_OUT_MUNICIPAL_JSON = (
    PROJECT_ROOT / "front" / "public" / "data" / "mdcr_municipal_amazonia_legal.json"
)

CNPJS_PUBLICOS = {
    "00000000",  # Banco do Brasil
    "04902979",  # BASA
    "00360305",  # Caixa
    "07237373",  # BNB
    "04913711",  # Banpará
    "92702067",  # Banrisul
}

BANK_SHORT_NAMES: dict[str, str] = {
    "00000000": "Banco do Brasil",
    "04902979": "BASA",
    "00360305": "Caixa Econômica",
    "07237373": "BNB",
    "04913711": "Banpará",
    "92702067": "Banrisul",
    "60746948": "Bradesco",
    "90400888": "Santander",
    "01023570": "Rabobank",
    "60701190": "Itaú Unibanco",
    "33479023": "BTG Pactual",
    "33042953": "Citibank",
    "00000208": "BRB",
}


def atribuir_ano_prodes(df: pd.DataFrame) -> pd.Series:
    """Converte competência mensal (ano, mes) para o ciclo PRODES (ago/t-1 a jul/t)."""
    return pd.Series(
        np.where(df["mes"] >= 8, df["ano"] + 1, df["ano"]).astype("int16"),
        index=df.index,
    )


def classificar_porte_programa(cd_prog: pd.Series) -> pd.Series:
    return pd.Series(
        np.select(
            [
                cd_prog == "0001",
                cd_prog == "0050",
                cd_prog.isin(["0156", "0222", "0180"]),
                cd_prog == "0999",
            ],
            [
                "Pronaf (Familiar / Pequeno)",
                "Pronamp (Médio Produtor)",
                "Linhas Verdes (ABC / Renovagro)",
                "Sem Programa (Empresarial / Grande)",
            ],
            default="Outros Programas Empresariais (Moderfrota, PCA etc.)",
        ),
        index=cd_prog.index,
    )


def classificar_regime_fonte(nome: pd.Series) -> pd.Series:
    return pd.Series(
        np.select(
            [
                nome.str.contains("LCA", na=False) & nome.str.contains("NÃO CONTROLADA", na=False),
                nome.str.contains("NÃO CONTROLADA", na=False),
                nome.str.contains("TAXA FAVORECIDA", na=False),
                nome == "OUTRAS / NÃO MAPEADA",
            ],
            [
                "Não Controlada — LCA (Livre)",
                "Não Controlada — Outras Livres",
                "LCA — Taxa Favorecida (2016–2019)",
                "Outras / Não mapeada",
            ],
            default="Controlada / Equalizada (MCR / FCFs)",
        ),
        index=nome.index,
    )


def _r(val: Any, digits: int = 2) -> float | None:
    if val is None or pd.isna(val):
        return None
    return round(float(val), digits)


def _sample_pareto_curve(
    cred_cum_pct: np.ndarray,
    desm_cum_pct: np.ndarray,
    n_total: int,
) -> list[dict[str, float | int]]:
    """Seleciona ~55 pontos representativos da curva de Pareto preservando marcos-chave."""
    key_ks = sorted(
        {
            1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100,
            125, 150, 175, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750,
            n_total,
        }
    )
    points: list[dict[str, float | int]] = [
        {"k": 0, "pctMuns": 0.0, "credExpPct": 0.0, "desmPct": 0.0}
    ]
    for k in key_ks:
        if 1 <= k <= n_total:
            points.append(
                {
                    "k": int(k),
                    "pctMuns": round(100.0 * k / n_total, 2),
                    "credExpPct": round(float(cred_cum_pct[k - 1]), 2),
                    "desmPct": round(float(desm_cum_pct[k - 1]), 2),
                }
            )
    return points


def construir_marts_mdcr(
    saida_parquet: Path = DEFAULT_OUT_PARQUET,
    saida_json: Path = DEFAULT_OUT_JSON,
    saida_municipal_json: Path = DEFAULT_OUT_MUNICIPAL_JSON,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    t0 = time.perf_counter()

    # 1. Carregamento das bases
    mun = pd.read_parquet(RAW_DIR / "municipios.parquet")
    mun["id_municipio"] = mun["id_municipio"].astype(str).str.zfill(7)
    amz_ids = set(mun.loc[mun["amazonia_legal"] == 1, "id_municipio"])

    prodes = pd.read_parquet(MARTS_DIR / "prodes_amazonia_legal_municipal.parquet")
    prodes["id_municipio"] = prodes["id_municipio"].astype(str).str.zfill(7)

    estban = pd.read_parquet(INTERIM_DIR / "estban_agencia_2013_2023.parquet")
    mdcr_mun = pd.read_parquet(INTERIM_DIR / "mdcr_contratos_municipio_2013_2023.parquet")
    mdcr_seg = pd.read_parquet(INTERIM_DIR / "mdcr_segmento_if_uf_2013_2023.parquet")
    mdcr_fonte = pd.read_parquet(INTERIM_DIR / "mdcr_fonte_recursos_if_2013_2023.parquet")
    mdcr_faixa = pd.read_parquet(INTERIM_DIR / "mdcr_faixa_uf_2013_2023.parquet")
    mdcr_cust_prod = pd.read_parquet(INTERIM_DIR / "mdcr_custeio_municipio_produto_2013_2023.parquet")
    mdcr_inv_prod = pd.read_parquet(INTERIM_DIR / "mdcr_investimento_municipio_produto_2013_2023.parquet")

    estban["id_municipio"] = estban["id_municipio"].astype(str).str.zfill(7)
    estban["cnpj"] = estban["cnpj"].astype(str).str.zfill(8)
    estban_amz_dez = estban[(estban["id_municipio"].isin(amz_ids)) & (estban["mes"] == 12)].copy()

    # 2. Preparar PRODES com taxas relativas e janela móvel de 3 anos
    prodes_painel = prodes.sort_values(["id_municipio", "ano"]).copy()
    prodes_painel["veg_natural_prev_km2"] = prodes_painel.groupby("id_municipio")[
        "vegetacao_natural_km2"
    ].shift(1)
    prodes_painel["pct_area_desm_ano"] = np.where(
        prodes_painel["area_total_km2"] > 0,
        prodes_painel["incremento_km2"] / prodes_painel["area_total_km2"] * 100.0,
        np.nan,
    )
    prodes_painel["pct_veg_desm_ano"] = np.where(
        prodes_painel["veg_natural_prev_km2"] > 0,
        prodes_painel["incremento_km2"] / prodes_painel["veg_natural_prev_km2"] * 100.0,
        np.nan,
    )
    prodes_painel["incremento_3a_km2"] = prodes_painel.groupby("id_municipio")[
        "incremento_km2"
    ].transform(lambda s: s.rolling(3, min_periods=3).sum())

    # 3. Agregar MDCR municipal no ciclo PRODES (2014–2023)
    mdcr_al = mdcr_mun[mdcr_mun["amazonia_legal"] == 1].copy()
    mdcr_al["id_municipio"] = mdcr_al["id_municipio"].astype(str).str.zfill(7)
    pct_al_nas_9ufs = float(mdcr_al["vl_total"].sum() / mdcr_mun["vl_total"].sum() * 100.0)
    mdcr_al["ano_prodes"] = atribuir_ano_prodes(mdcr_al)
    mdcr_al_14_23 = mdcr_al[mdcr_al["ano_prodes"].between(2014, 2023)].copy()

    mdcr_mun_prodes = (
        mdcr_al_14_23.groupby(["id_municipio", "ano_prodes"], as_index=False)
        .agg(
            mdcr_vl_total=("vl_total", "sum"),
            mdcr_qtd_total=("qtd_total", "sum"),
            mdcr_vl_custeio=("vl_custeio", "sum"),
            mdcr_qtd_custeio=("qtd_custeio", "sum"),
            mdcr_vl_investimento=("vl_investimento", "sum"),
            mdcr_qtd_investimento=("qtd_investimento", "sum"),
            mdcr_vl_comercializacao=("vl_comercializacao", "sum"),
            mdcr_qtd_comercializacao=("qtd_comercializacao", "sum"),
            mdcr_vl_industrializacao=("vl_industrializacao", "sum"),
            mdcr_qtd_industrializacao=("qtd_industrializacao", "sum"),
        )
        .rename(columns={"ano_prodes": "ano"})
    )

    mdcr_ativ = mdcr_al_14_23.pivot_table(
        index=["id_municipio", "ano_prodes"],
        columns="atividade",
        values=["vl_total", "qtd_total"],
        aggfunc="sum",
        fill_value=0.0,
        observed=True,
    )
    mdcr_ativ.columns = [
        f"mdcr_{m.split('_')[0]}_{'agricola' if a == 'Agrícola' else 'pecuaria'}"
        for m, a in mdcr_ativ.columns
    ]
    mdcr_ativ = mdcr_ativ.reset_index().rename(columns={"ano_prodes": "ano"})

    estban_mun_ano = estban_amz_dez.groupby(["id_municipio", "ano"], as_index=False).agg(
        estban_rural_brl=("credito_rural_total", "sum"),
        estban_total_brl=("verbete_160_credito_total", "sum"),
        estban_n_agencias=("agencia", "nunique"),
        estban_n_bancos=("cnpj", "nunique"),
    )

    # 4. Painel integrado (772 mun. × 10 anos PRODES)
    painel = (
        prodes_painel[prodes_painel["ano"].between(2014, 2023)]
        .merge(mdcr_mun_prodes, on=["id_municipio", "ano"], how="left")
        .merge(mdcr_ativ, on=["id_municipio", "ano"], how="left")
        .merge(estban_mun_ano, on=["id_municipio", "ano"], how="left")
    )
    cols_zero = [c for c in painel.columns if c.startswith(("mdcr_", "estban_"))]
    painel[cols_zero] = painel[cols_zero].fillna(0)

    painel["exp_gt0"] = painel["incremento_km2"] > 0
    painel["exp_ge1"] = painel["incremento_km2"] >= 1
    painel["exp_ge10"] = painel["incremento_km2"] >= 10
    painel["exp_ge25"] = painel["incremento_km2"] >= 25
    painel["exp_ge50"] = painel["incremento_km2"] >= 50
    painel["exp_pct025"] = painel["pct_area_desm_ano"] >= 0.25
    painel["exp_3a_ge10"] = painel["incremento_3a_km2"] >= 10

    # Grava mart Parquet
    saida_parquet.parent.mkdir(parents=True, exist_ok=True)
    painel.to_parquet(saida_parquet, index=False, compression="snappy")

    # 5. Tabela de Sensibilidade (7 critérios: MDCR vs. ESTBAN)
    criterios = [
        ("gt0", "Incremento > 0 km²/ano", "> 0 km²", "exp_gt0", 2014),
        ("ge1", "Incremento ≥ 1 km²/ano (100 ha)", "≥ 1 km²", "exp_ge1", 2014),
        ("ge10", "Incremento ≥ 10 km²/ano (Principal)", "≥ 10 km²", "exp_ge10", 2014),
        ("ge25", "Incremento ≥ 25 km²/ano", "≥ 25 km²", "exp_ge25", 2014),
        ("ge50", "Incremento ≥ 50 km²/ano", "≥ 50 km²", "exp_ge50", 2014),
        ("pct025", "Taxa ≥ 0,25% área mun./ano (Relativo)", "≥ 0,25% área", "exp_pct025", 2014),
        ("3a_ge10", "Janela 3 anos ≥ 10 km² (2016–2023)", "3a ≥ 10 km²", "exp_3a_ge10", 2016),
    ]
    sensibilidade_rows: list[dict[str, Any]] = []
    for cid, rotulo, curto, col_flag, ano_ini in criterios:
        sub = painel[painel["ano"] >= ano_ini]
        m = sub[col_flag].fillna(False)
        sensibilidade_rows.append(
            {
                "id": cid,
                "criterio": rotulo,
                "labelCurto": curto,
                "anoInicio": ano_ini,
                "munAnoExpostosPct": _r(m.mean() * 100, 1),
                "desmatamentoCapturadoPct": _r(
                    sub.loc[m, "incremento_km2"].sum() / sub["incremento_km2"].sum() * 100, 1
                ),
                "mdcrValorExpostoPct": _r(
                    sub.loc[m, "mdcr_vl_total"].sum() / sub["mdcr_vl_total"].sum() * 100, 1
                ),
                "mdcrContratosExpostosPct": _r(
                    sub.loc[m, "mdcr_qtd_total"].sum() / sub["mdcr_qtd_total"].sum() * 100, 1
                ),
                "estbanSaldoExpostoPct": _r(
                    sub.loc[m, "estban_rural_brl"].sum() / sub["estban_rural_brl"].sum() * 100, 1
                ),
            }
        )

    # 6. Evolução Anual (2014–2023)
    evolucao_anual: list[dict[str, Any]] = []
    for ano, g in painel.groupby("ano"):
        mdcr_tot = float(g["mdcr_vl_total"].sum())
        est_tot = float(g["estban_rural_brl"].sum())
        evolucao_anual.append(
            {
                "ano": int(ano),
                "desmKm2": _r(g["incremento_km2"].sum(), 1),
                "mdcrTotalBi": _r(mdcr_tot / 1e9, 2),
                "mdcrExpGe10Bi": _r(g.loc[g["exp_ge10"], "mdcr_vl_total"].sum() / 1e9, 2),
                "mdcrExpPct025Bi": _r(g.loc[g["exp_pct025"], "mdcr_vl_total"].sum() / 1e9, 2),
                "mdcrExpGt0Pct": _r(g.loc[g["exp_gt0"], "mdcr_vl_total"].sum() / mdcr_tot * 100, 1),
                "mdcrExpGe10Pct": _r(g.loc[g["exp_ge10"], "mdcr_vl_total"].sum() / mdcr_tot * 100, 1),
                "mdcrExpGe50Pct": _r(g.loc[g["exp_ge50"], "mdcr_vl_total"].sum() / mdcr_tot * 100, 1),
                "mdcrExpPct025Pct": _r(
                    g.loc[g["exp_pct025"], "mdcr_vl_total"].sum() / mdcr_tot * 100, 1
                ),
                "estbanExpGe10Pct": _r(
                    g.loc[g["exp_ge10"], "estban_rural_brl"].sum() / est_tot * 100, 1
                )
                if est_tot > 0
                else None,
            }
        )

    # 7. Curva de Pareto & Top 15 Municípios (2014–2023)
    mun_acum = (
        painel.groupby(["id_municipio", "nome", "sigla_uf", "bioma_predominante"], as_index=False, observed=True)
        .apply(
            lambda g: pd.Series(
                {
                    "inc_14_23_km2": g["incremento_km2"].sum(),
                    "mdcr_total_bi": g["mdcr_vl_total"].sum() / 1e9,
                    "mdcr_exp_ge10_bi": g.loc[g["exp_ge10"], "mdcr_vl_total"].sum() / 1e9,
                    "anos_ge10": int(g["exp_ge10"].sum()),
                }
            ),
            include_groups=False,
        )
    )
    n_muns = len(mun_acum)
    pareto_desm = mun_acum.sort_values("inc_14_23_km2", ascending=False).reset_index(drop=True)
    pareto_desm["acum_desm_pct"] = (
        pareto_desm["inc_14_23_km2"].cumsum() / pareto_desm["inc_14_23_km2"].sum() * 100.0
    )

    pareto_cred = mun_acum.sort_values("mdcr_exp_ge10_bi", ascending=False).reset_index(drop=True)
    pareto_cred["acum_cred_exp_pct"] = (
        pareto_cred["mdcr_exp_ge10_bi"].cumsum() / pareto_cred["mdcr_exp_ge10_bi"].sum() * 100.0
    )

    marcos_pareto = []
    for k in (10, 25, 50, 100, 200):
        marcos_pareto.append(
            {
                "k": k,
                "pctMuns": round(100.0 * k / n_muns, 1),
                "credExpPct": round(float(pareto_cred.loc[k - 1, "acum_cred_exp_pct"]), 1),
                "desmPct": round(float(pareto_desm.loc[k - 1, "acum_desm_pct"]), 1),
            }
        )

    top15_cred = [
        {
            "rank": i + 1,
            "id": str(r.id_municipio),
            "nome": str(r.nome),
            "uf": str(r.sigla_uf),
            "bioma": str(r.bioma_predominante),
            "mdcrExpGe10Bi": _r(r.mdcr_exp_ge10_bi, 2),
            "mdcrTotalBi": _r(r.mdcr_total_bi, 2),
            "incKm2": _r(r.inc_14_23_km2, 1),
            "anosGe10": int(r.anos_ge10),
            "acumPct": _r(r.acum_cred_exp_pct, 1),
        }
        for i, r in enumerate(pareto_cred.head(15).itertuples(index=False))
    ]
    top15_desm = [
        {
            "rank": i + 1,
            "id": str(r.id_municipio),
            "nome": str(r.nome),
            "uf": str(r.sigla_uf),
            "bioma": str(r.bioma_predominante),
            "incKm2": _r(r.inc_14_23_km2, 1),
            "mdcrExpGe10Bi": _r(r.mdcr_exp_ge10_bi, 2),
            "mdcrTotalBi": _r(r.mdcr_total_bi, 2),
            "anosGe10": int(r.anos_ge10),
            "acumPct": _r(r.acum_desm_pct, 1),
        }
        for i, r in enumerate(pareto_desm.head(15).itertuples(index=False))
    ]

    # 8. Finalidade, Atividade e Produtos
    flags_mun_ano = painel[
        ["id_municipio", "ano", "exp_gt0", "exp_ge10", "exp_ge50", "exp_pct025"]
    ].rename(columns={"ano": "ano_prodes"})
    mdcr_flags = mdcr_al_14_23.merge(flags_mun_ano, on=["id_municipio", "ano_prodes"], how="inner")

    tot_vl_al = float(painel["mdcr_vl_total"].sum())
    finalidades_out: list[dict[str, Any]] = []
    for nome_f, c_vl, c_qtd in (
        ("Custeio", "mdcr_vl_custeio", "mdcr_qtd_custeio"),
        ("Investimento", "mdcr_vl_investimento", "mdcr_qtd_investimento"),
        ("Comercialização", "mdcr_vl_comercializacao", "mdcr_qtd_comercializacao"),
        ("Industrialização", "mdcr_vl_industrializacao", "mdcr_qtd_industrializacao"),
    ):
        vl = float(painel[c_vl].sum())
        qtd = int(painel[c_qtd].sum())
        finalidades_out.append(
            {
                "finalidade": nome_f,
                "volumeBi": _r(vl / 1e9, 2),
                "partPct": _r(vl / tot_vl_al * 100, 1),
                "contratos": qtd,
                "ticketMedioMil": _r(vl / qtd / 1e3, 1) if qtd > 0 else None,
                "expGt0Pct": _r(painel.loc[painel["exp_gt0"], c_vl].sum() / vl * 100, 1),
                "expGe10Pct": _r(painel.loc[painel["exp_ge10"], c_vl].sum() / vl * 100, 1),
                "expGe50Pct": _r(painel.loc[painel["exp_ge50"], c_vl].sum() / vl * 100, 1),
                "expPct025Pct": _r(painel.loc[painel["exp_pct025"], c_vl].sum() / vl * 100, 1),
            }
        )

    atividades_out: list[dict[str, Any]] = []
    tot_flags = float(mdcr_flags["vl_total"].sum())
    for ativ, g in mdcr_flags.groupby("atividade", observed=True):
        vl = float(g["vl_total"].sum())
        qtd = int(g["qtd_total"].sum())
        vl_cust = float(g["vl_custeio"].sum())
        vl_inv = float(g["vl_investimento"].sum())
        atividades_out.append(
            {
                "atividade": str(ativ),
                "volumeBi": _r(vl / 1e9, 2),
                "partPct": _r(vl / tot_flags * 100, 1),
                "contratos": qtd,
                "ticketMedioMil": _r(vl / qtd / 1e3, 1) if qtd > 0 else None,
                "expGe10Pct": _r(g.loc[g["exp_ge10"], "vl_total"].sum() / vl * 100, 1),
                "expGe50Pct": _r(g.loc[g["exp_ge50"], "vl_total"].sum() / vl * 100, 1),
                "expPct025Pct": _r(g.loc[g["exp_pct025"], "vl_total"].sum() / vl * 100, 1),
                "expGe10CusteioPct": _r(g.loc[g["exp_ge10"], "vl_custeio"].sum() / vl_cust * 100, 1)
                if vl_cust > 0
                else None,
                "expGe10InvestPct": _r(
                    g.loc[g["exp_ge10"], "vl_investimento"].sum() / vl_inv * 100, 1
                )
                if vl_inv > 0
                else None,
            }
        )

    def _top_produtos(df_prod: pd.DataFrame, col_vl: str, top_n: int) -> list[dict[str, Any]]:
        sub = df_prod[df_prod["amazonia_legal"] == 1].copy()
        sub["id_municipio"] = sub["id_municipio"].astype(str).str.zfill(7)
        sub["ano_prodes"] = atribuir_ano_prodes(sub)
        sub = sub[sub["ano_prodes"].between(2014, 2023)].merge(
            flags_mun_ano, on=["id_municipio", "ano_prodes"], how="inner"
        )
        tot = float(sub[col_vl].sum())
        grp = (
            sub.groupby(["nome_produto", "atividade"], observed=True)
            .apply(
                lambda g: pd.Series(
                    {
                        "volume_bi": g[col_vl].sum() / 1e9,
                        "part_pct": g[col_vl].sum() / tot * 100,
                        "exp_ge10_pct": g.loc[g["exp_ge10"], col_vl].sum() / g[col_vl].sum() * 100,
                        "exp_ge50_pct": g.loc[g["exp_ge50"], col_vl].sum() / g[col_vl].sum() * 100,
                        "exp_pct025_pct": g.loc[g["exp_pct025"], col_vl].sum() / g[col_vl].sum() * 100,
                    }
                ),
                include_groups=False,
            )
            .reset_index()
            .sort_values("volume_bi", ascending=False)
            .head(top_n)
        )
        return [
            {
                "produto": str(r.nome_produto),
                "atividade": str(r.atividade),
                "volumeBi": _r(r.volume_bi, 2),
                "partPct": _r(r.part_pct, 1),
                "expGe10Pct": _r(r.exp_ge10_pct, 1),
                "expGe50Pct": _r(r.exp_ge50_pct, 1),
                "expPct025Pct": _r(r.exp_pct025_pct, 1),
            }
            for r in grp.itertuples(index=False)
        ]

    top_custeio = _top_produtos(mdcr_cust_prod, "vl_custeio", top_n=8)
    top_invest = _top_produtos(mdcr_inv_prod, "vl_investimento", top_n=10)

    # 9. Porte do Produtor (cd_programa) + Faixa de Valor (9 UFs)
    mdcr_flags["grupo_porte"] = classificar_porte_programa(mdcr_flags["cd_programa"])
    tot_qtd_flags = float(mdcr_flags["qtd_total"].sum())
    porte_rows = (
        mdcr_flags.groupby("grupo_porte")
        .apply(
            lambda g: pd.Series(
                {
                    "volume_bi": g["vl_total"].sum() / 1e9,
                    "part_vol_pct": g["vl_total"].sum() / tot_flags * 100,
                    "contratos": int(g["qtd_total"].sum()),
                    "part_qtd_pct": g["qtd_total"].sum() / tot_qtd_flags * 100,
                    "ticket_mil": g["vl_total"].sum() / g["qtd_total"].sum() / 1e3,
                    "exp_gt0_pct": g.loc[g["exp_gt0"], "vl_total"].sum() / g["vl_total"].sum() * 100,
                    "exp_ge10_pct": g.loc[g["exp_ge10"], "vl_total"].sum() / g["vl_total"].sum() * 100,
                    "exp_ge50_pct": g.loc[g["exp_ge50"], "vl_total"].sum() / g["vl_total"].sum() * 100,
                    "exp_pct025_pct": g.loc[g["exp_pct025"], "vl_total"].sum() / g["vl_total"].sum() * 100,
                }
            ),
            include_groups=False,
        )
        .reset_index()
        .sort_values("volume_bi", ascending=False)
    )
    grupos_porte_out = [
        {
            "grupo": str(r.grupo_porte),
            "volumeBi": _r(r.volume_bi, 2),
            "partVolumePct": _r(r.part_vol_pct, 1),
            "contratos": int(r.contratos),
            "partContratosPct": _r(r.part_qtd_pct, 1),
            "ticketMedioMil": _r(r.ticket_mil, 1),
            "expGt0Pct": _r(r.exp_gt0_pct, 1),
            "expGe10Pct": _r(r.exp_ge10_pct, 1),
            "expGe50Pct": _r(r.exp_ge50_pct, 1),
            "expPct025Pct": _r(r.exp_pct025_pct, 1),
        }
        for r in porte_rows.itertuples(index=False)
    ]

    fx = mdcr_faixa.copy()
    fx["macro_faixa"] = pd.cut(
        fx["faixa_idx"],
        bins=[0, 4, 8, 10, 12, 13],
        labels=[
            "Até R$ 50 mil",
            "R$ 50 mil a 500 mil",
            "R$ 500 mil a 2 mi",
            "R$ 2 mi a 5 mi",
            "Acima de R$ 5 mi",
        ],
    )
    tot_fx_vl = float(fx["vl_total"].sum())
    tot_fx_qtd = float(fx["qtd_total"].sum())
    faixas_out = []
    for label, g in fx.groupby("macro_faixa", observed=True):
        vl = float(g["vl_total"].sum())
        qtd = int(g["qtd_total"].sum())
        faixas_out.append(
            {
                "faixa": str(label),
                "volumeBi": _r(vl / 1e9, 2),
                "partVolumePct": _r(vl / tot_fx_vl * 100, 1),
                "contratos": qtd,
                "partContratosPct": _r(qtd / tot_fx_qtd * 100, 1),
                "ticketMedioMil": _r(vl / qtd / 1e3, 1) if qtd > 0 else None,
            }
        )

    # 10. Instituições Financeiras: ESTBAN municipal + MDCR segmento_if_uf (Cooperativas!)
    estban_14_23 = estban_amz_dez[estban_amz_dez["ano"].between(2014, 2023)].merge(
        painel[["id_municipio", "ano", "exp_gt0", "exp_ge10", "exp_ge50", "exp_pct025"]],
        on=["id_municipio", "ano"],
        how="inner",
    )
    estban_14_23["tipo_banco"] = np.where(
        estban_14_23["cnpj"].isin(CNPJS_PUBLICOS), "Banco Público", "Banco Privado"
    )
    tot_est14_23 = float(estban_14_23["credito_rural_total"].sum())

    estban_tipo_out = []
    for tipo, g in estban_14_23.groupby("tipo_banco"):
        s = float(g["credito_rural_total"].sum())
        estban_tipo_out.append(
            {
                "tipo": str(tipo),
                "saldoMedioAnualBi": _r(s / 10.0 / 1e9, 2),
                "saldo2023Bi": _r(g.loc[g["ano"] == 2023, "credito_rural_total"].sum() / 1e9, 2),
                "partSaldoPct": _r(s / tot_est14_23 * 100, 1),
                "expGt0Pct": _r(g.loc[g["exp_gt0"], "credito_rural_total"].sum() / s * 100, 1),
                "expGe10Pct": _r(g.loc[g["exp_ge10"], "credito_rural_total"].sum() / s * 100, 1),
                "expGe50Pct": _r(g.loc[g["exp_ge50"], "credito_rural_total"].sum() / s * 100, 1),
                "expPct025Pct": _r(g.loc[g["exp_pct025"], "credito_rural_total"].sum() / s * 100, 1),
            }
        )

    nome_canonico = (
        estban_14_23.groupby(["cnpj", "nome_instituicao"])["credito_rural_total"]
        .sum()
        .reset_index()
        .sort_values("credito_rural_total", ascending=False)
        .drop_duplicates("cnpj")
        .set_index("cnpj")["nome_instituicao"]
        .to_dict()
    )
    estban_14_23["banco_nome"] = estban_14_23["cnpj"].map(
        lambda c: BANK_SHORT_NAMES.get(c, nome_canonico.get(c, c))
    )
    estban_bancos_df = (
        estban_14_23[estban_14_23["credito_rural_total"] > 0]
        .groupby(["cnpj", "banco_nome", "tipo_banco"])
        .apply(
            lambda g: pd.Series(
                {
                    "saldo_2023_bi": g.loc[g["ano"] == 2023, "credito_rural_total"].sum() / 1e9,
                    "saldo_medio_bi": g["credito_rural_total"].sum() / 10.0 / 1e9,
                    "part_acum_pct": g["credito_rural_total"].sum() / tot_est14_23 * 100,
                    "mun_ativos_2023": int(g.loc[g["ano"] == 2023, "id_municipio"].nunique()),
                    "exp_ge10_pct": g.loc[g["exp_ge10"], "credito_rural_total"].sum()
                    / g["credito_rural_total"].sum()
                    * 100,
                    "exp_ge50_pct": g.loc[g["exp_ge50"], "credito_rural_total"].sum()
                    / g["credito_rural_total"].sum()
                    * 100,
                }
            ),
            include_groups=False,
        )
        .reset_index()
        .sort_values("part_acum_pct", ascending=False)
    )
    estban_bancos_out = [
        {
            "cnpj": str(r.cnpj),
            "banco": str(r.banco_nome),
            "tipo": str(r.tipo_banco),
            "saldo2023Bi": _r(r.saldo_2023_bi, 2),
            "saldoMedioBi": _r(r.saldo_medio_bi, 2),
            "partAcumPct": _r(r.part_acum_pct, 1),
            "munAtivos2023": int(r.mun_ativos_2023),
            "expGe10Pct": _r(r.exp_ge10_pct, 1),
            "expGe50Pct": _r(r.exp_ge50_pct, 1),
        }
        for r in estban_bancos_df.head(8).itertuples(index=False)
    ]

    seg = mdcr_seg.copy()
    seg["grupo_if"] = np.select(
        [seg["cd_segmento"].isin(["109", "111"]), seg["cd_categoria"].isin(["1", "2"])],
        ["Cooperativas e Bancos Coop.", "Bancos Públicos"],
        default="Bancos Privados e Financeiras",
    )
    tot_seg = float(seg["vl_total"].sum())
    tot_seg_13 = float(seg.loc[seg["ano"] == 2013, "vl_total"].sum())
    tot_seg_23 = float(seg.loc[seg["ano"] == 2023, "vl_total"].sum())

    mdcr_grupos_if = []
    for grupo in (
        "Bancos Públicos",
        "Bancos Privados e Financeiras",
        "Cooperativas e Bancos Coop.",
    ):
        g = seg[seg["grupo_if"] == grupo]
        mdcr_grupos_if.append(
            {
                "grupo": grupo,
                "nInstituicoes": int(g["cnpj"].nunique()),
                "volume1323Bi": _r(g["vl_total"].sum() / 1e9, 2),
                "part1323Pct": _r(g["vl_total"].sum() / tot_seg * 100, 1),
                "part2013Pct": _r(g.loc[g["ano"] == 2013, "vl_total"].sum() / tot_seg_13 * 100, 1),
                "part2023Pct": _r(g.loc[g["ano"] == 2023, "vl_total"].sum() / tot_seg_23 * 100, 1),
                "vol2023Bi": _r(g.loc[g["ano"] == 2023, "vl_total"].sum() / 1e9, 2),
            }
        )

    seg_anual = seg.pivot_table(
        index="ano", columns="grupo_if", values="vl_total", aggfunc="sum", fill_value=0.0
    )
    seg_anual_pct = seg_anual.div(seg_anual.sum(axis=1), axis=0) * 100.0
    mdcr_grupos_anual = [
        {
            "ano": int(ano),
            "publicosPct": _r(row.get("Bancos Públicos", 0.0), 1),
            "privadosPct": _r(row.get("Bancos Privados e Financeiras", 0.0), 1),
            "cooperativasPct": _r(row.get("Cooperativas e Bancos Coop.", 0.0), 1),
        }
        for ano, row in seg_anual_pct.iterrows()
    ]

    # 11. Fontes de Recursos (Controladas vs. Livres/LCA) + Biomas
    seg_g = (
        mdcr_seg.groupby(
            ["ano_mes", "cnpj", "cd_atividade", "cd_programa", "cd_fonte_recurso"], observed=True
        )["vl_total"]
        .sum()
        .round(2)
        .reset_index()
    )
    fr_g = (
        mdcr_fonte.groupby(
            ["ano_mes", "cnpj", "cd_atividade", "cd_programa", "nome_fonte_recurso"], observed=True
        )["vl_total"]
        .sum()
        .round(2)
        .reset_index()
    )
    seg_u = seg_g[seg_g["vl_total"] > 10_000].drop_duplicates(
        subset=["ano_mes", "cnpj", "cd_atividade", "cd_programa", "vl_total"], keep=False
    )
    fr_u = fr_g[fr_g["vl_total"] > 10_000].drop_duplicates(
        subset=["ano_mes", "cnpj", "cd_atividade", "cd_programa", "vl_total"], keep=False
    )
    matches = seg_u.merge(
        fr_u, on=["ano_mes", "cnpj", "cd_atividade", "cd_programa", "vl_total"], how="inner"
    )
    mapa_fonte = (
        matches.groupby(["cd_fonte_recurso", "nome_fonte_recurso"], observed=True)
        .size()
        .reset_index(name="n_matches")
        .sort_values(["cd_fonte_recurso", "n_matches"], ascending=[True, False])
        .drop_duplicates("cd_fonte_recurso")
        .set_index("cd_fonte_recurso")["nome_fonte_recurso"]
        .to_dict()
    )
    mapa_fonte["0502"] = (
        "FUNDO CONSTITUCIONAL DE FINANCIAMENTO DO NORDESTE (FNE) - DIRECIONADA/CONTROLADA"
    )

    mdcr_flags["nome_fonte"] = mdcr_flags["cd_fonte_recurso"].map(mapa_fonte).fillna(
        "OUTRAS / NÃO MAPEADA"
    )
    cobertura_fonte_vl = float(
        mdcr_flags.loc[mdcr_flags["nome_fonte"] != "OUTRAS / NÃO MAPEADA", "vl_total"].sum()
        / tot_flags
        * 100.0
    )
    mdcr_flags["regime_fonte"] = classificar_regime_fonte(mdcr_flags["nome_fonte"])

    tot_14 = float(mdcr_flags.loc[mdcr_flags["ano_prodes"] == 2014, "vl_total"].sum())
    tot_23 = float(mdcr_flags.loc[mdcr_flags["ano_prodes"] == 2023, "vl_total"].sum())

    regimes_df = (
        mdcr_flags.groupby("regime_fonte")
        .apply(
            lambda g: pd.Series(
                {
                    "volume_bi": g["vl_total"].sum() / 1e9,
                    "part_pct": g["vl_total"].sum() / tot_flags * 100,
                    "part_2014_pct": g.loc[g["ano_prodes"] == 2014, "vl_total"].sum() / tot_14 * 100,
                    "part_2023_pct": g.loc[g["ano_prodes"] == 2023, "vl_total"].sum() / tot_23 * 100,
                    "exp_ge10_pct": g.loc[g["exp_ge10"], "vl_total"].sum() / g["vl_total"].sum() * 100,
                    "exp_ge50_pct": g.loc[g["exp_ge50"], "vl_total"].sum() / g["vl_total"].sum() * 100,
                    "exp_pct025_pct": g.loc[g["exp_pct025"], "vl_total"].sum()
                    / g["vl_total"].sum()
                    * 100,
                }
            ),
            include_groups=False,
        )
        .reset_index()
        .sort_values("volume_bi", ascending=False)
    )
    regimes_fonte_out = [
        {
            "regime": str(r.regime_fonte),
            "volumeBi": _r(r.volume_bi, 2),
            "partPct": _r(r.part_pct, 1),
            "part2014Pct": _r(r.part_2014_pct, 1),
            "part2023Pct": _r(r.part_2023_pct, 1),
            "expGe10Pct": _r(r.exp_ge10_pct, 1),
            "expGe50Pct": _r(r.exp_ge50_pct, 1),
            "expPct025Pct": _r(r.exp_pct025_pct, 1),
        }
        for r in regimes_df.itertuples(index=False)
    ]

    fonte_anual = mdcr_flags.pivot_table(
        index="ano_prodes", columns="regime_fonte", values="vl_total", aggfunc="sum", fill_value=0.0
    )
    fonte_anual_pct = fonte_anual.div(fonte_anual.sum(axis=1), axis=0) * 100.0
    fontes_anual_out = [
        {
            "ano": int(ano),
            "controladaPct": _r(row.get("Controlada / Equalizada (MCR / FCFs)", 0.0), 1),
            "lcaLivrePct": _r(row.get("Não Controlada — LCA (Livre)", 0.0), 1),
            "outrasLivresPct": _r(row.get("Não Controlada — Outras Livres", 0.0), 1),
            "lcaFavorecidaPct": _r(row.get("LCA — Taxa Favorecida (2016–2019)", 0.0), 1),
        }
        for ano, row in fonte_anual_pct.iterrows()
    ]

    tot_desm_al = float(painel["incremento_km2"].sum())
    biomas_df = (
        painel.groupby("bioma_predominante", observed=True)
        .apply(
            lambda g: pd.Series(
                {
                    "n_muns": int(g["id_municipio"].nunique()),
                    "desm_km2": g["incremento_km2"].sum(),
                    "part_desm_pct": g["incremento_km2"].sum() / tot_desm_al * 100,
                    "mdcr_bi": g["mdcr_vl_total"].sum() / 1e9,
                    "part_mdcr_pct": g["mdcr_vl_total"].sum() / tot_vl_al * 100,
                    "exp_ge10_pct": g.loc[g["exp_ge10"], "mdcr_vl_total"].sum()
                    / g["mdcr_vl_total"].sum()
                    * 100
                    if g["mdcr_vl_total"].sum() > 0
                    else 0.0,
                    "exp_pct025_pct": g.loc[g["exp_pct025"], "mdcr_vl_total"].sum()
                    / g["mdcr_vl_total"].sum()
                    * 100
                    if g["mdcr_vl_total"].sum() > 0
                    else 0.0,
                }
            ),
            include_groups=False,
        )
        .reset_index()
        .sort_values("mdcr_bi", ascending=False)
    )
    biomas_out = [
        {
            "bioma": str(r.bioma_predominante),
            "nMunicipios": int(r.n_muns),
            "desmKm2": _r(r.desm_km2, 1),
            "partDesmPct": _r(r.part_desm_pct, 1),
            "mdcrBi": _r(r.mdcr_bi, 2),
            "partMdcrPct": _r(r.part_mdcr_pct, 1),
            "expGe10Pct": _r(r.exp_ge10_pct, 1),
            "expPct025Pct": _r(r.exp_pct025_pct, 1),
        }
        for r in biomas_df.itertuples(index=False)
    ]

    payload: dict[str, Any] = {
        "meta": {
            "source": "BCB/MDCR v2 (fluxo no empreendimento) × BCB/ESTBAN (estoque na agência) × INPE/PRODES",
            "prodesCycles": list(range(2014, 2024)),
            "calendarYears": list(range(2013, 2024)),
            "municipiosTotalAL": n_muns,
            "municipiosAtivosMDCR": int(
                (painel.groupby("id_municipio")["mdcr_vl_total"].sum() > 0).sum()
            ),
            "municipiosAtivosESTBAN": int(
                (painel.groupby("id_municipio")["estban_rural_brl"].sum() > 0).sum()
            ),
            "mdcrVolumeProdes1423Bi": _r(tot_vl_al / 1e9, 2),
            "mdcrContratosProdes1423": int(painel["mdcr_qtd_total"].sum()),
            "pctAlNas9Ufs": _r(pct_al_nas_9ufs, 2),
            "coberturaMapeamentoFontesPct": _r(cobertura_fonte_vl, 2),
            "cpiReference": {
                "car2009_2023Pct": 36.0,
                "car2020_2023Pct": 17.0,
                "gleba2020_2023Pct": 7.0,
                "car2020_2022Pct": 15.0,
                "note": "Referência CPI/PUC-Rio (2024): nível de imóvel rural (CAR), não comparável 1:1 com exposição territorial municipal (risco de falácia ecológica).",
            },
            "guardrails": [
                "Valores monetários em reais nominais (R$); participações (%) dentro de cada ano são diretamente comparáveis.",
                "ESTBAN mede estoque contábil na agência (nunca somar estoques entre anos); MDCR mede fluxo anual contratado no município do empreendimento.",
                "Exposição territorial municipal não comprova causalidade nem distingue supressão autorizada (ASV) de ilegal.",
            ],
        },
        "sensibilidade": sensibilidade_rows,
        "evolucaoAnual": evolucao_anual,
        "pareto": {
            "totalMunicipios": n_muns,
            "curva": _sample_pareto_curve(
                pareto_cred["acum_cred_exp_pct"].to_numpy(),
                pareto_desm["acum_desm_pct"].to_numpy(),
                n_muns,
            ),
            "marcos": marcos_pareto,
            "top15CreditoExposto": top15_cred,
            "top15Desmatamento": top15_desm,
        },
        "finalidadeAtividade": {
            "finalidades": finalidades_out,
            "atividades": atividades_out,
            "topProdutosCusteio": top_custeio,
            "topProdutosInvestimento": top_invest,
        },
        "porteFaixa": {
            "gruposPorte": grupos_porte_out,
            "faixasValor9Ufs": faixas_out,
        },
        "instituicoes": {
            "estbanTipo": estban_tipo_out,
            "estbanBancos": estban_bancos_out,
            "mdcrGruposIf9Ufs": mdcr_grupos_if,
            "mdcrGruposIfAnual9Ufs": mdcr_grupos_anual,
        },
        "fontesBiomas": {
            "regimesFonte": regimes_fonte_out,
            "fontesAnual": fontes_anual_out,
            "biomas": biomas_out,
        },
    }

    saida_json.parent.mkdir(parents=True, exist_ok=True)
    saida_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 12. Payload cartográfico municipal (772 mun. × 10 ciclos PRODES) para a 3ª camada do mapa
    years_list = list(range(2014, 2024))
    annual_summary: dict[str, dict[str, Any]] = {}
    for y in years_list:
        sub = painel[painel["ano"] == y]
        annual_summary[str(y)] = {
            "totalMi": _r(sub["mdcr_vl_total"].sum() / 1e6, 1),
            "custeioMi": _r(sub["mdcr_vl_custeio"].sum() / 1e6, 1),
            "investMi": _r(sub["mdcr_vl_investimento"].sum() / 1e6, 1),
            "agricolaMi": _r(sub["mdcr_vl_agricola"].sum() / 1e6, 1),
            "pecuariaMi": _r(sub["mdcr_vl_pecuaria"].sum() / 1e6, 1),
            "contratos": int(sub["mdcr_qtd_total"].sum()),
            "munsAtivos": int((sub["mdcr_vl_total"] > 0).sum()),
            "expGt0Mi": _r(sub.loc[sub["exp_gt0"], "mdcr_vl_total"].sum() / 1e6, 1),
            "expGe10Mi": _r(sub.loc[sub["exp_ge10"], "mdcr_vl_total"].sum() / 1e6, 1),
            "expGe50Mi": _r(sub.loc[sub["exp_ge50"], "mdcr_vl_total"].sum() / 1e6, 1),
            "expPct025Mi": _r(sub.loc[sub["exp_pct025"], "mdcr_vl_total"].sum() / 1e6, 1),
        }

    by_mun: dict[str, dict[str, list[Any]]] = {}
    painel_sorted = painel.sort_values(["id_municipio", "ano"])
    for code, grp in painel_sorted.groupby("id_municipio", sort=False):
        grp_idx = grp.set_index("ano")
        t_arr: list[float] = []
        c_arr: list[float] = []
        i_arr: list[float] = []
        ag_arr: list[float] = []
        pc_arr: list[float] = []
        q_arr: list[int] = []
        pct_area_arr: list[float | None] = []
        for y in years_list:
            if y in grp_idx.index:
                r = grp_idx.loc[y]
                t_arr.append(round(float(r["mdcr_vl_total"]) / 1e6, 2))
                c_arr.append(round(float(r["mdcr_vl_custeio"]) / 1e6, 2))
                i_arr.append(round(float(r["mdcr_vl_investimento"]) / 1e6, 2))
                ag_arr.append(round(float(r["mdcr_vl_agricola"]) / 1e6, 2))
                pc_arr.append(round(float(r["mdcr_vl_pecuaria"]) / 1e6, 2))
                q_arr.append(int(round(float(r["mdcr_qtd_total"]))))
                pct_val = r["pct_area_desm_ano"]
                pct_area_arr.append(None if pd.isna(pct_val) else round(float(pct_val), 3))
            else:
                t_arr.append(0.0)
                c_arr.append(0.0)
                i_arr.append(0.0)
                ag_arr.append(0.0)
                pc_arr.append(0.0)
                q_arr.append(0)
                pct_area_arr.append(None)
        by_mun[str(code)] = {
            "t": t_arr,
            "c": c_arr,
            "i": i_arr,
            "ag": ag_arr,
            "pc": pc_arr,
            "q": q_arr,
            "pctArea": pct_area_arr,
        }

    municipal_payload: dict[str, Any] = {
        "meta": {
            "source": "BCB / MDCR v2 (fluxo no município do empreendimento · ciclos PRODES)",
            "years": years_list,
            "totalMunicipiosAL": n_muns,
            "activeMunicipiosMDCR": payload["meta"]["municipiosAtivosMDCR"],
            "unit": "R$ milhões (fluxo nominal contratado · ciclo PRODES ago/t-1 a jul/t)",
            "note": (
                "O MDCR registra o fluxo anual de novas contratações no município do empreendimento "
                "(cobrindo bancos públicos, privados, cooperativas e fontes controladas/livres/LCA)."
            ),
        },
        "annualSummary": annual_summary,
        "byMunicipio": by_mun,
    }
    saida_municipal_json.parent.mkdir(parents=True, exist_ok=True)
    saida_municipal_json.write_text(
        json.dumps(municipal_payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    dur = time.perf_counter() - t0
    kb = saida_json.stat().st_size / 1024.0
    kb_mun = saida_municipal_json.stat().st_size / 1024.0
    print(
        f"[OK] Marts MDCR + Pareto + Camada Cartográfica gerados em {dur:.2f}s:\n"
        f"  - {saida_parquet} ({len(painel):,} linhas × {painel.shape[1]} colunas)\n"
        f"  - {saida_json} ({kb:.1f} KB)\n"
        f"  - {saida_municipal_json} ({kb_mun:.1f} KB)"
    )
    return painel, payload


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Gera mart Parquet e payloads JSON integrados MDCR × ESTBAN × PRODES."
    )
    parser.add_argument("--saida-parquet", type=Path, default=DEFAULT_OUT_PARQUET)
    parser.add_argument("--saida-json", type=Path, default=DEFAULT_OUT_JSON)
    parser.add_argument("--saida-municipal-json", type=Path, default=DEFAULT_OUT_MUNICIPAL_JSON)
    args = parser.parse_args()
    construir_marts_mdcr(args.saida_parquet, args.saida_json, args.saida_municipal_json)


if __name__ == "__main__":
    main()
