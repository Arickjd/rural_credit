export type EstbanMetric = "saldo" | "exposicao" | "pctRural"
export type EstbanBankFilter = "todos" | "publico" | "privado"
export type ExposureThreshold = "gt0" | "ge10" | "ge50"

export interface EstbanAnnualSummary {
  ruralMi: number
  totalMi: number
  pctRural: number
  pubMi: number
  privMi: number
  agencias: number
  munsRural: number
  expGt0Mi: number | null
  expGe10Mi: number | null
  expGe50Mi: number | null
}

export interface EstbanBankRow {
  cnpj: string
  name: string
  tipo: "publico" | "privado" | "cooperativa"
  ruralMi: number
  pctGt0: number | null
  pctGe10: number | null
  pctGe50: number | null
  ag: number
  muns: number
}

export interface EstbanMunicipioSeries {
  /** Saldo de crédito rural total (R$ milhões, dez.) */
  r: number[]
  /** Saldo de bancos públicos (R$ milhões, dez.) */
  pub: number[]
  /** Saldo de bancos privados (R$ milhões, dez.) */
  priv: number[]
  /** Participação do crédito rural na carteira total da agência (%) */
  pctR: Array<number | null>
  /** Número de agências bancárias no município (dez.) */
  ag: number[]
  /** Principal instituição financeira rural no município */
  topB: Array<string | null>
}

export interface EstbanDataset {
  meta: {
    source: string
    years: number[]
    exposureYears: number[]
    totalMunicipiosAL: number
    unit: string
    note: string
  }
  annualSummary: Record<string, EstbanAnnualSummary>
  banksByYear: Record<string, EstbanBankRow[]>
  byMunicipio: Record<string, EstbanMunicipioSeries>
}

export interface EstbanScaleStop {
  color: string
  label: string
  max: number
}

export const EXPOSURE_THRESHOLDS: Record<
  ExposureThreshold,
  { id: ExposureThreshold; label: string; minKm2: number; short: string }
> = {
  gt0: { id: "gt0", label: "> 0 km²", minKm2: 0.0001, short: "> 0 km²" },
  ge10: { id: "ge10", label: "≥ 10 km²", minKm2: 10, short: "≥ 10 km²" },
  ge50: { id: "ge50", label: "≥ 50 km²", minKm2: 50, short: "≥ 50 km²" },
}

export const ESTBAN_METRICS: Record<
  EstbanMetric,
  { id: EstbanMetric; label: string; unit: string }
> = {
  saldo: { id: "saldo", label: "Saldo de Crédito Rural", unit: "R$" },
  exposicao: { id: "exposicao", label: "Exposição × PRODES", unit: "R$ exp." },
  pctRural: { id: "pctRural", label: "% Rural na Carteira", unit: "%" },
}

/** Paleta sequencial esmeralda-floresta (saldo de crédito e participação rural) */
export const ESTBAN_SALDO_STOPS: EstbanScaleStop[] = [
  { color: "#F5F6F2", label: "Sem saldo", max: 0.01 },
  { color: "#D6EFE9", label: "≤ 10 mi", max: 10 },
  { color: "#96D7C8", label: "10 – 50 mi", max: 50 },
  { color: "#4AB5A0", label: "50 – 150 mi", max: 150 },
  { color: "#1E7868", label: "150 – 500 mi", max: 500 },
  { color: "#123D34", label: "> 500 mi", max: Infinity },
]

export const ESTBAN_PCT_STOPS: EstbanScaleStop[] = [
  { color: "#F5F6F2", label: "0%", max: 0.1 },
  { color: "#D6EFE9", label: "0 – 15%", max: 15 },
  { color: "#96D7C8", label: "15 – 35%", max: 35 },
  { color: "#4AB5A0", label: "35 – 55%", max: 55 },
  { color: "#1E7868", label: "55 – 75%", max: 75 },
  { color: "#123D34", label: "> 75%", max: Infinity },
]

