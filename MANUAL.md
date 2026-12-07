# Manual de Utilização e Metodologia dos Indicadores

Guia de referência dos indicadores exibidos na plataforma interativa de monitoramento de **Crédito Rural e Desmatamento na Amazônia Legal (2013–2023)**.

---

## 1. Camada de Desmatamento — PRODES/INPE (Amazônia Legal)

A camada temática **Desmatamento · PRODES** apresenta a evolução territorial do desmatamento por corte raso em granularidade municipal, restrita exclusivamente aos municípios que compõem a **Amazônia Legal** (conforme delimitação oficial do IBGE / LC nº 124/2007).

Os dados são processados a partir da base bruta `data/raw/prodes_desmatamento.parquet` (extraída da Base dos Dados / INPE) pelo pipeline `src/transform/prodes.py`, que gera a camada analítica pronta para consumo em:

- `data/marts/prodes_amazonia_legal_municipal.parquet` (`id_municipio × ano`, 772 municípios × 11 anos)
- `data/marts/prodes_amazonia_legal_anual.parquet` (série anual consolidada para o painel e o Fact Sheet)
- `front/public/data/prodes_amazonia_legal.json` (payload otimizado para renderização no mapa)

### 1.1. Incremento anual (`km²/ano`, 2014–2023)

* **O que mede:** o **fluxo anual de novo desmatamento** registrado em cada município durante o ciclo PRODES de referência (de 1º de agosto do ano anterior a 31 de julho do ano indicado).
* **Como é calculado:** primeira diferença do estoque acumulado dentro de cada município:
  $$\text{Incremento}_{i,t} = \text{Desmatado}_{i,t} - \text{Desmatado}_{i,t-1}$$
* **Por que começa em `2014`:** na série bruta disponível (`2013–2023`), a coluna `desmatado` representa o estoque acumulado histórico. Assim, `2013` atua como linha de base para calcular a primeira variação anual em `2014`.
* **Como interpretar:** identifica **onde a pressão de desmatamento está acontecendo naquele ano específico** (frentes ativas de expansão). É o indicador principal para acompanhar a dinâmica temporal ano a ano no botão **Play** e para analisar a exposição contemporânea do crédito rural.
* **Cuidado de leitura:** valores absolutos em `km²` são influenciados pelo tamanho do município — municípios territorialmente extensos (como Altamira/PA ou São Félix do Xingu/PA) tendem a concentrar maiores volumes absolutos.

---

### 1.2. Desmatamento acumulado (`km²`, 2013–2023)

* **O que mede:** o **estoque histórico total de área desmatada** acumulada no município desde o início do monitoramento do PRODES até o ano de referência `t`.
* **Como é calculado:** soma das áreas desmatadas acumuladas de todas as frações de bioma pertencentes ao município no ano `t`:
  $$\text{Desmatado Acumulado}_{i,t} = \sum_{b \in \text{biomas}(i)} \text{desmatado}_{i,b,t}$$
* **Período coberto:** todos os 11 anos da série (`2013–2023`).
* **Como interpretar:** mostra o **passivo histórico consolidado** de conversão da vegetação nativa no município. Um município no arco do desmatamento mais antigo pode apresentar estoque acumulado elevado mesmo em anos em que seu incremento anual já desacelerou.
* **Cuidado de leitura:** por ser uma variável de estoque cumulativo, ela é monotonicamente não decrescente ao longo do tempo e não mede isoladamente se houve desmatamento recente naquele ano.

---

### 1.3. % da área desmatada (`%`, 2013–2023)

* **O que mede:** a **fração proporcional do território total do município** que já havia sido desmatada até o ano `t`, normalizando o estoque acumulado pelo tamanho geográfico do município.
* **Como é calculado:** razão entre o estoque acumulado e a área total monitorada do município (limitada ao intervalo `[0%, 100%]`):
  $$\%\text{ Área Desmatada}_{i,t} = 100 \times \frac{\text{Desmatado Acumulado}_{i,t}}{\text{Área Total}_{i,t}}$$
  Para agregados estaduais ou para o total da Amazônia Legal (exibidos na barra direita e na linha do tempo), calcula-se a **média ponderada pela área**:
  $$\%\text{ Área Desmatada}_{\text{região},t} = 100 \times \frac{\sum_{i} \text{Desmatado Acumulado}_{i,t}}{\sum_{i} \text{Área Total}_{i,t}}$$
* **Período coberto:** todos os 11 anos da série (`2013–2023`).
* **Como interpretar:** permite **comparar municípios de dimensões muito distintas** em uma mesma escala. Por exemplo, um município de grande extensão territorial pode liderar o desmatamento em `km²` mantendo menos de 10% do seu território convertido, enquanto municípios menores em regiões de ocupação antiga (como Rondônia, sudeste do Pará ou oeste do Maranhão) ultrapassam 70%–85% de área já desmatada.

---

### 1.4. Quadro Resumo — Quando Usar Cada Indicador

| Indicador | Natureza | Unidade | Período | Pergunta que responde |
| :--- | :--- | :---: | :---: | :--- |
| **Incremento anual** | Fluxo (variação no ano) | `km²/ano` | `2014–2023` | *Onde o desmatamento avançou neste ano?* |
| **Desmatamento acumulado** | Estoque histórico | `km²` | `2013–2023` | *Qual o volume total já desmatado até este ano?* |
| **% da área desmatada** | Proporção territorial | `%` | `2013–2023` | *Quanto do território do município já foi convertido?* |

