"""Consolida as partições brutas da API BCB MDCR v2 em séries temporais na camada interim.

Para cada uma das 7 tabelas extraídas em ``data/raw/mdcr/<tabela>/`` (particionadas
por ano × UF ou ano × BR), este pipeline:

1. Reúne todas as partições válidas (ignorando amostras ``*.sample.parquet``);
2. Padroniza o bloco temporal (``data_base``, ``ano``, ``mes``, ``ano_mes``) no mesmo
   formato de ``data/interim/estban_agencia_2013_2023.parquet``;
3. Padroniza nomes de colunas em ``snake_case`` e tipos compactos (``int16``, ``int8``,
   ``category``, ``float64``, ``int64``);
4. Remove aspas duplas literais externas produzidas pela API Olinda em ``faixa`` e
   ``nome_produto``;
5. Enriquece chaves geográficas onde a API original omite colunas:
   - ``uf`` em ``custeio_municipio_produto`` e ``investimento_municipio_produto``
     via mapeamento 1:1 ``cd_estado -> uf``;
   - ``id_municipio`` (IBGE 7 dígitos) em ``investimento_municipio_produto`` via
     de-para auditado ``codmun_bcb (CADMU) -> id_municipio`` construído a partir de
     ``contratos_municipio`` e ``custeio_municipio_produto``;
   - ``amazonia_legal`` (``1``/``0``) nas 3 tabelas municipais via ``data/raw/municipios.parquet``;
6. Calcula colunas derivadas de totais (``qtd_total``, ``vl_total``, ``area_total``)
   nas 5 tabelas multifinalidade e ordena deterministicamente toda a série temporal.

Saídas padrão em ``data/interim/``:
- ``mdcr_contratos_municipio_2013_2023.parquet``
- ``mdcr_segmento_if_uf_2013_2023.parquet``
- ``mdcr_programa_subprograma_uf_2013_2023.parquet``
- ``mdcr_fonte_recursos_if_2013_2023.parquet``
- ``mdcr_faixa_uf_2013_2023.parquet``
- ``mdcr_custeio_municipio_produto_2013_2023.parquet``
- ``mdcr_investimento_municipio_produto_2013_2023.parquet``

Uso:
    python -m src.transform.mdcr
    python -m src.transform.mdcr --tabelas contratos_municipio investimento_municipio_produto
"""

from __future__ import annotations

import argparse
import time
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_RAW_DIR = PROJECT_ROOT / "data" / "raw" / "mdcr"
DEFAULT_INTERIM_DIR = PROJECT_ROOT / "data" / "interim"
DEFAULT_MUNICIPIOS_PATH = PROJECT_ROOT / "data" / "raw" / "municipios.parquet"

ATIVIDADE_MAP: dict[str, str] = {
    "1": "Agrícola",
    "2": "Pecuária",
}

# Fallback estático auditado da tabela cdEstado (BCB) -> UF (IBGE) para a Amazônia Legal
CD_ESTADO_UF_FALLBACK: dict[str, str] = {
    "1": "AC",
    "3": "AM",
    "4": "AP",
    "11": "MA",
    "14": "MT",
    "15": "PA",
    "22": "RO",
    "23": "RR",
    "28": "TO",
}

MULTIFINALIDADE_QTD_COLS: tuple[str, ...] = (
    "qtd_custeio",
    "qtd_investimento",
    "qtd_comercializacao",
    "qtd_industrializacao",
)
MULTIFINALIDADE_VL_COLS: tuple[str, ...] = (
    "vl_custeio",
    "vl_investimento",
    "vl_comercializacao",
    "vl_industrializacao",
)
MULTIFINALIDADE_AREA_COLS: tuple[str, ...] = (
    "area_custeio",
    "area_investimento",
)
MULTIFINALIDADE_METRICAS_ORDEM: tuple[str, ...] = (
    "qtd_custeio",
    "vl_custeio",
    "qtd_investimento",
    "vl_investimento",
    "qtd_comercializacao",
    "vl_comercializacao",
    "qtd_industrializacao",
    "vl_industrializacao",
    "area_custeio",
    "area_investimento",
    "qtd_total",
    "vl_total",
    "area_total",
)


