/**
 * Configuração central da plataforma — único ponto para atualizar URLs, PDFs,
 * catálogo do banco PostgreSQL publicado, endpoints de API e configuração MCP.
 */

function trimTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, "")
}

const RUNTIME_ORIGIN =
  typeof window !== "undefined" && window.location?.origin ? trimTrailingSlash(window.location.origin) : ""

const API_ORIGIN = trimTrailingSlash(import.meta.env.VITE_API_ORIGIN ?? "")
const PUBLIC_APP_ORIGIN = trimTrailingSlash(import.meta.env.VITE_PUBLIC_APP_URL ?? "") || RUNTIME_ORIGIN
const PUBLIC_API_ROOT = API_ORIGIN || PUBLIC_APP_ORIGIN || "https://api.picd.dadosabertos.org"
const API_BASE_URL = trimTrailingSlash(import.meta.env.VITE_API_BASE_URL ?? "") || `${PUBLIC_API_ROOT}/v1`
const MCP_HTTP_URL = trimTrailingSlash(import.meta.env.VITE_MCP_HTTP_URL ?? "") || `${PUBLIC_API_ROOT}/mcp`
const GITHUB_URL =
  trimTrailingSlash(import.meta.env.VITE_GITHUB_URL ?? "") || "https://github.com/arickjurdan/fork_rural_credit"
// Temporário: trata feat/interface como branch principal até reverter para main/master
const GIT_BRANCH = (import.meta.env.VITE_GIT_BRANCH ?? "").trim() || "feat/interface"

