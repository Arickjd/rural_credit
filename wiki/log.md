# Log de Operações da LLM Wiki

Registro cronológico *append-only* das operações de **Ingest**, **Update** e **Lint** realizadas sobre `wiki/`.

---

## 2026-12-10 — Ingestão Inicial Completa (Bootstrap da LLM Wiki)
- **Operação:** `INGEST` + `BOOTSTRAP`
- **Fontes ingeridas:**
  - Literatura completa em `references/` (8 PDFs `1999–2026`; `02_2013_assuncao_et_al` triado como preliminar e absorvido em `[[assuncao-et-al-2020]]`).
  - Camada analítica e payloads oficiais: `front/public/data/prodes_amazonia_legal.json`, `front/public/data/estban_amazonia_legal.json`, `front/public/data/mdcr_analytics_amazonia_legal.json`, `MANUAL.md` e `docs/dicionario_dados.md`.
- **Páginas criadas (20 páginas semânticas + 3 meta-arquivos):**
  - `concepts/` (5): `[[exposicao-municipal-vs-car]]`, `[[estoque-vs-fluxo]]`, `[[causalidade-vs-exposicao]]`, `[[fronteiras-amazonicas-c1-c5]]`, `[[ponto-cego-lca-recursos-livres]]`.
  - `entities/` (6): `[[prodes-amazonia-legal]]`, `[[estban-bcb]]`, `[[mdcr-sicor-bcb]]`, `[[regulacao-cmn-mcr]]`, `[[instituicoes-financeiras]]`, `[[programas-porte-produtor]]`.
  - `sources/` (7): `[[angelsen-kaimowitz-1999]]`, `[[assuncao-et-al-2020]]`, `[[cpi-mourao-et-al-2024]]`, `[[faria-et-al-2025]]`, `[[cpi-souza-et-al-2024]]`, `[[cpi-souza-et-al-2025]]`, `[[ruggiero-pereda-pfaff-2026]]`.
  - `syntheses/` (2): `[[resposta-central-case-2013-2023]]`, `[[confronto-plataforma-vs-cpi]]`.
- **Integração de runtime:** motor Python `src/wiki/store.py` conectado ao Agente (`src/api/agent.py`), à API REST (`/v1/wiki/*` em `src/api/app.py`) e ao servidor MCP (`src/mcp_server.py`).
