# Plano de Proposta Completa - Trilha Engenharia
## PICD: Plataforma Interativa de Crédito Rural e Desmatamento (Amazônia Legal, 2013–2023)

> **Resumo:**  **projeto de engenharia de dados e inteligência em finanças sustentáveis**, 

## 1. Visão Executiva do Projeto

### 1.1 Problema de Negócio e Pergunta Central
O Brasil mobiliza mais de 430–475 bilhões/ano via Plano Safra (com mais de 13–16 bi/ano em subsídios diretos de equalização e renúncias fiscais), mas enfrenta um desalinhamento estrutural entre financiamento agropecuário e metas climáticas. Embora existam estudos causais relevantes até 2017 e cruzamentos geoespaciais pesados no nível de imóvel (CAR) a partir de 2020 (CPI/PUC-Rio), **falta uma plataforma aberta, automatizada e auditável de série longa (2013–2023)** que acompanhe a exposição territorial do crédito rural no nível municipal.

**Pergunta central que o produto responde:**
> *Qual parcela do crédito rural contratado na Amazônia Legal entre 2013 e 2023 foi para municípios com desmatamento recente, e como essa exposição varia por finalidade do crédito, porte do produtor e tipo de instituição financeira?*

### 1.2 Proposta de Valor
Entregar uma **plataforma completa de dados abertos e monitoramento territorial**, composta por:
1. **Pipeline de dados automatizado e auditável (*end-to-end*):** da extração parametrizada em fontes públicas (BCB, INPE, IBGE / Base dos Dados) até a validação automatizada de integridade e atualização da base analítica em `.parquet`.
2. **Painel interativo publicado (link público):** aplicativo web responsivo com mapa municipal, filtros multidimensionais, **motor de sensibilidade interativo** (troca em tempo real da definição de exposição), curva de concentração (Pareto) e painel de auditoria de cobertura.
3. **Leitura analítica executiva (até 2 páginas) + documentação auditável:** nota de síntese dentro do painel e em documento dedicado, confronto quantitativo com a referência da CPI (36%), dicionário completo de variáveis e delimitação rigorosa de limitações.
4. **API e MCP de conecção para outras aplicações**: 
