---
id: fronteiras-amazonicas-c1-c5
title: Fronteiras Amazônicas (C1–C5) e Biomas na Amazônia Legal
type: concept
aliases: [borlaug, jevons, clusters c1 c5, estagios de fronteira, bioma amazonia vs cerrado, amazonia legal]
tags: [fronteiras, heterogeneidade, biomas, cerrado, amazonia]
sources:
  - front/public/data/mdcr_analytics_amazonia_legal.json
  - references/04_2024-07_mourao_et_al_car_a_car_credito_rural_desmatamento.pdf
  - references/08_2026_ruggiero_et_al_when_does_higher_credit_lower_forest_area.pdf
updated: 2026-12-10
---

# Fronteiras Amazônicas (C1–C5) e Biomas na Amazônia Legal

## Coexistência de Borlaug e Jevons (`[[ruggiero-pereda-pfaff-2026]]`)
Sob o modelo espacial de von Thünen, o efeito causal do crédito rural não tem sinal único na Amazônia — ele muda conforme o **setor (agricultura vs. pecuária)** e o **estágio da fronteira / governança fundiária (SIGEF)**:
* **C1 (Pós-fronteira consolidada, `<20%` vegetação nativa):** terra cara e fiscalizada; nenhum crédito expande desmate, e crédito pecuário sugere redução (**`-0,122*`**, efeito *Borlaug / forest sparing*).
* **C2 (Fronteira pequena com baixa formalização):** efeito nulo tanto para agricultura quanto para pecuária.
* **C3 (Fronteira secundária de commodities, alto SIGEF `>1%` — concentra 89,7% da lavoura):** **crédito agrícola** aumenta desmatamento (**`+0,181**`**), pois grãos mecanizados exigem colateral formal; crédito pecuário é neutro.
* **C4 (Fronteira ativa grande, baixo SIGEF) e C5 (Pré-fronteira remota `>90%` floresta):** **crédito pecuário** dispara o desmatamento (**`+0,299***`** em C4 e **`+0,492***`** em C5), com o gado atuando como vetor de apropriação fundiária sem Estado.

## Amazônia Legal ≠ Bioma Amazônia: O Peso do Cerrado nos Nossos Dados
A **Amazônia Legal** (recorte político-administrativo, LC 124/2007, 9 UFs) engloba **três biomas**: **128 dos 772 municípios** são multi-bioma (127 com 2 biomas e 1 com 3).

Nos dados integrados do projeto (`[[prodes-amazonia-legal]]` × `[[mdcr-sicor-bcb]]`, ciclos PRODES `2014–2023`):
* **Municípios de Bioma Amazônia predominante (503 mun.):** respondem por **66,3%** do desmatamento (`87.912 km²`) e **50,7%** do crédito MDCR (`R$ 195,0 bi`), com exposição de **58,4%** (`>= 10 km²`) e **43,3%** (`>= 0,25% área`).
* **Municípios de Bioma Cerrado predominante (265 mun.):** respondem por **32,4%** do desmatamento (`42.934 km²`, subindo para **34,6%** quando somadas todas as frações de bioma Cerrado nos municípios mistos) e absorvem **48,0% de todo o crédito rural da Amazônia Legal (`R$ 184,6 bi`)** — exibindo **maior exposição relativa (`48,8%` em `>= 0,25% área`)** que o Bioma Amazônia!
* **Pantanal (4 mun.):** **1,3%** do desmatamento e **1,3%** do crédito.

Esse achado converge com [[cpi-mourao-et-al-2024]] (no Brasil, o Cerrado concentra **47%** do crédito associado a desmatamento e **50%** da área desmatada associada) e explica por que **Balsas/MA** (Cerrado) aparece em **2º lugar** no volume de crédito MDCR exposto (`R$ 5,23 bi`) e **8º lugar** no desmatamento total da Amazônia Legal (`1.920 km²`), enquanto polos de commodities de MT (`Nova Ubiratã`, `Querência`, `Nova Mutum`, `Diamantino`, `Paranatinga`) lideram o ranking de crédito exposto — espelhando exatamente o perfil **C3** de [[ruggiero-pereda-pfaff-2026]].

## Ver também
- [[prodes-amazonia-legal]] · [[mdcr-sicor-bcb]] · [[resposta-central-case-2013-2023]]
