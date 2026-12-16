# PICD — Plataforma Interativa de Crédito Rural e Desmatamento

<p align="center">
  <strong>Monitoramento territorial aberto do crédito rural e do desmatamento na Amazônia Legal (2013–2023)</strong>
</p>

<p align="center">
  <img alt="Python 3.10+" src="https://img.shields.io/badge/Python-3.10%2B-122517?style=flat-square&logo=python&logoColor=3AB4A0" />
  <img alt="React 19 + TypeScript" src="https://img.shields.io/badge/React_19-TypeScript-122517?style=flat-square&logo=react&logoColor=3AB4A0" />
  <img alt="Tailwind CSS v4" src="https://img.shields.io/badge/Tailwind_CSS-v4-122517?style=flat-square&logo=tailwindcss&logoColor=3AB4A0" />
  <img alt="Starlette API" src="https://img.shields.io/badge/API-Starlette_%2B_Uvicorn-122517?style=flat-square&logo=fastapi&logoColor=3AB4A0" />
  <img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16_(core_%2B_marts)-122517?style=flat-square&logo=postgresql&logoColor=3AB4A0" />
  <img alt="MCP 10 tools" src="https://img.shields.io/badge/MCP-10_tools_(stdio_%2B_HTTP)-1E7868?style=flat-square" />
  <img alt="LaTeX Fact Sheet" src="https://img.shields.io/badge/Fact_Sheet-LaTeX_Automatizado-1E7868?style=flat-square&logo=latex&logoColor=FFFFFF" />
  <img alt="Dados Abertos" src="https://img.shields.io/badge/Dados_Abertos-BCB_%C2%B7_INPE_%C2%B7_IBGE-1E7868?style=flat-square" />
</p>

<p align="center">
  <img src="images/capa-plataforma.png" alt="PICD — Mapa interativo de Exposição do Crédito Rural ao Desmatamento (PRODES/INPE) na Amazônia Legal" width="100%" />
</p>

<p align="center">
  <sub><em>Visualização bivariada <strong>Exposição × PRODES</strong> na plataforma interativa: municípios com crédito rural ativo acima do limiar de desmatamento recente (terracota) vs. abaixo do limiar (verde-esmeralda), acompanhados do motor de sensibilidade, composição por fonte/instituição, Estúdio Analítico e linha do tempo.</em></sub>
</p>

---

## Visão Geral

O **PICD** é um sistema de engenharia de dados e inteligência em finanças sustentáveis que integra microdados públicos de **crédito rural do Banco Central (SICOR/MDCR e ESTBAN)**, **desmatamento por corte raso (INPE/PRODES)** e **malhas territoriais oficiais (IBGE)** em uma base auditável de **2013 a 2023**, cobrindo os **772 municípios** da Amazônia Legal.

O repositório reúne o pipeline reprodutível de dados (`raw → interim → marts`), o banco de dados relacional **PostgreSQL 16** (`core` + `marts` em SQL), a **API REST v1**, o servidor **MCP** (local `stdio` e remoto HTTP), uma base de conhecimento compilada (**LLM-Wiki**), um **Fact Sheet executivo automatizado em LaTeX** e a aplicação web cartográfica interativa.

### Pergunta Central

> Qual parcela do crédito rural na Amazônia Legal entre 2013 e 2023 está alocada em municípios com desmatamento recente, como essa exposição evolui ao longo do tempo e como varia segundo o critério de corte, a finalidade do crédito, o porte do produtor, a fonte de recursos e o tipo de instituição financeira?

### Destaques da Série Auditada (Amazônia Legal)

