  
-- PICD — Modelo Relacional Normalizado (3NF / Star-Snowflake) — Schema `core`
-- PostgreSQL 15+ (PostGIS-ready)
--
-- Origem exclusiva: camadas `data/raw/` e `data/interim/` (sem carregar marts).
-- A camada analítica (`marts`) é derivada 100% em SQL via Materialized Views
-- em `sql/05_marts_views_postgres.sql`, mantendo compatibilidade total com
-- `src/db/postgres.py`, API REST v1, Agente IA e Servidor MCP.
--
-- Decisões de otimização:
--   1. Normalização das 11 dimensões (`core.dim_*`) elimina repetição de textos
--      longos (nomes de município, banco, fonte de recurso, produto) em ~4,7M linhas.
--   2. Valores monetários em `NUMERIC(16,2)` garantem soma exata em centavos
--      (reconciliação R$ 0,00); áreas geográficas em `DOUBLE PRECISION`.
--   3. Particionamento declarativo anual (`RANGE (ano)`) em `core.fato_estban_agencia`
--      (2,69M linhas) + índice parcial para fechamento anual (`WHERE mes = 12`).
--   4. Unificação de Custeio e Investimento por produto em `core.fato_mdcr_produto_municipio`
--      com discriminador `finalidade CHAR(1) CHECK (finalidade IN ('C','I'))`.
--   5. Rastreabilidade completa de cargas em `core.etl_carga_log` (SHA-256 + métricas).
  

-- Descomente se provisionar imagem PostGIS (ex.: postgis/postgis:16-3.4) no Coolify:
-- CREATE EXTENSION IF NOT EXISTS postgis;

CREATE SCHEMA IF NOT EXISTS core;

  
-- 1. TABELAS DE DIMENSÃO (core.dim_*)
  

-- 1.1 Unidades da Federação (27 UFs)
CREATE TABLE IF NOT EXISTS core.dim_uf (
    sigla_uf          CHAR(2)      PRIMARY KEY,
    cd_estado_bcb     VARCHAR(2),
    cd_regiao_bcb     VARCHAR(2),
    nome_regiao       TEXT         NOT NULL,
    amazonia_legal_uf BOOLEAN      NOT NULL DEFAULT FALSE
);

