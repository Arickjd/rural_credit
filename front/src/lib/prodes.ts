export type ProdesMetric = "inc" | "acum" | "pct"

export interface ProdesAnnualTotal {
  inc: number | null
  acum: number | null
  pct: number | null
  incAmz: number | null
  incCer: number | null
}

export interface ProdesMunicipioSeries {
  /** Área total do município (km²) */
  a: number
  /** Incremento anual (km²/ano), alinhado a meta.years (índice 0 = 2013 é null) */
  inc: Array<number | null>
  /** Estoque acumulado desmatado (km²), alinhado a meta.years */
  acum: Array<number | null>
  /** Percentual do território municipal desmatado (%), alinhado a meta.years */
  pct: Array<number | null>
}

export interface ProdesDataset {
  meta: {
    source: string
    years: number[]
    incrementYears: number[]
    municipiosCount: number
    note: string
  }
  annualTotals: Record<string, ProdesAnnualTotal>
  byMunicipio: Record<string, ProdesMunicipioSeries>
}

export interface ProdesScaleStop {
  color: string
  label: string
  /** Limite superior exclusivo (Infinity para a última classe) */
  max: number
}

export interface ProdesMetricConfig {
  id: ProdesMetric
  label: string
  shortLabel: string
  unit: string
  stops: ProdesScaleStop[]
}

/**
 * Paleta editorial sequencial (papel quente -> ocre -> terracota -> carmim profundo),
 * com alto contraste sobre o fundo #F7F8F6 e harmonia com o verde-esmeralda (#3AB4A0)
 * de interação e a linha amarela (#EAB308) da Amazônia Legal.
 */
const PALETTE = [
  "#F5F6F2", // sem incremento / mínimo
  "#F6E3C5", // classe 1
  "#EDB97A", // classe 2
  "#DF8049", // classe 3
  "#C24628", // classe 4
  "#7F1D1D", // classe 5 (crítico)
] as const

export const PRODES_METRICS: Record<ProdesMetric, ProdesMetricConfig> = {
  inc: {
    id: "inc",
    label: "Incremento anual",
    shortLabel: "Incremento",
    unit: "km²/ano",
    stops: [
      { color: PALETTE[0], label: "0 km²", max: 0.05 },
      { color: PALETTE[1], label: "0,1 – 5", max: 5 },
      { color: PALETTE[2], label: "5 – 20", max: 20 },
      { color: PALETTE[3], label: "20 – 50", max: 50 },
      { color: PALETTE[4], label: "50 – 150", max: 150 },
      { color: PALETTE[5], label: "> 150 km²", max: Infinity },
    ],
  },
  acum: {
    id: "acum",
    label: "Desmatamento acumulado",
    shortLabel: "Acumulado",
    unit: "km²",
    stops: [
      { color: PALETTE[0], label: "≤ 100", max: 100 },
      { color: PALETTE[1], label: "100 – 500", max: 500 },
      { color: PALETTE[2], label: "500 – 1.500", max: 1500 },
      { color: PALETTE[3], label: "1.500 – 3.500", max: 3500 },
      { color: PALETTE[4], label: "3.500 – 7.500", max: 7500 },
      { color: PALETTE[5], label: "> 7.500 km²", max: Infinity },
    ],
  },
  pct: {
    id: "pct",
    label: "% da área desmatada",
    shortLabel: "% Área",
    unit: "%",
    stops: [
      { color: PALETTE[0], label: "≤ 5%", max: 5 },
      { color: PALETTE[1], label: "5 – 20%", max: 20 },
      { color: PALETTE[2], label: "20 – 40%", max: 40 },
      { color: PALETTE[3], label: "40 – 60%", max: 60 },
      { color: PALETTE[4], label: "60 – 80%", max: 80 },
      { color: PALETTE[5], label: "> 80%", max: Infinity },
    ],
  },
}

export function getProdesColor(metric: ProdesMetric, value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "#EDF0EC"
  }
  const stops = PRODES_METRICS[metric].stops
  for (let i = 0; i < stops.length; i++) {
    if (value < stops[i].max) return stops[i].color
  }
  return stops[stops.length - 1].color
}

export function getProdesValue(
  dataset: ProdesDataset | null,
  munCode: string,
  metric: ProdesMetric,
  yearIdx: number
): number | null {
  if (!dataset || yearIdx < 0) return null
  const rec = dataset.byMunicipio[munCode]
  if (!rec) return null
  return rec[metric][yearIdx] ?? null
}

export function formatKm2(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} km²`
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`
}

const prodesCache: { promise?: Promise<ProdesDataset> } = {}

export function loadProdesAmazoniaData(): Promise<ProdesDataset> {
  if (!prodesCache.promise) {
    prodesCache.promise = fetch("/data/prodes_amazonia_legal.json")
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Falha ao carregar base PRODES (${res.status})`)
        }
        return res.json() as Promise<ProdesDataset>
      })
      .catch((err) => {
        prodesCache.promise = undefined
        throw err
      })
  }
  return prodesCache.promise
}