| Dimensão | Cobertura / Resultado Auditado |
| :--- | :--- |
| **Recorte territorial** | **772 municípios** da Amazônia Legal em **9 UFs** (`AC`, `AM`, `AP`, `MA`, `MT`, `PA`, `RO`, `RR`, `TO`), incluindo o recorte oficial parcial do Maranhão (181 de 217 municípios), e 3 biomas |
| **Série temporal** | **2013–2023** (estoque anual de crédito rural, contratações MDCR e desmatamento acumulado; **10 ciclos PRODES** de incremento anual em **2014–2023**, somando **132.594,3 km²** desmatados) |
| **Crédito rural · Fluxo (MDCR, 2014–2023)** | **R$ 384,51 bi** contratados em **2,07 milhões de contratos** (**769 de 772** municípios ativos), alocados no município do empreendimento rural |
| **Crédito rural · Estoque (ESTBAN, dez/2023)** | **R$ 101,24 bi** em saldo rural distribuídos em **1.572 agências** (**347** municípios ativos em dez/2023; **427** no acumulado 2014–2023) |
| **Sensibilidade de exposição (2014–2023)** | No **MDCR**, varia de **98,5%** (`> 0 km²`), **57,5%** (`≥ 10 km²/ano`, critério principal), **45,8%** (`≥ 0,25% área`) a **14,7%** (`≥ 50 km²/ano`). Na **ESTBAN**, varia de **97,4%** (`> 0 km²`), **46,8%** (`≥ 10 km²/ano`), **38,5%** (`≥ 0,25% área`) a **12,4%** (`≥ 50 km²/ano`). Confrontado com a referência da **CPI/PUC-Rio** em nível de CAR (**36%**) |
| **Concentração espacial (Pareto, 2014–2023)** | **Top 50 municípios** concentram **47,3%** do desmatamento PRODES e **51,4%** do crédito MDCR exposto (`≥ 10 km²/ano`); **Top 100** concentram **63,3%** do desmatamento |
| **Composição institucional (2013–2023)** | Na **ESTBAN** (saldo por agência), bancos públicos respondem por **89,1%** (`BB`, `BASA`, `Caixa`) e privados por **10,9%**. No **MDCR** (9 UFs, R$ 445,74 bi), bancos públicos detêm **65,5%**, privados **20,0%** e **cooperativas/bancos cooperativos** **14,5%** (**12,5%** em 2023 — ausentes nos balancetes da ESTBAN) |
| **Fontes de recursos & Res. CMN 5.193/2024** | Participação de **fontes livres / não controladas** avança de **11,7%** (2014) para **51,1%** (2023) (`+39,4 p.p.`), com **LCA Livre** alcançando **29,8%** do volume contratado em 2023 |

---

## Principais Funcionalidades

- **Mapa Cartográfico Interativo com 3 Camadas Temáticas:** renderização em Canvas 2D + `d3-geo` dos 27 estados e dos 772 municípios da Amazônia Legal, com zoom, minimapa de contexto, linha do tempo animada (`Play 1× / 2×`) e troca instantânea de camada:
  1. **Desmatamento (`PRODES · INPE`):** incremento anual (`km²/ano`, 2014–2023), desmatamento acumulado (`km²`, 2013–2023) e `% da área desmatada`.
  2. **Crédito Rural · Fluxo (`MDCR · BCB`, 769 mun., 2014–2023):** volume contratado (`R$`), mapa bivariado **Exposição × PRODES** com 4 limiares (`> 0 km²`, `≥ 10 km²`, `≥ 50 km²`, `≥ 0,25% área`), intensidade de **`% Pecuária`** e filtros de finalidade/atividade (*Todos*, *Custeio*, *Investimento*, *Agrícola*, *Pecuária*).
  3. **Crédito Rural · Estoque (`ESTBAN · BCB`, 427 mun., 2013–2023):** saldo harmonizado (`verbetes 163 + 164 + 165 + 166`, cobrindo a consolidação de verbetes de ago/2017), **Exposição × PRODES** (`> 0`, `≥ 10`, `≥ 50 km²`), `% Rural na Carteira`, filtros *Todos / Bancos Públicos / Bancos Privados* e ranking por banco.
