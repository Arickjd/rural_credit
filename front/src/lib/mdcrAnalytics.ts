/**
 * Tipos e loader da base analítica integrada MDCR × ESTBAN × PRODES
 * (front/public/data/mdcr_analytics_amazonia_legal.json).
 */

export type AnalyticsTabId =
  | "pareto"
  | "sensibilidade"
  | "finalidade"
  | "porte"
  | "instituicoes"
  | "fontes_bioma"

export const ANALYTICS_TABS: Array<{
  id: AnalyticsTabId
  label: string
  shortLabel: string
  subtitle: string
}> = [
  {
    id: "pareto",
    label: "Curva de Pareto",
    shortLabel: "Pareto",
    subtitle: "Concentração espacial do crédito exposto (≥ 10 km²) vs. desmatamento (772 mun.)",
  },
  {
    id: "sensibilidade",
    label: "Sensibilidade & Bases",
    shortLabel: "Sensibilidade",
    subtitle: "7 critérios de exposição: MDCR (empreendimento) vs. ESTBAN (agência) vs. CPI (36% CAR)",
  },
  {
    id: "finalidade",
    label: "Finalidade & Produtos",
    shortLabel: "Finalidade",
    subtitle: "Custeio, Investimento, Agrícola vs. Pecuária e top produtos financiados",
  },
  {
    id: "porte",
    label: "Porte & Faixas",
    shortLabel: "Porte",
    subtitle: "Pronaf, Pronamp, Linhas Verdes ABC e Empresarial + distribuição por faixa de valor",
  },
  {
    id: "instituicoes",
    label: "Bancos & Cooperativas",
    shortLabel: "Instituições",
    subtitle: "Exposição por banco na ESTBAN + avanço das cooperativas revelado pelo MDCR",
  },
  {
    id: "fontes_bioma",
    label: "Fontes LCA & Biomas",
    shortLabel: "Fontes & Biomas",
    subtitle: "Escalada dos recursos não controlados/LCA (CMN 5.193) e Amazônia vs. Cerrado",
  },
]

export interface SensibilidadeRow {
  id: string
  criterio: string
  labelCurto: string
  anoInicio: number
  munAnoExpostosPct: number
  desmatamentoCapturadoPct: number
  mdcrValorExpostoPct: number
  mdcrContratosExpostosPct: number
  estbanSaldoExpostoPct: number
}

export interface EvolucaoAnualRow {
  ano: number
  desmKm2: number
  mdcrTotalBi: number
  mdcrExpGe10Bi: number
  mdcrExpPct025Bi: number
  mdcrExpGt0Pct: number
  mdcrExpGe10Pct: number
  mdcrExpGe50Pct: number
  mdcrExpPct025Pct: number
  estbanExpGe10Pct: number | null
}

export interface ParetoPoint {
  k: number
  pctMuns: number
  credExpPct: number
  desmPct: number
}

export interface ParetoMarco {
  k: number
  pctMuns: number
  credExpPct: number
  desmPct: number
}

export interface ParetoMunRow {
  rank: number
  id: string
  nome: string
  uf: string
  bioma: string
  mdcrExpGe10Bi: number
  mdcrTotalBi: number
  incKm2: number
  anosGe10: number
  acumPct: number
}

export interface FinalidadeRow {
  finalidade: string
  volumeBi: number
  partPct: number
  contratos: number
  ticketMedioMil: number | null
  expGt0Pct: number
  expGe10Pct: number
  expGe50Pct: number
  expPct025Pct: number
}

export interface AtividadeRow {
  atividade: string
  volumeBi: number
  partPct: number
  contratos: number
  ticketMedioMil: number | null
  expGe10Pct: number
  expGe50Pct: number
  expPct025Pct: number
  expGe10CusteioPct: number | null
  expGe10InvestPct: number | null
}

export interface ProdutoRow {
  produto: string
  atividade: string
  volumeBi: number
  partPct: number
  expGe10Pct: number
  expGe50Pct: number
  expPct025Pct: number
}

export interface PorteRow {
  grupo: string
  volumeBi: number
  partVolumePct: number
  contratos: number
  partContratosPct: number
  ticketMedioMil: number
  expGt0Pct: number
  expGe10Pct: number
  expGe50Pct: number
  expPct025Pct: number
}