export function getEstbanSaldoMi(
  dataset: EstbanDataset | null,
  munCode: string,
  yearIdx: number,
  bankFilter: EstbanBankFilter
): number {
  if (!dataset || yearIdx < 0) return 0
  const rec = dataset.byMunicipio[munCode]
  if (!rec) return 0
  if (bankFilter === "publico") return rec.pub[yearIdx] ?? 0
  if (bankFilter === "privado") return rec.priv[yearIdx] ?? 0
  return rec.r[yearIdx] ?? 0
}

export function getEstbanPctRural(
  dataset: EstbanDataset | null,
  munCode: string,
  yearIdx: number
): number | null {
  if (!dataset || yearIdx < 0) return null
  const rec = dataset.byMunicipio[munCode]
  if (!rec) return null
  return rec.pctR[yearIdx] ?? null
}

export function getEstbanColor(
  metric: EstbanMetric,
  saldoMi: number,
  pctRural: number | null,
  prodesIncKm2: number | null,
  threshold: ExposureThreshold
): string {
  if (metric === "pctRural") {
    if (pctRural === null || pctRural <= 0) return ESTBAN_PCT_STOPS[0].color
    for (let i = 1; i < ESTBAN_PCT_STOPS.length; i++) {
      if (pctRural < ESTBAN_PCT_STOPS[i].max) return ESTBAN_PCT_STOPS[i].color
    }
    return ESTBAN_PCT_STOPS[ESTBAN_PCT_STOPS.length - 1].color
  }

  if (metric === "exposicao") {
    if (saldoMi <= 0.01) return "#F5F6F2" // sem agência / sem saldo rural
    const minKm2 = EXPOSURE_THRESHOLDS[threshold].minKm2
    const isExposed = prodesIncKm2 !== null && prodesIncKm2 >= minKm2
    if (!isExposed) {
      // Crédito rural em município abaixo do limiar de desmatamento recente
      return saldoMi >= 100 ? "#5BB8A5" : "#CBECE4"
    }
    // Crédito rural exposto a desmatamento recente (gradiente por volume em R$ mi)
    if (saldoMi < 25) return "#EDB57E"
    if (saldoMi < 150) return "#DF7C48"
    if (saldoMi < 450) return "#C24628"
    return "#7F1D1D"
  }

  // metric === "saldo"
  if (saldoMi <= 0.01) return ESTBAN_SALDO_STOPS[0].color
  for (let i = 1; i < ESTBAN_SALDO_STOPS.length; i++) {
    if (saldoMi < ESTBAN_SALDO_STOPS[i].max) return ESTBAN_SALDO_STOPS[i].color
  }
  return ESTBAN_SALDO_STOPS[ESTBAN_SALDO_STOPS.length - 1].color
}

export function isMunExposed(
  prodesIncKm2: number | null,
  threshold: ExposureThreshold
): boolean {
  if (prodesIncKm2 === null || Number.isNaN(prodesIncKm2)) return false
  return prodesIncKm2 >= EXPOSURE_THRESHOLDS[threshold].minKm2
}

export function formatBrlMi(valueMi: number | null | undefined, digits = 1): string {
  if (valueMi === null || valueMi === undefined || Number.isNaN(valueMi)) return "—"
  if (Math.abs(valueMi) >= 1000) {
    return `R$ ${(valueMi / 1000).toLocaleString("pt-BR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })} bi`
  }
  if (Math.abs(valueMi) < 0.05 && valueMi > 0) {
    return "< R$ 0,1 mi"
  }
  return `R$ ${valueMi.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} mi`
}

const estbanCache: { promise?: Promise<EstbanDataset> } = {}

export function loadEstbanAmazoniaData(): Promise<EstbanDataset> {
  if (!estbanCache.promise) {
    estbanCache.promise = fetch("/data/estban_amazonia_legal.json")
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Falha ao carregar base ESTBAN (${res.status})`)
        }
        return res.json() as Promise<EstbanDataset>
      })
      .catch((err) => {
        estbanCache.promise = undefined
        throw err
      })
  }
  return estbanCache.promise
}
