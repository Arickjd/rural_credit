---
id: instituicoes-financeiras
title: Instituições Financeiras: Bancos Públicos, Privados e Cooperativas
type: entity
aliases: [bancos publicos, bancos privados, cooperativas, basa, banco do brasil, bnb, rabobank, sicredi, sicoob]
tags: [instituicoes, bancos, cooperativas, estban, mdcr, cpi]
sources:
  - front/public/data/estban_amazonia_legal.json
  - front/public/data/mdcr_analytics_amazonia_legal.json
  - references/06_2024-12_souza_et_al_credit_where_its_due.pdf
updated: 2026-12-10
---

# Instituições Financeiras: Bancos Públicos, Privados e Cooperativas

A combinação das três lentes — **ESTBAN municipal**, **MDCR estadual (`segmento_if_uf`)** e **CPI por imóvel CAR** — fornece um retrato completo sem esconder as limitações de cada base.

## 1. Exposição Municipal na Amazônia Legal — [[estban-bcb|ESTBAN]] (`2014–2023`, sem cooperativas)
* **Bancos Públicos (`89,1%` do saldo):** exposição de **`48,4%`** em `>= 10 km²/ano` (`12,9%` em `>= 50 km²`, `39,6%` em `>= 0,25% área`).
* **Bancos Privados (`10,9%` do saldo):** exposição menor — **`33,6%`** em `>= 10 km²/ano` (`8,2%` em `>= 50 km²`, `29,5%` em `>= 0,25% área`).
* **Principais bancos na ESTBAN (Amazônia Legal, `2014–2023`):**
  - **Banco do Brasil** (público): `73,8%` do saldo (`R$ 66,5 bi` em dez/2023; 273 mun.), exposição **`47,0%`** (`>= 10 km²`).
  - **Banco da Amazônia — BASA** (público, opera FNO): `8,9%` do saldo (`R$ 15,1 bi` em 2023; 103 mun.), **maior exposição: `67,3%`** (`>= 10 km²`) e `17,5%` (`>= 50 km²`).
  - **Caixa Econômica Federal** (público): `5,7%` do saldo (`R$ 11,7 bi` em 2023), exposição `35,4%`.
  - **Banco do Nordeste — BNB** (público, opera FNE no MA): `0,6%` do saldo AL, mas exposição muito alta: **`64,7%`** (`>= 10 km²`) e **`58,4%`** (`>= 50 km²`).
  - **Privados:** **Rabobank** (`4,0%` do saldo, exp. `30,4%`), **Bradesco** (`3,4%`, exp. `46,1%`), **Santander** (`3,2%`, exp. `25,0%`), **Itaú** (`0,15%`, exp. `11,6%`).

## 2. O que a ESTBAN Não Enxerga — [[mdcr-sicor-bcb|MDCR]] `segmento_if_uf` (`9 UFs`, `2013–2023`)
No fluxo real contratado das **300 instituições** nas 9 UFs (escopo UF; inclui 1,31% do MA fora da AL):
* **Bancos Públicos (9 instituições):** **`65,5%`** do volume acumulado (`R$ 292,1 bi`) — sobem de `61,1%` (`2013`) para **`66,3%` (`2023`)**, liderados por BB (`R$ 194,9 bi`), BASA (`R$ 51,0 bi`), Caixa (`R$ 29,7 bi`) e BNB (`R$ 15,7 bi`).
* **Bancos Privados e Financeiras (27 instituições):** **`20,0%`** (`R$ 89,0 bi`; `28,6%` em `2013` → `21,3%` em `2023`) — quase o dobro da fatia aparente na ESTBAN porque incluem instituições com pouca agência física na região (Bradesco `R$ 24,3 bi`, Santander `R$ 13,7 bi`, John Deere `R$ 12,5 bi`, Rabobank `R$ 9,4 bi`, Itaú `R$ 8,5 bi`).
* **Cooperativas e Bancos Cooperativos (264 instituições):** **`14,5%`** do volume acumulado (**`R$ 64,6 bi`**; `10,3%` em `2013` → `12,5%` em `2023`; `R$ 11,1 bi` em 2023), totalmente ausentes na ESTBAN (Sicredi, Sicoob, cooperativas singulares).

## 3. Convergência com o Ranking CAR do CPI ([[cpi-souza-et-al-2024]], Brasil `2024`)
Na escala nacional de imóveis (CAR × PRODES `2009–2023`), **bancos públicos + cooperativas somam 91%** (`R$ 43,4 bi` de `R$ 47,6 bi`) do volume subsidiado exposto, com o mesmo padrão relativo visto na nossa ESTBAN: **BASA (`70,8%` da carteira)** lidera, seguido por **Rabobank (`63%`)**, **BNB (`51,9%`)**, **Caixa (`49%`)**, **Banrisul/Itaú (`48%`)**, **BB (`36%`, maior volume absoluto)**, **Santander (`36%`)** e **Cooperativas (`~20–21%`, 2º maior volume absoluto)**. O CPI alerta que BASA (FNO) e BNB (FNE) operam Fundos Constitucionais sob governança distinta das regras-padrão do MCR.

## Ver também
- [[estban-bcb]] · [[mdcr-sicor-bcb]] · [[cpi-souza-et-al-2024]] · [[resposta-central-case-2013-2023]]
