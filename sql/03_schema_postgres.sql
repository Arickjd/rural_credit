-- =============================================================================
-- PICD — Schema Analítico PostgreSQL / PostGIS (Camada Marts / Gold)
-- Compatível com src/db/postgres.py (PostgresRepository)
-- =============================================================================
-- Nota PostGIS: descomente a extensão e a coluna `geom` abaixo caso deseje
-- armazenar geometrias municipais (SIRGAS 2000 / EPSG:4674) diretamente no banco.
-- CREATE EXTENSION IF NOT EXISTS postgis;

CREATE SCHEMA IF NOT EXISTS marts;

-- -----------------------------------------------------------------------------
-- 1. Dimensão Territorial: Municípios (IBGE)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marts.dim_municipio (
    id_municipio        CHAR(7)          PRIMARY KEY,
    nome                TEXT             NOT NULL,
    sigla_uf            CHAR(2)          NOT NULL,
    amazonia_legal      BOOLEAN          NOT NULL DEFAULT FALSE,
    area_total_km2      DOUBLE PRECISION,
    bioma_predominante  TEXT,
    n_biomas            SMALLINT,
    -- geom             geometry(MultiPolygon, 4674),
    atualizado_em       TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dim_municipio_uf
    ON marts.dim_municipio (sigla_uf);

CREATE INDEX IF NOT EXISTS idx_dim_municipio_amz
    ON marts.dim_municipio (amazonia_legal, sigla_uf);

-- -----------------------------------------------------------------------------
-- 2. Fato PRODES Municipal (Desmatamento por Corte Raso — INPE)
-- Origem: data/marts/prodes_amazonia_legal_municipal.parquet
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marts.fato_prodes_municipal (
    ano                       SMALLINT         NOT NULL,
    id_municipio              CHAR(7)          NOT NULL REFERENCES marts.dim_municipio (id_municipio),
    bioma_predominante        TEXT,
    n_biomas                  SMALLINT,
    area_total_km2            DOUBLE PRECISION NOT NULL,
    desmatado_km2             DOUBLE PRECISION NOT NULL,
    incremento_km2            DOUBLE PRECISION,
    pct_desmatado             DOUBLE PRECISION NOT NULL,
    vegetacao_natural_km2     DOUBLE PRECISION,
    pct_vegetacao_natural     DOUBLE PRECISION,
    nao_vegetacao_natural_km2 DOUBLE PRECISION,
    hidrografia_km2           DOUBLE PRECISION,
    desmatado_amazonia_km2    DOUBLE PRECISION,
    desmatado_cerrado_km2     DOUBLE PRECISION,
    desmatado_outros_km2      DOUBLE PRECISION,
    incremento_amazonia_km2   DOUBLE PRECISION,
    incremento_cerrado_km2    DOUBLE PRECISION,
    PRIMARY KEY (ano, id_municipio)
);

CREATE INDEX IF NOT EXISTS idx_fato_prodes_mun_ano_inc
    ON marts.fato_prodes_municipal (ano, incremento_km2 DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_fato_prodes_mun_bioma
    ON marts.fato_prodes_municipal (bioma_predominante, ano);

-- -----------------------------------------------------------------------------
-- 3. Fato PRODES Anual Consolidado (Amazônia Legal)
-- Origem: data/marts/prodes_amazonia_legal_anual.parquet
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marts.fato_prodes_anual (
    ano                      SMALLINT         PRIMARY KEY,
    municipios_monitorados   INTEGER          NOT NULL,
    area_total_km2           DOUBLE PRECISION NOT NULL,
    desmatado_km2            DOUBLE PRECISION NOT NULL,
    incremento_km2           DOUBLE PRECISION,
    incremento_amazonia_km2  DOUBLE PRECISION,
    incremento_cerrado_km2   DOUBLE PRECISION,
    vegetacao_natural_km2    DOUBLE PRECISION,
    pct_desmatado            DOUBLE PRECISION NOT NULL,
    variacao_incremento_pct  DOUBLE PRECISION
);

-- -----------------------------------------------------------------------------
-- 4. Fato ESTBAN Municipal (Saldos de Fechamento Anual — BCB Doc. 4500)
-- Origem: data/marts/estban_amazonia_legal_municipal.parquet
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marts.fato_estban_municipal (
    ano                        SMALLINT         NOT NULL,
    id_municipio               CHAR(7)          NOT NULL REFERENCES marts.dim_municipio (id_municipio),
    n_agencias                 SMALLINT         NOT NULL DEFAULT 0,
    n_instituicoes             SMALLINT         NOT NULL DEFAULT 0,
    tem_agencia_rural          BOOLEAN          NOT NULL DEFAULT FALSE,
    credito_rural_brl          DOUBLE PRECISION NOT NULL DEFAULT 0,
    credito_total_brl          DOUBLE PRECISION NOT NULL DEFAULT 0,
    credito_agroindustrial_brl DOUBLE PRECISION NOT NULL DEFAULT 0,
    credito_publico_brl        DOUBLE PRECISION NOT NULL DEFAULT 0,
    credito_privado_brl        DOUBLE PRECISION NOT NULL DEFAULT 0,
    pct_rural_no_total         DOUBLE PRECISION,
    pct_publico                DOUBLE PRECISION,
    principal_instituicao      TEXT,
    principal_instituicao_brl  DOUBLE PRECISION,
    principal_instituicao_pct  DOUBLE PRECISION,
    PRIMARY KEY (ano, id_municipio)
);

CREATE INDEX IF NOT EXISTS idx_fato_estban_mun_ano_rural
    ON marts.fato_estban_municipal (ano, credito_rural_brl DESC);

-- -----------------------------------------------------------------------------
-- 5. Fato ESTBAN por Instituição Financeira (Ano × Raiz CNPJ)
-- Origem: data/marts/estban_amazonia_legal_instituicoes.parquet
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marts.fato_estban_instituicao (
    ano                 SMALLINT         NOT NULL,
    cnpj                CHAR(8)          NOT NULL,
    banco_curto         TEXT             NOT NULL,
    tipo_instituicao    TEXT             NOT NULL CHECK (tipo_instituicao IN ('publico', 'privado')),
    n_agencias          INTEGER          NOT NULL DEFAULT 0,
    n_municipios_rural  INTEGER          NOT NULL DEFAULT 0,
    credito_rural_brl   DOUBLE PRECISION NOT NULL DEFAULT 0,
    credito_total_brl   DOUBLE PRECISION NOT NULL DEFAULT 0,
    exp_gt0_brl         DOUBLE PRECISION,
    exp_ge10_brl        DOUBLE PRECISION,
    exp_ge50_brl        DOUBLE PRECISION,
    pct_exp_gt0         DOUBLE PRECISION,
    pct_exp_ge10        DOUBLE PRECISION,
    pct_exp_ge50        DOUBLE PRECISION,
    PRIMARY KEY (ano, cnpj)
);

CREATE INDEX IF NOT EXISTS idx_fato_estban_inst_tipo_ano
    ON marts.fato_estban_instituicao (tipo_instituicao, ano);

-- -----------------------------------------------------------------------------
-- 6. View Analítica Integrada: Exposição Municipal (Crédito Rural × PRODES)
-- Consumida diretamente por PostgresRepository.query_exposicao / sensibilidade
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW marts.vw_exposicao_municipal AS
SELECT
    p.ano,
    p.id_municipio,
    m.nome                                        AS municipio,
    m.sigla_uf,
    m.amazonia_legal,
    COALESCE(p.bioma_predominante, m.bioma_predominante) AS bioma_predominante,
    p.area_total_km2,
    p.desmatado_km2,
    p.incremento_km2,
    p.pct_desmatado,
    COALESCE(e.n_agencias, 0)                     AS n_agencias,
    COALESCE(e.tem_agencia_rural, FALSE)          AS tem_agencia_rural,
    COALESCE(e.credito_rural_brl, 0)              AS credito_rural_brl,
    COALESCE(e.credito_publico_brl, 0)            AS credito_publico_brl,
    COALESCE(e.credito_privado_brl, 0)            AS credito_privado_brl,
    COALESCE(e.credito_total_brl, 0)              AS credito_total_brl,
    e.pct_rural_no_total,
    e.principal_instituicao
FROM marts.fato_prodes_municipal p
JOIN marts.dim_municipio m
  ON m.id_municipio = p.id_municipio
LEFT JOIN marts.fato_estban_municipal e
  ON e.ano = p.ano
 AND e.id_municipio = p.id_municipio;
