# Schema da LLM Wiki — PICD Amazônia Legal

Este documento define o contrato estrutural e operacional da base de conhecimento **LLM Wiki** (inspirada no padrão *LLM Knowledge Base* de Andrej Karpathy) do projeto **Crédito Rural e Desmatamento na Amazônia Legal (`2013–2023`)**.

---

## 1. Arquitetura em 3 Camadas

1. **Camada 1 — Fontes Brutas Imutáveis (*Raw Sources*):**
   - Literatura original em `references/*.pdf` (artigos acadêmicos e relatórios técnicos `1999–2026`).
   - Dados analíticos auditados em `data/marts/*.parquet` e `front/public/data/*.json`.
   - Documentação técnica de referência (`MANUAL.md`, `docs/dicionario_dados.md`).
   - **Regra:** agentes e scripts **leem**, mas **nunca alteram** fontes brutas.
2. **Camada 2 — A Wiki Semântica Compilada (`wiki/`):**
   - Páginas Markdown interligadas por `[[wikilinks]]`, compatíveis com leitura humana (Obsidian / GitHub) e navegação agêntica via `src/wiki/store.py`.
   - Mantida de forma incremental e auditável sem depender de bancos vetoriais pesados.
3. **Camada 3 — Este Schema (`wiki/SCHEMA.md`) + Operações (`Ingest`, `Query`, `Lint`):**
   - Regras determinísticas que garantem organização, proveniência obrigatória, ausência de links quebrados e consistência numérica.

---

## 2. Taxonomia de Diretórios

| Pasta / Arquivo | Papel | Exemplos |
| :--- | :--- | :--- |
| `wiki/SCHEMA.md` | Contrato operacional da wiki (este arquivo) | Regras de frontmatter, links e `lint` |
| `wiki/index.md` | Mapa mestre de navegação | Catálogo categorizado de todas as páginas |
| `wiki/log.md` | Changelog *append-only* | Registro datado de ingestões, edições e auditorias |
| `wiki/concepts/` | Conceitos, definições e metodologias | `[[estoque-vs-fluxo]]`, `[[causalidade-vs-exposicao]]` |
| `wiki/entities/` | Bases de dados, normas, instituições e programas | `[[prodes-amazonia-legal]]`, `[[mdcr-sicor-bcb]]`, `[[regulacao-cmn-mcr]]` |
| `wiki/sources/` | Fichas compiladas das fontes da literatura | `[[assuncao-et-al-2020]]`, `[[ruggiero-pereda-pfaff-2026]]` |
| `wiki/syntheses/` | Sínteses transversais / respostas compiladas | `[[resposta-central-case-2013-2023]]`, `[[confronto-plataforma-vs-cpi]]` |

---

## 3. Padrão Obrigatório de Página (Frontmatter + Wikilinks)

Toda página em `wiki/{concepts,entities,sources,syntheses}/*.md` deve iniciar com frontmatter YAML simples:

```yaml
---
id: slug-unico-da-pagina
title: Título Claro e Semântico
type: concept | entity | source | synthesis
aliases: [sinonimo 1, sigla 2]
tags: [tema-1, tema-2]
sources:
  - references/arquivo.pdf
  - front/public/data/mdcr_analytics_amazonia_legal.json
updated: 2026-12-10
---
```

### Convenções de Escrita e Integridade
- **Slug e nome de arquivo:** minúsculas com hífen (`kebab-case`), sem acentos; `id` deve ser idêntico ao nome do arquivo sem `.md`.
- **Wikilinks (`[[slug]]` ou `[[slug|Rótulo]]`):** todo conceito, entidade ou artigo citado deve usar wikilink apontando para um `id` válido existente.
- **Proveniência obrigatória:** todo número estatístico deve citar a fonte exata (tabela/seção do artigo ou JSON/mart do projeto) e todos os caminhos listados em `sources` devem existir no repositório.
- **Separação rigorosa de interpretações:** jamais afirmar causalidade a partir de métricas descritivas municipais (`[[causalidade-vs-exposicao]]`) nem misturar escala municipal com imóvel CAR (`[[exposicao-municipal-vs-car]]`).

---

## 4. Ciclo Operacional (`Ingest` · `Query` · `Lint`)

1. **Ingest:** ao adicionar um novo artigo em `references/` ou atualizar um mart em `data/marts/`, criar/atualizar a ficha em `wiki/sources/` ou `wiki/entities/`, propagar os impactos para as páginas de `concepts/` e `syntheses/`, atualizar `wiki/index.md` e registrar a operação em `wiki/log.md`.
2. **Query:** o agente (`src/api/agent.py`) e o servidor MCP (`src/mcp_server.py`) consultam a wiki via `src.wiki.store` (busca léxica ponderada por título, aliases, tags e headings + travessia de 1 salto nos `[[wikilinks]]`), recuperando contexto compacto e auditado com rastreabilidade das páginas usadas.
3. **Lint:** executar `python -m src.wiki.store --lint` (ou `GET /v1/wiki/lint`) para validar:
   - zero `[[wikilinks]]` quebrados;
   - zero páginas órfãs (sem backlinks internos além de `index.md`) ou ausentes em `wiki/index.md`;
   - frontmatter obrigatório completo e `id == filename`;
   - todos os caminhos de `sources` existentes no repositório.