- **Estúdio Analítico Sob Demanda (`Shift+A`):** painel modular com 6 abas integradas — **Curva de Pareto**, **Matriz de Sensibilidade (7 limiares: MDCR vs. ESTBAN vs. CPI 36%)**, **Finalidade & Produtos**, **Porte & Faixas de Valor**, **Instituições & Cooperativas** e **Fontes (Controladas vs. Livres/LCA) & Biomas**.
- **Agente IA com Controle do Mapa:** tradução de linguagem natural em ações validadas sobre as 3 camadas do mapa, filtros, anos, limiares e Estúdio Analítico, respondendo com números auditados e citações da `LLM-Wiki` (com fallback local determinístico quando `AI_API_KEY` não está configurada).
- **Base de Conhecimento (`LLM-Wiki`):** 20 páginas Markdown interligadas por **123 wikilinks** (5 conceitos, 6 entidades, 7 sínteses de literatura/normas e 2 sínteses cruzadas), validadas por auditoria automática (`0` links quebrados, `0` órfãs) e consumidas na interface web, na API `/v1/wiki/*`, no Agente IA e no MCP.
- **Banco de Dados Relacional PostgreSQL 16 (`core` → `marts`):** modelagem normalizada (3NF / *Star-Snowflake*) no schema `core` (11 dimensões + 8 tabelas fato granulares, com particionamento declarativo anual em `fato_estban_agencia`), alimentando o schema analítico `marts` **100% em SQL** via 6 *Materialized Views* e a visão `marts.vw_exposicao_municipal`.
- **Servidor MCP (`picd-amazonia-legal` v0.3.0 — 10 ferramentas):** exposto via `stdio` (clientes locais) e **HTTP remoto** (`GET/POST /mcp`, JSON-RPC 2.0), incluindo introspecção do catálogo PostgreSQL e execução SQL estritamente somente leitura com proteção contra DDL/DML, transação `READ ONLY`, timeout de 8 s e limite máximo de 200 linhas.
- **Fact Sheet Executivo Automatizado em LaTeX (`fact_sheet/`):** pipeline dedicado que sincroniza os JSONs auditados para `metrics.tex` e tabelas `booktabs`, gera gráficos vetoriais via Matplotlib, compila o PDF A4 de 2 páginas (`fact_sheet_picd.pdf`), valida o teto rígido de páginas (`≤ 2`) e publica o artefato em `front/public/docs/`.

---

## Arquitetura do Projeto

```mermaid
flowchart LR
    subgraph Fontes["Fontes Públicas Oficiais"]
        F1["IBGE / Base dos Dados<br/>Malha & Amazônia Legal"]
        F2["INPE / PRODES<br/>Desmatamento 2013–2023"]
        F3["BCB / ESTBAN<br/>Balancetes por Agência"]
        F4["BCB / SICOR MDCR v2<br/>API OData (7 tabelas)"]
    end

    subgraph Pipeline["Pipeline Python (src/)"]
        E["Extração<br/>src/extract/<br/>run.py · bcb.py · mdcr.py"]
        R["Camadas Raw & Interim<br/>data/raw/ · data/interim/"]
        T["Transformação & Marts<br/>src/transform/<br/>prodes · estban · mdcr · marts"]
        M["Artefatos Analíticos<br/>data/marts/*.parquet<br/>front/public/data/*.json"]
    end

    subgraph Persistencia["Banco, Conhecimento & Publicação"]
        PG["PostgreSQL 16<br/>core (11 dims + 8 fatos)<br/>marts (6 MVs + vw_exposicao)"]
        WK["LLM-Wiki (wiki/)<br/>20 páginas · 123 wikilinks<br/>src/wiki/"]
        FS["Fact Sheet LaTeX<br/>fact_sheet/<br/>PDF A4 2 págs. automatizado"]
    end

    subgraph App["Interfaces de Consumo"]
        DB["Acesso a Dados (src/db/)<br/>Repository Pattern<br/>PostgreSQL · Parquet · JSON"]
        API["API HTTP + MCP (src/api/)<br/>Starlette + Uvicorn<br/>REST /v1 · /wiki · /mcp · Agente"]
        MCP["MCP Local (stdio)<br/>src/mcp_server.py<br/>10 ferramentas · 6 recursos"]
        FE["Frontend Interativo<br/>React 19 · Vite · Tailwind v4<br/>d3-geo + Canvas 2D"]
    end

    F1 & F2 --> E
    F3 & F4 --> E
    E --> R
    R --> T --> M
    R --> PG
    M --> FS
    M --> FE
    M --> DB
    PG --> DB
    WK --> API
    WK --> MCP
    WK --> FE
    FS --> FE
    DB --> API
    DB --> MCP
    FE <--> API
```

---

## Estrutura do Repositório

