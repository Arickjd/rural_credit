# PICD — Plataforma Interativa de Crédito Rural e Desmatamento

<p align="center">
  <strong>Monitoramento territorial aberto do crédito rural e do desmatamento na Amazônia Legal (2013–2023)</strong>
</p>

<p align="center">
  <img alt="Python 3.10+" src="https://img.shields.io/badge/Python-3.10%2B-122517?style=flat-square&logo=python&logoColor=3AB4A0" />
  <img alt="React 19 + TypeScript" src="https://img.shields.io/badge/React_19-TypeScript-122517?style=flat-square&logo=react&logoColor=3AB4A0" />
  <img alt="Tailwind CSS v4" src="https://img.shields.io/badge/Tailwind_CSS-v4-122517?style=flat-square&logo=tailwindcss&logoColor=3AB4A0" />
  <img alt="Starlette API" src="https://img.shields.io/badge/API-Starlette_%2B_Uvicorn-122517?style=flat-square&logo=fastapi&logoColor=3AB4A0" />
  <img alt="Dados Abertos" src="https://img.shields.io/badge/Dados_Abertos-BCB_%C2%B7_INPE_%C2%B7_IBGE-1E7868?style=flat-square" />
</p>

<p align="center">
  <img src="images/capa-plataforma.png" alt="PICD — Mapa interativo de Exposição do Crédito Rural (ESTBAN/BCB) ao Desmatamento (PRODES/INPE) na Amazônia Legal" width="100%" />
</p>

<p align="center">
  <sub><em>Visualização bivariada <strong>Exposição × PRODES</strong> na plataforma interativa (dez/2023): municípios com saldo rural ativo acima do limiar de desmatamento recente (terracota) vs. abaixo do limiar (verde-esmeralda), acompanhados da matriz de sensibilidade, composição por banco e linha do tempo.</em></sub>
</p>

---

## Visão Geral

O **PICD** é um projeto de engenharia de dados e inteligência em finanças sustentáveis que integra microdados públicos de **crédito rural (BCB)**, **desmatamento por corte raso (INPE/PRODES)** e **malhas territoriais oficiais (IBGE)** em uma série municipal auditável de **2013 a 2023**, cobrindo os **772 municípios** da Amazônia Legal.

### Pergunta Central

Qual parcela do crédito rural na Amazônia Legal entre 2013 e 2023 está alocada em municípios com desmatamento recente, como essa exposição evolui ao longo do tempo e como varia segundo o critério de corte e o tipo de instituição financeira?

### Destaques da Série Auditada (Amazônia Legal)

| Dimensão | Cobertura / Destaque |
| :--- | :--- |
| **Recorte territorial** | **772 municípios** da Amazônia Legal em **9 UFs** (`AC`, `AM`, `AP`, `MA`, `MT`, `PA`, `RO`, `RR`, `TO`) e 3 biomas |
| **Série temporal** | **2013–2023** (estoque anual de crédito rural e desmatamento acumulado; fluxo anual de incremento PRODES em **2014–2023**) |
| **Crédito rural (ESTBAN, dez/2023)** | **R$ 101,2 bi** em saldo rural distribuídos em **1.572 agências** (347 municípios com saldo ativo) |
| **Sensibilidade de exposição (2014–2023)** | Parcela do saldo em municípios com incremento PRODES varia de **97,0%** (`> 0 km²`), para **46,8%** (`≥ 10 km²/ano`) e **12,4%** (`≥ 50 km²/ano`) |
| **Composição institucional** | **100%** do saldo rural classificado entre **bancos públicos** (~88%–92%, liderados por BB, BASA e Caixa) e **bancos privados** (~8%–12%, liderados por Santander, Bradesco e Rabobank) |


## Principais Funcionalidades

- **Mapa Cartográfico Interativo:** renderização fluida dos 27 estados e dos 772 municípios da Amazônia Legal (incluindo o recorte oficial parcial do Maranhão: 181 de 217 municípios), com zoom, minimapa de contexto e alternância direta entre UFs.
- **Camada de Desmatamento**
  - **Incremento anual (`km²/ano`, 2014–2023):** fluxo de novo corte raso calculado por primeira diferença do estoque acumulado.
  - **Desmatamento acumulado (`km²`, 2013–2023):** passivo histórico consolidado.
  - **% da área desmatada (`%`, 2013–2023):** proporção convertida do território municipal (ponderada por área nos agregados).
  - **Linha do tempo animada:** controle deslizante e reprodução automática (`Play 1× / 2×`).
