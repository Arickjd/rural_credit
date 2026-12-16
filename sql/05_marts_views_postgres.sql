  
-- PICD — Camada Analítica (`marts`) Derivada 100% em SQL a partir de `core`
-- PostgreSQL 15+
--
-- Não requer carga de arquivos de `data/marts/`: todas as visões materializadas
-- são recalculadas diretamente dentro do PostgreSQL a partir das tabelas
-- normalizadas em `core.*`, garantindo fonte única de verdade e compatibilidade
-- 1:1 com `src/db/postgres.py`, API REST v1, Agente IA e Servidor MCP.
--
-- Atualização após nova carga do pipeline:
--     SELECT marts.refresh_all(TRUE);   -- CONCURRENTLY (sem bloquear leituras)
  

CREATE SCHEMA IF NOT EXISTS marts;

  
-- 1. marts.dim_municipio (Materialized View — compatível com PostgresRepository)
  
CREATE MATERIALIZED VIEW IF NOT EXISTS marts.dim_municipio AS
WITH ultimo_ano_prodes AS (
    SELECT MAX(ano) AS max_ano FROM core.fato_prodes_bioma
),
prodes_ultimo AS (
    SELECT
        p.id_municipio,
        SUM(p.area_total_km2) AS area_total_km2,
        COUNT(DISTINCT p.bioma_id)::SMALLINT AS n_biomas
    FROM core.fato_prodes_bioma p
    CROSS JOIN ultimo_ano_prodes u
    WHERE p.ano = u.max_ano
    GROUP BY p.id_municipio
),
bioma_pred AS (
    SELECT DISTINCT ON (p.id_municipio)
        p.id_municipio,
        b.nome_bioma AS bioma_predominante
    FROM core.fato_prodes_bioma p
    JOIN core.dim_bioma b ON b.bioma_id = p.bioma_id
    CROSS JOIN ultimo_ano_prodes u
    WHERE p.ano = u.max_ano
    ORDER BY p.id_municipio, p.area_total_km2 DESC, b.bioma_id ASC
)
SELECT
    m.id_municipio,
    m.nome,
    m.sigla_uf,
    m.amazonia_legal,
    pu.area_total_km2,
    bp.bioma_predominante,
    pu.n_biomas,
    m.atualizado_em
FROM core.dim_municipio m
LEFT JOIN prodes_ultimo pu ON pu.id_municipio = m.id_municipio
LEFT JOIN bioma_pred bp    ON bp.id_municipio = m.id_municipio
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS uq_marts_dim_municipio_pk
    ON marts.dim_municipio (id_municipio);

CREATE INDEX IF NOT EXISTS idx_marts_dim_municipio_uf
    ON marts.dim_municipio (sigla_uf);

CREATE INDEX IF NOT EXISTS idx_marts_dim_municipio_amz
    ON marts.dim_municipio (amazonia_legal, sigla_uf);

  
-- 2. marts.fato_prodes_municipal (Amazônia Legal — Estoque + Fluxo 1ª Diferença)
  
