"""Constrói a camada analítica (marts) de desmatamento PRODES na Amazônia Legal.

Agrega a base bruta ``data/raw/prodes_desmatamento.parquet`` (granularidade
``id_municipio × bioma × ano``) para o nível municipal anual dos municípios
pertencentes à Amazônia Legal (``amazonia_legal == 1`` em
``data/raw/municipios.parquet``), calculando:

- Estoque acumulado de desmatamento (``desmatado_km2``, 2013–2023)
- Fluxo anual de desmatamento (``incremento_km2``, 2014–2023, via primeira
  diferença ``desmatado(t) - desmatado(t-1)``)
- Percentual do território municipal desmatado (``pct_desmatado``)
- Composição por bioma (Amazônia, Cerrado e demais) e bioma predominante

Saídas padrão:
- ``data/marts/prodes_amazonia_legal_municipal.parquet`` (772 mun. × 11 anos)
- ``data/marts/prodes_amazonia_legal_anual.parquet`` (série anual agregada para Fact Sheet)
- ``front/public/data/prodes_amazonia_legal.json`` (payload compacto para o mapa interativo)

Uso:
    python -m src.transform.prodes
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MUNICIPIOS = PROJECT_ROOT / "data" / "raw" / "municipios.parquet"
DEFAULT_PRODES = PROJECT_ROOT / "data" / "raw" / "prodes_desmatamento.parquet"
DEFAULT_MART_MUNICIPAL = (
    PROJECT_ROOT / "data" / "marts" / "prodes_amazonia_legal_municipal.parquet"
)
DEFAULT_MART_ANUAL = (
    PROJECT_ROOT / "data" / "marts" / "prodes_amazonia_legal_anual.parquet"
)
DEFAULT_FRONT_JSON = (
    PROJECT_ROOT / "front" / "public" / "data" / "prodes_amazonia_legal.json"
)


def construir_marts_prodes(
    municipios_path: Path = DEFAULT_MUNICIPIOS,
    prodes_path: Path = DEFAULT_PRODES,
    saida_municipal: Path = DEFAULT_MART_MUNICIPAL,
    saida_anual: Path = DEFAULT_MART_ANUAL,
    saida_front_json: Path | None = DEFAULT_FRONT_JSON,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Gera tabelas analíticas (marts) e payload JSON do PRODES na Amazônia Legal."""
    t0 = time.perf_counter()

    municipios = pd.read_parquet(municipios_path)
    municipios["id_municipio"] = municipios["id_municipio"].astype(str).str.zfill(7)
    amz_dim = (
        municipios.loc[municipios["amazonia_legal"] == 1, ["id_municipio", "nome", "sigla_uf"]]
        .drop_duplicates(subset=["id_municipio"])
        .copy()
    )
    amz_codes = set(amz_dim["id_municipio"])

    prodes = pd.read_parquet(prodes_path)
    prodes["id_municipio"] = prodes["id_municipio"].astype(str).str.zfill(7)
    prodes["ano"] = prodes["ano"].astype("int16")

    prodes_amz = prodes[prodes["id_municipio"].isin(amz_codes)].copy()

    # Bioma predominante por município (maior area_total no ano mais recente)
    ultimo_ano = int(prodes_amz["ano"].max())
    bioma_pred = (
        prodes_amz[prodes_amz["ano"] == ultimo_ano]
        .sort_values(["id_municipio", "area_total"], ascending=[True, False])
        .drop_duplicates(subset=["id_municipio"])[["id_municipio", "bioma"]]
        .rename(columns={"bioma": "bioma_predominante"})
    )

    # Abertura por bioma (Amazônia vs Cerrado vs Outros) em (id_municipio, ano)
    prodes_amz["grupo_bioma"] = np.where(
        prodes_amz["bioma"] == "Amazônia",
        "amazonia",
        np.where(prodes_amz["bioma"] == "Cerrado", "cerrado", "outros"),
    )
    desm_bioma = (
        prodes_amz.pivot_table(
            index=["id_municipio", "ano"],
            columns="grupo_bioma",
            values="desmatado",
            aggfunc="sum",
            fill_value=0.0,
        )
        .reset_index()
        .rename(
            columns={
                "amazonia": "desmatado_amazonia_km2",
                "cerrado": "desmatado_cerrado_km2",
                "outros": "desmatado_outros_km2",
            }
        )
    )
    for col in ("desmatado_amazonia_km2", "desmatado_cerrado_km2", "desmatado_outros_km2"):
        if col not in desm_bioma.columns:
            desm_bioma[col] = 0.0

    # Agregação municipal anual (soma frações de municípios multi-bioma)
    df = (
        prodes_amz.groupby(["id_municipio", "ano"], as_index=False)
        .agg(
            area_total_km2=("area_total", "sum"),
            desmatado_km2=("desmatado", "sum"),
            vegetacao_natural_km2=("vegetacao_natural", "sum"),
            nao_vegetacao_natural_km2=("nao_vegetacao_natural", "sum"),
            hidrografia_km2=("hidrografia", "sum"),
            n_biomas=("bioma", "nunique"),
        )
        .merge(desm_bioma, on=["id_municipio", "ano"], how="left")
        .merge(amz_dim, on="id_municipio", how="left")
        .merge(bioma_pred, on="id_municipio", how="left")
        .sort_values(["id_municipio", "ano"])
        .reset_index(drop=True)
    )

    # Corrige artefato residual negativo pontual da base original na vegetação natural
    df["vegetacao_natural_km2"] = df["vegetacao_natural_km2"].clip(lower=0.0)

    # Fluxo anual (primeira diferença do estoque acumulado dentro de cada município)
    df["incremento_km2"] = df.groupby("id_municipio")["desmatado_km2"].diff()
    df["incremento_amazonia_km2"] = df.groupby("id_municipio")["desmatado_amazonia_km2"].diff()
    df["incremento_cerrado_km2"] = df.groupby("id_municipio")["desmatado_cerrado_km2"].diff()

    # Percentuais territoriais
    area_segura = df["area_total_km2"].replace(0.0, np.nan)
    df["pct_desmatado"] = (100.0 * df["desmatado_km2"] / area_segura).clip(0.0, 100.0)
    df["pct_vegetacao_natural"] = (
        100.0 * df["vegetacao_natural_km2"] / area_segura
    ).clip(0.0, 100.0)

    colunas_finais = [
        "ano",
        "id_municipio",
        "nome",
        "sigla_uf",
        "bioma_predominante",
        "n_biomas",
        "area_total_km2",
        "desmatado_km2",
        "incremento_km2",
        "pct_desmatado",
        "vegetacao_natural_km2",
        "pct_vegetacao_natural",
        "nao_vegetacao_natural_km2",
        "hidrografia_km2",
        "desmatado_amazonia_km2",
        "desmatado_cerrado_km2",
        "desmatado_outros_km2",
        "incremento_amazonia_km2",
        "incremento_cerrado_km2",
    ]
    df = df[colunas_finais].copy()
    df["sigla_uf"] = df["sigla_uf"].astype("category")
    df["bioma_predominante"] = df["bioma_predominante"].astype("category")
    df["n_biomas"] = df["n_biomas"].astype("int8")

    # Série anual agregada para o Fact Sheet e cabeçalhos
    anual = (
        df.groupby("ano", as_index=False)
        .agg(
            municipios_monitorados=("id_municipio", "nunique"),
            area_total_km2=("area_total_km2", "sum"),
            desmatado_km2=("desmatado_km2", "sum"),
            incremento_km2=("incremento_km2", lambda s: np.nan if s.isna().all() else s.sum()),
            incremento_amazonia_km2=(
                "incremento_amazonia_km2",
                lambda s: np.nan if s.isna().all() else s.sum(),
            ),
            incremento_cerrado_km2=(
                "incremento_cerrado_km2",
                lambda s: np.nan if s.isna().all() else s.sum(),
            ),
            vegetacao_natural_km2=("vegetacao_natural_km2", "sum"),
        )
        .sort_values("ano")
        .reset_index(drop=True)
    )
    anual["pct_desmatado"] = 100.0 * anual["desmatado_km2"] / anual["area_total_km2"]
    anual["variacao_incremento_pct"] = anual["incremento_km2"].pct_change() * 100.0

    # Gravação dos Parquets (camada marts)
    saida_municipal.parent.mkdir(parents=True, exist_ok=True)
    saida_anual.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(saida_municipal, index=False, compression="snappy")
    anual.to_parquet(saida_anual, index=False, compression="snappy")

    if saida_front_json is not None:
        _exportar_json_painel(df, anual, saida_front_json)

    dur = time.perf_counter() - t0
    print(
        f"[OK] Marts PRODES gerados em {dur:.2f}s:\n"
        f"  - {saida_municipal} ({len(df):,} linhas, {df['id_municipio'].nunique()} mun.)\n"
        f"  - {saida_anual} ({len(anual)} anos)"
    )
    if saida_front_json is not None:
        kb = saida_front_json.stat().st_size / 1024
        print(f"  - {saida_front_json} ({kb:.1f} KB)")

    return df, anual


