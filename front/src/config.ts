/**
 * Configuração central da plataforma — único ponto para atualizar URLs, PDFs,
 * endpoints de API, configuração MCP e amostras da base estruturada.
 */

export const CONFIG = {
  project: {
    code: "PICD",
    name: "Observatório de Crédito Rural & Desmatamento",
    shortName: "Crédito Rural & Desmatamento",
    region: "Amazônia Legal",
    period: "2013–2023",
    eyebrow: "AMAZÔNIA LEGAL · 2013–2023 · DADOS ABERTOS",
    sources: ["BCB (SICOR · MDCR · ESTBAN)", "INPE (PRODES)", "IBGE (Malha · IPCA)"],
    sourcesShort: "BCB · INPE · IBGE",
  },

  /**
   * Substitua os placeholders abaixo pelas URLs públicas finais sem alterar componentes.
   */
  links: {
    plataformaUrl: "[URL_DA_PLATAFORMA]",
    githubUrl: "https://github.com/Arickjd/rural_credit",
    basesDownloadUrl: "[LINK_BASES]",
    wikiUrl: "[URL_WIKI]",
    factSheetPdf: "[LINK_FACT_SHEET_PDF]",
    guiaPdf: "[LINK_GUIA_PDF]",
    apiBaseUrl: "https://api.picd.dadosabertos.org/v1",
  },

  /**
   * Série histórica auditada do PRODES na Amazônia Legal (incremento anual consolidado
   * dos 772 municípios monitorados, agregando biomas Amazônia, Cerrado e Pantanal).
   * 2013 exibe linha-base de referência PRODES Amazônia Legal; 2014–2023 refletem a
   * primeira diferença direta de data/raw/prodes_desmatamento.parquet.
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
   * Pré-visualização estruturada da base analítica municipal (schema alvo).
   * Valores de desmatamento refletem registros PRODES 2022–2023 auditados;
   * valores de crédito ilustram o esquema monetário real (IPCA base 2023).
   */
  previewRows: [
    {
      id_municipio: "1500602",
      municipio: "Altamira",
      uf: "PA",
      ano_prodes: 2023,
      valor_real_brl: 412_850_000,
      desmatamento_km2: 317.7,
      exposto_flag: true,
    },
    {
      id_municipio: "1507300",
      municipio: "São Félix do Xingu",
      uf: "PA",
      ano_prodes: 2023,
      valor_real_brl: 538_120_000,
      desmatamento_km2: 249.4,
      exposto_flag: true,
    },
    {
      id_municipio: "1100205",
      municipio: "Porto Velho",
      uf: "RO",
      ano_prodes: 2023,
      valor_real_brl: 624_400_000,
      desmatamento_km2: 218.2,
      exposto_flag: true,
    },
    {
      id_municipio: "2101400",
      municipio: "Balsas",
      uf: "MA",
      ano_prodes: 2023,
      valor_real_brl: 1_485_900_000,
      desmatamento_km2: 164.5,
      exposto_flag: true,
    },
    {
      id_municipio: "5107925",
      municipio: "Sorriso",
      uf: "MT",
      ano_prodes: 2023,
      valor_real_brl: 3_190_400_000,
      desmatamento_km2: 6.8,
      exposto_flag: false,
    },
    {
      id_municipio: "1302603",
      municipio: "Manaus",
      uf: "AM",
      ano_prodes: 2023,
      valor_real_brl: 148_200_000,
      desmatamento_km2: 3.1,
      exposto_flag: false,
    },
  ],

  apiSnippets: {
    curl: `curl -s "https://api.picd.dadosabertos.org/v1/exposicao" \\
  -G \\
  -d "ano_inicio=2013" \\
  -d "ano_fim=2023" \\
  -d "uf=PA" \\
  -d "limiar_km2=10" \\
  -d "agrupar_por=finalidade,porte" \\
  -H "Accept: application/json"`,

    python: `import httpx

resp = httpx.get(
    "https://api.picd.dadosabertos.org/v1/exposicao",
    params={
        "ano_inicio": 2013,
        "ano_fim": 2023,
        "uf": "PA",
        "limiar_km2": 10,
        "agrupar_por": "finalidade,porte",
    },
    timeout=30.0,
)
dados = resp.json()["registros"]`,
  },

  mcpSnippet: `{
  "mcpServers": {
    "picd-amazonia-legal": {
      "command": "uvx",
      "args": ["picd-mcp-server@latest"],
      "env": {
        "PICD_API_URL": "https://api.picd.dadosabertos.org/v1",
        "PICD_DATASET_VERSION": "2013-2023"
      }
    }
  }
}`,

  wikiTree: [
    {
      path: "glossario.md",
      section: "01",
      summary:
        "Definições operacionais de SNCR, SICOR, MDCR, ESTBAN, CAR, ASV, PRSAC e distinção entre Amazônia Legal e Bioma Amazônia.",
    },
    {
      path: "normas-cmn.md",
      section: "02",
      summary:
        "Linha do tempo regulatória (CMN 3.545/2008, BCB 140/2021, CMN 5.081/2023 e CMN 5.193/2024) e escopo de recursos controlados vs. livres.",
    },
    {
      path: "metodologia-prodes.md",
      section: "03",
      summary:
        "Alinhamento do Ano PRODES (ago–jul), agregação dos 128 municípios multi-bioma e derivação de fluxo anual a partir do estoque acumulado.",
    },
    {
      path: "cobertura-sicor-mdcr.md",
      section: "04",
      summary:
        "Auditoria de cobertura geográfica entre microdados SICOR localizados e totais municipais da MDCR (visibilidade sobre LCAs e recursos livres).",
    },
    {
      path: "limitacoes.md",
      section: "05",
      summary:
        "Limites de inferência da exposição municipal (falácia ecológica, ausência de prova causal e confronto estrutural com a referência de 36% da CPI).",
    },
  ],
} as const

export function isConfiguredUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim())
}
