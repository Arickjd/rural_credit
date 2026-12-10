---
id: confronto-plataforma-vs-cpi
title: Confronto Plataforma Municipal vs. Referência da CPI (36%)
type: synthesis
aliases: [confronto cpi, diferenca cpi 36, comparacao cpi, escala municipal vs car]
tags: [sintese, cpi, confronto, metodologia, escala]
sources:
  - MANUAL.md
  - front/public/data/mdcr_analytics_amazonia_legal.json
  - references/04_2024-07_mourao_et_al_car_a_car_credito_rural_desmatamento.pdf
  - references/06_2024-12_souza_et_al_credit_where_its_due.pdf
updated: 2026-12-10
---

# Confronto Metodológico: Plataforma PICD (Municipal) vs. Referência da CPI (`36%`)

Os estudos do CPI/PUC-Rio são o principal benchmark empírico do debate brasileiro: **`15%`** do crédito subsidiado em `2020–2022` ([[cpi-mourao-et-al-2024]]) e **`36%`** (`R$ 205,6 bi` de `R$ 567,7 bi` com CAR) em `2020–2024` considerando desmatamento histórico `2009–2023` ([[cpi-souza-et-al-2024]], sendo **`17%`** por CAR vs. **`7%`** por gleba em `2020–2023`).

Na plataforma PICD (escala municipal, `2014–2023`), a exposição varia conforme o limiar e a base: **`98,5%` MDCR / `97,4%` ESTBAN** (`> 0 km²`), **`57,5%` / `46,8%`** (`>= 10 km²/ano`), **`45,8%` / `38,5%`** (`>= 0,25% área`) e **`14,7%` / `12,4%`** (`>= 50 km²/ano`). As diferenças decorrem de **cinco escolhas estruturais**:

| Dimensão | Referência CPI (`[[cpi-souza-et-al-2024]]` / `[[cpi-mourao-et-al-2024]]`) | Plataforma PICD (`[[mdcr-sicor-bcb]]` & `[[estban-bcb]]`) | Direção do Impacto |
| :--- | :--- | :--- | :--- |
| **1. Universo de crédito** | Apenas **crédito subsidiado com CAR** no SICOR público (exclui recursos livres/LCA). | **MDCR:** todo o SNCR (controlado + **51,1% livres/LCA em 2023** + cooperativas). **ESTBAN:** estoque bancário comercial (sem cooperativas). | Captura o [[ponto-cego-lca-recursos-livres|ponto cego de recursos livres/LCA]] ausente no SICOR público. |
| **2. Unidade espacial** | **Imóvel rural individual (CAR)** (`17%` em 2020–23) ou **gleba** (`7%`). | **Município** (`772` mun. AL no MDCR; `427` com agência na ESTBAN). | **Agregação municipal infla o % exposto** sob cortes frouxos ([[exposicao-municipal-vs-car|falácia ecológica]]). |
| **3. Período e geografia** | Crédito `2020–2024` × PRODES `2009–2023` (15 anos); **Brasil inteiro** (inclui Mata Atlântica/Sul). | Série longa **`2013–2023`** (`2014–2023` fluxo); foco exclusivo na **Amazônia Legal**. | Focar só na Amazônia Legal eleva a incidência frente ao Brasil; porém a régua anual observa 1 ano (vs. 15 anos pós-2008 na CPI). |
| **4. Definição de desmatamento** | Polígono PRODES **`> 1 ha` (`0,01 km²`)** dentro do imóvel CAR. | **Motor de sensibilidade municipal** (`> 0`, `>= 10`, `>= 50 km²`, `>= 0,25% área`, janela 3 anos). | Mostra de forma transparente como a exposição municipal cruza a faixa dos `15%–36%` da CPI conforme a severidade do limiar. |
| **5. Estoque vs. Fluxo** | **Fluxo** de contratações (IPCA jul/2024). | **MDCR = Fluxo** (alinhado ao CPI); **ESTBAN = Estoque** na agência (nominais em `interim`). | Separar MDCR e ESTBAN evita misturar novas contratações com saldos herdados ([[estoque-vs-fluxo]]). |

## Conclusão da Conciliação
As duas abordagens são **complementares, não concorrentes**: o CPI responde *"qual parcela do crédito subsidiado caiu diretamente em imóveis com histórico de desmatamento?"*, enquanto a plataforma PICD responde *"qual parcela do fluxo total do SNCR (incluindo recursos livres/LCA e cooperativas) e do estoque bancário circulou em municípios sob desmatamento ativo ao longo de toda a década 2013–2023?"*.

## Ver também
- [[resposta-central-case-2013-2023]] · [[exposicao-municipal-vs-car]] · [[cpi-souza-et-al-2024]] · [[cpi-mourao-et-al-2024]]
