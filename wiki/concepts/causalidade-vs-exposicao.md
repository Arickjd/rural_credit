---
id: causalidade-vs-exposicao
title: Causalidade vs. Exposição e Identificação Econométrica
type: concept
aliases: [causalidade, endogeneidade, vies ols, 2sls, shift-share, tres niveis causais, multicolinearidade]
tags: [metodologia, econometria, causalidade, endogeneidade]
sources:
  - references/01_1999_angelsen_kaimowitz_rethinking_causes_of_deforestation.pdf
  - references/03_2020_assuncao_et_al_effect_of_rural_credit_on_deforestation.pdf
  - references/05_2024-10_faria_et_al_rural_credit_policy_deforestation_brazil.pdf
  - references/08_2026_ruggiero_et_al_when_does_higher_credit_lower_forest_area.pdf
updated: 2026-12-10
---

# Causalidade vs. Exposição e Identificação Econométrica

## Por que Exposição ≠ Causalidade
Constatar que **57,5%** do fluxo MDCR (`>= 10 km²/ano`) chegou a municípios com desmatamento recente responde à pergunta descritiva de **exposição territorial**, mas **não comprova** que o crédito causou o desmatamento. A relação causal entre crédito rural e perda florestal sofre de duas fontes clássicas de **endogeneidade**:
1. **Causalidade reversa:** abrir pasto e expandir rebanho aumenta o patrimônio usado como colateral bancário, elevando o acesso posterior a crédito (viés positivo em OLS).
2. **Seleção espacial e variáveis omitidas:** após a [[regulacao-cmn-mcr|Res. CMN 3.545/2008]], bancos concentram empréstimos formais em municípios mais regularizados e consolidados (onde o desmatamento já é menor), enquanto fronteiras ilegais remotas recebem pouco crédito formal — gerando **viés negativo severo em regressões OLS/RE**.

## Evidências da Literatura sobre o Viés de Regressões Ingênuas
* **Os 3 níveis causais ([[angelsen-kaimowitz-1999]]):** nunca misturar na mesma equação **causas subjacentes** (Nível 3: câmbio, PIB, população) com **causas imediatas** (Nível 2: preços locais, crédito, estradas), sob risco de **multicolinearidade** e bloqueio do mecanismo de transmissão.
* **Choque OLS vs. 2SLS ([[assuncao-et-al-2020]], Tabela 10):** na faixa `<100 km` do Bioma Amazônia (`2003–2011`), regressão OLS com efeitos fixos estima efeito **nulo (`-0,016`, ns)**, enquanto o mesmo painel instrumentado via DiD da Res. 3.545 (**2SLS**) revela efeito causal fortemente positivo (**`+1,331***` DP**).
* **Armadilhas correlacionais ([[faria-et-al-2025]]):** sem variável instrumental, o painel Random Effects encontra coeficientes negativos anômalos para recursos não controlados (`-0,668***`) e subsídio (`-0,316***`) na Amazônia Legal — sintoma direto de seleção espacial somada a *ratio bias* (dividir crédito por área de pastagem contemporânea) e FE sem efeitos fixos de ano (`R² within = 0,000`).
* **Correção via IV *Shift-Share* ([[ruggiero-pereda-pfaff-2026]], Tabela 2):** na pré-fronteira remota (`C5`), o OLS captura `+0,053***` para crédito pecuário, mas o IV bancário revela efeito **9× maior (`+0,492***`)**.

## Desenhos Causais Viáveis Futuramente com as Bases do Projeto (`2013–2023`)
Caso o projeto evolua além do escopo descritivo do case, as bases já consolidadas permitem um instrumento ***Shift-Share* (Bartik) 100% MDCR por `Fonte × Programa`**, combinando a composição municipal inicial (`2013–2015` em `mdcr_contratos_municipio`) com choques nacionais exógenos de oferta por fonte/programa (`mdcr_fonte_recursos_if`, descontando a AL), cobrindo todos os 772 municípios e cooperativas — sempre usando FE de município + FE de UF×ano e evitando *bad controls* (como rebanho ou PIB agropecuário contemporâneo).

## Ver também
- [[fronteiras-amazonicas-c1-c5]] · [[exposicao-municipal-vs-car]] · [[assuncao-et-al-2020]] · [[ruggiero-pereda-pfaff-2026]]
