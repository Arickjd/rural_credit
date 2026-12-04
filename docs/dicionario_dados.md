# Dicionário de Dados e Resumo Estatístico (`data/`)

Documentação técnica e estatísticas descritivas (`describe`) de todos os arquivos `.parquet`

> **Escopo atual:** bases territoriais (IBGE), desmatamento (PRODES/INPE) e estatística bancária por agência (ESTBAN/BCB). Este documento é atualizado incrementalmente conforme novas fontes (SICOR, MDCR e base analítica final em `data/processed/`) forem incorporadas.

---

## Visão Geral das Bases

| Arquivo | Camada | Tamanho | Dimensões | Granularidade | Período / Cobertura | Origem |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `data/raw/municipios.parquet` | Raw | 0,10 MB | 5.571 × 4 | `id_municipio` | Cadastro atual (Brasil; 773 na Amazônia Legal) | IBGE via Base dos Dados (`sql/01_mun_amazonia_legal.sql`) |
| `data/raw/prodes_desmatamento.parquet` | Raw | 0,60 MB | 71.896 × 9 | `id_municipio × bioma × ano` | 2013–2023 (11 anos; 5.570 municípios; 6 biomas) | INPE/PRODES via Base dos Dados (`sql/02_mun_desmatamento.sql`) |
| `data/interim/estban_agencia_2013_2023.parquet` | Interim | 51,17 MB | 2.687.575 × 18 | `data_base × id_municipio × cnpj × agencia` | 2013/01–2023/12 (131 meses*; 3.722 municípios) | BCB/ESTBAN (`src/extract/bcb.py` → `src/transform/estban.py`) |

*\*O arquivo bruto `202307_ESTBAN_AG.csv` veio sem registros de dados no portal do BCB (ver alertas na Seção 3).*

---

## 1. `data/raw/municipios.parquet`

Diretório oficial de municípios brasileiros com identificação de pertencimento à **Amazônia Legal**.

### Dicionário de Variáveis

| Coluna | Tipo | Nulos (%) | Únicos | Exemplo | Descrição |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `id_municipio` | `object` (str) | 0 (0,0%) | 5.571 | `5101837` | Código IBGE do município (7 dígitos). Chave primária. |
| `nome` | `object` (str) | 0 (0,0%) | 5.298 | `Boa Esperança do Norte` | Nome oficial do município (há homônimos entre UFs, ex.: `São Domingos` aparece 5 vezes). |
| `sigla_uf` | `object` (str) | 0 (0,0%) | 27 | `MT` | Sigla da Unidade da Federação (26 estados + DF). |
| `amazonia_legal` | `Int64` | 0 (0,0%) | 2 | `1` | Indicador binário: `1` = município pertencente à Amazônia Legal (773); `0` = demais municípios (4.798). |

### Resumo Estatístico (`describe`)

**Numéricas:**

| Variável | count | mean | std | min | 25% | 50% | 75% | max |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `amazonia_legal` | 5.571 | 0,14 | 0,35 | 0 | 0 | 0 | 0 | 1 |

**Categóricas / Texto:**

| Variável | count | unique | top | freq |
| :--- | :---: | :---: | :--- | :---: |
| `id_municipio` | 5.571 | 5.571 | `5101837` | 1 |
| `nome` | 5.571 | 5.298 | `São Domingos` | 5 |
| `sigla_uf` | 5.571 | 27 | `MG` | 853 |

### Notas de Qualidade e Recorte
* **Distribuição dos 773 municípios da Amazônia Legal por UF:** `MA` (181), `PA` (144), `MT` (142), `TO` (139), `AM` (62), `RO` (52), `AC` (22), `AP` (16), `RR` (15).
* **Diferença de 1 município frente ao PRODES:** a base atual do IBGE já inclui **Boa Esperança do Norte (`5101837`, MT)**, elevando o total de 5.570 para 5.571 municípios (e de 772 para 773 na Amazônia Legal). Esse município não constava na malha histórica do PRODES 2013–2023.

---

## 2. `data/raw/prodes_desmatamento.parquet`

Série anual de uso e cobertura da terra e desmatamento por município e bioma (PRODES/INPE), de 2013 a 2023 (`params={"ano_inicio": 2013, "ano_fim": 2023}` em `src/extract/run.py`). Todas as variáveis de área estão em **km²**.

### Dicionário de Variáveis