---

## 2. Camada de Crédito Rural — ESTBAN por Agência (BCB)

A camada **Crédito Rural · ESTBAN** consolida os balancetes mensais de agências bancárias do Banco Central (`data/interim/estban_agencia_2013_2023.parquet`, Documento 4500) na posição de **fechamento anual (dezembro, 2013–2023)** para os 772 municípios da Amazônia Legal, cruzados com o incremento anual do PRODES pelo pipeline `src/transform/estban_marts.py`:

- `data/marts/estban_amazonia_legal_municipal.parquet` (`id_municipio × ano`, 8.492 linhas)
- `data/marts/estban_amazonia_legal_instituicoes.parquet` (`ano × cnpj`, 12 instituições = 100% do saldo rural)
- `front/public/data/estban_amazonia_legal.json` (payload otimizado para o painel interativo)

### 2.1. Modos de Visualização no Mapa

* **Saldo de Crédito Rural (`R$`, 2013–2023):** soma contínua `verbete 163 + 164 + 165 + 166` (harmonizada para a consolidação de verbetes feita pelo BCB em ago/2017) em reais nominais de dezembro. Pode ser filtrado por **Todos**, **Bancos Públicos** ou **Bancos Privados**.
* **Exposição × PRODES (`R$ exp.`, 2014–2023):** classificação bivariada destacando em terracota os municípios com saldo rural ativo **acima** do limiar de desmatamento recente selecionado (`> 0 km²`, `≥ 10 km²` ou `≥ 50 km²`) e em verde-esmeralda os municípios com saldo rural **abaixo** do limiar.
* **% Rural na Carteira (`%`, 2013–2023):** razão `100 × credito_rural_total / verbete_160_credito_total`, medindo o grau de especialização agropecuária das agências de cada município.

### 2.2. Sensibilidade e Limites Metodológicos da ESTBAN

1. **Estoque na agência ≠ fluxo no imóvel (CAR):** a ESTBAN mede **saldo contábil (estoque)** contabilizado no **município da agência bancária**, concentrando volumes em polos regionais (apenas ~316–373 dos 772 municípios da Amazônia Legal possuem agência com saldo rural ativo em cada ano).
2. **Sensibilidade ao limiar municipal de desmatamento:** na série 2014–2023, a parcela do saldo rural alocada em municípios com incremento PRODES varia de **97,0%** (`> 0 km²`), para **46,8%** (`≥ 10 km²/ano`) e **12,4%** (`≥ 50 km²/ano`). Essa sensibilidade evidencia por que recortes municipais devem ser interpretados com cautela frente a cruzamentos no nível do imóvel (CAR, como os 36% da CPI para 2009–2023).
3. **Cobertura institucional (Doc. 4500/BCB):** a base cobre bancos comerciais e múltiplos com carteira comercial (bancos públicos concentram ~88% do saldo na Amazônia Legal — com destaque para BB, BASA e Caixa — e bancos privados ~12%, liderados por Rabobank, Bradesco e Santander). Cooperativas de crédito singulares (ex.: Sicredi, Sicoob) não integram o balancete ESTBAN por agência.
4. **Exposição ≠ causalidade:** exposição territorial elevada em um município não comprova que o crédito bancário causou o desmatamento, nem separa supressão legal (com ASV) de ilegal.

---

## 3. Notas Metodológicas do Recorte Territorial

1. **Abrangência municipal (772 de 773 municípios):** o diretório atual do IBGE lista 773 municípios na Amazônia Legal, mas **Boa Esperança do Norte (IBGE `5101837`, MT)** — emancipado recentemente — não integrava a malha histórica do PRODES 2013–2023. Por isso, a série cobre integralmente os **772 municípios** presentes no período.
2. **Municípios multi-bioma (todos os biomas dentro da Amazônia Legal):** 128 municípios da Amazônia Legal abrangem mais de um bioma (especialmente transição Amazônia–Cerrado e Pantanal em MT, TO e MA). Os indicadores agregam todas as frações municipais para refletir o desmatamento total do município na Amazônia Legal; a decomposição por bioma (Amazônia vs. Cerrado) também é preservada nos arquivos Parquet em `data/marts/`.
3. **Recorte parcial do Maranhão (MA):** o limite amarelo da Amazônia Legal no mapa segue rigorosamente a **granularidade municipal oficial** — dos 217 municípios maranhenses, 181 pertencem à Amazônia Legal (recebendo coloração PRODES) e 36 ficam fora do limite (permanecendo neutros).
4. **Ciclo PRODES vs. ano civil:** o ano PRODES `t` compreende o período de **1º de agosto de `t-1` a 31 de julho de `t`**, convenção relevante ao cruzar séries de desmatamento com operações anuais ou por ano-safra de crédito rural.

---

## 4. Navegação na Plataforma Interativa

* **Zoom e movimentação livre:** clique e arraste sobre o mapa para deslocar; utilize o scroll do mouse, pinça no trackpad/touch ou os botões `+`, `−` e **Centralizar** na barra direita.
* **Alternância entre estados:** clique em qualquer estado para aproximar nos seus municípios; clique em estados vizinhos suavizados ao redor para alternar diretamente, ou clique fora do território para voltar ao nível anterior.
* **Linha do tempo (`Play / Pausar`):** com a camada PRODES ativa, clique em qualquer ano do eixo inferior, arraste o controle deslizante ou pressione **Play** (`1×` / `2×`) para visualizar a evolução espacial ao longo da série.