@dataclass(frozen=True)
class TableSpec:
    """Especificação de consolidação de uma tabela MDCR para a camada interim."""

    name: str
    rename_map: dict[str, str]
    final_columns: tuple[str, ...]
    sort_by: tuple[str, ...]
    category_cols: tuple[str, ...]
    int_cols: tuple[str, ...]
    float_cols: tuple[str, ...]
    strip_outer_quotes_cols: tuple[str, ...] = ()
    has_multifinalidade: bool = True
    is_municipal: bool = False
    needs_uf_enrichment: bool = False
    needs_ibge_enrichment: bool = False


TABLE_SPECS: dict[str, TableSpec] = {
    "contratos_municipio": TableSpec(
        name="contratos_municipio",
        rename_map={
            "cdEstado": "cd_estado",
            "nomeUF": "uf",
            "cdMunicipio": "codmun_bcb",
            "codMunicIbge": "id_municipio",
            "Municipio": "municipio",
            "MesEmissao": "mes_raw",
            "AnoEmissao": "ano_raw",
            "Atividade": "cd_atividade",
            "cdPrograma": "cd_programa",
            "cdSubPrograma": "cd_subprograma",
            "cdFonteRecurso": "cd_fonte_recurso",
            "QtdCusteio": "qtd_custeio",
            "VlCusteio": "vl_custeio",
            "QtdInvestimento": "qtd_investimento",
            "VlInvestimento": "vl_investimento",
            "QtdComercializacao": "qtd_comercializacao",
            "VlComercializacao": "vl_comercializacao",
            "QtdIndustrializacao": "qtd_industrializacao",
            "VlIndustrializacao": "vl_industrializacao",
            "AreaCusteio": "area_custeio",
            "AreaInvestimento": "area_investimento",
        },
        final_columns=(
            "data_base",
            "ano",
            "mes",
            "ano_mes",
            "uf",
            "cd_estado",
            "id_municipio",
            "codmun_bcb",
            "municipio",
            "amazonia_legal",
            "cd_atividade",
            "atividade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
            *MULTIFINALIDADE_METRICAS_ORDEM,
        ),
        sort_by=(
            "data_base",
            "uf",
            "id_municipio",
            "cd_atividade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
        ),
        category_cols=("ano_mes", "uf", "cd_atividade", "atividade"),
        int_cols=MULTIFINALIDADE_QTD_COLS,
        float_cols=(*MULTIFINALIDADE_VL_COLS, *MULTIFINALIDADE_AREA_COLS),
        has_multifinalidade=True,
        is_municipal=True,
    ),
    "segmento_if_uf": TableSpec(
        name="segmento_if_uf",
        rename_map={
            "cdRegiao": "cd_regiao",
            "nomeRegiao": "nome_regiao",
            "cdEstado": "cd_estado",
            "nomeUF": "uf",
            "Cnpj": "cnpj",
            "nomeIF": "nome_instituicao",
            "Segmento": "cd_segmento",
            "nomeSegmento": "nome_segmento",
            "Categoria": "cd_categoria",
            "MesEmissao": "mes_raw",
            "AnoEmissao": "ano_raw",
            "Atividade": "cd_atividade",
            "cdPrograma": "cd_programa",
            "cdSubPrograma": "cd_subprograma",
            "cdFonteRecurso": "cd_fonte_recurso",
            "QtdCusteio": "qtd_custeio",
            "VlCusteio": "vl_custeio",
            "QtdInvestimento": "qtd_investimento",
            "VlInvestimento": "vl_investimento",
            "QtdComercializacao": "qtd_comercializacao",
            "VlComercializacao": "vl_comercializacao",
            "QtdIndustrializacao": "qtd_industrializacao",
            "VlIndustrializacao": "vl_industrializacao",
            "AreaCusteio": "area_custeio",
            "AreaInvestimento": "area_investimento",
        },
        final_columns=(
            "data_base",
            "ano",
            "mes",
            "ano_mes",
            "cd_regiao",
            "nome_regiao",
            "uf",
            "cd_estado",
            "cnpj",
            "nome_instituicao",
            "cd_segmento",
            "nome_segmento",
            "cd_categoria",
            "cd_atividade",
            "atividade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
            *MULTIFINALIDADE_METRICAS_ORDEM,
        ),
        sort_by=(
            "data_base",
            "uf",
            "cnpj",
            "cd_segmento",
            "cd_atividade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
        ),
        category_cols=(
            "ano_mes",
            "cd_regiao",
            "nome_regiao",
            "uf",
            "cd_segmento",
            "nome_segmento",
            "cd_categoria",
            "cd_atividade",
            "atividade",
        ),
        int_cols=MULTIFINALIDADE_QTD_COLS,
        float_cols=(*MULTIFINALIDADE_VL_COLS, *MULTIFINALIDADE_AREA_COLS),
        has_multifinalidade=True,
    ),
    "programa_subprograma_uf": TableSpec(
        name="programa_subprograma_uf",
        rename_map={
            "cdEstado": "cd_estado",
            "nomeUF": "uf",
            "MesEmissao": "mes_raw",
            "AnoEmissao": "ano_raw",
            "Atividade": "cd_atividade",
            "cdPrograma": "cd_programa",
            "nomePrograma": "nome_programa",
            "cdSubPrograma": "cd_subprograma",
            "nomeSubPrograma": "nome_subprograma",
            "cdFonteRecurso": "cd_fonte_recurso",
            "QtdCusteio": "qtd_custeio",
            "VlCusteio": "vl_custeio",
            "QtdInvestimento": "qtd_investimento",
            "VlInvestimento": "vl_investimento",
            "QtdComercializacao": "qtd_comercializacao",
            "VlComercializacao": "vl_comercializacao",
            "QtdIndustrializacao": "qtd_industrializacao",
            "VlIndustrializacao": "vl_industrializacao",
            "AreaCusteio": "area_custeio",
            "AreaInvestimento": "area_investimento",
        },
        final_columns=(
            "data_base",
            "ano",
            "mes",
            "ano_mes",
            "uf",
            "cd_estado",
            "cd_atividade",
            "atividade",
            "cd_programa",
            "nome_programa",
            "cd_subprograma",
            "nome_subprograma",
            "cd_fonte_recurso",
            *MULTIFINALIDADE_METRICAS_ORDEM,
        ),
        sort_by=(
            "data_base",
            "uf",
            "cd_atividade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
        ),
        category_cols=("ano_mes", "uf", "cd_atividade", "atividade"),
        int_cols=MULTIFINALIDADE_QTD_COLS,
        float_cols=(*MULTIFINALIDADE_VL_COLS, *MULTIFINALIDADE_AREA_COLS),
        has_multifinalidade=True,
    ),
    "fonte_recursos_if": TableSpec(
        name="fonte_recursos_if",
        rename_map={
            "MesEmissao": "mes_raw",
            "AnoEmissao": "ano_raw",
            "Atividade": "cd_atividade",
            "nomeFonteRecurso": "nome_fonte_recurso",
            "cdPrograma": "cd_programa",
            "cdSubPrograma": "cd_subprograma",
            "Cnpj": "cnpj",
            "nomeIF": "nome_instituicao",
            "QtdCusteio": "qtd_custeio",
            "VlCusteio": "vl_custeio",
            "QtdInvestimento": "qtd_investimento",
            "VlInvestimento": "vl_investimento",
            "QtdComercializacao": "qtd_comercializacao",
            "VlComercializacao": "vl_comercializacao",
            "QtdIndustrializacao": "qtd_industrializacao",
            "VlIndustrializacao": "vl_industrializacao",
            "AreaCusteio": "area_custeio",
            "AreaInvestimento": "area_investimento",
        },
        final_columns=(
            "data_base",
            "ano",
            "mes",
            "ano_mes",
            "cnpj",
            "nome_instituicao",
            "cd_atividade",
            "atividade",
            "nome_fonte_recurso",
            "cd_programa",
            "cd_subprograma",
            *MULTIFINALIDADE_METRICAS_ORDEM,
        ),
        sort_by=(
            "data_base",
            "cnpj",
            "nome_fonte_recurso",
            "cd_atividade",
            "cd_programa",
            "cd_subprograma",
        ),
        category_cols=("ano_mes", "cd_atividade", "atividade"),
        int_cols=MULTIFINALIDADE_QTD_COLS,
        float_cols=(*MULTIFINALIDADE_VL_COLS, *MULTIFINALIDADE_AREA_COLS),
        has_multifinalidade=True,
    ),
    "faixa_uf": TableSpec(
        name="faixa_uf",
        rename_map={
            "idx": "faixa_idx",
            "faixa": "faixa",
            "cdEstado": "cd_estado",
            "nomeUF": "uf",
            "MesEmissao": "mes_raw",
            "AnoEmissao": "ano_raw",
            "Atividade": "cd_atividade",
            "cdPrograma": "cd_programa",
            "cdSubPrograma": "cd_subprograma",
            "cdFonteRecurso": "cd_fonte_recurso",
            "QtdCusteio": "qtd_custeio",
            "VlCusteio": "vl_custeio",
            "QtdInvestimento": "qtd_investimento",
            "VlInvestimento": "vl_investimento",
            "QtdComercializacao": "qtd_comercializacao",
            "VlComercializacao": "vl_comercializacao",
            "QtdIndustrializacao": "qtd_industrializacao",
            "VlIndustrializacao": "vl_industrializacao",
            "AreaCusteio": "area_custeio",
            "AreaInvestimento": "area_investimento",
        },
        final_columns=(
            "data_base",
            "ano",
            "mes",
            "ano_mes",
            "uf",
            "cd_estado",
            "faixa_idx",
            "faixa",
            "cd_atividade",
            "atividade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
            *MULTIFINALIDADE_METRICAS_ORDEM,
        ),
        sort_by=(
            "data_base",
            "uf",
            "faixa_idx",
            "cd_atividade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
        ),
        category_cols=("ano_mes", "uf", "faixa", "cd_atividade", "atividade"),
        int_cols=MULTIFINALIDADE_QTD_COLS,
        float_cols=(*MULTIFINALIDADE_VL_COLS, *MULTIFINALIDADE_AREA_COLS),
        strip_outer_quotes_cols=("faixa",),
        has_multifinalidade=True,
    ),
    "custeio_municipio_produto": TableSpec(
        name="custeio_municipio_produto",
        rename_map={
            "cdEstado": "cd_estado",
            "codIbge": "id_municipio",
            "codCadMu": "codmun_bcb",
            "Municipio": "municipio",
            "MesEmissao": "mes_raw",
            "AnoEmissao": "ano_raw",
            "Atividade": "cd_atividade",
            "cdProduto": "cd_produto",
            "nomeProduto": "nome_produto",
            "cdModalidade": "cd_modalidade",
            "cdTipoSeguro": "cd_tipo_seguro",
            "cdPrograma": "cd_programa",
            "cdSubPrograma": "cd_subprograma",
            "cdFonteRecurso": "cd_fonte_recurso",
            "VlCusteio": "vl_custeio",
            "AreaCusteio": "area_custeio",
        },
        final_columns=(
            "data_base",
            "ano",
            "mes",
            "ano_mes",
            "uf",
            "cd_estado",
            "id_municipio",
            "codmun_bcb",
            "municipio",
            "amazonia_legal",
            "cd_atividade",
            "atividade",
            "cd_produto",
            "nome_produto",
            "cd_modalidade",
            "cd_tipo_seguro",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
            "vl_custeio",
            "area_custeio",
        ),
        sort_by=(
            "data_base",
            "uf",
            "id_municipio",
            "cd_atividade",
            "cd_produto",
            "cd_modalidade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
            "cd_tipo_seguro",
        ),
        category_cols=("ano_mes", "uf", "cd_atividade", "atividade"),
        int_cols=(),
        float_cols=("vl_custeio", "area_custeio"),
        strip_outer_quotes_cols=("nome_produto",),
        has_multifinalidade=False,
        is_municipal=True,
        needs_uf_enrichment=True,
    ),
    "investimento_municipio_produto": TableSpec(
        name="investimento_municipio_produto",
        rename_map={
            "cdEstado": "cd_estado",
            "cdMunicipio": "codmun_bcb",
            "Municipio": "municipio",
            "MesEmissao": "mes_raw",
            "AnoEmissao": "ano_raw",
            "Atividade": "cd_atividade",
            "cdProduto": "cd_produto",
            "nomeProduto": "nome_produto",
            "cdModalidade": "cd_modalidade",
            "cdTipoSeguro": "cd_tipo_seguro",
            "cdPrograma": "cd_programa",
            "cdSubPrograma": "cd_subprograma",
            "cdFonteRecurso": "cd_fonte_recurso",
            "VlInvest": "vl_investimento",
            "AreaInvest": "area_investimento",
        },
        final_columns=(
            "data_base",
            "ano",
            "mes",
            "ano_mes",
            "uf",
            "cd_estado",
            "id_municipio",
            "codmun_bcb",
            "municipio",
            "amazonia_legal",
            "cd_atividade",
            "atividade",
            "cd_produto",
            "nome_produto",
            "cd_modalidade",
            "cd_tipo_seguro",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
            "vl_investimento",
            "area_investimento",
        ),
        sort_by=(
            "data_base",
            "uf",
            "id_municipio",
            "cd_atividade",
            "cd_produto",
            "cd_modalidade",
            "cd_programa",
            "cd_subprograma",
            "cd_fonte_recurso",
            "cd_tipo_seguro",
        ),
        category_cols=("ano_mes", "uf", "cd_atividade", "atividade"),
        int_cols=(),
        float_cols=("vl_investimento", "area_investimento"),
        strip_outer_quotes_cols=("nome_produto",),
        has_multifinalidade=False,
        is_municipal=True,
        needs_uf_enrichment=True,
        needs_ibge_enrichment=True,
    ),
}