-- 1.2 Municípios Brasileiros (IBGE — 5.571 municípios; 773 Amazônia Legal)
CREATE TABLE IF NOT EXISTS core.dim_municipio (
    id_municipio      CHAR(7)      PRIMARY KEY,
    codmun_bcb        VARCHAR(8),
    nome              TEXT         NOT NULL,
    sigla_uf          CHAR(2)      NOT NULL REFERENCES core.dim_uf (sigla_uf),
    amazonia_legal    BOOLEAN      NOT NULL DEFAULT FALSE,
    -- geom           geometry(MultiPolygon, 4674),
    atualizado_em     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_core_dim_mun_uf
    ON core.dim_municipio (sigla_uf);

CREATE INDEX IF NOT EXISTS idx_core_dim_mun_amz
    ON core.dim_municipio (amazonia_legal, sigla_uf)
    WHERE amazonia_legal = TRUE;

CREATE INDEX IF NOT EXISTS idx_core_dim_mun_codbcb
    ON core.dim_municipio (codmun_bcb)
    WHERE codmun_bcb IS NOT NULL;

-- 1.3 Biomas Brasileiros (PRODES/INPE — 6 biomas)
CREATE TABLE IF NOT EXISTS core.dim_bioma (
    bioma_id          SMALLINT     PRIMARY KEY,
    nome_bioma        TEXT         NOT NULL UNIQUE,
    grupo_bioma       TEXT         NOT NULL CHECK (grupo_bioma IN ('amazonia', 'cerrado', 'outros'))
);

-- 1.4 Calendário Mensal + Ciclo PRODES (ago/t-1 a jul/t -> ano_prodes = t)
CREATE TABLE IF NOT EXISTS core.dim_tempo (
    data_base         DATE         PRIMARY KEY,
    ano               SMALLINT     NOT NULL,
    mes               SMALLINT     NOT NULL CHECK (mes BETWEEN 1 AND 12),
    ano_mes           CHAR(7)      NOT NULL UNIQUE,
    ano_prodes        SMALLINT     NOT NULL,
    trimestre         SMALLINT     NOT NULL CHECK (trimestre BETWEEN 1 AND 4)
);

CREATE INDEX IF NOT EXISTS idx_core_dim_tempo_ano_mes
    ON core.dim_tempo (ano, mes);

CREATE INDEX IF NOT EXISTS idx_core_dim_tempo_prodes
    ON core.dim_tempo (ano_prodes, data_base);

-- 1.5 Instituições Financeiras (União ESTBAN + MDCR Segmento + MDCR Fonte — ~696 CNPJs)
CREATE TABLE IF NOT EXISTS core.dim_instituicao (
    cnpj              CHAR(8)      PRIMARY KEY,
    nome_instituicao  TEXT         NOT NULL,
    banco_curto       TEXT         NOT NULL,
    cd_segmento       VARCHAR(3),
    nome_segmento     TEXT,
    cd_categoria      VARCHAR(2),
    tipo_instituicao  TEXT         NOT NULL CHECK (
        tipo_instituicao IN ('publico', 'privado', 'cooperativa', 'outros')
    ),
    grupo_if_mdcr     TEXT         NOT NULL CHECK (
        grupo_if_mdcr IN (
            'Bancos Públicos',
            'Bancos Privados e Financeiras',
            'Cooperativas e Bancos Coop.'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_core_dim_inst_tipo
    ON core.dim_instituicao (tipo_instituicao);

-- 1.6 Atividade Agropecuária (Agrícola vs. Pecuária)
CREATE TABLE IF NOT EXISTS core.dim_atividade (
    cd_atividade      CHAR(1)      PRIMARY KEY,
    atividade         TEXT         NOT NULL UNIQUE
);

-- 1.7 Programas de Crédito Rural (SNCR/MCR — 23 programas)
CREATE TABLE IF NOT EXISTS core.dim_programa (
    cd_programa       VARCHAR(4)   PRIMARY KEY,
    nome_programa     TEXT         NOT NULL,
    grupo_porte       TEXT         NOT NULL
);

-- 1.8 Subprogramas de Crédito Rural (Preserva codificação dual do BCB — ~161 pares)
CREATE TABLE IF NOT EXISTS core.dim_subprograma (
    cd_programa       VARCHAR(4)   NOT NULL REFERENCES core.dim_programa (cd_programa),
    cd_subprograma    VARCHAR(6)   NOT NULL,
    nome_subprograma  TEXT         NOT NULL,
    PRIMARY KEY (cd_programa, cd_subprograma)
);

-- 1.9 Fontes de Recursos (Unifica `cd_fonte_recurso` e `nome_fonte_recurso` — ~35 fontes)
CREATE TABLE IF NOT EXISTS core.dim_fonte_recurso (
    fonte_id           SMALLINT     PRIMARY KEY,
    cd_fonte_recurso   VARCHAR(4)   UNIQUE,
    nome_fonte_recurso TEXT         NOT NULL UNIQUE,
    regime_fonte       TEXT         NOT NULL CHECK (
        regime_fonte IN (
            'Controlada / Equalizada (MCR / FCFs)',
            'Não Controlada — LCA (Livre)',
            'Não Controlada — Outras Livres',
            'LCA — Taxa Favorecida (2016–2019)',
            'Outras / Não mapeada'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_core_dim_fonte_regime
    ON core.dim_fonte_recurso (regime_fonte);

-- 1.10 Produtos Agropecuários (Custeio + Investimento — 316 produtos 1:1)
CREATE TABLE IF NOT EXISTS core.dim_produto (
    cd_produto        VARCHAR(6)   PRIMARY KEY,
    nome_produto      TEXT         NOT NULL
);

-- 1.11 Faixas de Valor de Contrato (MDCR Faixa UF — 13 faixas)
CREATE TABLE IF NOT EXISTS core.dim_faixa_valor (
    faixa_idx         SMALLINT     PRIMARY KEY,
    faixa             TEXT         NOT NULL UNIQUE
);

  
-- 2. TABELAS FATO GRANULARES (core.fato_*)
  

-- 2.1 Fato PRODES por Município × Bioma × Ano (data/raw/prodes_desmatamento.parquet)
CREATE TABLE IF NOT EXISTS core.fato_prodes_bioma (
    ano                       SMALLINT         NOT NULL,
    id_municipio              CHAR(7)          NOT NULL REFERENCES core.dim_municipio (id_municipio),
    bioma_id                  SMALLINT         NOT NULL REFERENCES core.dim_bioma (bioma_id),
    area_total_km2            DOUBLE PRECISION NOT NULL,
    desmatado_km2             DOUBLE PRECISION NOT NULL,
    vegetacao_natural_km2     DOUBLE PRECISION,
    nao_vegetacao_natural_km2 DOUBLE PRECISION,
    hidrografia_km2           DOUBLE PRECISION,
    PRIMARY KEY (ano, id_municipio, bioma_id)
);

CREATE INDEX IF NOT EXISTS idx_core_prodes_mun_ano
    ON core.fato_prodes_bioma (id_municipio, ano);

CREATE INDEX IF NOT EXISTS idx_core_prodes_bioma_ano
    ON core.fato_prodes_bioma (bioma_id, ano);

-- 2.2 Fato ESTBAN Mensal por Agência Bancária (data/interim/estban_agencia_2013_2023.parquet)
-- Particionada declarativamente por `ano` (RANGE) para pruning instantâneo e manutenção anual.
-- Nota: `id_municipio` e `sigla_uf` são anuláveis para preservar 682 registros sem UF/município no BCB.
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia (
    ano                                  SMALLINT       NOT NULL,
    mes                                  SMALLINT       NOT NULL CHECK (mes BETWEEN 1 AND 12),
    data_base                            DATE           NOT NULL REFERENCES core.dim_tempo (data_base),
    cnpj                                 CHAR(8)        NOT NULL REFERENCES core.dim_instituicao (cnpj),
    agencia                              VARCHAR(16)    NOT NULL,
    sigla_uf                             CHAR(2)        REFERENCES core.dim_uf (sigla_uf),
    id_municipio                         CHAR(7)        REFERENCES core.dim_municipio (id_municipio),
    codmun_bcb                           VARCHAR(8),
    verbete_160_credito_total            NUMERIC(16,2)  NOT NULL DEFAULT 0,
    verbete_163_rural_agric_cust_invest  NUMERIC(16,2)  NOT NULL DEFAULT 0,
    verbete_164_rural_pec_cust_invest    NUMERIC(16,2)  NOT NULL DEFAULT 0,
    verbete_165_rural_agric_comerc       NUMERIC(16,2)  NOT NULL DEFAULT 0,
    verbete_166_rural_pec_comerc         NUMERIC(16,2)  NOT NULL DEFAULT 0,
    verbete_167_agroindustrial           NUMERIC(16,2)  NOT NULL DEFAULT 0,
    credito_rural_total                  NUMERIC(16,2)  NOT NULL DEFAULT 0,
    PRIMARY KEY (ano, data_base, cnpj, agencia)
) PARTITION BY RANGE (ano);

-- Partições anuais padrão (2013–2025) + partição default para ciclos futuros do pipeline
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2013 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2013) TO (2014);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2014 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2014) TO (2015);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2015 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2015) TO (2016);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2016 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2016) TO (2017);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2017 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2017) TO (2018);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2018 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2018) TO (2019);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2019 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2019) TO (2020);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2020 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2020) TO (2021);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2021 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2021) TO (2022);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2022 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2022) TO (2023);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2023 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2023) TO (2024);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2024 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2024) TO (2025);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_y2025 PARTITION OF core.fato_estban_agencia FOR VALUES FROM (2025) TO (2026);
CREATE TABLE IF NOT EXISTS core.fato_estban_agencia_default PARTITION OF core.fato_estban_agencia DEFAULT;

