# Modelagem Relacional PostgreSQL & Deploy (VPS + Coolify)

Documentação da arquitetura do banco de dados **PostgreSQL 15+ (PostGIS-ready)** do projeto, construído exclusivamente a partir dos dados granulares em `data/raw/` e `data/interim/`.

## 1. Filosofia da Arquitetura: `core` Normalizado → `marts` em SQL

Em vez de duplicar arquivos pré-agregados de `data/marts/` dentro do banco, no PostgreSQL adotamos **fonte única de verdade em duas camadas**:

1. **Schema `core` ([sql/04_schema_core_postgres.sql](../sql/04_schema_core_postgres.sql)):** modelo relacional normalizado (**3NF / Star-Snowflake**) com **11 dimensões (`core.dim_*`)**, **8 tabelas fato granulares (`core.fato_*`)** e **1 tabela de auditoria (`core.etl_carga_log`)**, populado diretamente de `data/raw/` e `data/interim/` via PostgreSQL `COPY`.
2. **Schema `marts` ([sql/05_marts_views_postgres.sql](../sql/05_marts_views_postgres.sql)):** camada analítica derivada **100% em SQL** via **Materialized Views** (`marts.dim_municipio`, `marts.fato_prodes_municipal`, `marts.fato_prodes_anual`, `marts.fato_estban_municipal`, `marts.fato_estban_instituicao`, `marts.fato_mdcr_municipal`) e `marts.vw_exposicao_municipal`.
   - Mantém **compatibilidade 1:1** com `src/db/postgres.py` (`PostgresRepository`), API REST v1, Agente IA e Servidor MCP.
   - Após cada atualização do pipeline, basta executar `SELECT marts.refresh_all(TRUE);` para recomputar toda a camada analítica sem bloquear leituras (`CONCURRENTLY`).


## 2. Estrutura Relacional e Mapa de Relacionamentos (Schema `core`)

O modelo segue uma arquitetura **Star-Snowflake** com 3 domínios de dimensões alimentando 8 tabelas fato granulares — todas convergindo em SQL para as visões materializadas de `marts`.

### 2.1. Dimensões Normalizadas (`core.dim_*`)

- **Território & Meio Ambiente**
  - `dim_uf` (`PK: sigla_uf`) — 27 UFs brasileiras, código BCB, região e flag `amazonia_legal_uf`.
    - `1:N` → `dim_municipio` (`PK: id_municipio`, `FK: sigla_uf`) — 5.571 municípios IBGE (773 na Amazônia Legal), enriquecidos com `codmun_bcb`.
  - `dim_bioma` (`PK: bioma_id`) — 6 biomas brasileiros classificados em `amazonia`, `cerrado` ou `outros`.
- **Tempo & Instituições**
  - `dim_tempo` (`PK: data_base`) — calendário mensal (`ano`, `mes`, `ano_mes`, `trimestre`) já alinhado ao ciclo PRODES (`ano_prodes`, onde ago–dez de `t-1` pertencem ao ciclo `t`).
  - `dim_instituicao` (`PK: cnpj`) — 696 instituições financeiras unindo ESTBAN + MDCR, com `banco_curto`, segmento/categoria BCB, `tipo_instituicao` (`publico`, `privado`, `cooperativa`) e `grupo_if_mdcr`.
- **Domínio de Crédito Rural (SNCR / MDCR)**
  - `dim_atividade` (`PK: cd_atividade`) — `1` Agrícola, `2` Pecuária.
  - `dim_programa` (`PK: cd_programa`) — 23 programas MCR/SNCR com classificação de porte (`Pronaf`, `Pronamp`, `Linhas Verdes`, `Empresarial`).
    - `1:N` → `dim_subprograma` (`PK: (cd_programa, cd_subprograma)`) — 161 pares preservando a codificação dual do BCB.
  - `dim_fonte_recurso` (`PK: fonte_id`) — 35 fontes unificando `cd_fonte_recurso` e `nome_fonte_recurso`, classificadas em `regime_fonte` (Controlada vs. Não Controlada / LCA Livre).
  - `dim_produto` (`PK: cd_produto`) — 316 produtos agropecuários compartilhados 1:1 entre Custeio e Investimento.
  - `dim_faixa_valor` (`PK: faixa_idx`) — 13 faixas de valor de contrato (de `ATÉ 10.000,00` a `ACIMA DE 5.000.000,00`).

