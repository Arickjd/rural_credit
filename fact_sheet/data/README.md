# `fact_sheet/data/` — Contrato de Dados do Fact Sheet

Esta pasta armazena os artefatos **gerados automaticamente** pelo script `../scripts/sync_data.py` a partir da camada analítica oficial do pipeline PICD:

## Fontes de Entrada (Somente Leitura)
- `front/public/data/mdcr_analytics_amazonia_legal.json`
- `front/public/data/estban_amazonia_legal.json`
- `front/public/data/prodes_amazonia_legal.json`

## Saídas Geradas em `data/generated/` (Não Editar Manualmente)
- `snapshot.json`: manifesto auditável contendo data UTC, data PT-BR, hashes SHA-256 individuais e combinado (`dataHashShort`) e todas as métricas normalizadas.
- `metrics.tex`: macros LaTeX (`\fsMdcrVolumeBi`, `\fsMdcrExpGeDezPct`, `\fsFontesLivresUltimoAnoPct`, etc.) carregadas automaticamente por `main.tex`.
- `tables/sensibilidade.tex`: fragmento `booktabs` da matriz de sensibilidade (7 critérios).
- `tables/finalidade.tex`: fragmento `booktabs` da exposição por finalidade (MDCR).
- `tables/porte.tex`: fragmento `booktabs` da exposição por porte/programa (MDCR).
