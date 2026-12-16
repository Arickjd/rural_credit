---
id: faria-et-al-2025
title: Faria et al. (2025) — EEPS
type: source
aliases: [faria 2025, art 05, eeps, mdcr pecuaria 2013 2019, ratio bias]
tags: [literatura, econometrico, correlacional, mdcr, pecuaria, lca]
sources:
  - references/05_2024-10_faria_et_al_rural_credit_policy_deforestation_brazil.pdf
updated: 2026-12-10
---

# Faria et al. (2025) — *The Relationship Between Rural Credit Policy and Deforestation*

* **Referência:** Faria, W. R., Silva, F. M. da, Almeida, A. N. de, & Betarelli Junior, A. A. (2025). *The relationship between rural credit policy and deforestation: evidence from Brazil*. **Environmental Economics and Policy Studies (EEPS)**, 27, 231–263.
* **Tipo / Dados:** Estudo **econométrico correlacional** em painel (`2013–2019`, IPCA abr/2020) usando **[[mdcr-sicor-bcb|MDCR]] pecuário** + transições **Floresta → Pastagem** do MapBiomas para **5.354 municípios do Brasil** (`~718` na Amazônia Legal; `~1.095` no Cerrado + Pantanal).

## Retrato Descritivo do SNCR Pecuário (`2013–2019`, Tabelas 2–3)
* **Programas:** Sem Programa (`57,9%`), Pronaf (`20,7%`, tíquete `R$ 13,1 mil`), Pronamp (`14,9%`, `R$ 114,2 mil`), ABC (`2,0%` — não incluído nas regressões).
* **Fontes:** Controladas (`85,0%`, tíquete `R$ 45,0 mil`) vs. **Não Controladas / Livres (`15,0%`, tíquete `R$ 230,6 mil = 5,1× maior`)**, puxadas pela **LCA (`7,51%`, tíquete `R$ 531,2 mil`)**, dispensadas de fiscalização prévia pelo MCR.

## Resultados Reportados (Tabelas 6–8, sem Variável Instrumental)
* **Brasil (RE preferido, Hausman `p=0,724`):** crédito total (`-0,024***`), investimento (`-0,013***`) e Pronaf (`-0,100***`) associam-se negativamente ao desmate pecuário; **recursos não controlados (`+0,107**`)**, **subsídio/spread (`+0,254***`)** e conversão **pasto → soja (`+1,828**`)** associam-se positivamente.
* **Amazônia Legal (RE, `p=0,978`):** todos os termos de crédito ficam negativos — incluindo inversão anômala de `Uncontrolled resource` (**`-0,668***`**) e `Subsidy` (**`-0,316***`**).
* **Cerrado + Pantanal (FE, `p=0,013`):** Custeio negativo (`-0,044***`), enquanto **Pronamp (`+0,394***`)** e **recursos não controlados (`+0,474***`)** aparecem fortemente positivos.

## Cinco Fragilidades Metodológicas Auditadas (Por que Ler Apenas como Associação)
1. **Endogeneidade / seleção espacial sem IV:** bancos alocam crédito formal/livre em municípios amazônicos já regularizados/consolidados, gerando o sinal negativo anômalo na Amazônia Legal (ver [[causalidade-vs-exposicao]]).
2. **Viés mecânico de razão (*ratio bias*):** dividir crédito por `área de pastagem` contemporânea enquanto a variável dependente é $\Delta\text{Pastagem}$ induz correlação negativa espúria e *outliers* de até `R$ 3,35 milhões/ha`.
3. **FE mal especificado (`Year = No`):** todas as colunas FE omitem dummies de ano e exibem `R² within = 0,000` (BR e AL), viciando o teste de Hausman em favor de RE.
4. **Erro de 100× na leitura das elasticidades log-log (p. 250)** e omissão do tratamento de zeros no log.
5. **Corte em `2019` sem isolar a LCA** — agenda futura explicitada pelos autores que a plataforma PICD atende com 9 anos de LCA (`2015–2023`, ver [[ponto-cego-lca-recursos-livres]]).

## Ver também
- [[mdcr-sicor-bcb]] · [[ponto-cego-lca-recursos-livres]] · [[causalidade-vs-exposicao]] · [[programas-porte-produtor]]
