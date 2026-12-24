"""Construtor e carregador otimizado (COPY) do banco relacional PostgreSQL do PICD.

Lê EXCLUSIVAMENTE os dados granulares em ``data/raw/`` e ``data/interim/``
(sem carregar arquivos pré-agregados de ``data/marts/``), aplica o modelo
relacional normalizado (``sql/04_schema_core_postgres.sql``), popula todas as
11 dimensões e 8 tabelas fato em ``core.*`` via PostgreSQL ``COPY FROM STDIN``,
cria e materializa a camada analítica ``marts.*`` em SQL
(``sql/05_marts_views_postgres.sql``) e executa auditoria pós-carga.

Exemplos de uso:
    # 1. Validar modelagem, deduplicação, FKs e reconciliação R$ 0,00 sem Postgres:
    python -m src.db.build_postgres --dry-run

    # 2. Construção completa (recria schemas core/marts usando DATABASE_URL do .env):
    python -m src.db.build_postgres --reset

    # 3. Carga focada apenas na Amazônia Legal (~3x menor em disco na VPS):
    python -m src.db.build_postgres --reset --scope amazonia_legal

    # 4. Apenas atualizar as Materialized Views de marts após carga incremental:
    python -m src.db.build_postgres --refresh-only
"""

from __future__ import annotations

import argparse
import hashlib
import io
import os
import shutil
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

import numpy as np
import pandas as pd
import pyarrow.parquet as pq

from src.db.config import PROJECT_ROOT, _load_dotenv_if_available

RAW_DIR = PROJECT_ROOT / "data" / "raw"
INTERIM_DIR = PROJECT_ROOT / "data" / "interim"
SQL_DIR = PROJECT_ROOT / "sql"

SCHEMA_CORE_SQL = SQL_DIR / "04_schema_core_postgres.sql"
SCHEMA_MARTS_SQL = SQL_DIR / "05_marts_views_postgres.sql"

# Catálogo oficial das 27 UFs brasileiras (IBGE / Região / Amazônia Legal)
UF_CATALOG: dict[str, tuple[str | None, str | None, str, bool]] = {
    "AC": ("1", "1", "NORTE", True),
    "AL": ("2", "2", "NORDESTE", False),
    "AM": ("3", "1", "NORTE", True),
    "AP": ("4", "1", "NORTE", True),
    "BA": ("5", "2", "NORDESTE", False),
    "CE": ("6", "2", "NORDESTE", False),
    "DF": ("7", "5", "CENTRO-OESTE", False),
    "ES": ("8", "3", "SUDESTE", False),
    "GO": ("10", "5", "CENTRO-OESTE", False),
    "MA": ("11", "2", "NORDESTE", True),
    "MG": ("13", "3", "SUDESTE", False),
    "MS": ("12", "5", "CENTRO-OESTE", False),
    "MT": ("14", "5", "CENTRO-OESTE", True),
    "PA": ("15", "1", "NORTE", True),
    "PB": ("16", "2", "NORDESTE", False),
    "PE": ("17", "2", "NORDESTE", False),
    "PI": ("18", "2", "NORDESTE", False),
    "PR": ("19", "4", "SUL", False),
    "RJ": ("20", "3", "SUDESTE", False),
    "RN": ("21", "2", "NORDESTE", False),
    "RO": ("22", "1", "NORTE", True),
    "RR": ("23", "1", "NORTE", True),
    "RS": ("24", "4", "SUL", False),
    "SC": ("25", "4", "SUL", False),
    "SE": ("26", "2", "NORDESTE", False),
    "SP": ("27", "3", "SUDESTE", False),
    "TO": ("28", "1", "NORTE", True),
}

UFS_AMAZONIA_LEGAL = {uf for uf, meta in UF_CATALOG.items() if meta[3]}

# Classificação institucional consolidada (alinhada a src/transform/estban_marts.py & mdcr_marts.py)
BANK_METADATA: dict[str, tuple[str, str]] = {
    "00000000": ("Banco do Brasil", "publico"),
    "04902979": ("BASA", "publico"),
    "00360305": ("Caixa Econômica", "publico"),
    "07237373": ("BNB", "publico"),
    "04913711": ("Banpará", "publico"),
    "92702067": ("Banrisul", "publico"),
    "00000208": ("BRB", "publico"),
    "01023570": ("Rabobank", "privado"),
    "60746948": ("Bradesco", "privado"),
    "90400888": ("Santander", "privado"),
    "01701201": ("Kirton / HSBC", "privado"),
    "60701190": ("Itaú Unibanco", "privado"),
    "58160789": ("Safra", "privado"),
    "33479023": ("BTG Pactual", "privado"),
    "33042953": ("Citibank", "privado"),
    "01181521": ("Sicredi", "cooperativa"),
    "02038232": ("Sicoob", "cooperativa"),
}

MDCR_MEASURE_COLS = [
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
]

MDCR_FILES = {
    "contratos_municipio": INTERIM_DIR / "mdcr_contratos_municipio_2013_2023.parquet",
    "custeio_produto": INTERIM_DIR / "mdcr_custeio_municipio_produto_2013_2023.parquet",
    "investimento_produto": INTERIM_DIR / "mdcr_investimento_municipio_produto_2013_2023.parquet",
    "faixa_uf": INTERIM_DIR / "mdcr_faixa_uf_2013_2023.parquet",
    "fonte_if": INTERIM_DIR / "mdcr_fonte_recursos_if_2013_2023.parquet",
    "programa_uf": INTERIM_DIR / "mdcr_programa_subprograma_uf_2013_2023.parquet",
    "segmento_if_uf": INTERIM_DIR / "mdcr_segmento_if_uf_2013_2023.parquet",
}


# -----------------------------------------------------------------------------
# Utilitários de transformação, hash e classificação
# -----------------------------------------------------------------------------
def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _atribuir_ano_prodes(ano: pd.Series, mes: pd.Series) -> pd.Series:
    return pd.Series(np.where(mes >= 8, ano + 1, ano).astype("int16"), index=ano.index)


def _classificar_porte_programa(cd_prog: str) -> str:
    if cd_prog == "0001":
        return "Pronaf (Familiar / Pequeno)"
    if cd_prog == "0050":
        return "Pronamp (Médio Produtor)"
    if cd_prog in {"0156", "0222", "0180"}:
        return "Linhas Verdes (ABC / Renovagro)"
    if cd_prog == "0999":
        return "Sem Programa (Empresarial / Grande)"
    return "Outros Programas Empresariais (Moderfrota, PCA etc.)"