### 2.2. Tabelas Fato e Chaves Estrangeiras (`core.fato_*`)

| Tabela Fato | Origem (`raw` / `interim`) | Grão (Chave Primária) | Conecta-se às Dimensões (`FK`) |
| :--- | :--- | :--- | :--- |
| **`fato_prodes_bioma`** | `raw/prodes_desmatamento` | `(ano, id_municipio, bioma_id)` | `dim_municipio`, `dim_bioma` |
| **`fato_estban_agencia`** *(particionada por `ano`)* | `interim/estban_agencia` | `(ano, data_base, cnpj, agencia)` | `dim_tempo`, `dim_instituicao`, `dim_municipio` *(anulável)*, `dim_uf` *(anulável)* |
| **`fato_mdcr_contratos_municipio`** | `interim/mdcr_contratos_municipio` | `(data_base, id_municipio, cd_atividade, cd_programa, cd_subprograma, fonte_id)` | `dim_tempo`, `dim_municipio`, `dim_atividade`, `dim_subprograma`, `dim_fonte_recurso` |
| **`fato_mdcr_produto_municipio`** | `interim/mdcr_{custeio,investimento}_municipio_produto` | `(data_base, finalidade, id_municipio, cd_atividade, cd_produto, cd_modalidade, cd_tipo_seguro, cd_programa, cd_subprograma, fonte_id)` | `dim_tempo`, `dim_municipio`, `dim_atividade`, `dim_produto`, `dim_subprograma`, `dim_fonte_recurso` |
| **`fato_mdcr_faixa_uf`** | `interim/mdcr_faixa_uf` | `(data_base, sigla_uf, faixa_idx, cd_atividade, cd_programa, cd_subprograma, fonte_id)` | `dim_tempo`, `dim_uf`, `dim_faixa_valor`, `dim_atividade`, `dim_subprograma`, `dim_fonte_recurso` |
| **`fato_mdcr_fonte_if`** | `interim/mdcr_fonte_recursos_if` | `(data_base, cnpj, cd_atividade, fonte_id, cd_programa, cd_subprograma)` | `dim_tempo`, `dim_instituicao`, `dim_atividade`, `dim_fonte_recurso`, `dim_subprograma` |
| **`fato_mdcr_programa_uf`** | `interim/mdcr_programa_subprograma_uf` | `(data_base, sigla_uf, cd_atividade, cd_programa, cd_subprograma, fonte_id)` | `dim_tempo`, `dim_uf`, `dim_atividade`, `dim_subprograma`, `dim_fonte_recurso` |
| **`fato_mdcr_segmento_if_uf`** | `interim/mdcr_segmento_if_uf` | `(data_base, sigla_uf, cnpj, cd_atividade, cd_programa, cd_subprograma, fonte_id)` | `dim_tempo`, `dim_uf`, `dim_instituicao`, `dim_atividade`, `dim_subprograma`, `dim_fonte_recurso` |

- **Auditoria de cargas:** `core.etl_carga_log` (`PK: carga_id`) registra cada execução do pipeline (`batch_id`, tabela, arquivo origem, `SHA-256`, linhas, volume em `R$` e duração).

### 2.3. Derivação da Camada `marts` em SQL (`05_marts_views_postgres.sql`)

