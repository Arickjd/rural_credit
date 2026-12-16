---
id: estban-bcb
title: ESTBAN por Agência (BCB Doc. 4500)
type: entity
aliases: [estban, estatistica bancaria mensal, documento 4500, verbetes 163 166, saldo rural agencia]
tags: [base-dados, estban, bcb, bancos, estoque]
sources:
  - MANUAL.md
  - docs/dicionario_dados.md
  - front/public/data/estban_amazonia_legal.json
  - front/public/data/mdcr_analytics_amazonia_legal.json
updated: 2026-12-10
---

# ESTBAN por Agência (BCB Doc. 4500)

## Natureza, Cobertura e Harmonização
A **Estatística Bancária Mensal por Agência (ESTBAN / Doc. 4500 — BCB)** é coletada por `src/extract/bcb.py`, consolidada em `data/interim/estban_agencia_2013_2023.parquet` (`src/transform/estban.py`, 2.687.575 linhas, 131 de 132 meses — `202307` veio vazio no portal do BCB) e cruzada com o [[prodes-amazonia-legal|PRODES]] em fechamento de dezembro por `src/transform/estban_marts.py`.

* **Unidade contábil:** mede **saldo contábil em estoque** (reais nominais) contabilizado no **município da agência bancária** (ver [[estoque-vs-fluxo]]).
* **Harmonização pós-agosto/2017:** em ago/2017 o BCB consolidou os verbetes rurais `163`, `164`, `165` e `166` dentro do verbete `163` (e removeu `164–166` do leiaute em jul/2022) — quebra que obrigou [[ruggiero-pereda-pfaff-2026]] a encerrar seu painel em `2017`. O pipeline harmoniza uma série contínua somando `credito_rural_total = 163 + 164 + 165 + 166` (tratando `NaN` como 0) de `2013` a `2023`.
* **Escopo institucional:** cobre apenas **bancos comerciais e bancos múltiplos com carteira comercial** (12 bancos com saldo rural na Amazônia Legal). **Cooperativas de crédito singulares** (Sicredi, Sicoob, Cresol) **não integram** a ESTBAN.

## Números-Chave na Amazônia Legal (`2013–2023`)
* **Saldo rural em dez/2023:** **`R$ 101,2 bilhões`** em **1.572 agências** de **347 municípios** (`427` municípios distintos tiveram saldo rural em algum fechamento de `2014–2023` — contra `769` no [[mdcr-sicor-bcb|MDCR]]).
* **Composição por controle societário (`2014–2023`):** **Bancos Públicos** = **89,1%** do saldo (exposição `>= 10 km²`: **48,4%**); **Bancos Privados** = **10,9%** do saldo (exposição `>= 10 km²`: **33,6%**). Ver detalhes por banco em [[instituicoes-financeiras]].
* **Exposição municipal × PRODES (`2014–2023`):** **`97,4%`** (`> 0 km²`), **`46,8%`** (`>= 10 km²/ano`), **`24,5%`** (`>= 25 km²/ano`), **`12,4%`** (`>= 50 km²/ano`), **`38,5%`** (`>= 0,25% área`) e **`76,2%`** (janela 3 anos `>= 10 km²`).

## Limitações Estruturais Frente ao MDCR e ao CPI
1. **Viés de agência (efeito polo):** produtores de municípios de fronteira sem agência física aparecem contabilizados na capital ou cidade-polo vizinha — por isso a exposição da ESTBAN (`46,8%` em `>= 10 km²`) fica sistematicamente abaixo do [[mdcr-sicor-bcb|MDCR]] (`57,5%`).
2. **Ausência de finalidade, porte, produto e cooperativas:** superada pela integração das 7 tabelas do [[mdcr-sicor-bcb|MDCR]].
3. **Não somar estoques entre anos:** cada dezembro já inclui contratos plurianuais anteriores (ver [[estoque-vs-fluxo]]).

## Ver também
- [[mdcr-sicor-bcb]] · [[instituicoes-financeiras]] · [[exposicao-municipal-vs-car]] · [[ruggiero-pereda-pfaff-2026]]