```text
rural_credit/
├── src/
│   ├── extract/
│   │   ├── basedados.py              # Cliente BigQuery / Base dos Dados
│   │   ├── run.py                    # Orquestrador CLI das queries SQL (IBGE/PRODES)
│   │   ├── bcb.py                    # Coletor mensal da ESTBAN por agência (Doc. 4500/BCB)
│   │   └── mdcr.py                   # Extrator OData v2 da API BCB SICOR/MDCR (checkpointing)
│   ├── transform/
│   │   ├── estban.py                 # Harmonização de leiautes ESTBAN (2013–2023) -> interim
│   │   ├── mdcr.py                   # Consolidação das 7 tabelas MDCR (2013–2023) -> interim
│   │   ├── prodes.py                 # Marts PRODES (municipal + anual + JSON)
│   │   ├── estban_marts.py           # Cruzamento ESTBAN × PRODES e classificação institucional
│   │   └── mdcr_marts.py             # Análises MDCR × ESTBAN × PRODES + camada cartográfica MDCR
│   ├── db/
│   │   ├── repository.py             # Contrato abstrato RuralCreditRepository (ABC)
│   │   ├── models.py                 # Modelos de domínio, filtros e paginação
│   │   ├── postgres.py               # Adaptador PostgreSQL (SQLAlchemy 2.0 + psycopg / PostGIS)
│   │   ├── parquet.py                # Adaptador local sobre data/marts/*.parquet
│   │   ├── json_mart.py              # Adaptador leve sobre front/public/data/*.json
│   │   ├── build_postgres.py         # Construtor COPY de alta performance (raw/interim -> core -> marts)
│   │   ├── postgres_mcp.py           # Introspecção e executor SQL READ ONLY para MCP
│   │   ├── config.py                 # Configurações (DATABASE_BACKEND, DATABASE_URL, schema)
│   │   └── factory.py                # Resolução automática e injeção do repositório ativo
│   ├── wiki/
│   │   └── store.py                  # Indexador, buscador, lint de grafo e exportador LLM-Wiki
│   ├── api/
│   │   ├── app.py                    # Servidor HTTP Starlette (/api/*, /v1/*, /v1/wiki/*, /mcp)
│   │   ├── data_routes.py            # Rotas REST v1 de dados territoriais e análises integradas
│   │   ├── data_service.py           # Parsing, validação e agregação da API v1
│   │   └── agent.py                  # Planejador de ações do Agente IA + fallback determinístico
│   └── mcp_server.py                 # Servidor MCP v0.3.0 (10 tools + 6 resources, stdio e HTTP)
├── sql/
│   ├── 01_mun_amazonia_legal.sql     # Diretório IBGE + flag Amazônia Legal
│   ├── 02_mun_desmatamento.sql       # Consulta parametrizada PRODES/INPE por município e bioma
│   ├── 03_schema_postgres.sql        # DDL legado do schema marts isolado
│   ├── 04_schema_core_postgres.sql   # DDL PostgreSQL 16 — schema core (11 dims + 8 fatos particionados)
│   └── 05_marts_views_postgres.sql   # DDL PostgreSQL 16 — 6 Materialized Views + vw_exposicao_municipal
├── wiki/                             # Base de conhecimento LLM-Wiki (20 páginas, SCHEMA, index, log)
├── fact_sheet/                       # Pipeline LaTeX automatizado do Fact Sheet A4 (2 páginas)
│   ├── main.tex                      # Documento mestre (compilação via latexmk / XeLaTeX)
│   ├── sections/                     # Conteúdo editorial (page1.tex, page2.tex)
│   ├── styles/                       # Identidade tipográfica (picd-factsheet.sty)
│   ├── scripts/                      # sync_data.py, generate_charts.py, build.py
│   └── automation/                   # Workflow de exemplo para atualização contínua (GitHub Actions)
├── front/
│   ├── public/
│   │   ├── data/                     # Payloads JSON (PRODES, ESTBAN, MDCR municipal/analytics, Wiki)
│   │   ├── docs/                     # Fact Sheet publicado (fact_sheet_picd.pdf + fact_sheet_meta.json)
│   │   └── geo/                      # Malhas GeoJSON (estados, Amazônia Legal e municípios)
│   └── src/
│       ├── components/               # Mapa 3 camadas, Estúdio Analítico, Banco & API, Wiki & Fact Sheet, Chat IA
│       └── lib/                      # Loaders geoespaciais, métricas MDCR/ESTBAN/PRODES e executor do agente
├── docs/
│   ├── modelagem_postgres.md         # Modelagem relacional core -> marts, otimizações, MCP e deploy
│   └── dicionario_dados.md           # Dicionário técnico e estatísticas descritivas das bases
├── notebooks/
│   ├── municipios_prodes.ipynb       # Análise espacial PRODES, Pareto e calibração de limiares
│   └── credito_rural_estban_mdcr.ipynb # Análise integrada ESTBAN × MDCR × PRODES na Amazônia Legal
├── references/                       # 8 artigos/notas técnicas de referência (1999–2026) + README cronológico
├── tests/                            # Suíte automatizada (32 testes: db, API, analytics, wiki, MCP, postgres)
├── MANUAL.md                         # Manual metodológico completo dos indicadores e da interface
├── .env.example                      # Modelo de variáveis de ambiente
├── pyproject.toml                    # Metadados do pacote Python
└── requirements.txt                  # Dependências Python
```