- `core.dim_municipio` + `core.fato_prodes_bioma` + `core.dim_bioma` → **`marts.dim_municipio`** e **`marts.fato_prodes_municipal`** (1ª diferença via `LAG()`) → **`marts.fato_prodes_anual`**.
- `core.fato_estban_agencia` (`WHERE mes = 12`) + `core.dim_instituicao` + `marts.fato_prodes_municipal` → **`marts.fato_estban_municipal`** e **`marts.fato_estban_instituicao`**.
- `core.fato_mdcr_contratos_municipio` + `core.dim_fonte_recurso` + `marts.fato_prodes_municipal` → **`marts.fato_mdcr_municipal`** (ciclo PRODES, finalidades, atividades, fontes livres/LCA e janela móvel de 3 anos).
- `marts.fato_prodes_municipal` + `marts.dim_municipio` + `marts.fato_estban_municipal` → **`marts.vw_exposicao_municipal`** *(consumida por `src/db/postgres.py`)*.

---

## 3. Decisões de Modelagem e Otimização

| Decisão | Motivação Técnica | Impacto |
| :--- | :--- | :--- |
| **11 dimensões normalizadas (`dim_*`)** | Elimina repetição de strings longas (`nome_instituicao`, `nome_fonte_recurso`, `nome_produto`, `municipio`) em ~4,7M de linhas. | Reduz armazenamento em ~55–65% e acelera `JOIN`/`GROUP BY` em memória. |
| **Unificação de `dim_fonte_recurso` (`fonte_id SMALLINT`)** | 6 tabelas MDCR usam `cd_fonte_recurso` (29 códigos) e `fonte_recursos_if` usa `nome_fonte_recurso` (32 textos). | Reconciliação 100% injetiva em 1 única dimensão de ~35 linhas com FK de 2 bytes. |
| **Unificação de Custeio + Investimento por produto** | `custeio_municipio_produto` e `investimento_municipio_produto` compartilham exatamente o mesmo grão e 316 produtos 1:1. | Tabela única `fato_mdcr_produto_municipio` com `finalidade IN ('C','I')`. |
| **Consolidação de chaves esparsas do BCB** | A API OData do BCB emite linhas separadas por finalidade na mesma chave composta em 5 tabelas MDCR. | `build_postgres.py` consolida na carga com reconciliação rígida (`R$ 0,00`), habilitando `PRIMARY KEY` estrita. |
| **Particionamento anual em `fato_estban_agencia`** | Maior tabela da base (2,69M linhas, 132 meses × 27 UFs). | `PARTITION BY RANGE (ano)` (2013–2025 + `default`) + índice parcial `WHERE mes = 12`. |
| **`NUMERIC(16,2)` para moeda vs. `DOUBLE` para área** | Evita deriva de ponto flutuante em somas financeiras de R\$ 445+ bi mantendo velocidade em áreas `km²`/`ha`. | Exatidão contábil de centavos em todas as agregações SQL. |
| **Streaming `COPY` em lotes de 250k linhas** | `INSERT` linha a linha levaria >15 min para 4,7M registros. | Carga completa em ~20–40s com uso de RAM < 400 MB na VPS. |

### Estimativa de Disco no PostgreSQL
- **`--scope all` (Brasil completo em PRODES e ESTBAN + 9 UFs/Nacional MDCR):** ~4,68M linhas → **~0,9 a 1,1 GB** (tabelas + índices + `marts`).
- **`--scope amazonia_legal` (PRODES e ESTBAN filtrados para Amazônia Legal + MDCR completo):** ~2,15M linhas → **~350 a 450 MB**.

---

## 4. Como Construir e Carregar o Banco

```bash
# 1. Validar localmente (sem PostgreSQL): testa dimensões, consolidação, FKs e reconciliação R$ 0,00
python -m src.db.build_postgres --dry-run

# 2. Carga completa no PostgreSQL (lê DATABASE_URL do .env)
python -m src.db.build_postgres --reset

# 3. Alternativa compacta focada na Amazônia Legal
python -m src.db.build_postgres --reset --scope amazonia_legal

# 4. Atualização apenas das Materialized Views após carga incremental
python -m src.db.build_postgres --refresh-only
```


## 5. Estratégia de Deploy (VPS + Coolify)