export interface FaixaValorRow {
  faixa: string
  volumeBi: number
  partVolumePct: number
  contratos: number
  partContratosPct: number
  ticketMedioMil: number | null
}

export interface EstbanTipoRow {
  tipo: string
  saldoMedioAnualBi: number
  saldo2023Bi: number
  partSaldoPct: number
  expGt0Pct: number
  expGe10Pct: number
  expGe50Pct: number
  expPct025Pct: number
}

export interface EstbanBancoAnaliseRow {
  cnpj: string
  banco: string
  tipo: string
  saldo2023Bi: number
  saldoMedioBi: number
  partAcumPct: number
  munAtivos2023: number
  expGe10Pct: number
  expGe50Pct: number
}

export interface MdcrGrupoIfRow {
  grupo: string
  nInstituicoes: number
  volume1323Bi: number
  part1323Pct: number
  part2013Pct: number
  part2023Pct: number
  vol2023Bi: number
}

export interface MdcrGrupoIfAnualRow {
  ano: number
  publicosPct: number
  privadosPct: number
  cooperativasPct: number
}

export interface RegimeFonteRow {
  regime: string
  volumeBi: number
  partPct: number
  part2014Pct: number
  part2023Pct: number
  expGe10Pct: number
  expGe50Pct: number
  expPct025Pct: number
}

export interface FonteAnualRow {
  ano: number
  controladaPct: number
  lcaLivrePct: number
  outrasLivresPct: number
  lcaFavorecidaPct: number
}

export interface BiomaRow {
  bioma: string
  nMunicipios: number
  desmKm2: number
  partDesmPct: number
  mdcrBi: number
  partMdcrPct: number
  expGe10Pct: number
  expPct025Pct: number
}

export interface MdcrAnalyticsDataset {
  meta: {
    source: string
    prodesCycles: number[]
    calendarYears: number[]
    municipiosTotalAL: number
    municipiosAtivosMDCR: number
    municipiosAtivosESTBAN: number
    mdcrVolumeProdes1423Bi: number
    mdcrContratosProdes1423: number
    pctAlNas9Ufs: number
    coberturaMapeamentoFontesPct: number
    cpiReference: {
      car2009_2023Pct: number
      car2020_2023Pct: number
      gleba2020_2023Pct: number
      car2020_2022Pct: number
      note: string
    }
    guardrails: string[]
  }
  sensibilidade: SensibilidadeRow[]
  evolucaoAnual: EvolucaoAnualRow[]
  pareto: {
    totalMunicipios: number
    curva: ParetoPoint[]
    marcos: ParetoMarco[]
    top15CreditoExposto: ParetoMunRow[]
    top15Desmatamento: ParetoMunRow[]
  }
  finalidadeAtividade: {
    finalidades: FinalidadeRow[]
    atividades: AtividadeRow[]
    topProdutosCusteio: ProdutoRow[]
    topProdutosInvestimento: ProdutoRow[]
  }
  porteFaixa: {
    gruposPorte: PorteRow[]
    faixasValor9Ufs: FaixaValorRow[]
  }
  instituicoes: {
    estbanTipo: EstbanTipoRow[]
    estbanBancos: EstbanBancoAnaliseRow[]
    mdcrGruposIf9Ufs: MdcrGrupoIfRow[]
    mdcrGruposIfAnual9Ufs: MdcrGrupoIfAnualRow[]
  }
  fontesBiomas: {
    regimesFonte: RegimeFonteRow[]
    fontesAnual: FonteAnualRow[]
    biomas: BiomaRow[]
  }
}

let cachedPromise: Promise<MdcrAnalyticsDataset> | null = null

export function loadMdcrAnalyticsData(): Promise<MdcrAnalyticsDataset> {
  if (!cachedPromise) {
    cachedPromise = fetch("/data/mdcr_analytics_amazonia_legal.json").then((res) => {
      if (!res.ok) {
        cachedPromise = null
        throw new Error(`Falha ao carregar análises MDCR (${res.status})`)
      }
      return res.json() as Promise<MdcrAnalyticsDataset>
    })
  }
  return cachedPromise
}