-- Índice parcial específico para posição de fechamento anual (dezembro) — ultra-rápido p/ marts!
CREATE INDEX IF NOT EXISTS idx_core_estban_dez_mun
    ON core.fato_estban_agencia (ano, id_municipio, cnpj)
    WHERE mes = 12 AND id_municipio IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_core_estban_mun_data
    ON core.fato_estban_agencia (id_municipio, data_base)
    WHERE id_municipio IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_core_estban_cnpj_ano
    ON core.fato_estban_agencia (cnpj, ano);

-- 2.3 Fato MDCR Contratos por Município (data/interim/mdcr_contratos_municipio_2013_2023.parquet)
-- Linhas esparsas da API BCB (separadas por finalidade na mesma chave) são consolidadas na carga.
CREATE TABLE IF NOT EXISTS core.fato_mdcr_contratos_municipio (
    data_base            DATE             NOT NULL REFERENCES core.dim_tempo (data_base),
    ano_prodes           SMALLINT         NOT NULL,
    id_municipio         CHAR(7)          NOT NULL REFERENCES core.dim_municipio (id_municipio),
    cd_atividade         CHAR(1)          NOT NULL REFERENCES core.dim_atividade (cd_atividade),
    cd_programa          VARCHAR(4)       NOT NULL,
    cd_subprograma       VARCHAR(6)       NOT NULL,
    fonte_id             SMALLINT         NOT NULL REFERENCES core.dim_fonte_recurso (fonte_id),
    qtd_custeio          BIGINT           NOT NULL DEFAULT 0,
    vl_custeio           NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_investimento     BIGINT           NOT NULL DEFAULT 0,
    vl_investimento      NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_comercializacao  BIGINT           NOT NULL DEFAULT 0,
    vl_comercializacao   NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_industrializacao BIGINT           NOT NULL DEFAULT 0,
    vl_industrializacao  NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_custeio         DOUBLE PRECISION NOT NULL DEFAULT 0,
    area_investimento    DOUBLE PRECISION NOT NULL DEFAULT 0,
    qtd_total            BIGINT           NOT NULL DEFAULT 0,
    vl_total             NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_total           DOUBLE PRECISION NOT NULL DEFAULT 0,
    PRIMARY KEY (data_base, id_municipio, cd_atividade, cd_programa, cd_subprograma, fonte_id),
    FOREIGN KEY (cd_programa, cd_subprograma)
        REFERENCES core.dim_subprograma (cd_programa, cd_subprograma)
);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_mun_prodes
    ON core.fato_mdcr_contratos_municipio (ano_prodes, id_municipio);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_mun_fonte
    ON core.fato_mdcr_contratos_municipio (fonte_id, ano_prodes);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_mun_prog
    ON core.fato_mdcr_contratos_municipio (cd_programa, ano_prodes);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_mun_data_brin
    ON core.fato_mdcr_contratos_municipio USING BRIN (data_base);