export const CONFIG = {
  project: {
    code: "PICD",
    name: "Observatório de Crédito Rural & Desmatamento",
    shortName: "Crédito Rural & Desmatamento",
    region: "Amazônia Legal",
    period: "2013–2023",
    eyebrow: "AMAZÔNIA LEGAL · 2013–2023 · DADOS ABERTOS",
    sources: ["BCB (SICOR · MDCR · ESTBAN)", "INPE (PRODES)", "IBGE (Malha · Amazônia Legal)"],
    sourcesShort: "BCB · INPE · IBGE",
  },

  /**
   * URLs públicas e caminhos estáticos da plataforma.
   * Substitua os placeholders entre colchetes pelas URLs finais de produção quando publicadas.
   */
  links: {
    // Mantido como placeholder para renderizar o mapa nativo (<BrazilInteractiveMap />).
    // Preencha apenas se desejar embutir uma aplicação externa via <iframe>.
    plataformaUrl: "[URL_DA_PLATAFORMA]",
    publicAppUrl: PUBLIC_APP_ORIGIN || "[URL_DA_PLATAFORMA]",
    githubUrl: GITHUB_URL,
    gitBranch: GIT_BRANCH,
    basesDownloadUrl: "[LINK_BASES]",
    wikiUrl: "[URL_WIKI]",
    factSheetPdf: "/docs/fact_sheet_picd.pdf",
    factSheetMeta: "/docs/fact_sheet_meta.json",
    guiaPdf: "[LINK_GUIA_PDF]",
    apiOrigin: API_ORIGIN,
    apiBaseUrl: API_BASE_URL,
    mcpHttpUrl: MCP_HTTP_URL,
  },

  /**
   * Metadados e catálogo do banco de dados relacional publicado (PostgreSQL 16).
   * Espelha sql/04_schema_core_postgres.sql (core) e sql/05_marts_views_postgres.sql (marts).
   */
  database: {
    engine: "PostgreSQL 16 (PostGIS-ready)",
    accessPolicy: "Somente leitura · Transação READ ONLY · Timeout 8s · Limite 200 linhas/consulta MCP",
    highlights: [
      { step: "01", label: "Schema core (3NF)", detail: "11 dim_* · 8 fato_* · ~4,68M linhas" },
      { step: "02", label: "Schema marts (SQL)", detail: "6 MatViews · vw_exposicao_municipal" },
      { step: "03", label: "Acesso Publicado", detail: "SQL Read-Only · REST v1 · MCP HTTP" },
      { step: "04", label: "Integridade", detail: "NUMERIC(16,2) · R$ 0,00 diff · Log SHA-256" },
    ],
    coreObjects: [
      { name: "core.dim_municipio", kind: "DIM", grain: "5.571 mun. (773 AL)", detail: "IBGE 7d · codmun_bcb · UF · flag AL" },
      { name: "core.dim_instituicao", kind: "DIM", grain: "696 IFs (CNPJ 8d)", detail: "Público, privado e cooperativas" },
      { name: "core.dim_fonte_recurso", kind: "DIM", grain: "35 fontes unificadas", detail: "Controlada vs. Não Controlada / LCA Livre" },
      { name: "core.dim_tempo", kind: "DIM", grain: "132 meses (2013–23)", detail: "Alinhamento nativo ao ciclo ano_prodes" },
      { name: "core.fato_prodes_bioma", kind: "FATO", grain: "ano × mun × bioma", detail: "Desmatamento acumulado e área por bioma" },
      { name: "core.fato_estban_agencia", kind: "PART", grain: "RANGE (ano) · 2,69M", detail: "Saldo mensal por agência · índice mes=12" },
      { name: "core.fato_mdcr_contratos_municipio", kind: "FATO", grain: "485k · R$ 445,74 bi", detail: "Fluxo municipal por finalidade, programa e fonte" },
      { name: "core.fato_mdcr_produto_municipio", kind: "FATO", grain: "859k · Custeio + Inv.", detail: "316 produtos (soja, bovinos, pastagem...)" },
    ],
    martsObjects: [
      { name: "marts.vw_exposicao_municipal", kind: "VIEW", grain: "ano × mun (AL)", detail: "Visão integrada PRODES × ESTBAN (API REST)" },
      { name: "marts.fato_mdcr_municipal", kind: "MATVIEW", grain: "772 mun × 10 ciclos", detail: "MDCR × PRODES · 7 limiares · LCA · janela 3a" },
      { name: "marts.fato_prodes_municipal", kind: "MATVIEW", grain: "772 mun × 11 anos", detail: "Estoque + fluxo (LAG) + Amazônia/Cerrado" },
      { name: "marts.fato_prodes_anual", kind: "MATVIEW", grain: "11 anos (2013–23)", detail: "Série anual consolidada e variação YoY" },
      { name: "marts.fato_estban_municipal", kind: "MATVIEW", grain: "772 mun × 11 dez.", detail: "Fechamento dez. · público vs. privado · líder" },
      { name: "marts.fato_estban_instituicao", kind: "MATVIEW", grain: "ano × CNPJ (AL)", detail: "Exposição bancária em >0, ≥10 e ≥50 km²" },
    ],
    sqlSnippets: {
      marts: `-- Exposição MDCR e participação de LCA Livre por ciclo PRODES
SELECT ano,
       ROUND(SUM(mdcr_vl_total) / 1e9, 2)                                          AS credito_bi,
       ROUND(100.0 * SUM(mdcr_vl_total) FILTER (WHERE exp_ge10)
             / NULLIF(SUM(mdcr_vl_total), 0), 1)                                   AS exp_ge10_pct,
       ROUND(100.0 * SUM(mdcr_vl_lca_livre)
             / NULLIF(SUM(mdcr_vl_total), 0), 1)                                   AS lca_livre_pct
FROM marts.fato_mdcr_municipal
GROUP BY ano
ORDER BY ano;`,

      core: `-- Top 10 produtos financiados em municípios expostos (>= 10 km²/ano)
SELECT p.nome_produto,
       f.finalidade,
       ROUND(SUM(f.vl_operacao) / 1e9, 2) AS volume_bi
FROM core.fato_mdcr_produto_municipio f
JOIN core.dim_produto p        ON p.cd_produto = f.cd_produto
JOIN marts.fato_mdcr_municipal m
  ON m.ano = f.ano_prodes AND m.id_municipio = f.id_municipio
WHERE m.exp_ge10 = TRUE
GROUP BY p.nome_produto, f.finalidade
ORDER BY volume_bi DESC
LIMIT 10;`,
    },
  },

  /**
   * Série histórica auditada do PRODES na Amazônia Legal (incremento anual consolidado
   * dos 772 municípios monitorados, agregando biomas Amazônia, Cerrado e Pantanal).
   */
  timelineSeries: [
    { year: 2013, prodesKm2: 9640, exposedMunPct: 33.4, activeHubs: ["altamira", "sfx", "porto-velho", "colniza"] },
    { year: 2014, prodesKm2: 9971, exposedMunPct: 31.2, activeHubs: ["altamira", "porto-velho", "balsas", "colniza"] },
    { year: 2015, prodesKm2: 12204, exposedMunPct: 34.1, activeHubs: ["altamira", "sfx", "porto-velho", "novo-progresso", "balsas"] },
    { year: 2016, prodesKm2: 11558, exposedMunPct: 33.0, activeHubs: ["porto-velho", "sfx", "labrea", "colniza", "pacaja"] },
    { year: 2017, prodesKm2: 10925, exposedMunPct: 32.5, activeHubs: ["altamira", "sfx", "labrea", "colniza", "portel"] },
    { year: 2018, prodesKm2: 11104, exposedMunPct: 33.8, activeHubs: ["altamira", "porto-velho", "labrea", "apui", "balsas"] },
    { year: 2019, prodesKm2: 14329, exposedMunPct: 36.7, activeHubs: ["altamira", "sfx", "porto-velho", "labrea", "apui", "novo-progresso"] },
    { year: 2020, prodesKm2: 14646, exposedMunPct: 37.4, activeHubs: ["altamira", "sfx", "porto-velho", "labrea", "apui", "colniza", "balsas"] },
    { year: 2021, prodesKm2: 16688, exposedMunPct: 38.9, activeHubs: ["altamira", "sfx", "porto-velho", "labrea", "apui", "novo-progresso", "pacaja"] },
    { year: 2022, prodesKm2: 17909, exposedMunPct: 40.2, activeHubs: ["altamira", "sfx", "porto-velho", "labrea", "apui", "colniza", "balsas", "portel"] },
    { year: 2023, prodesKm2: 13261, exposedMunPct: 34.8, activeHubs: ["altamira", "sfx", "balsas", "porto-velho", "labrea", "portel"] },
  ],

  /**
   * Amostra ilustrativa de marts.fato_mdcr_municipal (ciclo PRODES 2023, R$ nominais).
   */
  previewRows: [
    {
      id_municipio: "1500602",
      municipio: "Altamira",
      uf: "PA",
      ano_prodes: 2023,
      valor_credito_brl: 412_850_000,
      desmatamento_km2: 317.7,
      exposto_flag: true,
    },
    {
      id_municipio: "1507300",
      municipio: "São Félix do Xingu",
      uf: "PA",
      ano_prodes: 2023,
      valor_credito_brl: 538_120_000,
      desmatamento_km2: 249.4,
      exposto_flag: true,
    },
    {
      id_municipio: "1100205",
      municipio: "Porto Velho",
      uf: "RO",
      ano_prodes: 2023,
      valor_credito_brl: 624_400_000,
      desmatamento_km2: 218.2,
      exposto_flag: true,
    },
    {
      id_municipio: "2101400",
      municipio: "Balsas",
      uf: "MA",
      ano_prodes: 2023,
      valor_credito_brl: 1_485_900_000,
      desmatamento_km2: 164.5,
      exposto_flag: true,
    },
    {
      id_municipio: "5107925",
      municipio: "Sorriso",
      uf: "MT",
      ano_prodes: 2023,
      valor_credito_brl: 3_190_400_000,
      desmatamento_km2: 6.8,
      exposto_flag: false,
    },
    {
      id_municipio: "1302603",
      municipio: "Manaus",
      uf: "AM",
      ano_prodes: 2023,
      valor_credito_brl: 148_200_000,
      desmatamento_km2: 3.1,
      exposto_flag: false,
    },
  ],

  apiSnippets: {
    curl: `curl -s "${API_BASE_URL}/exposicao" \\
  -G \\
  -d "ano_inicio=2014" \\
  -d "ano_fim=2023" \\
  -d "uf=PA" \\
  -d "limiar_km2=10" \\
  -d "agrupar_por=ano" \\
  -H "Accept: application/json"`,

    python: `import httpx

resp = httpx.get(
    "${API_BASE_URL}/exposicao",
    params={
        "ano_inicio": 2014,
        "ano_fim": 2023,
        "uf": "PA",
        "limiar_km2": 10,
        "agrupar_por": "ano",
    },
    timeout=30.0,
)
dados = resp.json()["registros"]`,
  },

  mcpSnippets: {
    http: `{
  "mcpServers": {
    "picd-postgres-remoto": {
      "url": "${MCP_HTTP_URL}",
      "transport": "streamable-http"
    }
  }
}`,
    stdio: `{
  "mcpServers": {
    "picd-amazonia-legal": {
      "command": "python",
      "args": ["-m", "src.mcp_server"],
      "cwd": "/caminho/para/rural_credit",
      "env": {
        "DATABASE_BACKEND": "postgres",
        "DATABASE_URL": "postgresql+psycopg://picd_ro:***@host:5432/picd"
      }
    }
  }
}`,
  },

  wikiTree: [
    {
      path: "syntheses/resposta-central-case-2013-2023.md",
      section: "Síntese",
      summary:
        "Síntese auditada integrando PRODES, ESTBAN e as 7 tabelas MDCR (2014–2023): sensibilidade (57,5% MDCR vs. 46,8% ESTBAN em ≥ 10 km²), Pareto, finalidade, porte, cooperativas e fontes livres/LCA.",
    },
    {
      path: "concepts/ponto-cego-lca-recursos-livres.md",
      section: "Conceito",
      summary:
        "Escalada das fontes não controladas (LCA Livre + Outras Livres) de 11,7% (2014) para 51,1% (2023) na Amazônia Legal — fatia fora das travas PRODES da Res. CMN 5.193/2024.",
    },
    {
      path: "concepts/exposicao-municipal-vs-car.md",
      section: "Conceito",
      summary:
        "Motor de sensibilidade em 7 critérios, controle explícito da falácia ecológica e reconciliação metodológica frente aos 15%–36% do CPI no nível do imóvel (CAR).",
    },
    {
      path: "entities/regulacao-cmn-mcr.md",
      section: "Entidade",
      summary:
        "Linha do tempo normativa 2008–2027 (Res. CMN 3.545, BCB 140, CMN 5.081, CMN 5.193 e PL 205/2025), avanços e 7 brechas críticas.",
    },
    {
      path: "sources/ruggiero-pereda-pfaff-2026.md",
      section: "Literatura",
      summary:
        "Heterogeneidade causal por estágio de fronteira (C1–C5) via IV shift-share bancário na ESTBAN: agrícola desmata em C3 (+0,18%) e pecuário em C4–C5 (+0,30% / +0,49%).",
    },
  ],
} as const

export function isConfiguredUrl(url: string): boolean {
  const trimmed = url.trim()
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")
}
