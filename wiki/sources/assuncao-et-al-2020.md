---
id: assuncao-et-al-2020
title: Assunção et al. (2020) — The Economic Journal (e nota sobre 2013)
type: source
aliases: [assuncao 2020, assuncao 2013, art 02, art 03, resolucao 3545, did fronteira]
tags: [literatura, causal, did, 2sls, pecuaria, resolucao-3545]
sources:
  - references/03_2020_assuncao_et_al_effect_of_rural_credit_on_deforestation.pdf
  - references/02_2013_assuncao_et_al_does_credit_affect_deforestation_summary.pdf
updated: 2026-12-10
---

# Assunção et al. (2020) — *The Effect of Rural Credit on Deforestation*

* **Referência:** Assunção, J., Gandour, C., Rocha, R., & Rocha, R. (2020). *The Effect of Rural Credit on Deforestation: Evidence from the Brazilian Amazon*. **The Economic Journal**, 130(626), 290–330.
* **Tipo / Método:** Estudo **causal** combinando **Diferenças-em-Diferenças (DiD)** na borda do Bioma Amazônia com **Variáveis Instrumentais (2SLS)** avaliando a [[regulacao-cmn-mcr|Res. CMN nº 3.545/2008]] (vigência obrigatória em `1º/jul/2008`).

## Desenho Empírico e Amostra
* **Amostra benchmark (`<100 km` da fronteira do Bioma Amazônia):** **175 municípios** (`141` pecuários, `34` agrícolas; `1.575` obs.), período **`2003–2011`** organizado em **Anos PRODES** (`ago/t-1`–`jul/t`; pós-política = `2009–2011`). Exclui municípios cortados pela borda do bioma e sem variação no desmatamento.
* **Bases:** PRODES/INPE (com controle obrigatório de **áreas não observáveis/nuvens**) + microdados restritos do RECOR/BCB (no município do estabelecimento). Controles: índices exógenos de preços (Paraná × PAM/PPM), UCs/TIs, municípios prioritários, multas (`t-1`) e embargos.

## Principais Resultados Quantitativos
* **Desmatamento evitado (Forma Reduzida, Tab. 2 col. 4):** `-0,529***` DP → **`2.000 km²` evitados (`-60%`)** em `2009–2011` (`<50 km`: `-0,556***`; `<200 km`: `-0,382***`). Efeito concentrado em **municípios pecuários** (`-0,598***`) e nulo em agrícolas (`-0,216`, ns; Tab. 4).
* **Crédito rural restringido (1º Estágio, Tab. 5 col. 4):** `-0,397***` DP → **`-R$ 579 milhões` (`-16%`)**, com **75% da queda vinda da pecuária** (`-0,517***` pecuária vs. `-0,105` ns lavoura; Tab. 7). Por porte (nº de contratos), apenas **Grandes Contratos de Pecuária (`>p75`)** foram significativos (`-0,597***`).
* **OLS vs. 2SLS (Tab. 10 col. 3 — alerta metodológico central):** em OLS o coeficiente dá **`-0,016` (zero estatístico)**; em **2SLS**, **+1 DP no crédito causa `+1,331***` DP no desmatamento** (ver [[causalidade-vs-exposicao]]).
* **Ausência de *leakage* e sem perda de PIB (Seç. 6.2–6.3, Tab. C1):** só `108/62.421` (`0,17%`) produtores migraram crédito para fora do bioma (simétrico ao fluxo inverso `106/60.091`); sem efeito negativo em `ln(PIB total)` (`-0,018`), `ln(PIB agro)` (`+0,030`) ou densidade bovina (`-0,023`).
* **Lacuna não estimada:** o artigo **não** desagrega custeio vs. investimento — lacuna preenchida descritivamente pelo [[mdcr-sicor-bcb|MDCR]] do projeto.

## Nota de Triagem: Absorção de Assunção, Gandour & Rocha (2013)
O sumário executivo de 2013 (`references/02_2013_...pdf`, 5 pp., baseado no WP de 2012) não reporta equações nem erros-padrão e foi metodologicamente superado por esta publicação de 2020. Ele é preservado aqui apenas para conciliar dois pontos:
1. Os números famosos no debate público (**`R$ 2,9 bilhões`** restringidos em `2008–2011` — `R$ 2,6 bi` pecuária — e **`2.783 km²` / `-15%`** evitados em `2009–2011`) referem-se ao contrafactual preliminar do **Bioma Amazônia inteiro** (2013), distintos da faixa `<100 km` do *Economic Journal* (2020).
2. Registra **picos mensais de antecipação em abril e junho de 2008** (antes da vigência em mai/jul) e queda concentrada em contratos **não-Pronaf** (ver [[programas-porte-produtor]]).

## Ver também
- [[causalidade-vs-exposicao]] · [[regulacao-cmn-mcr]] · [[estoque-vs-fluxo]] · [[ruggiero-pereda-pfaff-2026]]