---

## Banco de Dados Relacional, API REST e MCP

### Banco de Dados PostgreSQL 16 (`core` → `marts`)

O banco relacional é construído exclusivamente a partir das camadas `data/raw/` e `data/interim/` — sem ingestão direta de arquivos `data/marts/*.parquet` — garantindo fonte única de verdade e recomputação integral em SQL:

- **Schema `core` ([`sql/04_schema_core_postgres.sql`](sql/04_schema_core_postgres.sql)):** **11 dimensões normalizadas** (`dim_uf`, `dim_municipio`, `dim_bioma`, `dim_tempo`, `dim_instituicao`, `dim_atividade`, `dim_programa`, `dim_subprograma`, `dim_fonte_recurso`, `dim_produto`, `dim_faixa_valor`), **8 tabelas fato granulares** (`fato_prodes_bioma`, `fato_estban_agencia` com `PARTITION BY RANGE (ano)` 2013–2025 + índice parcial `WHERE mes = 12`, `fato_mdcr_contratos_municipio`, tabela unificada `fato_mdcr_produto_municipio`, `fato_mdcr_faixa_uf`, `fato_mdcr_fonte_if`, `fato_mdcr_programa_uf`, `fato_mdcr_segmento_if_uf`) e tabela de auditoria `core.etl_carga_log`.
- **Schema `marts` ([`sql/05_marts_views_postgres.sql`](sql/05_marts_views_postgres.sql)):** **6 Materialized Views** (`dim_municipio`, `fato_prodes_municipal`, `fato_prodes_anual`, `fato_estban_municipal`, `fato_estban_instituicao`, `fato_mdcr_municipal`), a visão **`marts.vw_exposicao_municipal`** e a função `marts.refresh_all(p_concurrent BOOLEAN)`.
- **Arquitetura detalhada e reconciliação contábil:** consulte [`docs/modelagem_postgres.md`](docs/modelagem_postgres.md) e [`docs/dicionario_dados.md`](docs/dicionario_dados.md).

#### Uso Direto via Python (`src.db`)

```python
from src.db import ExposicaoFilter, get_repository

with get_repository() as repo:
    res = repo.query_exposicao(
        ExposicaoFilter(ano_inicio=2023, ano_fim=2023, uf="PA", limiar_km2=10.0)
    )
    print(res.meta["pct_credito_exposto"], len(res.registros))
```

### Endpoints HTTP (REST v1, Análises, Wiki e MCP Remoto)

Todas as rotas `/v1/...` e `/mcp` também ficam espelhadas sob `/api/v1/...` e `/api/mcp` para integração direta com o proxy do frontend Vite.