CREATE MATERIALIZED VIEW IF NOT EXISTS marts.fato_prodes_municipal AS
WITH ultimo_ano_al AS (
    SELECT MAX(p.ano) AS max_ano
    FROM core.fato_prodes_bioma p
    JOIN core.dim_municipio m ON m.id_municipio = p.id_municipio
    WHERE m.amazonia_legal = TRUE
),
bioma_pred_al AS (
    SELECT DISTINCT ON (p.id_municipio)
        p.id_municipio,
        b.nome_bioma AS bioma_predominante
    FROM core.fato_prodes_bioma p
    JOIN core.dim_municipio m ON m.id_municipio = p.id_municipio
    JOIN core.dim_bioma b     ON b.bioma_id = p.bioma_id
    CROSS JOIN ultimo_ano_al u
    WHERE m.amazonia_legal = TRUE
      AND p.ano = u.max_ano
    ORDER BY p.id_municipio, p.area_total_km2 DESC, b.bioma_id ASC
),
agg_mun AS (
    SELECT
        p.ano,
        p.id_municipio,
        COUNT(DISTINCT p.bioma_id)::SMALLINT AS n_biomas,
        SUM(p.area_total_km2)                AS area_total_km2,
        SUM(p.desmatado_km2)                 AS desmatado_km2,
        GREATEST(SUM(COALESCE(p.vegetacao_natural_km2, 0.0)), 0.0) AS vegetacao_natural_km2,
        SUM(COALESCE(p.nao_vegetacao_natural_km2, 0.0))            AS nao_vegetacao_natural_km2,
        SUM(COALESCE(p.hidrografia_km2, 0.0))                      AS hidrografia_km2,
        SUM(CASE WHEN b.grupo_bioma = 'amazonia' THEN p.desmatado_km2 ELSE 0.0 END) AS desmatado_amazonia_km2,
        SUM(CASE WHEN b.grupo_bioma = 'cerrado'  THEN p.desmatado_km2 ELSE 0.0 END) AS desmatado_cerrado_km2,
        SUM(CASE WHEN b.grupo_bioma = 'outros'   THEN p.desmatado_km2 ELSE 0.0 END) AS desmatado_outros_km2
    FROM core.fato_prodes_bioma p
    JOIN core.dim_municipio m ON m.id_municipio = p.id_municipio
    JOIN core.dim_bioma b     ON b.bioma_id = p.bioma_id
    WHERE m.amazonia_legal = TRUE
    GROUP BY p.ano, p.id_municipio
)
SELECT
    a.ano,
    a.id_municipio,
    bp.bioma_predominante,
    a.n_biomas,
    a.area_total_km2,
    a.desmatado_km2,
    (a.desmatado_km2 - LAG(a.desmatado_km2) OVER (PARTITION BY a.id_municipio ORDER BY a.ano))
        AS incremento_km2,
    COALESCE(LEAST(GREATEST(100.0 * a.desmatado_km2 / NULLIF(a.area_total_km2, 0.0), 0.0), 100.0), 0.0)
        AS pct_desmatado,
    a.vegetacao_natural_km2,
    LEAST(GREATEST(100.0 * a.vegetacao_natural_km2 / NULLIF(a.area_total_km2, 0.0), 0.0), 100.0)
        AS pct_vegetacao_natural,
    a.nao_vegetacao_natural_km2,
    a.hidrografia_km2,
    a.desmatado_amazonia_km2,
    a.desmatado_cerrado_km2,
    a.desmatado_outros_km2,
    (a.desmatado_amazonia_km2 - LAG(a.desmatado_amazonia_km2) OVER (PARTITION BY a.id_municipio ORDER BY a.ano))
        AS incremento_amazonia_km2,
    (a.desmatado_cerrado_km2  - LAG(a.desmatado_cerrado_km2)  OVER (PARTITION BY a.id_municipio ORDER BY a.ano))
        AS incremento_cerrado_km2
FROM agg_mun a
LEFT JOIN bioma_pred_al bp ON bp.id_municipio = a.id_municipio
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS uq_marts_prodes_mun_pk
    ON marts.fato_prodes_municipal (ano, id_municipio);