-- 2.4 Fato MDCR Produto por Município — Unifica Custeio ('C') e Investimento ('I')
-- Origem: mdcr_custeio_municipio_produto + mdcr_investimento_municipio_produto
CREATE TABLE IF NOT EXISTS core.fato_mdcr_produto_municipio (
    data_base            DATE             NOT NULL REFERENCES core.dim_tempo (data_base),
    ano_prodes           SMALLINT         NOT NULL,
    finalidade           CHAR(1)          NOT NULL CHECK (finalidade IN ('C', 'I')),
    id_municipio         CHAR(7)          NOT NULL REFERENCES core.dim_municipio (id_municipio),
    cd_atividade         CHAR(1)          NOT NULL REFERENCES core.dim_atividade (cd_atividade),
    cd_produto           VARCHAR(6)       NOT NULL REFERENCES core.dim_produto (cd_produto),
    cd_modalidade        VARCHAR(4)       NOT NULL,
    cd_tipo_seguro       VARCHAR(4)       NOT NULL,
    cd_programa          VARCHAR(4)       NOT NULL,
    cd_subprograma       VARCHAR(6)       NOT NULL,
    fonte_id             SMALLINT         NOT NULL REFERENCES core.dim_fonte_recurso (fonte_id),
    vl_operacao          NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_operacao        DOUBLE PRECISION NOT NULL DEFAULT 0,
    PRIMARY KEY (
        data_base, finalidade, id_municipio, cd_atividade, cd_produto,
        cd_modalidade, cd_tipo_seguro, cd_programa, cd_subprograma, fonte_id
    ),
    FOREIGN KEY (cd_programa, cd_subprograma)
        REFERENCES core.dim_subprograma (cd_programa, cd_subprograma)
);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_prod_fin_prodes
    ON core.fato_mdcr_produto_municipio (finalidade, ano_prodes, id_municipio);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_prod_produto
    ON core.fato_mdcr_produto_municipio (cd_produto, finalidade, ano_prodes);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_prod_data_brin
    ON core.fato_mdcr_produto_municipio USING BRIN (data_base);