def _listar_particoes_validas(pasta_tabela: Path) -> list[Path]:
    """Retorna partições Parquet válidas ordenadas, ignorando arquivos ``*.sample.parquet``."""
    if not pasta_tabela.exists():
        raise FileNotFoundError(f"Pasta de entrada não encontrada: {pasta_tabela}")
    particoes = sorted(
        p
        for p in pasta_tabela.iterdir()
        if p.is_file()
        and p.suffix.lower() == ".parquet"
        and ".sample." not in p.name
    )
    if not particoes:
        raise FileNotFoundError(f"Nenhuma partição Parquet válida encontrada em {pasta_tabela}")
    return particoes


def _limpar_texto(serie: pd.Series) -> pd.Series:
    """Normaliza coluna textual removendo espaços excedentes e strings vazias."""
    return serie.astype("string").str.strip().replace("", pd.NA)


def _remover_aspas_externas(serie: pd.Series) -> pd.Series:
    """Remove um par de aspas duplas literais apenas quando envolve toda a string."""
    s = _limpar_texto(serie)
    mascara = s.str.startswith('"').fillna(False) & s.str.endswith('"').fillna(False)
    s = s.where(~mascara, s.str.slice(1, -1).str.strip())
    return s.replace("", pd.NA)


def construir_mapas_enriquecimento(
    pasta_raw: Path,
    municipios_path: Path = DEFAULT_MUNICIPIOS_PATH,
) -> tuple[dict[str, str], dict[str, str], set[str]]:
    """Constrói mapas 1:1 auditados de ``cd_estado -> uf``, ``CADMU -> IBGE`` e Amazônia Legal."""
    estado_to_uf: dict[str, str] = dict(CD_ESTADO_UF_FALLBACK)
    cadmu_to_ibge_sets: dict[str, set[str]] = {}

    cm_dir = pasta_raw / "contratos_municipio"
    if cm_dir.exists():
        cm_files = _listar_particoes_validas(cm_dir)
        cm_keys = pd.concat(
            [
                pd.read_parquet(f, columns=["cdEstado", "nomeUF", "cdMunicipio", "codMunicIbge"])
                for f in cm_files
            ],
            ignore_index=True,
        ).drop_duplicates()

        for est, uf in cm_keys[["cdEstado", "nomeUF"]].dropna().drop_duplicates().itertuples(index=False):
            estado_to_uf[str(est).strip()] = str(uf).strip().upper()

        for cad, ibge in cm_keys[["cdMunicipio", "codMunicIbge"]].dropna().drop_duplicates().itertuples(index=False):
            cadmu_to_ibge_sets.setdefault(str(cad).strip(), set()).add(str(ibge).strip().zfill(7))

    cu_dir = pasta_raw / "custeio_municipio_produto"
    if cu_dir.exists():
        cu_files = _listar_particoes_validas(cu_dir)
        cu_keys = pd.concat(
            [pd.read_parquet(f, columns=["codCadMu", "codIbge"]) for f in cu_files],
            ignore_index=True,
        ).drop_duplicates()
        for cad, ibge in cu_keys.dropna().itertuples(index=False):
            cadmu_to_ibge_sets.setdefault(str(cad).strip(), set()).add(str(ibge).strip().zfill(7))

    ambiguos = {k: sorted(v) for k, v in cadmu_to_ibge_sets.items() if len(v) > 1}
    if ambiguos:
        raise ValueError(f"Mapeamento CADMU -> IBGE ambíguo detectado: {list(ambiguos.items())[:5]}")

    cadmu_to_ibge = {k: next(iter(v)) for k, v in cadmu_to_ibge_sets.items()}

    amazonia_legal_ibge: set[str] = set()
    if municipios_path.exists():
        mun = pd.read_parquet(municipios_path, columns=["id_municipio", "amazonia_legal"])
        amazonia_legal_ibge = set(
            mun.loc[mun["amazonia_legal"] == 1, "id_municipio"].astype(str).str.strip().str.zfill(7)
        )

    return estado_to_uf, cadmu_to_ibge, amazonia_legal_ibge


