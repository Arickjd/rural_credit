"""Consolida os CSVs mensais brutos da ESTBAN por agência em um único arquivo Parquet.

Harmoniza os dois leiautes presentes na série 2013–2023:
- 2013/01 a 2022/06: contém verbetes 160, 163, 164, 165, 166 e 167+168
- 2022/07 a 2023/12: contém verbetes 160, 163 e 167 (164–166 removidos após
  consolidação do crédito rural em 163 a partir de 2017/08)

Saída padrão: ``data/interim/estban_agencia_2013_2023.parquet``

Uso:
    python -m src.transform.estban
    python -m src.transform.estban --entrada data/raw/estban_agencia --saida data/interim/estban_agencia.parquet
"""

from __future__ import annotations

import argparse
import time
from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_INPUT_DIR = PROJECT_ROOT / "data" / "raw" / "estban_agencia"
DEFAULT_OUTPUT_FILE = PROJECT_ROOT / "data" / "interim" / "estban_agencia_2013_2023.parquet"

# Mapeamento por prefixo -> nome padronizado (resiste a mudanças de sufixo entre anos)
ID_COLS_MAP: dict[str, str] = {
    "DATA_BASE": "ano_mes",
    "UF": "uf",
    "CODMUN": "codmun_bcb",
    "CODMUN_IBGE": "id_municipio",
    "MUNICIPIO": "municipio",
    "CNPJ": "cnpj",
    "NOME_INSTITUICAO": "nome_instituicao",
    "AGENCIA": "agencia",
}

VERBETE_PREFIX_MAP: dict[str, str] = {
    "VERBETE_160_": "verbete_160_credito_total",
    "VERBETE_163_": "verbete_163_rural_agric_cust_invest",
    "VERBETE_164_": "verbete_164_rural_pec_cust_invest",
    "VERBETE_165_": "verbete_165_rural_agric_comerc",
    "VERBETE_166_": "verbete_166_rural_pec_comerc",
    "VERBETE_167_": "verbete_167_agroindustrial",
}

VERBETE_COLS_ORDEM: list[str] = list(VERBETE_PREFIX_MAP.values())
RURAL_SOMAR_COLS: list[str] = [
    "verbete_163_rural_agric_cust_invest",
    "verbete_164_rural_pec_cust_invest",
    "verbete_165_rural_agric_comerc",
    "verbete_166_rural_pec_comerc",
]

COLUNAS_FINAIS: list[str] = [
    "data_base",
    "ano",
    "mes",
    "ano_mes",
    "uf",
    "id_municipio",
    "codmun_bcb",
    "municipio",
    "cnpj",
    "nome_instituicao",
    "agencia",
    *VERBETE_COLS_ORDEM,
    "credito_rural_total",
]


def _encontrar_linha_cabecalho(csv_path: Path, max_linhas: int = 10) -> tuple[int, list[str]]:
    """Detecta automaticamente o número de linhas de metadados antes do cabeçalho."""
    with csv_path.open("r", encoding="latin1", errors="replace") as f:
        for idx in range(max_linhas):
            linha = f.readline()
            if not linha:
                break
            if "DATA_BASE" in linha.upper():
                colunas = [c.strip() for c in linha.strip().split(";")]
                return idx, colunas
    raise ValueError(f"Cabeçalho com 'DATA_BASE' não encontrado em {csv_path}")


def _mapear_colunas(colunas_originais: list[str]) -> dict[str, str]:
    """Seleciona e mapeia colunas de identificação e verbetes relevantes."""
    renomear: dict[str, str] = {}
    for col in colunas_originais:
        limpa = col.strip().lstrip("#").upper()
        if limpa in ID_COLS_MAP:
            renomear[col] = ID_COLS_MAP[limpa]
            continue
        for prefixo, destino in VERBETE_PREFIX_MAP.items():
            if limpa.startswith(prefixo):
                renomear[col] = destino
                break
    return renomear