| Coluna | Tipo | Nulos (%) | Únicos | Exemplo | Descrição |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `ano` | `Int64` | 0 (0,0%) | 11 | `2014` | Ano PRODES (ciclo de 1º de agosto do ano anterior a 31 de julho do ano de referência), de 2013 a 2023. |
| `id_municipio` | `object` (str) | 0 (0,0%) | 5.570 | `5102504` | Código IBGE do município (7 dígitos). |
| `id_municipio_nome` | `object` (str) | 0 (0,0%) | 5.297 | `Cáceres` | Nome do município associado via diretório IBGE. |
| `bioma` | `object` (str) | 0 (0,0%) | 6 | `Pantanal` | Bioma monitorado: `Mata Atlântica` (33.913), `Cerrado` (15.763), `Caatinga` (13.299), `Amazônia` (6.149), `Pampa` (2.530), `Pantanal` (242). |
| `area_total` | `float64` | 0 (0,0%) | 6.534 | `17.422,29` | Área total (km²) da fração do município dentro daquele bioma. |
| `desmatado` | `float64` | 0 (0,0%) | 14.935 | `3.294,70` | **Área desmatada acumulada (estoque, em km²)** até o ano de referência. |
| `vegetacao_natural` | `float64` | 0 (0,0%) | 14.977 | `12.446,60` | Área remanescente de vegetação natural (km²). |
| `nao_vegetacao_natural` | `float64` | 0 (0,0%) | 379 | `0,40` | Áreas que originalmente não possuem vegetação florestal/nativa (km²). |
| `hidrografia` | `float64` | 0 (0,0%) | 633 | `1.680,60` | Área coberta por corpos d'água (km²). |

### Resumo Estatístico (`describe`)

**Numéricas (áreas em km²):**

| Variável | count | mean | std | min | 25% | 50% | 75% | max |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `ano` | 71.896 | 2.018,00 | 3,16 | 2.013,00 | 2.015,00 | 2.018,00 | 2.021,00 | 2.023,00 |
| `area_total` | 71.896 | 1.299,79 | 5.160,32 | 0,00 | 155,99 | 336,27 | 849,36 | 159.482,27 |
| `desmatado` | 71.896 | 456,03 | 820,95 | 0,00 | 97,30 | 206,60 | 456,50 | 21.299,10 |
| `vegetacao_natural` | 71.896 | 778,99 | 4.528,80 | -17,20 | 23,70 | 78,35 | 318,40 | 146.479,80 |
| `nao_vegetacao_natural` | 71.896 | 43,36 | 439,73 | 0,00 | 0,00 | 0,00 | 0,00 | 16.957,50 |
| `hidrografia` | 71.896 | 21,41 | 154,97 | 0,00 | 0,00 | 0,10 | 3,00 | 4.500,20 |

**Categóricas / Texto:**

| Variável | count | unique | top | freq |
| :--- | :---: | :---: | :--- | :---: |
| `id_municipio` | 71.896 | 5.570 | `2924702` | 33 |
| `id_municipio_nome` | 71.896 | 5.297 | `São Domingos` | 66 |
| `bioma` | 71.896 | 6 | `Mata Atlântica` | 33.913 |

### Notas de Qualidade e Transformação Obrigatória
* **Estoque vs. Fluxo (`desmatado` é acumulado!):** auditoria em Altamira (`1500602`, bioma Amazônia) confirma que `desmatado` cresce cumulativamente (`9.142,2 km²` em 2018 → `12.224,2 km²` em 2023). Para obter o **incremento anual (fluxo)** exigido pela definição de "desmatamento recente", é obrigatório calcular a primeira diferença `desmatado(t) - desmatado(t-1)`. Com o recorte atual começando em `2013`, o incremento de `2013` (e janelas móveis de 2–3 anos em `2013–2014`) exigirá retroceder `ano_inicio` em `src/extract/run.py` (ex.: `2010` ou `2012`).
* **Municípios multi-bioma:** a chave única é `(id_municipio, bioma, ano)` (0 duplicatas), mas há **10.626** linhas adicionais em `(id_municipio, ano)` porque municípios de transição ocupam 2 ou 3 biomas (ex.: `2924702` aparece 33 vezes = 3 biomas × 11 anos). Para a Amazônia Legal, deve-se agregar as áreas por `(id_municipio, ano)` antes de cruzar com crédito.
* **Artefato negativo:** `vegetacao_natural` apresenta mínimo de `-17,20 km²` em registros pontuais da base original (resíduo de recorte cartográfico/subtração).

