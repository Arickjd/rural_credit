---
id: programas-porte-produtor
title: Programas e Porte do Produtor (Pronaf, Pronamp, ABC e Faixas)
type: entity
aliases: [porte do produtor, pronaf, pronamp, abc, renovagro, sem programa, faixa de valor]
tags: [porte, programas, pronaf, pronamp, abc, mdcr]
sources:
  - front/public/data/mdcr_analytics_amazonia_legal.json
  - references/03_2020_assuncao_et_al_effect_of_rural_credit_on_deforestation.pdf
  - references/04_2024-07_mourao_et_al_car_a_car_credito_rural_desmatamento.pdf
  - references/05_2024-10_faria_et_al_rural_credit_policy_deforestation_brazil.pdf
updated: 2026-12-10
---

# Programas e Porte do Produtor (Pronaf, Pronamp, ABC e Faixas)

Como o [[mdcr-sicor-bcb|MDCR]] não traz a área do imóvel rural (CAR), o projeto avalia o porte por **duas lentes complementares**: o enquadramento oficial de **programa no nível municipal** (`mdcr_contratos_municipio`) e as **13 faixas de valor do contrato no nível estadual** (`mdcr_faixa_uf`).

## 1. Enquadramento por Programa na Amazônia Legal (`2014–2023`, ciclos PRODES)

| Grupo de Porte / Programa | Volume (`R$` bi) | % Volume | % Contratos | Tíquete médio | Exp. `>= 10 km²` | Exp. `>= 50 km²` | Exp. `>= 0,25% área` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Sem Programa (Empresarial / Grande)** (`0999`) | 282,22 | **73,4%** | 20,2% | `R$ 673,0 mil` | 57,7% | 14,3% | 45,2% |
| **Pronaf (Familiar / Pequeno)** (`0001`) | 37,42 | **9,7%** | **68,7%** | `R$ 26,3 mil` | 55,2% | **20,7%** | 50,4% |
| **Pronamp (Médio Produtor)** (`0050`) | 30,23 | 7,9% | 7,3% | `R$ 200,8 mil` | 55,8% | 14,0% | 48,7% |
| **Outros Programas Empresariais** *(Moderfrota, PCA etc.)* | 27,10 | 7,1% | 3,1% | `R$ 423,2 mil` | 58,2% | 11,5% | 40,9% |
| **Linhas Verdes (ABC / Renovagro / FNO-ABC)** | 7,53 | **2,0%** | 0,7% | `R$ 497,0 mil` | **62,8%** | 14,8% | **51,1%** |

### Leitura Crítica à Luz da Literatura
* **Assimetria extrema de volume vs. contratos:** o bloco empresarial (**Sem Programa + Outros Empresariais**) concentra **80,5% do volume financeiro** em apenas **23,3%** dos contratos; o **Pronaf** reúne **68,7% dos contratos** (`1,43 milhão`), mas menos de **10% do dinheiro**.
* **Por que o Pronaf marca `20,7%` em `>= 50 km²/ano`?** Esse número é um alerta clássico de **[[exposicao-municipal-vs-car|falácia ecológica]]**: milhares de agricultores familiares vivem nos mesmos municípios gigantes da fronteira ativa (Altamira, Porto Velho, São Félix do Xingu, Lábrea). No nível do imóvel ([[cpi-mourao-et-al-2024]]), **os 5% maiores imóveis** (média `510 ha` vs. `52 ha`) respondem por **74%** do desmatamento associado ao crédito, e na evidência causal de [[assuncao-et-al-2020]] apenas **grandes contratos de pecuária (`>p75`)** reagiram à Res. 3.545.
* **Linhas Verdes (`ABC / Renovagro`):** ainda representam apenas **2,0%** do crédito da Amazônia Legal (`R$ 7,53 bi`), mas operam fortemente em municípios sob pressão (`62,8%` em `>= 10 km²`), refletindo demanda por recuperação de pastagens e intensificação justamente no arco de expansão.

## 2. Concentração por Faixa de Valor do Contrato (`mdcr_faixa_uf`, 9 UFs, `2013–2023`)
* **`Até R$ 50 mil`:** **65,7%** dos contratos (`1,65 milhão`), mas apenas **4,3%** do volume (`R$ 19,3 bi`).
* **`R$ 50 mil a 500 mil`:** `26,7%` dos contratos e `26,0%` do volume (`R$ 115,8 bi`).
* **`Acima de R$ 500 mil` (3 faixas superiores):** apenas **7,6% dos contratos** concentram **69,7% de todo o dinheiro** (`R$ 310,7 bi`) — sendo que **`0,25%` dos contratos (`> R$ 5 milhões`, tíquete médio `R$ 11,0 milhões`) absorvem `15,3%` (`R$ 68,0 bi`)** do total!

## Ver também
- [[mdcr-sicor-bcb]] · [[exposicao-municipal-vs-car]] · [[cpi-mourao-et-al-2024]] · [[assuncao-et-al-2020]]
