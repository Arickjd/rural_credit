---
id: estoque-vs-fluxo
title: Estoque vs. Fluxo, Ano PRODES e Valores Reais
type: concept
aliases: [estoque e fluxo, ano prodes, incremento anual, ipca, valores nominais]
tags: [metodologia, prodes, estban, mdcr, serie-temporal]
sources:
  - MANUAL.md
  - docs/dicionario_dados.md
  - references/01_1999_angelsen_kaimowitz_rethinking_causes_of_deforestation.pdf
  - references/03_2020_assuncao_et_al_effect_of_rural_credit_on_deforestation.pdf
updated: 2026-12-10
---

# Estoque vs. Fluxo, Ano PRODES e Valores Reais

## 1. Estoque vs. Fluxo no Desmatamento (PRODES)
No arquivo bruto do [[prodes-amazonia-legal|PRODES]], a coluna `desmatado` registra o **estoque histórico acumulado** desde o início do monitoramento. Como alerta [[angelsen-kaimowitz-1999]] (citando Kummer & Sham, 1994), confundir estoque acumulado com desmatamento recente distorce completamente a análise: municípios antigos de pós-fronteira possuem estoque alto e fluxo próximo de zero.

* **Fluxo anual (`incremento_km2`):** calculado por primeira diferença intramunicipal (`desmatado(t) - desmatado(t-1)`), após somar todas as frações de bioma dos 128 municípios multi-bioma da Amazônia Legal (`src/transform/prodes.py`). Com série bruta começando em `2013`, os incrementos válidos cobrem **`2014–2023`**.
* **Taxas normalizadas:** `pct_area_desm_ano = incremento / area_total` (denominador fixo, evitando *ratio bias*) e `pct_veg_desm_ano = incremento / vegetacao_natural(t-1)` (usando `shift(1)` para medir a perda percentual sobre a floresta de pé no fim do ano anterior, como em [[ruggiero-pereda-pfaff-2026]]).

## 2. Estoque vs. Fluxo no Crédito Rural (ESTBAN vs. MDCR)
* **[[estban-bcb|ESTBAN]] = Estoque contábil na agência:** cada fechamento de dezembro retrata o saldo em aberto de contratos assinados naquele ano e em safras anteriores. **Regra de ouro:** nunca somar saldos de dezembro de anos diferentes como se fossem novas contratações (um contrato de investimento de 5 anos seria contado 5 vezes); para a ESTBAN, reportar sempre o saldo de fechamento (ex.: `R$ 101,2 bi` em dez/2023) ou a média anual.
* **[[mdcr-sicor-bcb|MDCR]] = Fluxo de novas contratações no empreendimento:** cada linha mensal representa operações efetivamente contratadas naquela competência, podendo ser somada ao longo dos meses e anos (`R$ 439,89 bi` na AL em 11 anos civis `2013–2023`; `R$ 384,51 bi` nos 10 ciclos PRODES fechados `2014–2023`).

## 3. Alinhamento ao Ano PRODES (`ago/t-1` a `jul/t`)
O ciclo de monitoramento do INPE não coincide com o ano civil: o **ano PRODES `t`** cobre de **1º de agosto de `t-1` a 31 de julho de `t`**. Seguindo [[assuncao-et-al-2020]], [[cpi-mourao-et-al-2024]] e [[cpi-souza-et-al-2024]], o pipeline MDCR reagrega os fluxos mensais (`ano_prodes = ano + 1` se `mes >= 8`, senão `ano`), produzindo **10 ciclos PRODES completos (`2014–2023`)** sincronizados ao satélite.

## 4. Valores Nominais vs. Reais (IPCA)
Os valores monetários na camada `interim` (`estban_agencia_2013_2023.parquet` e `mdcr_*_2013_2023.parquet`) estão em **reais nominais (`R$`)**:
* **Participações percentuais (`%`) dentro de cada ano** (ex.: `%` exposta, `%` LCA, `%` cooperativas) já são rigorosamente comparáveis entre `2014` e `2023`.
* **Comparações intertemporais de volume em `R$`** exigem deflação pelo **IPCA (IBGE)** (padrão de [[faria-et-al-2025]] e [[cpi-souza-et-al-2024]]) para evitar distorção inflacionária.

## Ver também
- [[exposicao-municipal-vs-car]] · [[prodes-amazonia-legal]] · [[estban-bcb]] · [[mdcr-sicor-bcb]]