- **Camada de Crédito Rural & Motor de Sensibilidade (`ESTBAN · BCB`):**
  - **Saldo de Crédito Rural (`R$`):** harmonização contínua dos verbetes `163 + 164 + 165 + 166` (cobrindo a consolidação de verbetes feita pelo BCB em ago/2017).
  - **Exposição × PRODES (`R$ exp.`):** classificação bivariada com troca em tempo real do limiar de desmatamento recente (`> 0 km²`, `≥ 10 km²`, `≥ 50 km²`).
  - **% Rural na Carteira (`%`):** grau de especialização agropecuária das agências (`credito_rural_total / verbete_160_credito_total`).
  - **Filtros institucionais:** segmentação entre **Todos**, **Bancos Públicos** e **Bancos Privados**, com ranking por instituição.
- **Agente IA:** assistente em linguagem natural no painel lateral que traduz perguntas em ações semânticas validadas sobre o mapa (troca de camadas, métricas, estados, anos, limiares e animação) e responde com números extraídos diretamente das bases do projeto.
- **Pipeline Reprodutível em Camadas (`raw → interim → marts → public/data`):** extração automatizada via BigQuery (Base dos Dados), portal do BCB (ESTBAN por agência) e API OData v2 do SICOR/MDCR, com transformações padronizadas em `.parquet`.

---

## Arquitetura do Projeto

```mermaid
flowchart LR
    subgraph Fontes["Fontes Públicas Oficiais"]
        F1["IBGE / Base dos Dados<br/>Malha & Amazônia Legal"]
        F2["INPE / PRODES<br/>Desmatamento 2013–2023"]
        F3["BCB / ESTBAN<br/>Balancetes por Agência"]
        F4["BCB / SICOR MDCR v2<br/>API OData"]
    end

    subgraph Pipeline["Pipeline Python (src/)"]
        E["Extração<br/>src/extract/<br/>run.py · bcb.py · mdcr.py"]
        R["Camada Raw & Interim<br/>data/raw/ · data/interim/"]
        T["Transformação & Marts<br/>src/transform/<br/>estban.py · prodes.py · estban_marts.py"]
        M["Camada Analítica<br/>data/marts/*.parquet<br/>front/public/data/*.json"]
    end

    subgraph App["Aplicação Web & IA"]
        FE["Frontend Interativo<br/>React 19 · Vite · Tailwind v4<br/>d3-geo + Canvas 2D"]
        DB["Camada de Dados (src/db/)<br/>Repository Pattern<br/>PostgreSQL · Parquet · JSON"]
        API["API HTTP (src/api/)<br/>Starlette + Uvicorn<br/>REST /v1/... · Agente IA"]
    end

    F1 & F2 --> E
    F3 & F4 --> E
    E --> R --> T --> M
    M --> FE
    M --> DB
    DB --> API
    FE <--> API
```

---

## Estrutura do Repositório

