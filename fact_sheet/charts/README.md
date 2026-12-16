# `fact_sheet/charts/` — Gráficos Vetoriais Automatizados

Todos os gráficos incluídos no Fact Sheet são gerados por código (`../scripts/generate_charts.py`) em **PDF vetorial** (`pdf.fonttype = 42`) acompanhados de uma prévia PNG em 240 DPI, salvos em `charts/generated/`.

## Regras Visuais (Identidade PICD)
- **Fundo:** branco puro (`#FFFFFF`), sem molduras externas pesadas.
- **Paleta:** Verde Floresta (`#122517`), Esmeralda Profundo (`#1E7A6B`), Esmeralda (`#3AB4A0`), Sálvia Claro (`#7CC8BA`) e Réguas neutras (`#E2E6E1`).
- **Dimensões nativas:** calibradas diretamente na largura real de cada coluna do grid A4 para evitar distorção de fonte no LaTeX.

## Gráficos Atuais
- `fig_donut_finalidade.pdf`: gráfico de rosca minimalista com linhas-guia e legenda em 2 colunas (Página 1, Coluna 3).
- `fig_pareto_concentracao.pdf`: Curva de Pareto de concentração espacial nos 772 municípios (Página 2, Topo Esquerda).
- `fig_evolucao_sensibilidade.pdf`: série anual PRODES × exposição MDCR (disponível para troca/inclusão conforme decisão editorial).
