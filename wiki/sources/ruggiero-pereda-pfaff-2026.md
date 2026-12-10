---
id: ruggiero-pereda-pfaff-2026
title: Ruggiero, Pereda & Pfaff (2026) — PNAS
type: source
aliases: [ruggiero 2026, pfaff 2026, art 08, pnas, shift share estban, borlaug jevons]
tags: [literatura, causal, shift-share, iv, fronteiras, estban, pnas]
sources:
  - references/08_2026_ruggiero_et_al_when_does_higher_credit_lower_forest_area.pdf
updated: 2026-12-10
---

# Ruggiero, Pereda & Pfaff (2026) — *When Does Higher Credit Lower Forest Area?*

* **Referência:** Ruggiero, P. G. C., Pereda, P. C., & Pfaff, A. (2026). *When does higher credit lower forest area? Amazon contexts change credit's impacts*. **PNAS**, 123(12), `e2516366123` (10 pp.).
* **Tipo / Método:** Estudo **causal com heterogeneidade espacial** via **IV *Shift-Share* (Bartik) bancário** sobre [[estban-bcb|ESTBAN]] + MapBiomas Col. 6 + SIGEF/INCRA, em **452 municípios** com `>= 50%` no Bioma Amazônia (`2006–2010` baseline; `2011–2017` estimação em 1ª diferença log, `N = 3.164` obs.).

## Estratégia de Identificação e Condições `C1–C5`
* **Instrumento *Shift-Share* (Eqs. 1–4):** cruza *shares* bancários iniciais pré-choque (`2006–2010`) por setor (`verbete 163` agrícola vs. `verbete 164` pecuária) com choques exógenos de oferta bancária $\hat{\delta}^j_{f,t}$ estimados descontando efeitos município-ano de demanda, com FE de município + FE estado-ano (excluindo produção agropecuária por ser *bad control*).
* **Árvore determinística (`C1–C5`, Fig. 2):** classifica os 452 municípios por cobertura nativa/expansão (`2006–2010`), área municipal (`<175k ha`) e formalização **SIGEF** (`>1%`). Ver detalhes em [[fronteiras-amazonicas-c1-c5]].

## Resultados Causais Principais (Tabelas 1–3)
* **C1 (pós-fronteira consolidada, 39 mun.):** nenhum efeito expansivo; crédito pecuário sugere redução (**`-0,122*`**, *Borlaug / forest sparing*, sensível à ponderação por área florestal).
* **C2 (fronteira pequena, baixo SIGEF, 95 mun.):** efeito nulo em ambos os setores.
* **C3 (fronteira de commodities formalizada, alto SIGEF, 139 mun.):** **crédito agrícola** aumenta desmatamento para lavoura (**`+0,181**`**; `F = 21,6`); crédito pecuário é nulo.
* **C4 (fronteira ativa grande, baixo SIGEF, 136 mun.) e C5 (pré-fronteira remota `>90%` floresta, 43 mun.):** **crédito pecuário** dispara o desmatamento para pastagem em **`+0,299***`** (C4) e **`+0,492***`** (C5, `F = 42,6` — **9× maior que o OLS `+0,053***`**!); crédito agrícola é nulo.
* **Mecanismo (Tab. 3):** agricultura desmata onde a formalização SIGEF é **alta (`+0,118**`)**; pecuária desmata onde a formalização é **baixa (`+0,206***`)** e a floresta é abundante (`+0,384***`).

## Limitações e Ponte Direta com o Projeto
O estudo **encerrou em `2017`** exatamente pela consolidação dos verbetes `163–166` da ESTBAN em ago/2017 (além de excluir o Cerrado da Amazônia Legal, cooperativas, finalidades e fontes livres, e apresentar `F < 10` em pecuária C1/C3/C4). O nosso [[mdcr-sicor-bcb|MDCR (`2013–2023`)]] supera diretamente a quebra de 2017 e abre finalidade, fonte livre/LCA e Cerrado.

## Ver também
- [[fronteiras-amazonicas-c1-c5]] · [[causalidade-vs-exposicao]] · [[estban-bcb]] · [[mdcr-sicor-bcb]]