def consolidar_tabela_mdcr(
    spec: TableSpec,
    pasta_raw: Path = DEFAULT_RAW_DIR,
    pasta_saida: Path = DEFAULT_INTERIM_DIR,
    estado_to_uf: dict[str, str] | None = None,
    cadmu_to_ibge: dict[str, str] | None = None,
    amazonia_legal_ibge: set[str] | None = None,
) -> tuple[pd.DataFrame, Path]:
    """Consolida todas as partições de uma tabela MDCR em um único Parquet de série temporal."""
    t0 = time.perf_counter()
    pasta_tabela = pasta_raw / spec.name
    particoes = _listar_particoes_validas(pasta_tabela)

    df = pd.concat([pd.read_parquet(p) for p in particoes], ignore_index=True)

    faltantes = set(spec.rename_map.keys()) - set(df.columns)
    if faltantes:
        raise ValueError(f"[{spec.name}] Colunas esperadas ausentes na raw: {sorted(faltantes)}")

    df = df[list(spec.rename_map.keys())].rename(columns=spec.rename_map)

    # 1. Bloco temporal padronizado (idêntico a estban_agencia_2013_2023.parquet)
    ano_str = df["ano_raw"].astype(str).str.strip()
    mes_str = df["mes_raw"].astype(str).str.strip().str.zfill(2)
    df["ano_mes"] = ano_str + mes_str
    valid_ym = df["ano_mes"].str.fullmatch(r"\d{6}", na=False)
    if not valid_ym.all():
        n_inv = int((~valid_ym).sum())
        raise ValueError(f"[{spec.name}] Encontrados {n_inv} registros com AnoEmissao/MesEmissao inválidos.")

    df["data_base"] = pd.to_datetime(df["ano_mes"], format="%Y%m")
    df["ano"] = df["data_base"].dt.year.astype("int16")
    df["mes"] = df["data_base"].dt.month.astype("int8")
    df = df.drop(columns=["ano_raw", "mes_raw"])

    # 2. Limpeza de colunas textuais e chaves
    num_cols_set = set(spec.int_cols) | set(spec.float_cols) | {"data_base", "ano", "mes", "ano_mes"}
    if "faixa_idx" in df.columns:
        df["faixa_idx"] = pd.to_numeric(df["faixa_idx"].astype(str).str.strip(), errors="raise").astype("int8")
        num_cols_set.add("faixa_idx")

    for col in df.columns:
        if col in num_cols_set:
            continue
        if col in spec.strip_outer_quotes_cols:
            df[col] = _remover_aspas_externas(df[col])
        else:
            df[col] = _limpar_texto(df[col])

    if "uf" in df.columns:
        df["uf"] = df["uf"].str.upper()

    if spec.needs_uf_enrichment:
        if not estado_to_uf:
            estado_to_uf = dict(CD_ESTADO_UF_FALLBACK)
        df["uf"] = df["cd_estado"].map(estado_to_uf).astype("string")
        if df["uf"].isna().any():
            nao_map = sorted(df.loc[df["uf"].isna(), "cd_estado"].dropna().unique())
            raise ValueError(f"[{spec.name}] cd_estado sem mapeamento para UF: {nao_map}")

    if "id_municipio" in df.columns:
        df["id_municipio"] = df["id_municipio"].str.zfill(7)

    if spec.needs_ibge_enrichment:
        if not cadmu_to_ibge:
            raise ValueError(f"[{spec.name}] Mapa CADMU -> IBGE obrigatório para enriquecimento.")
        df["id_municipio"] = df["codmun_bcb"].map(cadmu_to_ibge).astype("string")
        if df["id_municipio"].isna().any():
            nao_map = sorted(df.loc[df["id_municipio"].isna(), "codmun_bcb"].dropna().unique())
            raise ValueError(f"[{spec.name}] codmun_bcb (CADMU) sem correspondência IBGE: {nao_map[:10]}")

    if spec.is_municipal:
        amz_set = amazonia_legal_ibge or set()
        df["amazonia_legal"] = df["id_municipio"].isin(amz_set).astype("int8")

    if "cnpj" in df.columns:
        df["cnpj"] = df["cnpj"].str.zfill(8)

    df["atividade"] = df["cd_atividade"].map(ATIVIDADE_MAP).astype("string")

    # 3. Tipagem numérica e colunas derivadas
    for col in spec.int_cols:
        df[col] = pd.to_numeric(df[col], errors="raise").astype("int64")
    for col in spec.float_cols:
        df[col] = pd.to_numeric(df[col], errors="raise").astype("float64")

    if spec.has_multifinalidade:
        df["qtd_total"] = df[list(MULTIFINALIDADE_QTD_COLS)].sum(axis=1).astype("int64")
        df["vl_total"] = df[list(MULTIFINALIDADE_VL_COLS)].sum(axis=1).astype("float64")
        df["area_total"] = df[list(MULTIFINALIDADE_AREA_COLS)].sum(axis=1).astype("float64")

    # 4. Seleção de colunas na ordem final e ordenação cronológica determinística
    df = df[list(spec.final_columns)]
    df = df.sort_values(list(spec.sort_by), kind="mergesort").reset_index(drop=True)

    # 5. Conversão para categorias compactas e strings padrão (compatível com Arrow/Pandas/DuckDB)
    for col in spec.category_cols:
        df[col] = df[col].astype("category")

    # 6. Escrita atômica em Parquet com compressão Snappy
    ano_min = int(df["ano"].min())
    ano_max = int(df["ano"].max())
    pasta_saida.mkdir(parents=True, exist_ok=True)
    arquivo_saida = pasta_saida / f"mdcr_{spec.name}_{ano_min}_{ano_max}.parquet"
    tmp_path = arquivo_saida.with_suffix(".parquet.tmp")
    df.to_parquet(tmp_path, index=False, compression="snappy")
    tmp_path.replace(arquivo_saida)

    duracao = time.perf_counter() - t0
    tamanho_mb = arquivo_saida.stat().st_size / (1024 * 1024)
    n_meses = int(df["ano_mes"].nunique())
    metrica_vl = "vl_total" if "vl_total" in df.columns else ("vl_custeio" if "vl_custeio" in df.columns else "vl_investimento")
    vl_bi = float(df[metrica_vl].sum()) / 1e9
    print(
        f"[OK] {spec.name:30s} | {len(particoes):2d} part. -> {len(df):>7,} linhas | "
        f"{n_meses:3d} meses ({df['data_base'].min():%Y-%m}..{df['data_base'].max():%Y-%m}) | "
        f"R$ {vl_bi:8.2f} bi | {tamanho_mb:5.2f} MB | {duracao:4.1f}s"
    )
    return df, arquivo_saida


