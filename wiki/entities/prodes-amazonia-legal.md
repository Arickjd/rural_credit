---
id: prodes-amazonia-legal
title: PRODES/INPE na Amazônia Legal (2013–2023)
type: entity
aliases: [prodes, inpe, desmatamento prodes, curva de pareto, incremento anual]
tags: [base-dados, prodes, desmatamento, pareto, amazonia-legal]
sources:
  - MANUAL.md
  - docs/dicionario_dados.md
  - front/public/data/prodes_amazonia_legal.json
  - front/public/data/mdcr_analytics_amazonia_legal.json
updated: 2026-12-10
---

# PRODES/INPE na Amazônia Legal (2013–2023)

## Origem e Cobertura Territorial
Extraído via Base dos Dados (`br_inpe_prodes.municipio_bioma`, `sql/02_mun_desmatamento.sql`) e transformado por `src/transform/prodes.py` em `data/marts/prodes_amazonia_legal_municipal.parquet` (`8.492` linhas = `772` municípios × `11` anos) e `front/public/data/prodes_amazonia_legal.json`.

* **Recorte municipal (772 de 773):** o IBGE registra **773** municípios na Amazônia Legal, mas **Boa Esperança do Norte/MT (`5101837`)**, emancipado recentemente, não consta na malha histórica PRODES `2013–2023`. No Maranhão, apenas **181 de 217 municípios** integram a Amazônia Legal (os 36 restantes ficam fora do recorte).
* **Municípios multi-bioma:** **128 municípios** abrangem mais de um bioma (127 com 2 biomas; 1 com 3). Entre `2014–2023`, o incremento somou **`132.594 km²`** na Amazônia Legal: **64,2%** no Bioma Amazônia (`85.127 km²`), **34,6%** no Bioma Cerrado (`45.829 km²`) e **1,2%** no Pantanal (`1.638 km²`). Ver [[fronteiras-amazonicas-c1-c5]].
* **Qualidade:** zero duplicatas, zero incrementos negativos e erro máximo de fechamento `|area_total - soma_componentes| = 0,05 km²` (há 131 registros pontuais de `vegetacao_natural < 0` na base original do INPE por resíduo cartográfico).

## Dinâmica Anual (`2014–2023`, ciclo PRODES ago–jul)
O incremento anual é derivado por primeira diferença sobre o estoque acumulado `desmatado` (ver [[estoque-vs-fluxo]]). A série mostra forte escalada em `2019–2022` — saltando de `9.971 km²` (`2014`) até o pico de **`17.909 km²` (`2022`)** — seguida de recuo em `2023` (**`13.261 km²`**).

## Concentração Espacial — Curva de Pareto (`2014–2023`)
O desmatamento na Amazônia Legal é altamente concentrado (paralelo municipal à concentração por imóvel de [[cpi-mourao-et-al-2024]]):
* **Top 10 municípios (`1,3%`):** **21,3%** do desmatamento (`28.294 km²`) — líderes: Altamira/PA (`4.747 km²`), Porto Velho/RO (`3.834 km²`), São Félix do Xingu/PA (`3.760 km²`), Lábrea/AM (`3.483 km²`), Apuí/AM (`2.520 km²`), Colniza/MT (`2.279 km²`), Novo Progresso/PA (`2.016 km²`) e **Balsas/MA** (`1.920 km²`, Cerrado).
* **Top 50 municípios (`6,5%`):** **47,4%** do desmatamento (e **51,4%** do crédito MDCR exposto sob `>= 10 km²`).
* **Top 100 municípios (`13,0%`):** **63,3%** do desmatamento (e **71,8%** do crédito MDCR exposto).
* **Top 200 municípios (`25,9%`):** **81,7%** do desmatamento.

## Calibração de Limiares
Ver tabela completa em [[exposicao-municipal-vs-car]]: `> 0 km²` marca **88,9%** dos municípios-ano (pouco discriminante), enquanto **`>= 10 km²/ano`** marca **34,8%** e captura **91,0%** de todo o desmatamento.

## Ver também
- [[estoque-vs-fluxo]] · [[exposicao-municipal-vs-car]] · [[fronteiras-amazonicas-c1-c5]] · [[resposta-central-case-2013-2023]]