CREATE INDEX IF NOT EXISTS idx_marts_prodes_mun_ano_inc
    ON marts.fato_prodes_municipal (ano, incremento_km2 DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_marts_prodes_mun_bioma
    ON marts.fato_prodes_municipal (bioma_predominante, ano);

  
-- 3. marts.fato_prodes_anual (Série Anual Consolidada da Amazônia Legal)
  
CREATE MATERIALIZED VIEW IF NOT EXISTS marts.fato_prodes_anual AS
WITH anual AS (
    SELECT
        ano,
        COUNT(DISTINCT id_municipio)::INTEGER AS municipios_monitorados,
        SUM(area_total_km2)                   AS area_total_km2,
        SUM(desmatado_km2)                    AS desmatado_km2,
        CASE
            WHEN COUNT(incremento_km2) > 0 THEN SUM(incremento_km2)
            ELSE NULL
        END AS incremento_km2,
        CASE
            WHEN COUNT(incremento_amazonia_km2) > 0 THEN SUM(incremento_amazonia_km2)
            ELSE NULL
        END AS incremento_amazonia_km2,
        CASE
            WHEN COUNT(incremento_cerrado_km2) > 0 THEN SUM(incremento_cerrado_km2)
            ELSE NULL
        END AS incremento_cerrado_km2,
        SUM(vegetacao_natural_km2) AS vegetacao_natural_km2,
        COALESCE(100.0 * SUM(desmatado_km2) / NULLIF(SUM(area_total_km2), 0.0), 0.0) AS pct_desmatado
    FROM marts.fato_prodes_municipal
    GROUP BY ano
)
SELECT
    ano,
    municipios_monitorados,
    area_total_km2,
    desmatado_km2,
    incremento_km2,
    incremento_amazonia_km2,
    incremento_cerrado_km2,
    vegetacao_natural_km2,
    pct_desmatado,
    CASE
        WHEN LAG(incremento_km2) OVER (ORDER BY ano) > 0 AND incremento_km2 IS NOT NULL
        THEN 100.0 * (incremento_km2 - LAG(incremento_km2) OVER (ORDER BY ano))
                   / LAG(incremento_km2) OVER (ORDER BY ano)
        ELSE NULL
    END AS variacao_incremento_pct
FROM anual
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS uq_marts_prodes_anual_pk
    ON marts.fato_prodes_anual (ano);

  
-- 4. marts.fato_estban_municipal (Posição Dezembro na Amazônia Legal)
  
CREATE MATERIALIZED VIEW IF NOT EXISTS marts.fato_estban_municipal AS
WITH dec_al AS (
    SELECT
        e.ano,
        e.id_municipio,
        e.cnpj,
        e.agencia,
        i.banco_curto,
        i.tipo_instituicao,
        e.credito_rural_total::DOUBLE PRECISION       AS credito_rural_brl,
        e.verbete_160_credito_total::DOUBLE PRECISION AS credito_total_brl,
        e.verbete_167_agroindustrial::DOUBLE PRECISION AS credito_agroindustrial_brl
    FROM core.fato_estban_agencia e
    JOIN core.dim_municipio m   ON m.id_municipio = e.id_municipio
    JOIN core.dim_instituicao i ON i.cnpj = e.cnpj
    WHERE e.mes = 12
      AND m.amazonia_legal = TRUE
),
agg_mun AS (
    SELECT
        ano,
        id_municipio,
        COUNT(DISTINCT agencia)::SMALLINT AS n_agencias,
        COUNT(DISTINCT cnpj)::SMALLINT    AS n_instituicoes,
        SUM(credito_rural_brl)            AS credito_rural_brl,
        SUM(credito_total_brl)            AS credito_total_brl,
        SUM(credito_agroindustrial_brl)   AS credito_agroindustrial_brl,
        SUM(CASE WHEN tipo_instituicao = 'publico' THEN credito_rural_brl ELSE 0.0 END) AS credito_publico_brl,
        SUM(CASE WHEN tipo_instituicao <> 'publico' THEN credito_rural_brl ELSE 0.0 END) AS credito_privado_brl
    FROM dec_al
    GROUP BY ano, id_municipio
),
top_banco AS (
    SELECT DISTINCT ON (ano, id_municipio)
        ano,
        id_municipio,
        banco_curto AS principal_instituicao,
        SUM(credito_rural_brl) AS principal_instituicao_brl
    FROM dec_al
    WHERE credito_rural_brl > 0
    GROUP BY ano, id_municipio, banco_curto
    ORDER BY ano, id_municipio, SUM(credito_rural_brl) DESC, banco_curto ASC
)
SELECT
    p.ano,
    p.id_municipio,
    COALESCE(a.n_agencias, 0)::SMALLINT          AS n_agencias,
    COALESCE(a.n_instituicoes, 0)::SMALLINT      AS n_instituicoes,
    (COALESCE(a.credito_rural_brl, 0.0) > 0.0)   AS tem_agencia_rural,
    COALESCE(a.credito_rural_brl, 0.0)           AS credito_rural_brl,
    COALESCE(a.credito_total_brl, 0.0)           AS credito_total_brl,
    COALESCE(a.credito_agroindustrial_brl, 0.0)  AS credito_agroindustrial_brl,
    COALESCE(a.credito_publico_brl, 0.0)         AS credito_publico_brl,
    COALESCE(a.credito_privado_brl, 0.0)         AS credito_privado_brl,
    CASE
        WHEN COALESCE(a.credito_total_brl, 0.0) > 0.0
        THEN 100.0 * COALESCE(a.credito_rural_brl, 0.0) / a.credito_total_brl
        ELSE NULL
    END AS pct_rural_no_total,
    CASE
        WHEN COALESCE(a.credito_rural_brl, 0.0) > 0.0
        THEN 100.0 * COALESCE(a.credito_publico_brl, 0.0) / a.credito_rural_brl
        ELSE NULL
    END AS pct_publico,
    tb.principal_instituicao,
    tb.principal_instituicao_brl,
    CASE
        WHEN COALESCE(a.credito_rural_brl, 0.0) > 0.0 AND tb.principal_instituicao_brl IS NOT NULL
        THEN 100.0 * tb.principal_instituicao_brl / a.credito_rural_brl
        ELSE NULL
    END AS principal_instituicao_pct
FROM marts.fato_prodes_municipal p
LEFT JOIN agg_mun a    ON a.ano = p.ano AND a.id_municipio = p.id_municipio
LEFT JOIN top_banco tb ON tb.ano = p.ano AND tb.id_municipio = p.id_municipio
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS uq_marts_estban_mun_pk
    ON marts.fato_estban_municipal (ano, id_municipio);

CREATE INDEX IF NOT EXISTS idx_marts_estban_mun_ano_rural
    ON marts.fato_estban_municipal (ano, credito_rural_brl DESC);

  
-- 5. marts.fato_estban_instituicao (Ranking & Exposição por Banco — Dezembro AL)
  
CREATE MATERIALIZED VIEW IF NOT EXISTS marts.fato_estban_instituicao AS
WITH bank_mun AS (
    SELECT
        e.ano,
        e.cnpj,
        i.banco_curto,
        CASE WHEN i.tipo_instituicao = 'publico' THEN 'publico' ELSE 'privado' END AS tipo_instituicao,
        e.id_municipio,
        COUNT(DISTINCT e.agencia)::INTEGER             AS n_agencias,
        SUM(e.credito_rural_total)::DOUBLE PRECISION   AS credito_rural_brl,
        SUM(e.verbete_160_credito_total)::DOUBLE PRECISION AS credito_total_brl,
        p.incremento_km2
    FROM core.fato_estban_agencia e
    JOIN core.dim_municipio m        ON m.id_municipio = e.id_municipio
    JOIN core.dim_instituicao i      ON i.cnpj = e.cnpj
    LEFT JOIN marts.fato_prodes_municipal p
      ON p.ano = e.ano AND p.id_municipio = e.id_municipio
    WHERE e.mes = 12
      AND m.amazonia_legal = TRUE
    GROUP BY e.ano, e.cnpj, i.banco_curto, i.tipo_instituicao, e.id_municipio, p.incremento_km2
),
agg_bank AS (
    SELECT
        ano,
        cnpj,
        banco_curto,
        tipo_instituicao,
        SUM(n_agencias)::INTEGER AS n_agencias,
        COUNT(DISTINCT CASE WHEN credito_rural_brl > 0 THEN id_municipio END)::INTEGER AS n_municipios_rural,
        SUM(credito_rural_brl) AS credito_rural_brl,
        SUM(credito_total_brl) AS credito_total_brl,
        CASE WHEN COUNT(incremento_km2) > 0
             THEN SUM(CASE WHEN incremento_km2 > 0 THEN credito_rural_brl ELSE 0.0 END)
             ELSE NULL END AS exp_gt0_brl,
        CASE WHEN COUNT(incremento_km2) > 0
             THEN SUM(CASE WHEN incremento_km2 >= 10 THEN credito_rural_brl ELSE 0.0 END)
             ELSE NULL END AS exp_ge10_brl,
        CASE WHEN COUNT(incremento_km2) > 0
             THEN SUM(CASE WHEN incremento_km2 >= 50 THEN credito_rural_brl ELSE 0.0 END)
             ELSE NULL END AS exp_ge50_brl
    FROM bank_mun
    GROUP BY ano, cnpj, banco_curto, tipo_instituicao
    HAVING SUM(credito_rural_brl) > 0
)
SELECT
    ano,
    cnpj,
    banco_curto,
    tipo_instituicao,
    n_agencias,
    n_municipios_rural,
    credito_rural_brl,
    credito_total_brl,
    exp_gt0_brl,
    exp_ge10_brl,
    exp_ge50_brl,
    CASE WHEN credito_rural_brl > 0 AND exp_gt0_brl IS NOT NULL
         THEN 100.0 * exp_gt0_brl / credito_rural_brl ELSE NULL END AS pct_exp_gt0,
    CASE WHEN credito_rural_brl > 0 AND exp_ge10_brl IS NOT NULL
         THEN 100.0 * exp_ge10_brl / credito_rural_brl ELSE NULL END AS pct_exp_ge10,
    CASE WHEN credito_rural_brl > 0 AND exp_ge50_brl IS NOT NULL
         THEN 100.0 * exp_ge50_brl / credito_rural_brl ELSE NULL END AS pct_exp_ge50
FROM agg_bank
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS uq_marts_estban_inst_pk
    ON marts.fato_estban_instituicao (ano, cnpj);

CREATE INDEX IF NOT EXISTS idx_marts_estban_inst_tipo_ano
    ON marts.fato_estban_instituicao (tipo_instituicao, ano);

  
-- 6. marts.fato_mdcr_municipal (Painel Integrado MDCR × PRODES por Ciclo PRODES)
  
CREATE MATERIALIZED VIEW IF NOT EXISTS marts.fato_mdcr_municipal AS
WITH prodes_win AS (
    SELECT
        p.ano,
        p.id_municipio,
        p.area_total_km2,
        p.incremento_km2,
        CASE
            WHEN p.area_total_km2 > 0 AND p.incremento_km2 IS NOT NULL
            THEN 100.0 * p.incremento_km2 / p.area_total_km2
            ELSE NULL
        END AS pct_area_desm_ano,
        CASE
            WHEN COUNT(p.incremento_km2) OVER (
                PARTITION BY p.id_municipio ORDER BY p.ano ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
            ) = 3
            THEN SUM(p.incremento_km2) OVER (
                PARTITION BY p.id_municipio ORDER BY p.ano ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
            )
            ELSE NULL
        END AS incremento_3a_km2
    FROM marts.fato_prodes_municipal p
),
mdcr_agg AS (
    SELECT
        f.ano_prodes                                  AS ano,
        f.id_municipio,
        SUM(f.vl_total)::NUMERIC(16,2)                AS mdcr_vl_total,
        SUM(f.qtd_total)::BIGINT                      AS mdcr_qtd_total,
        SUM(f.vl_custeio)::NUMERIC(16,2)              AS mdcr_vl_custeio,
        SUM(f.qtd_custeio)::BIGINT                    AS mdcr_qtd_custeio,
        SUM(f.vl_investimento)::NUMERIC(16,2)         AS mdcr_vl_investimento,
        SUM(f.qtd_investimento)::BIGINT               AS mdcr_qtd_investimento,
        SUM(f.vl_comercializacao)::NUMERIC(16,2)      AS mdcr_vl_comercializacao,
        SUM(f.qtd_comercializacao)::BIGINT            AS mdcr_qtd_comercializacao,
        SUM(f.vl_industrializacao)::NUMERIC(16,2)     AS mdcr_vl_industrializacao,
        SUM(f.qtd_industrializacao)::BIGINT           AS mdcr_qtd_industrializacao,
        SUM(CASE WHEN f.cd_atividade = '1' THEN f.vl_total ELSE 0 END)::NUMERIC(16,2) AS mdcr_vl_agricola,
        SUM(CASE WHEN f.cd_atividade = '2' THEN f.vl_total ELSE 0 END)::NUMERIC(16,2) AS mdcr_vl_pecuaria,
        SUM(CASE WHEN fr.regime_fonte LIKE 'Não Controlada%' THEN f.vl_total ELSE 0 END)::NUMERIC(16,2)
            AS mdcr_vl_nao_controlado,
        SUM(CASE WHEN fr.regime_fonte = 'Não Controlada — LCA (Livre)' THEN f.vl_total ELSE 0 END)::NUMERIC(16,2)
            AS mdcr_vl_lca_livre
    FROM core.fato_mdcr_contratos_municipio f
    JOIN core.dim_municipio m     ON m.id_municipio = f.id_municipio
    JOIN core.dim_fonte_recurso fr ON fr.fonte_id = f.fonte_id
    WHERE m.amazonia_legal = TRUE
    GROUP BY f.ano_prodes, f.id_municipio
)
SELECT
    pw.ano,
    pw.id_municipio,
    pw.incremento_km2,
    pw.pct_area_desm_ano,
    pw.incremento_3a_km2,
    COALESCE(ma.mdcr_vl_total, 0)::NUMERIC(16,2)            AS mdcr_vl_total,
    COALESCE(ma.mdcr_qtd_total, 0)::BIGINT                  AS mdcr_qtd_total,
    COALESCE(ma.mdcr_vl_custeio, 0)::NUMERIC(16,2)          AS mdcr_vl_custeio,
    COALESCE(ma.mdcr_qtd_custeio, 0)::BIGINT                AS mdcr_qtd_custeio,
    COALESCE(ma.mdcr_vl_investimento, 0)::NUMERIC(16,2)     AS mdcr_vl_investimento,
    COALESCE(ma.mdcr_qtd_investimento, 0)::BIGINT           AS mdcr_qtd_investimento,
    COALESCE(ma.mdcr_vl_comercializacao, 0)::NUMERIC(16,2)  AS mdcr_vl_comercializacao,
    COALESCE(ma.mdcr_qtd_comercializacao, 0)::BIGINT        AS mdcr_qtd_comercializacao,
    COALESCE(ma.mdcr_vl_industrializacao, 0)::NUMERIC(16,2) AS mdcr_vl_industrializacao,
    COALESCE(ma.mdcr_qtd_industrializacao, 0)::BIGINT       AS mdcr_qtd_industrializacao,
    COALESCE(ma.mdcr_vl_agricola, 0)::NUMERIC(16,2)         AS mdcr_vl_agricola,
    COALESCE(ma.mdcr_vl_pecuaria, 0)::NUMERIC(16,2)         AS mdcr_vl_pecuaria,
    COALESCE(ma.mdcr_vl_nao_controlado, 0)::NUMERIC(16,2)   AS mdcr_vl_nao_controlado,
    COALESCE(ma.mdcr_vl_lca_livre, 0)::NUMERIC(16,2)        AS mdcr_vl_lca_livre,
    (pw.incremento_km2 > 0)                                 AS exp_gt0,
    (pw.incremento_km2 >= 1)                                AS exp_ge1,
    (pw.incremento_km2 >= 10)                               AS exp_ge10,
    (pw.incremento_km2 >= 25)                               AS exp_ge25,
    (pw.incremento_km2 >= 50)                               AS exp_ge50,
    (pw.pct_area_desm_ano >= 0.25)                          AS exp_pct025,
    (pw.incremento_3a_km2 >= 10)                            AS exp_3a_ge10
FROM prodes_win pw
LEFT JOIN mdcr_agg ma ON ma.ano = pw.ano AND ma.id_municipio = pw.id_municipio
WHERE pw.incremento_km2 IS NOT NULL
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS uq_marts_mdcr_mun_pk
    ON marts.fato_mdcr_municipal (ano, id_municipio);

CREATE INDEX IF NOT EXISTS idx_marts_mdcr_mun_exp10
    ON marts.fato_mdcr_municipal (ano, exp_ge10, mdcr_vl_total DESC);

  
-- 7. marts.vw_exposicao_municipal (View consumida por src/db/postgres.py)
  
CREATE OR REPLACE VIEW marts.vw_exposicao_municipal AS
SELECT
    p.ano,
    p.id_municipio,
    m.nome                                               AS municipio,
    m.sigla_uf,
    m.amazonia_legal,
    COALESCE(p.bioma_predominante, m.bioma_predominante) AS bioma_predominante,
    p.area_total_km2,
    p.desmatado_km2,
    p.incremento_km2,
    p.pct_desmatado,
    COALESCE(e.n_agencias, 0)                            AS n_agencias,
    COALESCE(e.tem_agencia_rural, FALSE)                 AS tem_agencia_rural,
    COALESCE(e.credito_rural_brl, 0)                     AS credito_rural_brl,
    COALESCE(e.credito_publico_brl, 0)                   AS credito_publico_brl,
    COALESCE(e.credito_privado_brl, 0)                   AS credito_privado_brl,
    COALESCE(e.credito_total_brl, 0)                     AS credito_total_brl,
    e.pct_rural_no_total,
    e.principal_instituicao
FROM marts.fato_prodes_municipal p
JOIN marts.dim_municipio m
  ON m.id_municipio = p.id_municipio
LEFT JOIN marts.fato_estban_municipal e
  ON e.ano = p.ano
 AND e.id_municipio = p.id_municipio;

  
-- 8. Função utilitária de atualização em ordem de dependência
  
CREATE OR REPLACE FUNCTION marts.refresh_all(p_concurrent BOOLEAN DEFAULT FALSE)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
    v_mv TEXT;
    v_populated BOOLEAN;
    v_views TEXT[] := ARRAY[
        'dim_municipio',
        'fato_prodes_municipal',
        'fato_prodes_anual',
        'fato_estban_municipal',
        'fato_estban_instituicao',
        'fato_mdcr_municipal'
    ];
BEGIN
    FOREACH v_mv IN ARRAY v_views LOOP
        SELECT ispopulated INTO v_populated
        FROM pg_matviews
        WHERE schemaname = 'marts' AND matviewname = v_mv;

        IF p_concurrent AND COALESCE(v_populated, FALSE) THEN
            EXECUTE format('REFRESH MATERIALIZED VIEW CONCURRENTLY marts.%I', v_mv);
        ELSE
            EXECUTE format('REFRESH MATERIALIZED VIEW marts.%I', v_mv);
        END IF;
    END LOOP;
END;
$$;
