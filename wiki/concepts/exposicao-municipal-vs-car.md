---
id: exposicao-municipal-vs-car
title: Exposição Municipal vs. Imóvel (CAR) e Falácia Ecológica
type: concept
aliases: [exposicao municipal, exposicao territorial, falacia ecologica, motor de sensibilidade, limiares de exposicao]
tags: [metodologia, exposicao, sensibilidade, car, falacia-ecologica]
sources:
  - MANUAL.md
  - front/public/data/mdcr_analytics_amazonia_legal.json
  - references/04_2024-07_mourao_et_al_car_a_car_credito_rural_desmatamento.pdf
  - references/06_2024-12_souza_et_al_credit_where_its_due.pdf
updated: 2026-12-10
---

# Exposição Municipal vs. Imóvel (CAR) e Falácia Ecológica

## Definição
**Exposição municipal ao desmatamento** mede a parcela do crédito rural (em `R$` ou `%`) alocada em municípios que ultrapassaram um limiar definido de desmatamento recente no [[prodes-amazonia-legal|PRODES]] naquele ano:

$$\text{Exposição (\%)} = 100 \times \frac{\sum \text{Crédito em municípios com } \text{exposto}=1}{\sum \text{Crédito total da Amazônia Legal}}$$

Trata-se de uma métrica de **risco territorial de carteira**, não de imputação individual nem de efeito causal (ver [[causalidade-vs-exposicao]]).

## Calibração dos 7 Critérios de Sensibilidade (`2014–2023`)
Como a escolha de um único corte municipal seria arbitrária, a plataforma avalia sete definições complementares comparando [[mdcr-sicor-bcb|MDCR]] (fluxo no empreendimento, 769 mun.) e [[estban-bcb|ESTBAN]] (estoque na agência, 427 mun.):

| Critério de exposição | % mun.-ano expostos | % desmatamento capturado | MDCR valor exposto | MDCR contratos expostos | ESTBAN saldo exposto |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `> 0 km²/ano` | 88,9% | 100,0% | 98,5% | 91,7% | 97,4% |
| `>= 1 km²/ano` (100 ha) | 70,0% | 99,6% | 92,5% | 79,7% | 89,8% |
| **`>= 10 km²/ano` (Principal)** | **34,8%** | **91,0%** | **57,5%** | **47,5%** | **46,8%** |
| `>= 25 km²/ano` | 17,4% | 74,5% | 32,7% | 27,4% | 24,5% |
| `>= 50 km²/ano` | 7,8% | 55,0% | 14,7% | 13,3% | 12,4% |
| **`>= 0,25% área mun./ano` (Relativo)** | **39,8%** | **82,9%** | **45,8%** | **46,7%** | **38,5%** |
| `Janela 3 anos >= 10 km²` (`2016–2023`) | 54,5% | 97,6% | 84,6% | 67,7% | 76,2% |

* **Por que `>= 10 km²/ano` é o corte principal:** elimina ~65% dos municípios-ano de baixa pressão preservando **91,0%** de todo o desmatamento.
* **Por que combinar com `>= 0,25% área mun.`:** corrige o viés de tamanho territorial (municípios gigantes como Altamira/PA dominam cortes em `km²` absolutos).
* **Por que testar janela móvel de 3 anos:** suaviza cobertura de nuvens no satélite e descasamentos entre derrubada e contratação (em diálogo com o triênio `2020–2022` de [[cpi-mourao-et-al-2024]]). *Em regressões econométricas anuais, porém, não se usa janela móvel como variável dependente por criar autocorrelação serial.*

## Falácia Ecológica: Escala Municipal vs. Imóvel (CAR)
* No nível do imóvel rural (CAR), [[cpi-mourao-et-al-2024]] mostra que apenas **7%** das propriedades financiadas desmatam, explicando **15%** do crédito subsidiado (`2020–2022`). Na janela histórica pós-2008 (`2009–2023`), [[cpi-souza-et-al-2024]] chega a **36%** (**17%** no imóvel inteiro vs. **7%** na gleba declarada em `2020–2023`).
* Na escala municipal, basta um único foco de corte raso no município para que `> 0 km²` classifique **98,5%** do MDCR e **97,4%** da ESTBAN como expostos. Exemplo concreto: a exposição elevada do [[programas-porte-produtor|Pronaf]] sob `>= 50 km²/ano` (**20,7%**) reflete agricultores familiares residentes nos mesmos grandes municípios de fronteira, e não desmatamento individual desses produtores.

## Ver também
- [[confronto-plataforma-vs-cpi]] · [[estoque-vs-fluxo]] · [[resposta-central-case-2013-2023]]