def _round_or_none(val: float, digits: int = 2) -> float | None:
    if pd.isna(val):
        return None
    return round(float(val), digits)


def _exportar_json_painel(
    df_mun: pd.DataFrame,
    df_anual: pd.DataFrame,
    saida_json: Path,
) -> None:
    """Exporta JSON compacto otimizado para renderização 60fps no mapa Canvas."""
    anos = sorted(int(a) for a in df_mun["ano"].unique())
    anos_incremento = [a for a in anos if not df_mun.loc[df_mun["ano"] == a, "incremento_km2"].isna().all()]

    totais_anuais: dict[str, dict[str, float | None]] = {}
    for row in df_anual.itertuples(index=False):
        totais_anuais[str(int(row.ano))] = {
            "inc": _round_or_none(row.incremento_km2, 1),
            "acum": _round_or_none(row.desmatado_km2, 1),
            "pct": _round_or_none(row.pct_desmatado, 2),
            "incAmz": _round_or_none(row.incremento_amazonia_km2, 1),
            "incCer": _round_or_none(row.incremento_cerrado_km2, 1),
        }

    # Indexação direta por id_municipio -> vetores paralelos alinhados a `anos`
    by_municipio: dict[str, dict[str, object]] = {}
    for cod, grp in df_mun.groupby("id_municipio", sort=True):
        grp_ord = grp.set_index("ano").reindex(anos)
        area_val = float(grp["area_total_km2"].iloc[-1])
        by_municipio[str(cod)] = {
            "a": round(area_val, 1),
            "inc": [_round_or_none(v, 2) for v in grp_ord["incremento_km2"]],
            "acum": [_round_or_none(v, 1) for v in grp_ord["desmatado_km2"]],
            "pct": [_round_or_none(v, 2) for v in grp_ord["pct_desmatado"]],
        }

    payload = {
        "meta": {
            "source": "PRODES/INPE via Base dos Dados",
            "years": anos,
            "incrementYears": anos_incremento,
            "municipiosCount": len(by_municipio),
            "note": "Incremento anual obtido por primeira diferença do estoque acumulado (desmatado_t - desmatado_{t-1}); inclui todos os biomas nos municípios da Amazônia Legal.",
        },
        "annualTotals": totais_anuais,
        "byMunicipio": by_municipio,
    }

    saida_json.parent.mkdir(parents=True, exist_ok=True)
    saida_json.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Constrói a camada mart/gold de desmatamento PRODES (Amazônia Legal)."
    )
    parser.add_argument("--municipios", type=Path, default=DEFAULT_MUNICIPIOS)
    parser.add_argument("--prodes", type=Path, default=DEFAULT_PRODES)
    parser.add_argument("--saida-municipal", type=Path, default=DEFAULT_MART_MUNICIPAL)
    parser.add_argument("--saida-anual", type=Path, default=DEFAULT_MART_ANUAL)
    parser.add_argument("--saida-front", type=Path, default=DEFAULT_FRONT_JSON)
    args = parser.parse_args()

    construir_marts_prodes(
        municipios_path=args.municipios,
        prodes_path=args.prodes,
        saida_municipal=args.saida_municipal,
        saida_anual=args.saida_anual,
        saida_front_json=args.saida_front,
    )


if __name__ == "__main__":
    main()
