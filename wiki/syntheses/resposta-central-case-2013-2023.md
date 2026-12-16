---
id: resposta-central-case-2013-2023
title: Resposta Central do Case (Amazônia Legal, 2013–2023)
type: synthesis
aliases: [resposta central, sintese executiva, resumo achados, resultados principais, fact sheet]
tags: [sintese, case, resultados, exposicao, amazonia-legal]
sources:
  - front/public/data/prodes_amazonia_legal.json
  - front/public/data/estban_amazonia_legal.json
  - front/public/data/mdcr_analytics_amazonia_legal.json
  - notebooks/credito_rural_estban_mdcr.ipynb
updated: 2026-12-10
---

# Resposta Central do Case — Crédito Rural e Desmatamento na Amazônia Legal (`2013–2023`)

> **Pergunta central:** *Qual parcela do crédito rural contratado na Amazônia Legal entre 2013 e 2023 foi para municípios com desmatamento recente, e como essa exposição varia por finalidade do crédito, porte do produtor e tipo de instituição financeira?*

## 1. Resposta Direta e Sensibilidade de Exposição (`2014–2023`, Anos PRODES)
Cruzando os 772 municípios da Amazônia Legal com histórico contínuo de [[prodes-amazonia-legal|PRODES]] (`132.594 km²` desmatados em `2014–2023`) contra o fluxo municipal de contratações do [[mdcr-sicor-bcb|MDCR]] (`R$ 384,51 bi` em `2,07 milhões` de contratos; `769` mun. ativos) e o estoque bancário da [[estban-bcb|ESTBAN]] (`427` mun. ativos; `R$ 101,2 bi` em dez/2023):

* **Critério principal (`>= 10 km²/ano`, que marca `34,8%` dos municípios-ano e captura `91,0%` do desmatamento):** **`57,5%`** do volume contratado no **MDCR** (`47,5%` dos contratos) foi para municípios expostos — acima dos **`46,8%`** da **ESTBAN**, porque o MDCR alcança municípios de fronteira sem agência física.
* **Contraponto relativo (`>= 0,25%` da área municipal/ano, `39,8%` dos mun.-ano, `82,9%` do desmatamento):** **`45,8%`** no MDCR (`46,7%` dos contratos) e **`38,5%`** na ESTBAN.
* **Extremos da banda de sensibilidade:** varia de **`98,5%`** MDCR / **`97,4%`** ESTBAN (sob `> 0 km²/ano`, pouco discriminante) até **`14,7%`** MDCR / **`12,4%`** ESTBAN (sob `>= 50 km²/ano`, que concentra `55,0%` do desmatamento em `7,8%` dos mun.-ano). Na **janela móvel de 3 anos (`>= 10 km²`, `2016–2023`)**, sobe para **`84,6%`** MDCR / **`76,2%`** ESTBAN. Ver [[exposicao-municipal-vs-car]].
* **Concentração espacial (Curva de Pareto):** **Top 50 municípios (`6,5%`)** concentram **`51,4%`** do crédito MDCR exposto (`>= 10 km²`) e **`47,4%`** do desmatamento; **Top 100 (`13,0%`)** concentram **`71,8%`** do crédito exposto e **`63,3%`** do desmatamento.

## 2. Como a Exposição Varia pelas Três Dimensões do Case
1. **Finalidade e Atividade (`[[mdcr-sicor-bcb]]`):** **Custeio (`59,3%`)** e **Investimento (`57,8%`)** têm exposição muito superior a **Comercialização (`42,0%`)** e **Industrialização (`30,1%`)** sob `>= 10 km²/ano`. Nos cortes severo (`>= 50 km²`) e relativo (`>= 0,25% área`), a **Pecuária** supera a Agricultura (`16,0%` vs. `13,8%` e `48,5%` vs. `43,9%`), puxada por investimento em **Bovinos (`20,1%` em `>= 50 km²`)** e **Pastagem (`56,3%` em `>= 0,25% área`)**; no Custeio, **Soja (`64,4%`)** e **Bovinos (`56,3%`)** somam `78,2%` do volume.
2. **Porte do Produtor (`[[programas-porte-produtor]]`):** **Sem Programa / Empresarial** concentra **`73,4%`** do volume (`R$ 282,2 bi`, tíquete `R$ 673k`, **`57,7%`** exposto em `>= 10 km²`); **Pronaf** responde por **`68,7%`** dos contratos (`R$ 26k` médios) e só **`9,7%`** do volume (`55,2%` em `>= 10 km²`; `20,7%` em `>= 50 km²`, exemplo direto de falácia ecológica municipal); **Linhas Verdes (ABC/Renovagro)** somam apenas `2,0%` do volume (`62,8%` em `>= 10 km²`). Nas faixas estaduais (`faixa_uf`), **`7,6%` dos contratos (`> R$ 500 mil`) concentram `69,7%` do dinheiro**.
3. **Tipo de Instituição Financeira (`[[instituicoes-financeiras]]`):** na ESTBAN municipal, **Bancos Públicos (`89,1%` do saldo)** têm exposição maior (**`48,4%`** em `>= 10 km²`, com **BASA `67,3%`** e **BNB `64,7%`**) que **Privados (`33,6%`)**. No fluxo MDCR das 9 UFs (`segmento_if_uf`), **Bancos Públicos** representam **`65,5%`** (`61,1%` em 2013 → `66,3%` em 2023), **Privados `20,0%`** e **264 Cooperativas `14,5%` (`R$ 64,6 bi`)** — fatia invisível na ESTBAN.

## 3. Dois Aprofundamentos Críticos e Limites de Interpretação
* **Ponto cego regulatório (`[[ponto-cego-lca-recursos-livres]]`):** **fontes não controladas (LCA Livre + Outras Livres)** saltaram de **`11,7%` (`2014`)** para **`51,1%` (`2023`)** do crédito na Amazônia Legal (`29,8%` só em LCA Livre), com exposição de `55,0%–55,6%` (`>= 10 km²`), escapando integralmente das travas PRODES da [[regulacao-cmn-mcr|Res. CMN 5.193/2024]].
* **Biomas (`[[fronteiras-amazonicas-c1-c5]]`):** os **265 municípios de Cerrado predominante** na Amazônia Legal absorvem **`48,0%`** de todo o crédito MDCR (`R$ 184,6 bi`) e têm maior exposição relativa (`48,8%` vs. `43,3%` no Bioma Amazônia).
* **Limites obrigatórios:** exposição municipal **não comprova causalidade** ([[causalidade-vs-exposicao]]), **não separa desmate legal (ASV) de ilegal**, exige controle de **falácia ecológica** frente ao CAR ([[confronto-plataforma-vs-cpi]]) e valores monetários nominais requerem **IPCA** para comparação real de volume ([[estoque-vs-fluxo]]).