def ler_csv_estban(csv_path: Path) -> pd.DataFrame:
    """Lê um CSV bruto mensal da ESTBAN por agência e padroniza esquema e tipos."""
    skiprows, colunas_originais = _encontrar_linha_cabecalho(csv_path)
    mapa = _mapear_colunas(colunas_originais)
    colunas_usar = list(mapa.keys())

    df = pd.read_csv(
        csv_path,
        sep=";",
        encoding="latin1",
        skiprows=skiprows,
        usecols=colunas_usar,
        dtype=str,
        low_memory=False,
    )
    df = df.rename(columns=mapa)

    # Limpeza das colunas textuais / chaves
    df["ano_mes"] = df["ano_mes"].str.strip()
    df = df[df["ano_mes"].str.fullmatch(r"\d{6}", na=False)].copy()

    df["data_base"] = pd.to_datetime(df["ano_mes"], format="%Y%m")
    df["ano"] = df["data_base"].dt.year.astype("int16")
    df["mes"] = df["data_base"].dt.month.astype("int8")

    df["uf"] = df["uf"].str.strip().str.upper()
    df["id_municipio"] = (
        df["id_municipio"].str.strip().replace("", pd.NA).str.zfill(7)
    )
    df["codmun_bcb"] = df["codmun_bcb"].str.strip().replace("", pd.NA)
    df["municipio"] = df["municipio"].str.strip()
    df["cnpj"] = df["cnpj"].str.strip().replace("", pd.NA).str.zfill(8)
    df["nome_instituicao"] = df["nome_instituicao"].str.strip()
    df["agencia"] = df["agencia"].str.strip().str.lstrip("'")

    # Garante presença de todos os verbetes (NaN quando a coluna não existe no leiaute do mês)
    for col in VERBETE_COLS_ORDEM:
        if col in df.columns:
            serie = df[col].str.strip().str.replace(",", ".", regex=False)
            df[col] = pd.to_numeric(serie, errors="coerce").astype("float64")
        else:
            df[col] = float("nan")

    # Série contínua de crédito rural (163 + 164 + 165 + 166) de 2013 a 2023
    df["credito_rural_total"] = df[RURAL_SOMAR_COLS].fillna(0.0).sum(axis=1).astype("float64")

    return df[COLUNAS_FINAIS]


def consolidar_estban(
    pasta_entrada: Path = DEFAULT_INPUT_DIR,
    arquivo_saida: Path = DEFAULT_OUTPUT_FILE,
) -> pd.DataFrame:
    """Lê todos os CSVs da pasta de entrada e salva um único Parquet consolidado."""
    arquivos = sorted(
        p for p in pasta_entrada.iterdir() if p.is_file() and p.suffix.lower() == ".csv"
    )
    if not arquivos:
        raise FileNotFoundError(f"Nenhum arquivo .csv encontrado em {pasta_entrada}")

    print(f"Consolidando {len(arquivos)} arquivos CSV de {pasta_entrada}...")
    t0 = time.perf_counter()

    frames: list[pd.DataFrame] = []
    for idx, csv_path in enumerate(arquivos, start=1):
        df_mes = ler_csv_estban(csv_path)
        frames.append(df_mes)
        if idx % 24 == 0 or idx == len(arquivos):
            print(f"  [{idx:3d}/{len(arquivos)}] {csv_path.name} ({len(df_mes):,} linhas)")

    df_total = pd.concat(frames, ignore_index=True)
    df_total = df_total.sort_values(
        ["data_base", "id_municipio", "cnpj", "agencia"],
        kind="mergesort",
    ).reset_index(drop=True)

    # Tipos categóricos/string compactos para reduzir tamanho do Parquet
    for col_cat in ("uf", "ano_mes"):
        df_total[col_cat] = df_total[col_cat].astype("category")

    arquivo_saida.parent.mkdir(parents=True, exist_ok=True)
    df_total.to_parquet(arquivo_saida, index=False, compression="snappy")

    duracao = time.perf_counter() - t0
    tamanho_mb = arquivo_saida.stat().st_size / (1024 * 1024)
    print(
        f"\nConcluído em {duracao:.1f}s!\n"
        f"  Linhas totais: {len(df_total):,}\n"
        f"  Período:       {df_total['data_base'].min():%Y-%m} a {df_total['data_base'].max():%Y-%m}\n"
        f"  Municípios:    {df_total['id_municipio'].nunique():,}\n"
        f"  Instituições:  {df_total['cnpj'].nunique():,}\n"
        f"  Arquivo salvo: {arquivo_saida} ({tamanho_mb:.1f} MB)"
    )
    return df_total


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Consolida os CSVs mensais da ESTBAN por agência em um único Parquet."
    )
    parser.add_argument(
        "--entrada",
        type=Path,
        default=DEFAULT_INPUT_DIR,
        help="Pasta com os CSVs brutos da ESTBAN por agência.",
    )
    parser.add_argument(
        "--saida",
        type=Path,
        default=DEFAULT_OUTPUT_FILE,
        help="Caminho do arquivo Parquet consolidado de saída.",
    )
    args = parser.parse_args()
    consolidar_estban(pasta_entrada=args.entrada, arquivo_saida=args.saida)


if __name__ == "__main__":
    main()