-- 2.5 Fato MDCR por Faixa de Valor × UF (mdcr_faixa_uf_2013_2023.parquet)
CREATE TABLE IF NOT EXISTS core.fato_mdcr_faixa_uf (
    data_base            DATE             NOT NULL REFERENCES core.dim_tempo (data_base),
    ano_prodes           SMALLINT         NOT NULL,
    sigla_uf             CHAR(2)          NOT NULL REFERENCES core.dim_uf (sigla_uf),
    faixa_idx            SMALLINT         NOT NULL REFERENCES core.dim_faixa_valor (faixa_idx),
    cd_atividade         CHAR(1)          NOT NULL REFERENCES core.dim_atividade (cd_atividade),
    cd_programa          VARCHAR(4)       NOT NULL,
    cd_subprograma       VARCHAR(6)       NOT NULL,
    fonte_id             SMALLINT         NOT NULL REFERENCES core.dim_fonte_recurso (fonte_id),
    qtd_custeio          BIGINT           NOT NULL DEFAULT 0,
    vl_custeio           NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_investimento     BIGINT           NOT NULL DEFAULT 0,
    vl_investimento      NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_comercializacao  BIGINT           NOT NULL DEFAULT 0,
    vl_comercializacao   NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_industrializacao BIGINT           NOT NULL DEFAULT 0,
    vl_industrializacao  NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_custeio         DOUBLE PRECISION NOT NULL DEFAULT 0,
    area_investimento    DOUBLE PRECISION NOT NULL DEFAULT 0,
    qtd_total            BIGINT           NOT NULL DEFAULT 0,
    vl_total             NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_total           DOUBLE PRECISION NOT NULL DEFAULT 0,
    PRIMARY KEY (data_base, sigla_uf, faixa_idx, cd_atividade, cd_programa, cd_subprograma, fonte_id),
    FOREIGN KEY (cd_programa, cd_subprograma)
        REFERENCES core.dim_subprograma (cd_programa, cd_subprograma)
);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_faixa_prodes
    ON core.fato_mdcr_faixa_uf (ano_prodes, faixa_idx, sigla_uf);

-- 2.6 Fato MDCR por Fonte de Recurso × Instituição Financeira (Nacional — mdcr_fonte_recursos_if)
CREATE TABLE IF NOT EXISTS core.fato_mdcr_fonte_if (
    data_base            DATE             NOT NULL REFERENCES core.dim_tempo (data_base),
    ano_prodes           SMALLINT         NOT NULL,
    cnpj                 CHAR(8)          NOT NULL REFERENCES core.dim_instituicao (cnpj),
    cd_atividade         CHAR(1)          NOT NULL REFERENCES core.dim_atividade (cd_atividade),
    fonte_id             SMALLINT         NOT NULL REFERENCES core.dim_fonte_recurso (fonte_id),
    cd_programa          VARCHAR(4)       NOT NULL,
    cd_subprograma       VARCHAR(6)       NOT NULL,
    qtd_custeio          BIGINT           NOT NULL DEFAULT 0,
    vl_custeio           NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_investimento     BIGINT           NOT NULL DEFAULT 0,
    vl_investimento      NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_comercializacao  BIGINT           NOT NULL DEFAULT 0,
    vl_comercializacao   NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_industrializacao BIGINT           NOT NULL DEFAULT 0,
    vl_industrializacao  NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_custeio         DOUBLE PRECISION NOT NULL DEFAULT 0,
    area_investimento    DOUBLE PRECISION NOT NULL DEFAULT 0,
    qtd_total            BIGINT           NOT NULL DEFAULT 0,
    vl_total             NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_total           DOUBLE PRECISION NOT NULL DEFAULT 0,
    PRIMARY KEY (data_base, cnpj, cd_atividade, fonte_id, cd_programa, cd_subprograma),
    FOREIGN KEY (cd_programa, cd_subprograma)
        REFERENCES core.dim_subprograma (cd_programa, cd_subprograma)
);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_fonte_if_cnpj
    ON core.fato_mdcr_fonte_if (cnpj, ano_prodes);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_fonte_if_fonte
    ON core.fato_mdcr_fonte_if (fonte_id, ano_prodes);