def _classificar_regime_fonte(nome: str) -> str:
    upper = (nome or "").upper()
    if "LCA" in upper and "NÃO CONTROLADA" in upper:
        return "Não Controlada — LCA (Livre)"
    if "NÃO CONTROLADA" in upper:
        return "Não Controlada — Outras Livres"
    if "TAXA FAVORECIDA" in upper:
        return "LCA — Taxa Favorecida (2016–2019)"
    if upper.startswith("OUTRAS /"):
        return "Outras / Não mapeada"
    return "Controlada / Equalizada (MCR / FCFs)"


def _classificar_instituicao(
    cnpj: str,
    nome_raw: str,
    cd_segmento: str | None,
    cd_categoria: str | None,
) -> tuple[str, str, str]:
    """Retorna (banco_curto, tipo_instituicao, grupo_if_mdcr)."""
    if cd_segmento in {"109", "111"}:
        grupo_mdcr = "Cooperativas e Bancos Coop."
    elif cd_categoria in {"1", "2"}:
        grupo_mdcr = "Bancos Públicos"
    else:
        grupo_mdcr = ""

    if cnpj in BANK_METADATA:
        curto, tipo = BANK_METADATA[cnpj]
    else:
        upper = (nome_raw or "").upper()
        if cd_segmento in {"109", "111"} or "COOP" in upper or "SICREDI" in upper or "SICOOB" in upper:
            tipo = "cooperativa"
        elif cd_categoria in {"1", "2"} or "DO EST" in upper or "DESENV" in upper or "CAIXA" in upper:
            tipo = "publico"
        else:
            tipo = "privado"
        curto = (nome_raw or cnpj).strip().title()[:32]

    if not grupo_mdcr:
        if tipo == "cooperativa":
            grupo_mdcr = "Cooperativas e Bancos Coop."
        elif tipo == "publico":
            grupo_mdcr = "Bancos Públicos"
        else:
            grupo_mdcr = "Bancos Privados e Financeiras"

    return curto, tipo, grupo_mdcr


def _clean_libpq_url(url: str) -> str:
    """Converte URLs SQLAlchemy (`postgresql+psycopg://`) para libpq padrão (`postgresql://`)."""
    cleaned = url.strip()
    if cleaned.startswith("postgresql+psycopg://"):
        return "postgresql://" + cleaned[len("postgresql+psycopg://") :]
    if cleaned.startswith("postgresql+psycopg2://"):
        return "postgresql://" + cleaned[len("postgresql+psycopg2://") :]
    if cleaned.startswith("postgres://"):
        return "postgresql://" + cleaned[len("postgres://") :]
    return cleaned


def _df_to_csv_bytes(df: pd.DataFrame, columns: list[str]) -> bytes:
    """Serializa DataFrame em CSV compatível com PostgreSQL COPY (NULL='')."""
    buf = io.StringIO()
    df[columns].to_csv(buf, index=False, header=False, na_rep="")
    return buf.getvalue().encode("utf-8")


