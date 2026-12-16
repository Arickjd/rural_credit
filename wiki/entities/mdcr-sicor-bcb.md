---
id: mdcr-sicor-bcb
title: MDCR / SICOR v2 (7 Tabelas Consolidadas)
type: entity
aliases: [mdcr, sicor, matriz de dados do credito rural, olinda bcb, finalidades, produtos rurais]
tags: [base-dados, mdcr, sicor, bcb, fluxo, finalidades, produtos]
sources:
  - front/public/data/mdcr_analytics_amazonia_legal.json
  - src/extract/mdcr.py
  - src/transform/mdcr.py
  - notebooks/credito_rural_estban_mdcr.ipynb
updated: 2026-12-10
---

# MDCR / SICOR v2 (7 Tabelas Consolidadas)

## Arquitetura de Extração e Consolidação (`2013–2023`)
Extraídas da API OData v2 do Banco Central (Olinda/SICOR) via `src/extract/mdcr.py` (605 partições com checkpointing e divisão mensal automática) e consolidadas por `src/transform/mdcr.py` em **7 séries temporais contínuas de 132 meses (`2013/01–2023/12`)** em `data/interim/mdcr_*_2013_2023.parquet`, com **zero valores nulos** e **reconciliação de `R$ 0,00`** entre todas as tabelas equivalentes:

| Tabela (`data/interim/`) | Escopo | Dimensões | Volume (`2013–2023`, nom.) | Papel analítico |
| :--- | :---: | :---: | :---: | :--- |
| `mdcr_contratos_municipio` | 9 UFs (`809` mun.; flag AL) | 487.951 × 28 | `R$ 445,74 bi` (**`R$ 439,89 bi` AL**) | Fato principal: 4 finalidades × Agrícola/Pecuária × programa × fonte × área |
| `mdcr_segmento_if_uf` | 9 UFs (`300` IFs) | 78.394 × 31 | `R$ 445,74 bi` | Bancos públicos, privados **e 264 cooperativas** |
| `mdcr_programa_subprograma_uf` | 9 UFs (`20` programas) | 36.556 × 26 | `R$ 445,74 bi` | De-para oficial de programas e subprogramas |
| `mdcr_faixa_uf` | 9 UFs (`13` faixas) | 152.076 × 26 | `R$ 445,74 bi` | Concentração por faixa de valor do contrato |
| `mdcr_custeio_municipio_produto` | 9 UFs (`155` prod.) | 320.297 × 21 | `R$ 241,48 bi` (`238,50 bi` AL) | Custeio municipal detalhado por cultura/produto |
| `mdcr_investimento_municipio_produto` | 9 UFs (`220` prod.; IBGE 100% mapeado) | 538.725 × 21 | `R$ 169,69 bi` (`167,09 bi` AL) | Investimento municipal por produto (CADMU → IBGE 1:1) |
| `mdcr_fonte_recursos_if` | **Brasil** (`600` IFs) | 316.392 × 24 | `R$ 2.374,66 bi` | Nomes oficiais de fontes (controladas vs. livres/LCA) |

* **Recorte geográfico:** os 773 municípios da Amazônia Legal concentram **98,69%** do fluxo das 9 UFs (`1,31%` nos 36 mun. do MA fora da AL). Alinhando aos **10 ciclos PRODES completos (`ago/2013`–`jul/2023` → `2014–2023`)** nos 772 municípios com PRODES contínuo, o painel soma **`R$ 384,51 bi`** em **`2.074.576` contratos** (`769` mun. ativos; *Boa Esperança do Norte* = `0,0002%`).

## Principais Achados de Finalidade, Atividade e Produtos (`2014–2023`)
* **Por finalidade (`>= 10 km²/ano` / `>= 0,25% área`):**
  - **Custeio** (`R$ 209,97 bi`, `54,6%`): **59,3%** / **46,8%**
  - **Investimento** (`R$ 147,63 bi`, `38,4%`): **57,8%** / **47,0%**
  - **Comercialização** (`R$ 24,56 bi`, `6,4%`): **42,0%** / **31,9%**
  - **Industrialização** (`R$ 2,35 bi`, `0,6%`): **30,1%** / **23,8%**
* **Por atividade (superando a quebra da ESTBAN em ago/2017):** **Agrícola** (`R$ 225,86 bi`, `58,7%`, tíquete `R$ 463k`) marca **58,3%** (`>= 10 km²`), **13,8%** (`>= 50 km²`) e **43,9%** (`>= 0,25% área`); **Pecuária** (`R$ 158,65 bi`, `41,3%`, tíquete `R$ 100k`) supera Agrícola nos cortes severo e relativo: **16,0%** (`>= 50 km²`) e **48,5%** (`>= 0,25% área`).
* **Top produtos:** no **Custeio**, **SOJA** (`R$ 83,3 bi`, `39,7%`, exp. `64,4%`) e **BOVINOS** (`R$ 80,9 bi`, `38,5%`, exp. `56,3%`) respondem por **78,2%** do total. No **Investimento**, **BOVINOS** (`R$ 46,9 bi`, `31,8%`) lidera em exposição severa (**`20,1%`** em `>= 50 km²`), enquanto **PASTAGEM** (`R$ 4,6 bi`) marca **`56,3%`** no corte relativo (`>= 0,25% área`), e **CORREÇÃO INTENSIVA DO SOLO** (`R$ 10,7 bi`) marca `66,3%` em `>= 10 km²`.

## Peculiaridades Técnicas Auditadas da API Olinda
1. **Dupla codificação de `cd_subprograma`:** para programas recentes (ex.: Renovagro), `contratos_municipio` usa 4 dígitos (`0081..0090`) enquanto `programa_subprograma_uf` usa 6 dígitos (`113552..113561`) — códigos preservados fielmente em `interim`.
2. **Áreas negativas pontuais:** estornos originais do BCB em `fonte_recursos_if` e `faixa_uf` preservados sem alteração silenciosa.

## Ver também
- [[ponto-cego-lca-recursos-livres]] · [[programas-porte-produtor]] · [[instituicoes-financeiras]] · [[estban-bcb]] · [[faria-et-al-2025]]