-- 2.7 Fato MDCR por Programa / Subprograma × UF (mdcr_programa_subprograma_uf)
CREATE TABLE IF NOT EXISTS core.fato_mdcr_programa_uf (
    data_base            DATE             NOT NULL REFERENCES core.dim_tempo (data_base),
    ano_prodes           SMALLINT         NOT NULL,
    sigla_uf             CHAR(2)          NOT NULL REFERENCES core.dim_uf (sigla_uf),
    cd_atividade         CHAR(1)          NOT NULL REFERENCES core.dim_atividade (cd_atividade),
    cd_programa          VARCHAR(4)       NOT NULL,
    cd_subprograma       VARCHAR(6)       NOT NULL,
    fonte_id             SMALLINT         NOT NULL REFERENCES core.dim_fonte_recurso (fonte_id),
    qtd_custeio          BIGINT           NOT NULL DEFAULT 0,
    vl_custeio           NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_investimento     BIGINT           NOT NULL DEFAULT 0,
    vl_investimento      NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_comercializacao  BIGINT           NOT NULL DEFAULT 0,
    vl_comercializacao   NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_industrializacao BIGINT           NOT NULL DEFAULT 0,
    vl_industrializacao  NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_custeio         DOUBLE PRECISION NOT NULL DEFAULT 0,
    area_investimento    DOUBLE PRECISION NOT NULL DEFAULT 0,
    qtd_total            BIGINT           NOT NULL DEFAULT 0,
    vl_total             NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_total           DOUBLE PRECISION NOT NULL DEFAULT 0,
    PRIMARY KEY (data_base, sigla_uf, cd_atividade, cd_programa, cd_subprograma, fonte_id),
    FOREIGN KEY (cd_programa, cd_subprograma)
        REFERENCES core.dim_subprograma (cd_programa, cd_subprograma)
);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_prog_uf_prodes
    ON core.fato_mdcr_programa_uf (ano_prodes, cd_programa, sigla_uf);

-- 2.8 Fato MDCR por Segmento / Instituição Financeira × UF (mdcr_segmento_if_uf)
CREATE TABLE IF NOT EXISTS core.fato_mdcr_segmento_if_uf (
    data_base            DATE             NOT NULL REFERENCES core.dim_tempo (data_base),
    ano_prodes           SMALLINT         NOT NULL,
    sigla_uf             CHAR(2)          NOT NULL REFERENCES core.dim_uf (sigla_uf),
    cnpj                 CHAR(8)          NOT NULL REFERENCES core.dim_instituicao (cnpj),
    cd_atividade         CHAR(1)          NOT NULL REFERENCES core.dim_atividade (cd_atividade),
    cd_programa          VARCHAR(4)       NOT NULL,
    cd_subprograma       VARCHAR(6)       NOT NULL,
    fonte_id             SMALLINT         NOT NULL REFERENCES core.dim_fonte_recurso (fonte_id),
    qtd_custeio          BIGINT           NOT NULL DEFAULT 0,
    vl_custeio           NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_investimento     BIGINT           NOT NULL DEFAULT 0,
    vl_investimento      NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_comercializacao  BIGINT           NOT NULL DEFAULT 0,
    vl_comercializacao   NUMERIC(16,2)    NOT NULL DEFAULT 0,
    qtd_industrializacao BIGINT           NOT NULL DEFAULT 0,
    vl_industrializacao  NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_custeio         DOUBLE PRECISION NOT NULL DEFAULT 0,
    area_investimento    DOUBLE PRECISION NOT NULL DEFAULT 0,
    qtd_total            BIGINT           NOT NULL DEFAULT 0,
    vl_total             NUMERIC(16,2)    NOT NULL DEFAULT 0,
    area_total           DOUBLE PRECISION NOT NULL DEFAULT 0,
    PRIMARY KEY (data_base, sigla_uf, cnpj, cd_atividade, cd_programa, cd_subprograma, fonte_id),
    FOREIGN KEY (cd_programa, cd_subprograma)
        REFERENCES core.dim_subprograma (cd_programa, cd_subprograma)
);

CREATE INDEX IF NOT EXISTS idx_core_mdcr_seg_uf_prodes
    ON core.fato_mdcr_segmento_if_uf (ano_prodes, sigla_uf, cnpj);

  
-- 3. AUDITORIA & PROVENIÊNCIA DE CARGAS DO PIPELINE (core.etl_carga_log)
  

CREATE TABLE IF NOT EXISTS core.etl_carga_log (
    carga_id         BIGSERIAL        PRIMARY KEY,
    batch_id         TEXT             NOT NULL,
    tabela_destino   TEXT             NOT NULL,
    arquivo_origem   TEXT             NOT NULL,
    arquivo_sha256   CHAR(64),
    linhas_carregadas BIGINT          NOT NULL DEFAULT 0,
    volume_brl       NUMERIC(18,2),
    duracao_ms       INTEGER          NOT NULL DEFAULT 0,
    status           TEXT             NOT NULL CHECK (status IN ('ok', 'erro')),
    observacao       TEXT,
    carregado_em     TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_core_etl_log_batch
    ON core.etl_carga_log (batch_id, carregado_em DESC);