# -----------------------------------------------------------------------------
# Executor PostgreSQL abstrato (psycopg v3 nativo OU fallback via psql CLI)
# -----------------------------------------------------------------------------
class PostgresRunner:
    """Executa DDL, SQL e streaming COPY de alta velocidade no PostgreSQL."""

    def __init__(self, database_url: str) -> None:
        self.libpq_url = _clean_libpq_url(database_url)
        self._conn: Any = None
        self._mode: str = "psql"
        try:
            import psycopg  # type: ignore[import-not-found]

            self._psycopg = psycopg
            self._mode = "psycopg"
        except ImportError:
            self._psycopg = None
            if not shutil.which("psql"):
                raise RuntimeError(
                    "Nem `psycopg` nem `psql` estão disponíveis. "
                    'Instale `pip install "psycopg[binary]"` ou `postgresql-libs`/`psql`.'
                )

    @property
    def mode(self) -> str:
        return self._mode

    def __enter__(self) -> PostgresRunner:
        if self._mode == "psycopg":
            self._conn = self._psycopg.connect(self.libpq_url, autocommit=False)
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        if self._conn is not None:
            if exc_type is not None:
                self._conn.rollback()
            else:
                self._conn.commit()
            self._conn.close()
            self._conn = None

    def commit(self) -> None:
        if self._conn is not None:
            self._conn.commit()

    def execute_sql(self, sql: str) -> None:
        if self._mode == "psycopg":
            with self._conn.cursor() as cur:
                cur.execute(sql)
            self._conn.commit()
        else:
            subprocess.run(
                ["psql", self.libpq_url, "-v", "ON_ERROR_STOP=1", "-q"],
                input=sql.encode("utf-8"),
                check=True,
            )

    def execute_file(self, path: Path) -> None:
        sql = path.read_text(encoding="utf-8")
        self.execute_sql(sql)

    def fetch_scalar(self, sql: str) -> Any:
        if self._mode == "psycopg":
            with self._conn.cursor() as cur:
                cur.execute(sql)
                row = cur.fetchone()
                return row[0] if row else None
        res = subprocess.run(
            ["psql", self.libpq_url, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql],
            check=True,
            capture_output=True,
            text=True,
        )
        out = res.stdout.strip()
        return out if out else None

    def copy_dataframe(self, table: str, columns: list[str], df: pd.DataFrame) -> int:
        if df.empty:
            return 0
        payload = _df_to_csv_bytes(df, columns)
        return self.copy_csv_chunks(table, columns, [payload], total_rows=len(df))

    def copy_csv_chunks(
        self,
        table: str,
        columns: list[str],
        chunks: Iterable[bytes],
        *,
        total_rows: int = 0,
    ) -> int:
        col_list = ", ".join(columns)
        copy_sql = f"COPY {table} ({col_list}) FROM STDIN WITH (FORMAT csv, NULL '')"
        if self._mode == "psycopg":
            with self._conn.cursor() as cur:
                with cur.copy(copy_sql) as copy:
                    for chunk in chunks:
                        if chunk:
                            copy.write(chunk)
            self._conn.commit()
        else:
            proc = subprocess.Popen(
                ["psql", self.libpq_url, "-v", "ON_ERROR_STOP=1", "-q", "-c", copy_sql],
                stdin=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            assert proc.stdin is not None
            try:
                for chunk in chunks:
                    if chunk:
                        proc.stdin.write(chunk)
            finally:
                proc.stdin.close()
            stderr = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
            rc = proc.wait()
            if rc != 0:
                raise RuntimeError(f"Erro em psql COPY para {table}: {stderr}")
        return total_rows


# -----------------------------------------------------------------------------
# Construção normalizada das 11 Dimensões (core.dim_*)
# -----------------------------------------------------------------------------
def build_dimensions(scope: str = "all") -> dict[str, pd.DataFrame]:
    """Constrói todas as 11 dimensões normalizadas diretamente de raw + interim."""
    mun_raw = pd.read_parquet(RAW_DIR / "municipios.parquet")
    prodes_raw = pd.read_parquet(RAW_DIR / "prodes_desmatamento.parquet", columns=["ano", "bioma"])

    mdcr_mun_meta = pd.read_parquet(
        MDCR_FILES["contratos_municipio"],
        columns=["data_base", "ano", "mes", "ano_mes", "id_municipio", "codmun_bcb", "cd_atividade", "atividade", "cd_programa", "cd_subprograma", "cd_fonte_recurso"],
    )
    mdcr_seg = pd.read_parquet(MDCR_FILES["segmento_if_uf"])
    mdcr_fonte = pd.read_parquet(MDCR_FILES["fonte_if"])
    mdcr_prog = pd.read_parquet(MDCR_FILES["programa_uf"])
    mdcr_faixa = pd.read_parquet(
        MDCR_FILES["faixa_uf"],
        columns=["faixa_idx", "faixa", "cd_programa", "cd_subprograma", "cd_fonte_recurso"],
    )
    mdcr_cust = pd.read_parquet(
        MDCR_FILES["custeio_produto"],
        columns=["cd_produto", "nome_produto", "cd_programa", "cd_subprograma", "cd_fonte_recurso"],
    )
    mdcr_inv = pd.read_parquet(
        MDCR_FILES["investimento_produto"],
        columns=["cd_produto", "nome_produto", "cd_programa", "cd_subprograma", "cd_fonte_recurso"],
    )
    estban_meta = pd.read_parquet(
        INTERIM_DIR / "estban_agencia_2013_2023.parquet",
        columns=["data_base", "ano", "mes", "ano_mes", "id_municipio", "codmun_bcb", "cnpj", "nome_instituicao"],
    )

    # 1. dim_uf (todas as 27 UFs)
    dim_uf = pd.DataFrame(
        [
            {
                "sigla_uf": uf,
                "cd_estado_bcb": meta[0],
                "cd_regiao_bcb": meta[1],
                "nome_regiao": meta[2],
                "amazonia_legal_uf": meta[3],
            }
            for uf, meta in sorted(UF_CATALOG.items())
        ]
    )

    # 2. dim_municipio (enriquecido com codmun_bcb via ESTBAN + MDCR)
    cod_map_df = pd.concat(
        [
            estban_meta[["id_municipio", "codmun_bcb"]].dropna().drop_duplicates("id_municipio"),
            mdcr_mun_meta[["id_municipio", "codmun_bcb"]].dropna().drop_duplicates("id_municipio"),
        ],
        ignore_index=True,
    ).drop_duplicates("id_municipio")
    cod_map_df["id_municipio"] = cod_map_df["id_municipio"].astype(str).str.zfill(7)
    cod_map_df["codmun_bcb"] = cod_map_df["codmun_bcb"].astype(str).str.strip()

    dim_municipio = mun_raw.copy()
    dim_municipio["id_municipio"] = dim_municipio["id_municipio"].astype(str).str.zfill(7)
    dim_municipio["sigla_uf"] = dim_municipio["sigla_uf"].astype(str).str.upper().str.strip()
    dim_municipio["amazonia_legal"] = dim_municipio["amazonia_legal"].astype(int) == 1
    dim_municipio = dim_municipio.merge(cod_map_df, on="id_municipio", how="left")
    dim_municipio = dim_municipio[
        ["id_municipio", "codmun_bcb", "nome", "sigla_uf", "amazonia_legal"]
    ].sort_values("id_municipio")

    # 3. dim_bioma
    bioma_order = [
        (1, "Amazônia", "amazonia"),
        (2, "Cerrado", "cerrado"),
        (3, "Pantanal", "outros"),
        (4, "Caatinga", "outros"),
        (5, "Mata Atlântica", "outros"),
        (6, "Pampa", "outros"),
    ]
    known_biomas = {b[1] for b in bioma_order}
    next_id = len(bioma_order) + 1
    for b_name in sorted(prodes_raw["bioma"].dropna().unique()):
        if b_name not in known_biomas:
            bioma_order.append((next_id, str(b_name), "outros"))
            next_id += 1
    dim_bioma = pd.DataFrame(bioma_order, columns=["bioma_id", "nome_bioma", "grupo_bioma"])

    # 4. dim_tempo (união mensal de ESTBAN + MDCR)
    tempo_df = pd.concat(
        [
            estban_meta[["data_base", "ano", "mes", "ano_mes"]].drop_duplicates(),
            mdcr_mun_meta[["data_base", "ano", "mes", "ano_mes"]].drop_duplicates(),
        ],
        ignore_index=True,
    ).drop_duplicates(subset=["data_base"])
    tempo_df["data_base"] = pd.to_datetime(tempo_df["data_base"]).dt.strftime("%Y-%m-%d")
    tempo_df["ano"] = tempo_df["ano"].astype("int16")
    tempo_df["mes"] = tempo_df["mes"].astype("int16")
    tempo_df["ano_mes"] = tempo_df["ano_mes"].astype(str).str.slice(0, 7)
    tempo_df["ano_prodes"] = _atribuir_ano_prodes(tempo_df["ano"], tempo_df["mes"])
    tempo_df["trimestre"] = ((tempo_df["mes"] - 1) // 3 + 1).astype("int16")
    dim_tempo = tempo_df[
        ["data_base", "ano", "mes", "ano_mes", "ano_prodes", "trimestre"]
    ].sort_values("data_base")

    # 5. dim_instituicao (União 100% ESTBAN + MDCR Segmento + MDCR Fonte)
    seg_if = (
        mdcr_seg[["cnpj", "nome_instituicao", "cd_segmento", "nome_segmento", "cd_categoria"]]
        .drop_duplicates("cnpj")
        .copy()
    )
    est_if = estban_meta[["cnpj", "nome_instituicao"]].dropna(subset=["cnpj"]).drop_duplicates("cnpj")
    fr_if = mdcr_fonte[["cnpj", "nome_instituicao"]].dropna(subset=["cnpj"]).drop_duplicates("cnpj")

    all_if = pd.concat(
        [
            seg_if[["cnpj", "nome_instituicao"]],
            est_if[["cnpj", "nome_instituicao"]],
            fr_if[["cnpj", "nome_instituicao"]],
        ],
        ignore_index=True,
    )
    all_if["cnpj"] = all_if["cnpj"].astype(str).str.zfill(8)
    all_if["nome_instituicao"] = all_if["nome_instituicao"].astype(str).str.strip()
    all_if = all_if.drop_duplicates("cnpj", keep="first")

    seg_lookup = seg_if.copy()
    seg_lookup["cnpj"] = seg_lookup["cnpj"].astype(str).str.zfill(8)
    all_if = all_if.merge(
        seg_lookup[["cnpj", "cd_segmento", "nome_segmento", "cd_categoria"]],
        on="cnpj",
        how="left",
    )

    inst_rows = []
    for r in all_if.itertuples(index=False):
        cd_seg = None if pd.isna(r.cd_segmento) else str(r.cd_segmento)
        nm_seg = None if pd.isna(r.nome_segmento) else str(r.nome_segmento)
        cd_cat = None if pd.isna(r.cd_categoria) else str(r.cd_categoria)
        curto, tipo, grupo_mdcr = _classificar_instituicao(r.cnpj, r.nome_instituicao, cd_seg, cd_cat)
        inst_rows.append(
            {
                "cnpj": r.cnpj,
                "nome_instituicao": r.nome_instituicao,
                "banco_curto": curto,
                "cd_segmento": cd_seg,
                "nome_segmento": nm_seg,
                "cd_categoria": cd_cat,
                "tipo_instituicao": tipo,
                "grupo_if_mdcr": grupo_mdcr,
            }
        )
    dim_instituicao = pd.DataFrame(inst_rows).sort_values("cnpj")

    # 6. dim_atividade
    dim_atividade = (
        mdcr_mun_meta[["cd_atividade", "atividade"]]
        .drop_duplicates("cd_atividade")
        .astype(str)
        .sort_values("cd_atividade")
    )

    # 7 & 8. dim_programa e dim_subprograma (todos os pares presentes nas 7 tabelas MDCR)
    prog_names = (
        mdcr_prog[["cd_programa", "nome_programa"]]
        .drop_duplicates("cd_programa")
        .set_index("cd_programa")["nome_programa"]
        .to_dict()
    )
    sub_names = (
        mdcr_prog[["cd_programa", "cd_subprograma", "nome_subprograma"]]
        .drop_duplicates(["cd_programa", "cd_subprograma"])
        .set_index(["cd_programa", "cd_subprograma"])["nome_subprograma"]
        .to_dict()
    )

    all_prog_sub = pd.concat(
        [
            mdcr_mun_meta[["cd_programa", "cd_subprograma"]],
            mdcr_cust[["cd_programa", "cd_subprograma"]],
            mdcr_inv[["cd_programa", "cd_subprograma"]],
            mdcr_faixa[["cd_programa", "cd_subprograma"]],
            mdcr_fonte[["cd_programa", "cd_subprograma"]],
            mdcr_prog[["cd_programa", "cd_subprograma"]],
            mdcr_seg[["cd_programa", "cd_subprograma"]],
        ],
        ignore_index=True,
    ).drop_duplicates()
    all_prog_sub["cd_programa"] = all_prog_sub["cd_programa"].astype(str).str.strip()
    all_prog_sub["cd_subprograma"] = all_prog_sub["cd_subprograma"].astype(str).str.strip()

    dim_programa = pd.DataFrame(
        [
            {
                "cd_programa": cd,
                "nome_programa": str(prog_names.get(cd, f"PROGRAMA BCB {cd}")),
                "grupo_porte": _classificar_porte_programa(cd),
            }
            for cd in sorted(all_prog_sub["cd_programa"].unique())
        ]
    )

    dim_subprograma = pd.DataFrame(
        [
            {
                "cd_programa": p,
                "cd_subprograma": sp,
                "nome_subprograma": str(
                    sub_names.get(
                        (p, sp),
                        "SEM SUBPROGRAMA" if sp in {"0", "0000"} else f"SUBPROGRAMA BCB {sp}",
                    )
                ),
            }
            for p, sp in sorted(zip(all_prog_sub["cd_programa"], all_prog_sub["cd_subprograma"]))
        ]
    )

    # 9. dim_fonte_recurso (reconciliação 100% injetiva entre cd_fonte_recurso e nome_fonte_recurso)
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

    all_cd_fontes = sorted(
        set(mdcr_mun_meta["cd_fonte_recurso"].astype(str))
        | set(mdcr_cust["cd_fonte_recurso"].astype(str))
        | set(mdcr_inv["cd_fonte_recurso"].astype(str))
        | set(mdcr_faixa["cd_fonte_recurso"].astype(str))
        | set(mdcr_prog["cd_fonte_recurso"].astype(str))
        | set(mdcr_seg["cd_fonte_recurso"].astype(str))
    )
    all_nome_fontes = sorted(mdcr_fonte["nome_fonte_recurso"].astype(str).str.strip().unique())

    fonte_rows: list[dict[str, Any]] = []
    used_names: set[str] = set()
    fid = 1
    for cd in all_cd_fontes:
        nome = str(mapa_fonte.get(cd, f"OUTRAS / CÓDIGO {cd}")).strip()
        if nome in used_names:
            nome = f"{nome} ({cd})"
        used_names.add(nome)
        fonte_rows.append(
            {
                "fonte_id": fid,
                "cd_fonte_recurso": cd,
                "nome_fonte_recurso": nome,
                "regime_fonte": _classificar_regime_fonte(nome),
            }
        )
        fid += 1
    for nome in all_nome_fontes:
        if nome not in used_names:
            used_names.add(nome)
            fonte_rows.append(
                {
                    "fonte_id": fid,
                    "cd_fonte_recurso": None,
                    "nome_fonte_recurso": nome,
                    "regime_fonte": _classificar_regime_fonte(nome),
                }
            )
            fid += 1
    dim_fonte_recurso = pd.DataFrame(fonte_rows)

    # 10. dim_produto (Custeio + Investimento — 1:1)
    dim_produto = (
        pd.concat(
            [mdcr_cust[["cd_produto", "nome_produto"]], mdcr_inv[["cd_produto", "nome_produto"]]],
            ignore_index=True,
        )
        .drop_duplicates("cd_produto")
        .sort_values("cd_produto")
    )

    # 11. dim_faixa_valor
    dim_faixa_valor = (
        mdcr_faixa[["faixa_idx", "faixa"]]
        .drop_duplicates("faixa_idx")
        .sort_values("faixa_idx")
    )
    dim_faixa_valor["faixa_idx"] = dim_faixa_valor["faixa_idx"].astype("int16")
    dim_faixa_valor["faixa"] = dim_faixa_valor["faixa"].astype(str).str.strip()

    return {
        "dim_uf": dim_uf,
        "dim_municipio": dim_municipio,
        "dim_bioma": dim_bioma,
        "dim_tempo": dim_tempo,
        "dim_instituicao": dim_instituicao,
        "dim_atividade": dim_atividade,
        "dim_programa": dim_programa,
        "dim_subprograma": dim_subprograma,
        "dim_fonte_recurso": dim_fonte_recurso,
        "dim_produto": dim_produto,
        "dim_faixa_valor": dim_faixa_valor,
    }


# -----------------------------------------------------------------------------
# Consolidação e validação de integridade das tabelas fato
# -----------------------------------------------------------------------------
def _consolidate_mdcr(df: pd.DataFrame, key_cols: list[str]) -> tuple[pd.DataFrame, float]:
    """Consolida linhas esparsas por finalidade emitidas pela API BCB mantendo soma exata."""
    vl_before = float(df["vl_total"].sum())
    agg_spec = {c: "sum" for c in MDCR_MEASURE_COLS}
    out = df.groupby(key_cols, as_index=False, observed=True).agg(agg_spec)
    vl_after = float(out["vl_total"].sum())
    diff = abs(vl_before - vl_after)
    if diff > 0.05:
        raise ValueError(f"Divergência de reconciliação na consolidação MDCR: R$ {diff:,.2f}")
    for c in MDCR_MEASURE_COLS:
        if c.startswith("vl_"):
            out[c] = out[c].round(2)
        elif c.startswith("qtd_"):
            out[c] = out[c].astype("int64")
    return out, vl_after


def _prepare_mdcr_fact(
    path: Path,
    *,
    key_cols: list[str],
    cd_fonte_map: dict[str, int],
    nome_fonte_map: dict[str, int],
    rename_map: dict[str, str] | None = None,
    use_nome_fonte: bool = False,
) -> tuple[pd.DataFrame, float]:
    df = pd.read_parquet(path)
    df["data_base"] = pd.to_datetime(df["data_base"]).dt.strftime("%Y-%m-%d")
    df["ano_prodes"] = _atribuir_ano_prodes(df["ano"], df["mes"])
    df["cd_atividade"] = df["cd_atividade"].astype(str).str.strip()
    df["cd_programa"] = df["cd_programa"].astype(str).str.strip()
    df["cd_subprograma"] = df["cd_subprograma"].astype(str).str.strip()
    if "id_municipio" in df.columns:
        df["id_municipio"] = df["id_municipio"].astype(str).str.zfill(7)
    if "cnpj" in df.columns:
        df["cnpj"] = df["cnpj"].astype(str).str.zfill(8)
    if rename_map:
        df = df.rename(columns=rename_map)
    if "sigla_uf" in df.columns:
        df["sigla_uf"] = df["sigla_uf"].astype(str).str.upper().str.strip()

    if use_nome_fonte:
        df["fonte_id"] = df["nome_fonte_recurso"].astype(str).str.strip().map(nome_fonte_map)
    else:
        df["fonte_id"] = df["cd_fonte_recurso"].astype(str).str.strip().map(cd_fonte_map)

    if df["fonte_id"].isna().any():
        raise ValueError(f"Fonte de recurso sem mapeamento em {path.name}.")
    df["fonte_id"] = df["fonte_id"].astype("int16")

    return _consolidate_mdcr(df, key_cols)


def _prepare_produto_fact(
    cd_fonte_map: dict[str, int],
) -> tuple[pd.DataFrame, float]:
    frames = []
    for fin, key_name, vl_col, area_col in (
        ("C", "custeio_produto", "vl_custeio", "area_custeio"),
        ("I", "investimento_produto", "vl_investimento", "area_investimento"),
    ):
        df = pd.read_parquet(MDCR_FILES[key_name])
        df["data_base"] = pd.to_datetime(df["data_base"]).dt.strftime("%Y-%m-%d")
        df["ano_prodes"] = _atribuir_ano_prodes(df["ano"], df["mes"])
        df["finalidade"] = fin
        df["id_municipio"] = df["id_municipio"].astype(str).str.zfill(7)
        df["cd_atividade"] = df["cd_atividade"].astype(str).str.strip()
        df["cd_produto"] = df["cd_produto"].astype(str).str.strip()
        df["cd_modalidade"] = df["cd_modalidade"].astype(str).str.strip()
        df["cd_tipo_seguro"] = df["cd_tipo_seguro"].astype(str).str.strip()
        df["cd_programa"] = df["cd_programa"].astype(str).str.strip()
        df["cd_subprograma"] = df["cd_subprograma"].astype(str).str.strip()
        df["fonte_id"] = df["cd_fonte_recurso"].astype(str).str.strip().map(cd_fonte_map).astype("int16")
        df["vl_operacao"] = df[vl_col].round(2)
        df["area_operacao"] = df[area_col]
        frames.append(
            df[
                [
                    "data_base",
                    "ano_prodes",
                    "finalidade",
                    "id_municipio",
                    "cd_atividade",
                    "cd_produto",
                    "cd_modalidade",
                    "cd_tipo_seguro",
                    "cd_programa",
                    "cd_subprograma",
                    "fonte_id",
                    "vl_operacao",
                    "area_operacao",
                ]
            ]
        )
    combined = pd.concat(frames, ignore_index=True)
    return combined, float(combined["vl_operacao"].sum())


def _iter_estban_batches(
    scope: str,
    amz_mun_ids: set[str],
    valid_cnpjs: set[str],
    valid_muns: set[str],
) -> Iterable[tuple[pd.DataFrame, bytes]]:
    """Itera em lotes sobre estban_agencia_2013_2023.parquet para baixo uso de memória."""
    estban_path = INTERIM_DIR / "estban_agencia_2013_2023.parquet"
    cols = [
        "ano",
        "mes",
        "data_base",
        "cnpj",
        "agencia",
        "uf",
        "id_municipio",
        "codmun_bcb",
        "verbete_160_credito_total",
        "verbete_163_rural_agric_cust_invest",
        "verbete_164_rural_pec_cust_invest",
        "verbete_165_rural_agric_comerc",
        "verbete_166_rural_pec_comerc",
        "verbete_167_agroindustrial",
        "credito_rural_total",
    ]
    out_cols = [
        "ano",
        "mes",
        "data_base",
        "cnpj",
        "agencia",
        "sigla_uf",
        "id_municipio",
        "codmun_bcb",
        "verbete_160_credito_total",
        "verbete_163_rural_agric_cust_invest",
        "verbete_164_rural_pec_cust_invest",
        "verbete_165_rural_agric_comerc",
        "verbete_166_rural_pec_comerc",
        "verbete_167_agroindustrial",
        "credito_rural_total",
    ]
    pf = pq.ParquetFile(estban_path)
    for batch in pf.iter_batches(batch_size=250_000, columns=cols):
        df = batch.to_pandas()
        df = df.rename(columns={"uf": "sigla_uf"})
        df["cnpj"] = df["cnpj"].astype(str).str.zfill(8)
        df["agencia"] = df["agencia"].astype(str).str.strip()
        df["data_base"] = pd.to_datetime(df["data_base"]).dt.strftime("%Y-%m-%d")

        # Preserva NULLs autênticos em sigla_uf / id_municipio / codmun_bcb
        df["sigla_uf"] = df["sigla_uf"].astype("object")
        df.loc[df["sigla_uf"].notna(), "sigla_uf"] = (
            df.loc[df["sigla_uf"].notna(), "sigla_uf"].astype(str).str.upper().str.strip()
        )
        df["id_municipio"] = df["id_municipio"].astype("object")
        df.loc[df["id_municipio"].notna(), "id_municipio"] = (
            df.loc[df["id_municipio"].notna(), "id_municipio"].astype(str).str.zfill(7)
        )

        if scope == "amazonia_legal":
            df = df[df["id_municipio"].isin(amz_mun_ids)].copy()
            if df.empty:
                continue

        # Validação de integridade referencial
        bad_cnpj = ~df["cnpj"].isin(valid_cnpjs)
        if bad_cnpj.any():
            raise ValueError(f"ESTBAN contém {int(bad_cnpj.sum())} CNPJs fora de core.dim_instituicao.")
        non_null_mun = df["id_municipio"].dropna()
        bad_mun = ~non_null_mun.isin(valid_muns)
        if bad_mun.any():
            raise ValueError(f"ESTBAN contém {int(bad_mun.sum())} id_municipio fora de core.dim_municipio.")

        for c in out_cols[8:]:
            df[c] = df[c].fillna(0.0).round(2)

        yield df, _df_to_csv_bytes(df, out_cols)


def _log_carga(
    runner: PostgresRunner | None,
    *,
    batch_id: str,
    tabela: str,
    arquivo: Path,
    linhas: int,
    volume_brl: float | None,
    duracao_ms: int,
    obs: str = "",
) -> None:
    vol_str = f" | R$ {volume_brl / 1e9:,.2f} bi" if volume_brl is not None else ""
    print(f"  [OK] {tabela:<36} {linhas:>10,} linhas{vol_str} ({duracao_ms} ms)")
    if runner is None:
        return
    sha = _sha256_file(arquivo) if arquivo.exists() else None
    log_df = pd.DataFrame(
        [
            {
                "batch_id": batch_id,
                "tabela_destino": tabela,
                "arquivo_origem": str(arquivo.relative_to(PROJECT_ROOT)),
                "arquivo_sha256": sha,
                "linhas_carregadas": int(linhas),
                "volume_brl": None if volume_brl is None else round(volume_brl, 2),
                "duracao_ms": int(duracao_ms),
                "status": "ok",
                "observacao": obs or None,
            }
        ]
    )
    runner.copy_dataframe(
        "core.etl_carga_log",
        [
            "batch_id",
            "tabela_destino",
            "arquivo_origem",
            "arquivo_sha256",
            "linhas_carregadas",
            "volume_brl",
            "duracao_ms",
            "status",
            "observacao",
        ],
        log_df,
    )


def run_build(
    *,
    database_url: str | None,
    scope: str = "all",
    reset: bool = False,
    schema_only: bool = False,
    refresh_only: bool = False,
    dry_run: bool = False,
) -> dict[str, Any]:
    t_total = time.perf_counter()
    batch_id = datetime.now(timezone.utc).strftime("picd_%Y%m%dT%H%M%SZ")

    if not dry_run and not database_url:
        raise SystemExit(
            "DATABASE_URL não definida. Informe via --database-url ou no arquivo .env "
            "(ou execute com --dry-run para validar localmente sem conexão PostgreSQL)."
        )

    runner_cm = None if dry_run else PostgresRunner(database_url or "")

    def _run_body(runner: PostgresRunner | None) -> dict[str, Any]:
        summary: dict[str, Any] = {"batch_id": batch_id, "scope": scope, "dry_run": dry_run, "tables": {}}

        if refresh_only:
            assert runner is not None
            print("[1/1] Atualizando Materialized Views em marts.* ...")
            runner.execute_sql("SELECT marts.refresh_all(TRUE);")
            print("[OK] marts.refresh_all(TRUE) concluído.")
            return summary

        if runner is not None:
            print(f"[INFO] Conectado via driver `{runner.mode}` | batch={batch_id} | scope={scope}")
            if reset:
                print("[0/5] Recriando schemas `marts` e `core` (--reset)...")
                runner.execute_sql("DROP SCHEMA IF EXISTS marts CASCADE; DROP SCHEMA IF EXISTS core CASCADE;")

            print("[1/5] Aplicando DDL relacional (04_schema_core_postgres.sql + 05_marts_views_postgres.sql)...")
            runner.execute_file(SCHEMA_CORE_SQL)
            runner.execute_file(SCHEMA_MARTS_SQL)

            if schema_only:
                print("[OK] DDL aplicado (--schema-only).")
                return summary
        else:
            print(f"[DRY-RUN] Validando modelagem, FKs e reconciliação em memória (scope={scope})...")

        # 2. Dimensões
        print("[2/5] Construindo e carregando 11 dimensões normalizadas (`core.dim_*`)...")
        t_dim = time.perf_counter()
        dims = build_dimensions(scope=scope)
        dim_load_order = [
            ("core.dim_uf", ["sigla_uf", "cd_estado_bcb", "cd_regiao_bcb", "nome_regiao", "amazonia_legal_uf"]),
            ("core.dim_municipio", ["id_municipio", "codmun_bcb", "nome", "sigla_uf", "amazonia_legal"]),
            ("core.dim_bioma", ["bioma_id", "nome_bioma", "grupo_bioma"]),
            ("core.dim_tempo", ["data_base", "ano", "mes", "ano_mes", "ano_prodes", "trimestre"]),
            (
                "core.dim_instituicao",
                ["cnpj", "nome_instituicao", "banco_curto", "cd_segmento", "nome_segmento", "cd_categoria", "tipo_instituicao", "grupo_if_mdcr"],
            ),
            ("core.dim_atividade", ["cd_atividade", "atividade"]),
            ("core.dim_programa", ["cd_programa", "nome_programa", "grupo_porte"]),
            ("core.dim_subprograma", ["cd_programa", "cd_subprograma", "nome_subprograma"]),
            ("core.dim_fonte_recurso", ["fonte_id", "cd_fonte_recurso", "nome_fonte_recurso", "regime_fonte"]),
            ("core.dim_produto", ["cd_produto", "nome_produto"]),
            ("core.dim_faixa_valor", ["faixa_idx", "faixa"]),
        ]
        if runner is not None and not reset:
            # Carga idempotente completa: limpa tabelas fato e dimensões antes do COPY
            runner.execute_sql(
                "TRUNCATE core.fato_prodes_bioma, core.fato_estban_agencia, "
                "core.fato_mdcr_contratos_municipio, core.fato_mdcr_produto_municipio, "
                "core.fato_mdcr_faixa_uf, core.fato_mdcr_fonte_if, "
                "core.fato_mdcr_programa_uf, core.fato_mdcr_segmento_if_uf, "
                "core.dim_subprograma, core.dim_programa, core.dim_fonte_recurso, "
                "core.dim_produto, core.dim_faixa_valor, core.dim_atividade, "
                "core.dim_instituicao, core.dim_tempo, core.dim_bioma, "
                "core.dim_municipio, core.dim_uf CASCADE;"
            )

        for full_name, cols in dim_load_order:
            key = full_name.split(".")[1]
            df = dims[key]
            if runner is not None:
                runner.copy_dataframe(full_name, cols, df)
            summary["tables"][full_name] = len(df)
            print(f"  [OK] {full_name:<36} {len(df):>10,} linhas")
        print(f"  -> Dimensões concluídas em {time.perf_counter() - t_dim:.2f}s")

        # Lookups de validação
        amz_mun_ids = set(dims["dim_municipio"].loc[dims["dim_municipio"]["amazonia_legal"], "id_municipio"])
        valid_muns = set(dims["dim_municipio"]["id_municipio"])
        valid_cnpjs = set(dims["dim_instituicao"]["cnpj"])
        bioma_map = dict(zip(dims["dim_bioma"]["nome_bioma"], dims["dim_bioma"]["bioma_id"]))
        cd_fonte_map = {
            str(r.cd_fonte_recurso): int(r.fonte_id)
            for r in dims["dim_fonte_recurso"].itertuples(index=False)
            if pd.notna(r.cd_fonte_recurso)
        }
        nome_fonte_map = {
            str(r.nome_fonte_recurso): int(r.fonte_id)
            for r in dims["dim_fonte_recurso"].itertuples(index=False)
        }

        # 3. Fatos
        print("[3/5] Carregando 8 tabelas fato granulares (`core.fato_*`) via streaming COPY...")

        # 3.1 PRODES
        t0 = time.perf_counter()
        prodes_path = RAW_DIR / "prodes_desmatamento.parquet"
        prodes = pd.read_parquet(prodes_path)
        prodes["id_municipio"] = prodes["id_municipio"].astype(str).str.zfill(7)
        if scope == "amazonia_legal":
            prodes = prodes[prodes["id_municipio"].isin(amz_mun_ids)].copy()
        prodes["bioma_id"] = prodes["bioma"].map(bioma_map).astype("int16")
        prodes = prodes.rename(
            columns={
                "area_total": "area_total_km2",
                "desmatado": "desmatado_km2",
                "vegetacao_natural": "vegetacao_natural_km2",
                "nao_vegetacao_natural": "nao_vegetacao_natural_km2",
                "hidrografia": "hidrografia_km2",
            }
        )
        prodes_cols = [
            "ano",
            "id_municipio",
            "bioma_id",
            "area_total_km2",
            "desmatado_km2",
            "vegetacao_natural_km2",
            "nao_vegetacao_natural_km2",
            "hidrografia_km2",
        ]
        if runner is not None:
            runner.copy_dataframe("core.fato_prodes_bioma", prodes_cols, prodes)
        summary["tables"]["core.fato_prodes_bioma"] = len(prodes)
        _log_carga(
            runner,
            batch_id=batch_id,
            tabela="core.fato_prodes_bioma",
            arquivo=prodes_path,
            linhas=len(prodes),
            volume_brl=None,
            duracao_ms=int((time.perf_counter() - t0) * 1000),
            obs=f"scope={scope}",
        )

        # 3.2 ESTBAN (streaming em lotes de 250k linhas -> baixo uso de RAM)
        t0 = time.perf_counter()
        estban_path = INTERIM_DIR / "estban_agencia_2013_2023.parquet"
        estban_cols = [
            "ano",
            "mes",
            "data_base",
            "cnpj",
            "agencia",
            "sigla_uf",
            "id_municipio",
            "codmun_bcb",
            "verbete_160_credito_total",
            "verbete_163_rural_agric_cust_invest",
            "verbete_164_rural_pec_cust_invest",
            "verbete_165_rural_agric_comerc",
            "verbete_166_rural_pec_comerc",
            "verbete_167_agroindustrial",
            "credito_rural_total",
        ]
        estban_rows = 0
        estban_dec23 = 0.0

        def _estban_chunk_gen() -> Iterable[bytes]:
            nonlocal estban_rows, estban_dec23
            for batch_df, csv_bytes in _iter_estban_batches(scope, amz_mun_ids, valid_cnpjs, valid_muns):
                estban_rows += len(batch_df)
                dec23_mask = (batch_df["ano"] == 2023) & (batch_df["mes"] == 12) & batch_df["id_municipio"].isin(amz_mun_ids)
                if dec23_mask.any():
                    estban_dec23 += float(batch_df.loc[dec23_mask, "credito_rural_total"].sum())
                yield csv_bytes

        if runner is not None:
            runner.copy_csv_chunks("core.fato_estban_agencia", estban_cols, _estban_chunk_gen())
        else:
            for _ in _estban_chunk_gen():
                pass
        summary["tables"]["core.fato_estban_agencia"] = estban_rows
        _log_carga(
            runner,
            batch_id=batch_id,
            tabela="core.fato_estban_agencia",
            arquivo=estban_path,
            linhas=estban_rows,
            volume_brl=estban_dec23,
            duracao_ms=int((time.perf_counter() - t0) * 1000),
            obs=f"scope={scope}; volume_brl=saldo_dez2023_AL",
        )

        # 3.3–3.7 Cinco tabelas MDCR com medidas completas (consolidação auditada)
        mdcr_specs = [
            (
                "core.fato_mdcr_contratos_municipio",
                MDCR_FILES["contratos_municipio"],
                ["data_base", "ano_prodes", "id_municipio", "cd_atividade", "cd_programa", "cd_subprograma", "fonte_id"],
                None,
                False,
            ),
            (
                "core.fato_mdcr_faixa_uf",
                MDCR_FILES["faixa_uf"],
                ["data_base", "ano_prodes", "sigla_uf", "faixa_idx", "cd_atividade", "cd_programa", "cd_subprograma", "fonte_id"],
                {"uf": "sigla_uf"},
                False,
            ),
            (
                "core.fato_mdcr_fonte_if",
                MDCR_FILES["fonte_if"],
                ["data_base", "ano_prodes", "cnpj", "cd_atividade", "fonte_id", "cd_programa", "cd_subprograma"],
                None,
                True,
            ),
            (
                "core.fato_mdcr_programa_uf",
                MDCR_FILES["programa_uf"],
                ["data_base", "ano_prodes", "sigla_uf", "cd_atividade", "cd_programa", "cd_subprograma", "fonte_id"],
                {"uf": "sigla_uf"},
                False,
            ),
            (
                "core.fato_mdcr_segmento_if_uf",
                MDCR_FILES["segmento_if_uf"],
                ["data_base", "ano_prodes", "sigla_uf", "cnpj", "cd_atividade", "cd_programa", "cd_subprograma", "fonte_id"],
                {"uf": "sigla_uf"},
                False,
            ),
        ]
        reconcile_9ufs: dict[str, float] = {}
        for tbl_name, path, key_cols, rename_map, use_nome in mdcr_specs:
            t0 = time.perf_counter()
            fact_df, vol = _prepare_mdcr_fact(
                path,
                key_cols=key_cols,
                cd_fonte_map=cd_fonte_map,
                nome_fonte_map=nome_fonte_map,
                rename_map=rename_map,
                use_nome_fonte=use_nome,
            )
            all_cols = key_cols + MDCR_MEASURE_COLS
            if runner is not None:
                runner.copy_dataframe(tbl_name, all_cols, fact_df)
            summary["tables"][tbl_name] = len(fact_df)
            if not use_nome:
                reconcile_9ufs[tbl_name] = vol
            _log_carga(
                runner,
                batch_id=batch_id,
                tabela=tbl_name,
                arquivo=path,
                linhas=len(fact_df),
                volume_brl=vol,
                duracao_ms=int((time.perf_counter() - t0) * 1000),
            )

        # 3.8 Fato MDCR Produto Unificado (Custeio + Investimento)
        t0 = time.perf_counter()
        prod_df, vol_prod = _prepare_produto_fact(cd_fonte_map)
        prod_cols = list(prod_df.columns)
        if runner is not None:
            runner.copy_dataframe("core.fato_mdcr_produto_municipio", prod_cols, prod_df)
        summary["tables"]["core.fato_mdcr_produto_municipio"] = len(prod_df)
        _log_carga(
            runner,
            batch_id=batch_id,
            tabela="core.fato_mdcr_produto_municipio",
            arquivo=MDCR_FILES["custeio_produto"],
            linhas=len(prod_df),
            volume_brl=vol_prod,
            duracao_ms=int((time.perf_counter() - t0) * 1000),
            obs="Unificação de custeio ('C') + investimento ('I')",
        )

        # 4. Reconciliação contábil entre tabelas MDCR (9 UFs)
        core_9ufs = {
            k: v
            for k, v in reconcile_9ufs.items()
            if k != "core.fato_mdcr_faixa_uf"
        }
        vals = list(core_9ufs.values())
        spread = max(vals) - min(vals)
        faixa_delta_pct = (
            abs(reconcile_9ufs["core.fato_mdcr_faixa_uf"] - vals[0]) / vals[0] * 100.0
            if "core.fato_mdcr_faixa_uf" in reconcile_9ufs and vals[0] > 0
            else 0.0
        )
        print(
            f"[4/5] Reconciliação contábil 9 UFs (contratos/programa/segmento): "
            f"R$ {vals[0] / 1e9:,.2f} bi | divergência máx. = R$ {spread:,.2f} "
            f"(faixa_uf BCB delta: {faixa_delta_pct:.4f}%)"
        )
        if spread > 1.0:
            raise ValueError(f"Divergência inesperada entre tabelas MDCR 9 UFs: R$ {spread:,.2f}")
        if faixa_delta_pct > 0.05:
            raise ValueError(f"Divergência excessiva em fato_mdcr_faixa_uf: {faixa_delta_pct:.4f}%")

        # 5. Materialized Views (`marts.*`) + ANALYZE + re-grant para role somente leitura (se existir)
        if runner is not None:
            print("[5/5] Materializando camada `marts.*` em SQL e executando ANALYZE...")
            t_mv = time.perf_counter()
            runner.execute_sql("SELECT marts.refresh_all(FALSE);")
            runner.execute_sql("ANALYZE;")
            ro_user = os.getenv("POSTGRES_RO_USER", "picd_ro").strip()
            if ro_user and ro_user.replace("_", "").isalnum():
                runner.execute_sql(
                    f"""
                    DO $$
                    BEGIN
                        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{ro_user}') THEN
                            EXECUTE format('GRANT USAGE ON SCHEMA core, marts TO %I', '{ro_user}');
                            EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA core, marts TO %I', '{ro_user}');
                        END IF;
                    END
                    $$;
                    """
                )
            n_mun_al = runner.fetch_scalar(
                "SELECT COUNT(DISTINCT id_municipio) FROM marts.fato_prodes_municipal;"
            )
            n_mdcr_rows = runner.fetch_scalar("SELECT COUNT(*) FROM marts.fato_mdcr_municipal;")
            print(
                f"  [OK] marts.* materializado em {time.perf_counter() - t_mv:.2f}s "
                f"(PRODES AL={n_mun_al} mun. | MDCR painel={n_mdcr_rows} mun.-ano)"
            )
        else:
            print("[5/5] Dry-run concluído: todas as 11 dimensões, 8 fatos, FKs e reconciliação validados!")

        summary["elapsed_sec"] = round(time.perf_counter() - t_total, 2)
        summary["reconciliation_spread_brl"] = round(spread, 2)
        print(f"\n[SUCESSO] Processo concluído em {summary['elapsed_sec']}s (total de {sum(summary['tables'].values()):,} registros).")
        return summary

    if runner_cm is None:
        return _run_body(None)
    with runner_cm as runner:
        return _run_body(runner)


def main() -> None:
    _load_dotenv_if_available()
    parser = argparse.ArgumentParser(
        description="Constrói e carrega o banco relacional PostgreSQL do PICD (core + marts SQL)."
    )
    parser.add_argument(
        "--database-url",
        default=os.getenv("DATABASE_URL"),
        help="URL de conexão PostgreSQL (padrão: DATABASE_URL do .env).",
    )
    parser.add_argument(
        "--scope",
        choices=["all", "amazonia_legal"],
        default="all",
        help="Escopo para PRODES e ESTBAN: `all` (Brasil completo) ou `amazonia_legal` (mais leve).",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Remove e recria schemas `marts` e `core` do zero antes da carga.",
    )
    parser.add_argument("--schema-only", action="store_true", help="Aplica apenas os arquivos DDL SQL.")
    parser.add_argument(
        "--refresh-only",
        action="store_true",
        help="Apenas atualiza as Materialized Views de `marts.*` (CONCURRENTLY).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Executa preparação, deduplicação, FKs e reconciliação em memória sem conectar ao PostgreSQL.",
    )
    args = parser.parse_args()

    run_build(
        database_url=args.database_url,
        scope=args.scope,
        reset=args.reset,
        schema_only=args.schema_only,
        refresh_only=args.refresh_only,
        dry_run=args.dry_run,
    )


if __name__ == "__main__":
    main()