```text
rural_credit/
├── src/
│   ├── extract/
│   │   ├── basedados.py          # Cliente BigQuery / Base dos Dados
│   │   ├── run.py                # Orquestrador CLI das queries SQL
│   │   ├── bcb.py                # Coletor mensal da ESTBAN por agência (Doc. 4500/BCB)
│   │   └── mdcr.py               # Extrator OData v2 da API BCB SICOR/MDCR (com checkpointing)
│   ├── transform/
│   │   ├── estban.py             # Consolidação e harmonização de leiautes ESTBAN (2013–2023)
│   │   ├── prodes.py             # Construção dos marts PRODES (municipal + anual + JSON)
│   │   └── estban_marts.py       # Cruzamento ESTBAN × PRODES e classificação institucional
│   ├── db/
│   │   ├── repository.py         # Contrato abstrato RuralCreditRepository (ABC)
│   │   ├── models.py             # Modelos de domínio, filtros e paginação
│   │   ├── postgres.py           # Adaptador PostgreSQL (SQLAlchemy 2.0 + psycopg / PostGIS)
│   │   ├── parquet.py            # Adaptador local sobre data/marts/*.parquet
│   │   ├── json_mart.py          # Adaptador leve sobre front/public/data/*.json
│   │   ├── config.py             # Configurações (DATABASE_BACKEND, DATABASE_URL, schema)
│   │   └── factory.py            # Resolução automática e injeção do repositório ativo
│   └── api/
│       ├── app.py                # Servidor HTTP Starlette (/api/* e /v1/*)
│       ├── data_routes.py        # Rotas REST v1 de acesso à base analítica
│       ├── data_service.py       # Parsing de parâmetros e validação da API v1
│       └── agent.py              # Planejador de ações do Agente IA + fallback local
├── sql/
│   ├── 01_mun_amazonia_legal.sql # Diretório IBGE + flag Amazônia Legal
│   ├── 02_mun_desmatamento.sql   # Consulta parametrizada PRODES/INPE por município e bioma
│   └── 03_schema_postgres.sql    # DDL PostgreSQL/PostGIS (schema marts + vw_exposicao_municipal)
├── tests/
│   └── test_db_interface.py      # Testes da camada src.db, SQL PostgreSQL e API REST v1
├── front/
│   ├── public/
│   │   ├── data/                 # Payloads JSON otimizados (PRODES e ESTBAN) prontos para uso
│   │   └── geo/                  # Malhas GeoJSON (estados, Amazônia Legal e municípios)
│   └── src/
│       ├── components/           # Mapa interativo, linha do tempo, painel analítico e chat IA
│       └── lib/                  # Loaders geoespaciais, métricas e executor do Ghost Cursor
├── data/
│   └── marts/                    # Tabelas analíticas finais em Parquet
├── docs/
│   └── dicionario_dados.md       # Dicionário técnico e estatísticas descritivas das bases
├── notebooks/                    # Análises exploratórias em Jupyter
├── images/                       # Imagens e capa da aplicação
├── MANUAL.md                     # Manual metodológico completo dos indicadores
├── .env.example                  # Modelo de variáveis de ambiente
├── pyproject.toml                # Metadados do pacote Python
└── requirements.txt              # Dependências do pipeline de dados
```

## Camada Analítica e Bases de Dados

consulte o [Dicionário de Dados](docs/dicionario_dados.md).

## Como Executar Localmente

### Pré-requisitos

- **Node.js** `20+` e `npm` (para o frontend React/Vite)
- **Python** `3.10+` (para a API do Agente IA e/ou para reexecutar o pipeline de dados)
- *(Opcional)* Projeto de cobrança no Google Cloud (`GCP_BILLING_PROJECT_ID`) apenas caso deseje reextrair dados brutos da Base dos Dados via BigQuery
- *(Opcional)* Chave de API compatível com OpenAI/DeepSeek para o modo LLM do Agente IA (sem chave, a API opera normalmente via **parser local determinístico**)

### 1. Clonar o repositório e configurar o ambiente

```bash
git clone https://github.com/Arickjd/rural_credit.git
cd rural_credit

cp .env.example .env
```

Edite o `.env` caso queira habilitar consultas ao BigQuery ou o modo LLM do Agente IA:

```env
GCP_BILLING_PROJECT_ID=seu_billing_id

# Agente IA do Painel Interativo (API OpenAI-compatível: DeepSeek / OpenAI / etc.)
AI_API_BASE_URL=https://api.deepseek.com/v1
AI_API_KEY=
AI_MODEL=deepseek-chat
```

### 2. Iniciar a Plataforma Interativa (Frontend)

Os payloads otimizados em `front/public/data/` e as malhas em `front/public/geo/` já estão prontos no repositório, permitindo rodar a interface imediatamente:

```bash
cd front
npm install
npm run dev
```

Acesse **`http://localhost:5173`** e clique em **Abrir Plataforma Interativa**.

### 3. Iniciar a API HTTP (Dados REST v1 + Agente IA)

Em outro terminal na raiz do projeto:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

