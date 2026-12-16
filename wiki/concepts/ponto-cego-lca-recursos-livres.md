---
id: ponto-cego-lca-recursos-livres
title: Ponto Cego Regulatório: Recursos Livres e LCA
type: concept
aliases: [lca, recursos livres, fontes nao controladas, ponto cego regulatorio, vazamento regulatorio]
tags: [lca, fontes-recursos, regulacao, cmn-5193, achado-central]
sources:
  - front/public/data/mdcr_analytics_amazonia_legal.json
  - references/05_2024-10_faria_et_al_rural_credit_policy_deforestation_brazil.pdf
  - references/06_2024-12_souza_et_al_credit_where_its_due.pdf
  - references/07_2025-06_souza_et_al_nt_cmn_5193_2024_credito_rural_sustentabilidade.pdf
updated: 2026-12-10
---

# Ponto Cego Regulatório: Recursos Livres e LCA

## O Problema Identificado na Literatura
1. **Invisibilidade no SICOR público ([[cpi-mourao-et-al-2024]], [[cpi-souza-et-al-2024]]):** os estudos do CPI baseados em CAR cobrem apenas operações **subsidiadas** (fontes públicas, equalização ou Proagro), pois operações com **recursos livres** não reportam CAR na base pública — embora usufruam de subsídios fiscais expressivos (**IOF zero** pelo Dec. 6.306/2007 e **isenção de IR sobre LCAs**).
2. **Exclusão na nova regulação ([[cpi-souza-et-al-2025]]):** tanto o veto inédito a projetos com supressão de vegetação nativa quanto a checagem obrigatória via PRODES a partir de `2/jan/2026` da [[regulacao-cmn-mcr|Res. CMN 5.193/2024]] aplicam-se **exclusivamente às 6 fontes controladas/direcionadas** (obrigatórios, operações oficiais, equalizados/BNDES, poupança controlada, FCFs e Funcafé), deixando os **recursos livres e LCAs não controladas** de fora.
3. **Agenda deixada aberta por [[faria-et-al-2025]]:** os autores notaram tíquete médio **5,1× maior** nas fontes livres (`R$ 531 mil` na LCA) e recomendaram isolar o papel da LCA em séries mais longas.

## O que os Nossos Dados do MDCR Revelam na Amazônia Legal (`2014–2023`)
Por reconciliação exata ao centavo entre `mdcr_segmento_if_uf` e `mdcr_fonte_recursos_if` (mais `0502 = FNE` exclusivo do BNB no MA), mapeamos **100,0% do volume** da Amazônia Legal em [[mdcr-sicor-bcb|MDCR]]:

| Regime da fonte (Anos PRODES `2014–2023`) | Volume AL (`R$` bi nom.) | Fatia `2014` | Fatia `2023` | Exposto `>= 10 km²` | Exposto `>= 50 km²` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Controlada / Equalizada (MCR / FCFs)** | 242,41 (`63,0%`) | **88,3%** | **48,9%** | 58,8% | 14,9% |
| **Não Controlada — LCA (Livre, `0430`)** | 59,02 (`15,4%`) | **0,01%** | **29,8%** | 55,0% | 14,6% |
| **Não Controlada — Outras Livres** *(Poupança Livre `0303`, Livres `0402`, BNDES Livre `0506`, Ext. `0850`)* | 77,28 (`20,1%`) | **11,7%** | **21,3%** | 55,6% | 14,9% |
| **LCA — Taxa Favorecida (`0440`, `2016–2019`)** | 5,81 (`1,5%`) | 0,0% | 0,0% | 54,5% | 7,3% |

### Achado Central
Em menos de uma década, as **fontes não controladas (LCA Livre + Outras Livres)** saltaram de **11,7% (`2014`)** para **51,1% (`2023`)** de todo o crédito rural contratado na Amazônia Legal (`0430` — LCA Livre — tornou-se isoladamente a **maior fonte de recursos da região** no acumulado `2013–2023`, `R$ 78,66 bi`). Como sua taxa de exposição territorial (`55,0%–55,6%` em `>= 10 km²`) é praticamente idêntica à das fontes controladas (`58,8%`), **mais da metade do crédito rural amazônico de 2023 está fora do alcance da checagem PRODES prevista para 2026**, configurando elevado risco de **vazamento regulatório (*regulatory leakage*)**.

## Ver também
- [[regulacao-cmn-mcr]] · [[mdcr-sicor-bcb]] · [[cpi-souza-et-al-2025]] · [[resposta-central-case-2013-2023]]