def consolidar_todas_tabelas_mdcr(
    tabelas: list[str] | None = None,
    pasta_raw: Path = DEFAULT_RAW_DIR,
    pasta_saida: Path = DEFAULT_INTERIM_DIR,
    municipios_path: Path = DEFAULT_MUNICIPIOS_PATH,
) -> dict[str, Path]:
    """Consolida as tabelas MDCR selecionadas (padrão: todas as 7) na camada interim."""
    t0 = time.perf_counter()
    nomes = tabelas or list(TABLE_SPECS.keys())
    desconhecidas = [n for n in nomes if n not in TABLE_SPECS]
    if desconhecidas:
        raise ValueError(
            f"Tabelas desconhecidas: {desconhecidas}. Opções válidas: {list(TABLE_SPECS.keys())}"
        )

    print(f"Construindo mapas de enriquecimento (cd_estado -> UF, CADMU -> IBGE, Amazônia Legal)...")
    estado_to_uf, cadmu_to_ibge, amazonia_legal_ibge = construir_mapas_enriquecimento(
        pasta_raw=pasta_raw,
        municipios_path=municipios_path,
    )
    print(
        f"  UFs mapeadas: {len(estado_to_uf)} | CADMU -> IBGE: {len(cadmu_to_ibge)} | "
        f"Municípios Amazônia Legal: {len(amazonia_legal_ibge)}\n"
    )

    saidas: dict[str, Path] = {}
    for nome in nomes:
        spec = TABLE_SPECS[nome]
        _, path_out = consolidar_tabela_mdcr(
            spec=spec,
            pasta_raw=pasta_raw,
            pasta_saida=pasta_saida,
            estado_to_uf=estado_to_uf,
            cadmu_to_ibge=cadmu_to_ibge,
            amazonia_legal_ibge=amazonia_legal_ibge,
        )
        saidas[nome] = path_out

    print(f"\nConcluído ({len(saidas)} tabelas) em {time.perf_counter() - t0:.1f}s -> {pasta_saida}")
    return saidas


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Consolida as 7 tabelas brutas do MDCR em Parquets de série temporal na camada interim."
    )
    parser.add_argument(
        "--entrada",
        type=Path,
        default=DEFAULT_RAW_DIR,
        help="Pasta raiz com as subpastas brutas do MDCR (padrão: data/raw/mdcr).",
    )
    parser.add_argument(
        "--saida",
        type=Path,
        default=DEFAULT_INTERIM_DIR,
        help="Pasta de saída da camada interim (padrão: data/interim).",
    )
    parser.add_argument(
        "--municipios",
        type=Path,
        default=DEFAULT_MUNICIPIOS_PATH,
        help="Parquet do diretório IBGE com flag amazonia_legal.",
    )
    parser.add_argument(
        "--tabelas",
        nargs="+",
        choices=list(TABLE_SPECS.keys()),
        default=None,
        help="Subconjunto de tabelas para consolidar (omitir para processar todas as 7).",
    )
    args = parser.parse_args()
    consolidar_todas_tabelas_mdcr(
        tabelas=args.tabelas,
        pasta_raw=args.entrada,
        pasta_saida=args.saida,
        municipios_path=args.municipios,
    )


if __name__ == "__main__":
    main()