| Grupo | Endpoint | Método | Descrição |
| :--- | :--- | :---: | :--- |
| **Sistema & IA** | `/api/health` | `GET` | Status do servidor, provedor IA, backend de dados ativo e LLM-Wiki |
| **Sistema & IA** | `/api/agent/plan` | `POST` | Traduz linguagem natural em ações validadas sobre o mapa e painéis |
| **Dados REST v1** | `/v1/health` | `GET` | Saúde e metadados da camada de acesso a dados (`src.db`) |
| **Dados REST v1** | `/v1/municipios` · `/v1/municipios/{id}` | `GET` | Catálogo territorial IBGE e detalhe municipal (`?incluir_serie=true`) |
| **Dados REST v1** | `/v1/prodes` · `/v1/prodes/anual` | `GET` | Desmatamento municipal por bioma e série anual consolidada |
| **Dados REST v1** | `/v1/estban` | `GET` | Saldos municipais de crédito rural (`ano`, `uf`, `apenas_com_saldo`) |
| **Dados REST v1** | `/v1/exposicao` · `/v1/sensibilidade` | `GET` | Exposição crédito × PRODES (`limiar_km2`, `taxa_pct`, `agrupar_por`) e matriz de sensibilidade |
| **Dados REST v1** | `/v1/instituicoes` | `GET` | Ranking e exposição por banco (`ano`, `tipo_instituicao`, `cnpj`) |
| **Análises MDCR** | `/v1/analytics/resumo` · `/v1/analytics/pareto` | `GET` | Síntese executiva e Curva de Pareto (Top 10/25/50/100/200 municípios) |
| **Análises MDCR** | `/v1/analytics/comparacao` | `GET` | Matriz de 7 limiares comparando MDCR vs. ESTBAN vs. referência CPI (36%) |
| **Análises MDCR** | `/v1/analytics/finalidade` · `/v1/analytics/porte` | `GET` | Exposição por finalidade, atividade, produtos, programas e faixas de valor |
| **Análises MDCR** | `/v1/analytics/instituicoes-mdcr` · `/v1/analytics/fontes-biomas` | `GET` | Participação de bancos e cooperativas (MDCR 9 UFs), fontes livres/LCA e biomas |
| **LLM-Wiki** | `/v1/wiki/index` · `/v1/wiki/search` | `GET` | Índice completo do grafo e busca com expansão de wikilinks (`?q=...&top_k=4`) |
| **LLM-Wiki** | `/v1/wiki/page/{slug}` · `/v1/wiki/lint` | `GET` | Leitura integral de página Markdown e auditoria de integridade do grafo |
| **MCP Remoto** | `/mcp` | `GET` / `POST` | Descoberta de metadados (`GET`) e transporte Streamable HTTP JSON-RPC 2.0 (`POST`) |

### Servidor MCP (`picd-amazonia-legal` v0.3.0)

O servidor MCP expõe **10 ferramentas** e **6 recursos documentais** (`picd://manual`, `picd://dicionario-dados`, `picd://referencias`, `picd://postgres/modelagem`, `picd://postgres/schema-core`, `picd://postgres/schema-marts`):

| Ferramenta MCP | Escopo |
| :--- | :--- |
| `query_exposicao_municipal` | Consulta flexível ESTBAN × PRODES com filtros de ano, UF, limiar e agrupamento |
| `comparar_limiares_estban_mdcr` | Matriz de 7 critérios de desmatamento recente (MDCR vs. ESTBAN vs. CPI 36%) |
| `consultar_curva_pareto` | Concentração espacial (Top 10/25/50/100/200) e ranking dos municípios líderes |
| `analisar_finalidade_produtos` | Custeio, Investimento, Comercialização, Industrialização, Agrícola vs. Pecuária e produtos |
| `analisar_porte_produtor` | Pronaf, Pronamp, Linhas Verdes (ABC/Renovagro), Empresarial e faixas de valor |
| `analisar_instituicoes_cooperativas` | Bancos públicos, privados e cooperativas/bancos cooperativos (ESTBAN + MDCR 9 UFs) |
| `analisar_fontes_lca_biomas` | Fontes controladas vs. livres/LCA (`Res. CMN 5.193/2024`) e assimetria Amazônia vs. Cerrado |
| `consultar_wiki` | Busca semântica/léxica no grafo `LLM-Wiki` com outlinks e backlinks |
| `descrever_schema_postgres` | Introspecção do catálogo relacional `core.*` e `marts.*` (offline via DDL ou vivo no banco) |
| `consultar_sql_postgres` | Execução de SQL `SELECT`/`WITH` somente leitura com guardrails (`READ ONLY`, timeout 8 s, `LIMIT ≤ 200`) |