---

## 3. `data/interim/estban_agencia_2013_2023.parquet`

Consolidação mensal das rubricas de crédito (com foco nos verbetes rurais) da **Estatística Bancária Mensal por Agência (ESTBAN / Documento 4500 — BCB)** entre janeiro de 2013 e dezembro de 2023. Os valores monetários representam **posições de saldo contábil (estoque)** em **reais nominais (R$)** contabilizados no município da **agência bancária**.

### Dicionário de Variáveis

| Coluna | Tipo | Nulos (%) | Únicos | Exemplo | Descrição |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `data_base` | `datetime64[ns]` | 0 (0,0%) | 131 | `2013-01-01` | Data-base mensal de referência (1º dia do mês). |
| `ano` | `int16` | 0 (0,0%) | 11 | `2013` | Ano civil extraído de `data_base` (2013 a 2023). |
| `mes` | `int8` | 0 (0,0%) | 12 | `1` | Mês civil extraído de `data_base` (1 a 12). |
| `ano_mes` | `category` | 0 (0,0%) | 131 | `201301` | Competência no formato textual `YYYYMM` (padrão BCB). |
| `uf` | `category` | 682 (0,03%) | 27 | `RO` | Sigla da UF onde se localiza a agência bancária. |
| `id_municipio` | `object` (str) | 682 (0,03%) | 3.722 | `1100015` | Código IBGE (7 dígitos) do município da agência bancária (`CODMUN_IBGE`). |
| `codmun_bcb` | `object` (str) | 682 (0,03%) | 3.740 | `43036` | Código interno de município do Banco Central (`CODMUN`). |
| `municipio` | `object` (str) | 682 (0,03%) | 3.615 | `ALTA FLORESTA D'OESTE` | Nome do município da agência conforme cadastro BCB. |
| `cnpj` | `object` (str) | 0 (0,0%) | 141 | `00000000` | Raiz do CNPJ (8 dígitos, com zeros à esquerda) da instituição financeira. |
| `nome_instituicao` | `object` (str) | 0 (0,0%) | 161 | `BCO DO BRASIL S.A.` | Denominação da instituição financeira (141 CNPJs vs. 161 nomes por mudanças de razão social). |
| `agencia` | `object` (str) | 0 (0,0%) | 25.333 | `00000000434787` | Identificador da dependência/agência bancária (apóstrofo líder removido). |
| `verbete_160_credito_total` | `float64` | 0 (0,0%) | 2.603.068 | `56.696.207,00` | Saldo total da carteira de operações de crédito da agência (denominador de contexto). |
| `verbete_163_rural_agric_cust_invest` | `float64` | 0 (0,0%) | 903.794 | `4.364.845,00` | Financiamentos rurais à agricultura — custeio/investimento (e crédito rural consolidado após ago/2017). |
| `verbete_164_rural_pec_cust_invest` | `float64` | 287.233 (10,69%) | 387.534 | `32.180.207,00` | Financiamentos rurais à pecuária — custeio/investimento (zerado em ago/2017; `NaN` a partir de jul/2022). |
| `verbete_165_rural_agric_comerc` | `float64` | 287.233 (10,69%) | 70.985 | `0,00` | Financiamentos rurais à agricultura — comercialização (`NaN` a partir de jul/2022). |
| `verbete_166_rural_pec_comerc` | `float64` | 287.233 (10,69%) | 15.916 | `0,00` | Financiamentos rurais à pecuária — comercialização (`NaN` a partir de jul/2022). |
| `verbete_167_agroindustrial` | `float64` | 0 (0,0%) | 217.079 | `0,00` | Financiamentos agroindustriais (`167+168` até jun/2022; `167` a partir de jul/2022). |
| `credito_rural_total` | `float64` | 0 (0,0%) | 1.018.570 | `36.545.052,00` | **Variável derivada:** soma contínua `163 + 164 + 165 + 166` (tratando `NaN` como 0) para comparabilidade 2013–2023. |

### Resumo Estatístico (`describe`)

**Numéricas (saldos em reais nominais):**

