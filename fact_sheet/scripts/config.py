"""Configuração central da automação do Fact Sheet PICD (LaTeX + gráficos vetoriais)."""

from __future__ import annotations

from pathlib import Path

# Diretórios principais
SCRIPTS_DIR = Path(__file__).resolve().parent
FACT_SHEET_DIR = SCRIPTS_DIR.parent
PROJECT_ROOT = FACT_SHEET_DIR.parent

# Fontes oficiais da camada analítica (geradas pelo pipeline src/transform/*)
PUBLIC_DATA_DIR = PROJECT_ROOT / "front" / "public" / "data"
MARTS_DIR = PROJECT_ROOT / "data" / "marts"

MDCR_ANALYTICS_JSON = PUBLIC_DATA_DIR / "mdcr_analytics_amazonia_legal.json"
ESTBAN_JSON = PUBLIC_DATA_DIR / "estban_amazonia_legal.json"
PRODES_JSON = PUBLIC_DATA_DIR / "prodes_amazonia_legal.json"

# Saídas geradas dentro de fact_sheet/
GENERATED_DATA_DIR = FACT_SHEET_DIR / "data" / "generated"
GENERATED_TABLES_DIR = GENERATED_DATA_DIR / "tables"
SNAPSHOT_JSON = GENERATED_DATA_DIR / "snapshot.json"
METRICS_TEX = GENERATED_DATA_DIR / "metrics.tex"

GENERATED_CHARTS_DIR = FACT_SHEET_DIR / "charts" / "generated"
IMAGES_DIR = FACT_SHEET_DIR / "images"
BUILD_DIR = FACT_SHEET_DIR / "build"
OUTPUT_DIR = FACT_SHEET_DIR / "output"

MAIN_TEX = FACT_SHEET_DIR / "main.tex"
OUTPUT_PDF = OUTPUT_DIR / "fact_sheet_picd.pdf"

# Destino de publicação opcional no frontend (servido diretamente pelo Vite/site)
FRONT_DOCS_DIR = PROJECT_ROOT / "front" / "public" / "docs"
PUBLISHED_PDF = FRONT_DOCS_DIR / "fact_sheet_picd.pdf"
PUBLISHED_META_JSON = FRONT_DOCS_DIR / "fact_sheet_meta.json"

# Limite editorial rígido do Case (máximo 2 páginas A4)
MAX_PAGES = 2

# Identidade visual oficial PICD (espelhada 1:1 de front/src/index.css)
PALETTE = {
    "paper": "#F7F8F6",
    "paper_alt": "#F0F2EE",
    "surface": "#FFFFFF",
    "rule": "#E2E6E1",
    "rule_strong": "#CDD4CC",
    "forest": "#122517",
    "forest_soft": "#27402E",
    "ink_muted": "#526357",
    "ink_subtle": "#748479",
    "emerald": "#3AB4A0",
    "emerald_deep": "#1E7A6B",
    "emerald_mid": "#2A9482",
    "emerald_light": "#7CC8BA",
    "emerald_pale": "#BCE4DC",
    "emerald_tint": "#EEF7F5",
    "terracotta": "#C85A32",
}

# Sequência cromática para gráficos de rosca / composição (degradê Floresta -> Esmeralda)
DONUT_SEQUENCE = [
    PALETTE["forest"],
    PALETTE["emerald_deep"],
    PALETTE["emerald"],
    PALETTE["emerald_light"],
    PALETTE["emerald_pale"],
]