---

## Como Executar Localmente

### Pré-requisitos

- **Node.js `20+`** e `npm` (frontend React/Vite)
- **Python `3.10+`** (API HTTP, servidor MCP, construtor PostgreSQL e pipeline de dados)
- *(Opcional)* **PostgreSQL `16+`** (com suporte opcional a PostGIS) para provisionar o banco relacional publicado
- *(Opcional)* **TeX Live** (`latexmk`, `xelatex`, `pdfinfo`) para recompilar o Fact Sheet em LaTeX
- *(Opcional)* Projeto de cobrança Google Cloud (`GCP_BILLING_PROJECT_ID`) para reextrair dados brutos da Base dos Dados via BigQuery
- *(Opcional)* Chave compatível com OpenAI/DeepSeek para o modo LLM do Agente IA (sem chave, opera via parser local determinístico)

### 1. Clonar o repositório e configurar variáveis de ambiente

```bash
git clone https://github.com/Arickjd/rural_credit.git
cd rural_credit
cp .env.example .env
```

Principais variáveis no `.env`:

```env
# Camada de acesso a dados (auto | postgres | parquet | json)
DATABASE_BACKEND=auto
# Preencha apenas quando conectar a uma instância PostgreSQL 16
# DATABASE_URL=postgresql+psycopg://picd:senha@localhost:5432/picd
DATABASE_URL=
DATABASE_SCHEMA=marts

# Agente IA (opcional — API OpenAI-compatível; sem chave usa parser local)
AI_API_BASE_URL=https://api.deepseek.com/v1
AI_API_KEY=
AI_MODEL=deepseek-chat

# BigQuery / Base dos Dados (opcional — apenas para reextração bruta)
GCP_BILLING_PROJECT_ID=seu_billing_id
```

### 2. Iniciar a Plataforma Interativa (Frontend)

Os payloads JSON (`front/public/data/`), as malhas GeoJSON (`front/public/geo/`) e o Fact Sheet compilado (`front/public/docs/`) já estão prontos no repositório:

```bash
cd front
npm install
npm run dev
```

A interface fica disponível em `http://localhost:5173`.

### 3. Iniciar a API HTTP (REST v1 + Wiki + MCP Remoto + Agente IA)

Na raiz do repositório:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