| Variável | count | mean | std | min | 25% | 50% | 75% | max |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `ano` | 2.687.575 | 2.017,64 | 3,09 | 2.013,00 | 2.015,00 | 2.017,00 | 2.020,00 | 2.023,00 |
| `mes` | 2.687.575 | 6,47 | 3,46 | 1,00 | 3,00 | 6,00 | 9,00 | 12,00 |
| `verbete_160_credito_total` | 2.687.575 | 164.610.707,11 | 3.331.127.238,84 | -940.042.421,00 | 7.087.884,00 | 25.388.187,00 | 79.595.134,50 | 535.392.829.732,00 |
| `verbete_163_rural_agric_cust_invest` | 2.687.575 | 11.610.525,16 | 128.703.002,38 | 0,00 | 0,00 | 0,00 | 929.494,50 | 19.793.903.320,00 |
| `verbete_164_rural_pec_cust_invest` | 2.400.342 | 1.633.544,59 | 25.488.708,84 | 0,00 | 0,00 | 0,00 | 0,00 | 4.956.127.760,00 |
| `verbete_165_rural_agric_comerc` | 2.400.342 | 263.875,13 | 10.509.985,99 | 0,00 | 0,00 | 0,00 | 0,00 | 3.284.829.968,00 |
| `verbete_166_rural_pec_comerc` | 2.400.342 | 46.835,44 | 2.859.164,87 | 0,00 | 0,00 | 0,00 | 0,00 | 718.250.929,00 |
| `verbete_167_agroindustrial` | 2.687.575 | 1.166.016,53 | 72.995.103,72 | -8.067.516,00 | 0,00 | 0,00 | 0,00 | 13.931.783.898,00 |
| `credito_rural_total` | 2.687.575 | 13.346.989,19 | 141.273.228,50 | 0,00 | 0,00 | 0,00 | 1.903.231,00 | 19.793.903.320,00 |

**Temporal e Categóricas:**

| Variável | count (não nulos) | unique | top / intervalo | freq |
| :--- | :---: | :---: | :--- | :---: |
| `data_base` | 2.687.575 | 131 | `2013-01-01` a `2023-12-01` | — |
| `ano_mes` | 2.687.575 | 131 | `201503` | 23.121 |
| `uf` | 2.686.893 | 27 | `SP` | 822.849 |
| `id_municipio` | 2.686.893 | 3.722 | `3550308` (São Paulo) | 293.514 |
| `codmun_bcb` | 2.686.893 | 3.740 | `7388` | 293.514 |
| `municipio` | 2.686.893 | 3.615 | `SAO PAULO` | 293.514 |
| `cnpj` | 2.687.575 | 141 | `00000000` (Banco do Brasil) | 625.201 |
| `nome_instituicao` | 2.687.575 | 161 | `BCO DO BRASIL S.A.` | 625.201 |
| `agencia` | 2.687.575 | 25.333 | `92702067013255` | 131 |

### Notas de Qualidade e Alertas Auditados
* **Lacuna em `202307` (131 de 132 meses):** o arquivo `data/raw/estban_agencia/202307_ESTBAN_AG.csv` baixado do portal do BCB possui apenas 2,9 KB (cabeçalho sem linhas de dados). É recomendável verificar outra extensão no portal ou na Base dos Dados caso julho/2023 seja usado como mês de referência.
* **Nulos esperados em `164`, `165` e `166` (10,69%):** correspondem exatamente aos meses de jul/2022 a dez/2023 (287.233 registros), quando o BCB removeu essas colunas do leiaute após consolidar todo o crédito rural no verbete `163` em ago/2017. Em `credito_rural_total`, 41,4% dos registros (1.112.314) têm saldo > 0 e não há nenhum valor negativo.
* **Agências sem município (682 registros — 0,03%):** linhas com `uf`, `id_municipio`, `codmun_bcb` e `municipio` nulos no balancete original (ex.: dependências específicas de Caixa, Banco Triângulo e Sofisa).
* **Cobertura geográfica:** 3.722 municípios possuem agência bancária registrada na ESTBAN (dos 5.571 do Brasil); produtores em municípios sem agência física aparecem contabilizados no município da agência onde operam.
* **Saldos negativos em `verbete_160` e `verbete_167`:** refletem ajustes contábeis/rendas a apropriar no balancete da dependência (não ocorrem em `credito_rural_total`).
* **Top 5 instituições por número de registros agência×mês:** Banco do Brasil (625.201), Bradesco (546.612), Caixa (439.439), Itaú Unibanco (423.883) e Santander (346.455).