A publicação da plataforma é estruturada em um **único repositório monorepo** (`src/api/` + `front/` + `sql/` + `wiki/`), permitindo orquestrar serviços independentes (ou um único stack Docker Compose) sob o mesmo ciclo de versionamento no Coolify:

```text
Servidor VPS (Coolify + Traefik SSL automático)
 ├── 1. PostgreSQL 16 (ou PostGIS 16-3.4)   [Managed Database — rede interna privada]
 ├── 2. Backend API (Python / Uvicorn)      [Base Dir: / | api.<dominio>]
 │       └── env: DATABASE_BACKEND=postgres, DATABASE_URL=postgresql+psycopg://..., DATABASE_SCHEMA=marts
 ├── 3. Frontend (React 19 / Vite)          [Base Dir: /front | <dominio>]
 │       └── env: VITE_API_BASE_URL=https://api.<dominio>
 └── 4. Scheduled Task (Cron)               [Pipeline incremental + marts.refresh_all(TRUE)]
```

### Fluxo Operacional de Implantação
1. **Provisionamento do PostgreSQL:** criar instância gerenciada **PostgreSQL 16** (ou **PostGIS**, caso geometrias espaciais sejam armazenadas diretamente no banco) restrita à rede interna privada dos containers, mantendo a porta `5432` fechada para a internet pública.
2. **Carga histórica inicial (`2013–2023`):** como as camadas `data/raw/` e `data/interim/` (~90 MB) não são versionadas no Git (`.gitignore`), a carga inicial é executada via túnel SSH temporário diretamente por `COPY`:
   ```bash
   # Terminal 1: túnel SSH até o container PostgreSQL na VPS
   ssh -L 5433:<host-interno-postgres>:5432 <usuario>@<ip-vps>

   # Terminal 2: carga completa via COPY (~30s)
   python -m src.db.build_postgres --reset \
     --database-url "postgresql://picd:<senha>@localhost:5433/picd"
   ```
3. **Publicação de API e Frontend:** vincular o repositório no Coolify com *Auto Deploy* na branch principal, configurando as variáveis de ambiente (`DATABASE_BACKEND=postgres`, `DATABASE_URL` interna, `DATABASE_SCHEMA=marts` e credenciais opcionais do agente IA).
4. **Atualização periódica automatizada:** configurar tarefa agendada (*Scheduled Task*) no serviço da API para executar a extração incremental de novos períodos seguida de `python -m src.db.build_postgres --refresh-only`.

---

## 6. Acesso via MCP (Model Context Protocol — stdio e HTTP Remoto)

O banco PostgreSQL é integrado diretamente ao servidor MCP do projeto (`src/mcp_server.py`, versão `0.3.0`), disponível em dois transportes:

- **Local (`stdio`):** `python -m src.mcp_server`
- **Remoto (`Streamable HTTP` via API publicada):** `GET/POST /mcp` (e `/api/mcp`) em `src/api/app.py`

### Ferramentas e Recursos MCP de PostgreSQL
- **`descrever_schema_postgres`:** inspeciona o catálogo completo de `core.*` e `marts.*` (colunas, tipos, contagens estimadas via `pg_stat_user_tables` e últimas cargas em `core.etl_carga_log`).
- **`consultar_sql_postgres`:** executa consultas SQL `SELECT`/`WITH` diretamente sobre `core.*` e `marts.*` com defesa em profundidade:
  1. Validação lexical estrita (bloqueio de DDL/DML, múltiplos comandos `;`, dollar-quoting e funções administrativas/de sistema);
  2. Execução em transação `SET TRANSACTION READ ONLY` + `statement_timeout = 8000ms`;
  3. Limite máximo rígido de 200 linhas por resposta (`truncated` explícito).
- **`query_exposicao_municipal`:** consulta a camada `marts.*` automaticamente via `PostgresRepository` quando `DATABASE_URL` está configurada.
- **Recursos MCP (`resources/read`):** `picd://postgres/schema-core`, `picd://postgres/schema-marts` e `picd://postgres/modelagem`.