uvicorn src.api.app:app --reload --port 8000
```

Por padrão (`DATABASE_BACKEND=auto`), a camada `src/db/` utiliza **PostgreSQL** automaticamente quando `DATABASE_URL` está configurada; caso contrário, opera sobre `data/marts/*.parquet` (ou `front/public/data/*.json` como fallback leve). O Vite encaminha automaticamente `/api/*` para `http://127.0.0.1:8000`.

### 4. Construir o Banco PostgreSQL 16 (Opcional)

```bash
# Validar transformações, contagem de linhas e reconciliação contábil sem gravar no banco
python -m src.db.build_postgres --dry-run --scope amazonia_legal

# Provisionar schemas core + marts, carregar dados via COPY e materializar visões
python -m src.db.build_postgres --database-url "$DATABASE_URL" --reset --scope amazonia_legal

# Atualizar apenas as Materialized Views do schema marts após carga incremental
python -m src.db.build_postgres --database-url "$DATABASE_URL" --refresh-only
```

### 5. Executar o Servidor MCP Local (`stdio`)

```bash
# Inspecionar ferramentas disponíveis
python -m src.mcp_server --list-tools

# Iniciar servidor MCP sobre stdio (para integração com clientes MCP)
python -m src.mcp_server
```

### 6. Reproduzir o Pipeline Completo, Wiki e Fact Sheet (Opcional)

```bash
# 1) Extração de dados brutos (IBGE/PRODES, ESTBAN e SICOR/MDCR v2)
python -m src.extract.run
python -m src.extract.bcb
python -m src.extract.mdcr --profile core --years 2013-2023

# 2) Camada interim (séries temporais harmonizadas em Parquet)
python -m src.transform.estban
python -m src.transform.mdcr

# 3) Camada marts (.parquet) e payloads JSON do painel interativo
python -m src.transform.prodes
python -m src.transform.estban_marts
python -m src.transform.mdcr_marts

# 4) Auditoria e exportação da base LLM-Wiki
python -m src.wiki --lint
python -m src.wiki --export front/public/data/llm_wiki.json

# 5) Sincronização de métricas, gráficos e compilação do Fact Sheet LaTeX (A4, 2 páginas)
make -C fact_sheet publish
```

### 7. Executar a Suíte de Testes

```bash
# Testes Python (camada src.db, API REST v1, analytics, LLM-Wiki, PostgreSQL e MCP)
python -m unittest discover -s tests -v

# Verificação de tipos e build de produção do frontend
npm --prefix front run build
```

---

## Notas Metodológicas e Limitações

A interpretação técnica dos indicadores exige atenção a cinco pontos detalhados no [`MANUAL.md`](MANUAL.md) e na `LLM-Wiki` ([`wiki/index.md`](wiki/index.md)):

- **Ciclo PRODES vs. ano civil:** o ano de referência do PRODES/INPE compreende o intervalo de **1º de agosto do ano anterior a 31 de julho do ano** (`ano PRODES`), enquanto as séries financeiras do BCB seguem o calendário civil (ou posição de fechamento de dezembro na ESTBAN).
- **Estoque na agência (ESTBAN) vs. fluxo no empreendimento (MDCR):** a ESTBAN registra o **saldo em carteira** alocado no município da **agência bancária** (347 municípios em dez/2023; 427 no período) e não inclui cooperativas de crédito; o MDCR registra o **fluxo contratado** no município do **empreendimento rural** (769 municípios), eliminando o viés de sede bancária e cobrindo cooperativas nas tabelas por UF.
- **Exposição territorial não implica causalidade:** alocar crédito em um município com desmatamento recente indica **exposição geográfica no recorte municipal**, e não que o financiamento causou diretamente a derrubada de floresta; evidência causal exige desenhos econométricos quasi-experimentais ou identificação em nível de imóvel.
- **Falácia ecológica e confronto com a CPI/PUC-Rio (36%):** a agregação municipal atribui a condição do município a todo o crédito nele contratado, produzindo estimativas distintas do cruzamento em nível de imóvel rural (**CAR**, onde a CPI/PUC-Rio identificou **36%** de sobreposição espacial — e **17%** para desmatamento recente após 2019). Por isso a plataforma adota o **motor de sensibilidade com 7 limiares** e a **Curva de Pareto**.
- **Valores nominais e distinção entre corte raso e ilegalidade:** os montantes em reais (`R$`) nas séries `interim` e `marts` são expressos em **valores nominais** (comparações intertemporais de volume requerem deflacionamento pelo IPCA, enquanto participações percentuais intra-anuais são comparáveis diretamente). Ademais, o PRODES mede corte raso por satélite sem distinguir isoladamente supressão ilegal de áreas com Autorização de Supressão de Vegetação (ASV).

---

## Documentação Complementar

- **[MANUAL.md](MANUAL.md)** — Metodologia detalhada dos indicadores PRODES e ESTBAN, fórmulas, interpretações e guia de navegação na plataforma.
- **[docs/modelagem_postgres.md](docs/modelagem_postgres.md)** — Modelagem relacional PostgreSQL 16 (`core` + `marts`), tabelas de relacionamentos, otimizações, acesso MCP e arquitetura de implantação.
- **[docs/dicionario_dados.md](docs/dicionario_dados.md)** — Dicionário técnico de variáveis, estatísticas descritivas e alertas de qualidade auditados.
- **[wiki/index.md](wiki/index.md)** — Índice da base de conhecimento compilada (`LLM-Wiki`) sobre conceitos, entidades, normas regulatórias e literatura científica.
- **[fact_sheet/README.md](fact_sheet/README.md)** — Documentação do pipeline automatizado em LaTeX e acesso ao PDF compilado em [`front/public/docs/fact_sheet_picd.pdf`](front/public/docs/fact_sheet_picd.pdf).
- **[references/README.md](references/README.md)** — Guia cronológico de leitura dos 8 estudos científicos e notas técnicas de referência (1999–2026).