uvicorn src.api.app:app --reload --port 8000
```

Por padrão (`DATABASE_BACKEND=auto`), a camada `src/db/` usa **PostgreSQL** assim que `DATABASE_URL` é preenchida no `.env`; caso contrário, opera imediatamente sobre `data/marts/*.parquet` (ou `front/public/data/*.json` como fallback leve). O Vite faz proxy automático das requisições `/api/*` (incluindo `/api/v1/*`) para `http://127.0.0.1:8000`.

| Endpoint | Método | Descrição |
| :--- | :---: | :--- |
| `/api/health` | `GET` | Status do servidor, provedor IA e backend de dados ativo |
| `/api/agent/plan` | `POST` | Traduz linguagem natural em ações validadas sobre o mapa |
| `/v1/health` | `GET` | Saúde e metadados da camada de acesso a dados (`src.db`) |
| `/v1/municipios` | `GET` | Catálogo territorial (`uf`, `amazonia_legal`, `busca`, `limit`, `offset`) |
| `/v1/municipios/{id}` | `GET` | Detalhe de um município IBGE (opcional `?incluir_serie=true`) |
| `/v1/prodes` | `GET` | Desmatamento municipal (`ano`, `ano_inicio`, `ano_fim`, `uf`, `bioma`, `min_incremento_km2`) |
| `/v1/prodes/anual` | `GET` | Série anual consolidada PRODES da Amazônia Legal |
| `/v1/estban` | `GET` | Saldos municipais de crédito rural (`ano`, `uf`, `apenas_com_saldo`) |
| `/v1/exposicao` | `GET` | Exposição crédito × PRODES (`limiar_km2`, `taxa_pct`, `tipo_instituicao`, `agrupar_por`) |
| `/v1/sensibilidade` | `GET` | Matriz de sensibilidade por múltiplos limiares (`ano`, `uf`, `limiares_km2=0,10,50`) |
| `/v1/instituicoes` | `GET` | Ranking e exposição por banco (`ano`, `tipo_instituicao`, `cnpj`) |

#### Uso direto via Python (`src.db`)

```python
from src.db import ExposicaoFilter, get_repository

with get_repository() as repo:
    res = repo.query_exposicao(
        ExposicaoFilter(ano_inicio=2023, ano_fim=2023, uf="PA", limiar_km2=10.0)
    )
    print(res.meta["pct_credito_exposto"], len(res.registros))
```

Para provisionar o banco PostgreSQL futuro, aplique o schema de referência em [`sql/03_schema_postgres.sql`](sql/03_schema_postgres.sql) e defina `DATABASE_URL` no `.env`.

### 4. Reproduzir o Pipeline de Dados (Opcional)

Com o ambiente virtual Python ativado na raiz do repositório:

```bash
# 1) Extrair municípios (IBGE) e PRODES (INPE) via Base dos Dados / BigQuery
python -m src.extract.run --list
python -m src.extract.run

# 2) Coletar balancetes mensais da ESTBAN por agência (BCB, 2013–2023)
python -m src.extract.bcb

# 3) (Opcional) Extrair microdados da API OData BCB SICOR/MDCR v2
python -m src.extract.mdcr --profile core --years 2013-2023

# 4) Consolidar CSVs da ESTBAN em Parquet harmonizado (camada interim)
python -m src.transform.estban

# 5) Gerar marts analíticos (.parquet) e JSONs do painel interativo
python -m src.transform.prodes
python -m src.transform.estban_marts
```


## Notas Metodológicas e Limitações

A leitura dos indicadores exige atenção a cinco pontos documentados em detalhe no [MANUAL.md](MANUAL.md):

- Ciclo PRODES vs. ano civil:** o ano PRODES compreende o intervalo de **1º de agosto do ano anterior  a 31 de julho do ano**.

## Documentação Complementar

- **[MANUAL.md](MANUAL.md)** — Metodologia completa dos indicadores PRODES e ESTBAN, fórmulas, interpretações e guia de navegação na plataforma.
- **[docs/dicionario_dados.md](docs/dicionario_dados.md)** — Dicionário de variáveis, estatísticas descritivas e alertas de qualidade auditados em cada arquivo Parquet.
