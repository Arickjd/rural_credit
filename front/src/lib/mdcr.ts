export type MdcrMetric = "volume" | "exposicao" | "pecuaria"
export type MdcrSegmentFilter = "todos" | "custeio" | "investimento" | "agricola" | "pecuaria"
export type MdcrExposureThreshold = "gt0" | "ge10" | "ge50" | "pct025"

export interface MdcrAnnualSummary {
  totalMi: number
  custeioMi: number
  investMi: number
  agricolaMi: number
  pecuariaMi: number
  contratos: number
  munsAtivos: number
  expGt0Mi: number
  expGe10Mi: number
  expGe50Mi: number
  expPct025Mi: number
}

export interface MdcrMunicipioSeries {
  /** Fluxo total contratado (R$ milhões, ciclo PRODES) */
  t: number[]
  /** Custeio (R$ milhões) */
  c: number[]
  /** Investimento (R$ milhões) */
  i: number[]
  /** Atividade Agrícola (R$ milhões) */
  ag: number[]
  /** Atividade Pecuária (R$ milhões) */
  pc: number[]
  /** Número total de contratos */
  q: number[]
  /** Taxa relativa anual de desmatamento (% da área municipal/ano) */
  pctArea: Array<number | null>
}

export interface MdcrMunicipalDataset {
  meta: {
    source: string
    years: number[]
    totalMunicipiosAL: number
    activeMunicipiosMDCR: number
    unit: string
    note: string
  }
  annualSummary: Record<string, MdcrAnnualSummary>
  byMunicipio: Record<string, MdcrMunicipioSeries>
}

export interface MdcrScaleStop {
  color: string
  label: string
  max: number
}

export const MDCR_EXPOSURE_THRESHOLDS: Record<
  MdcrExposureThreshold,
  { id: MdcrExposureThreshold; label: string; short: string }
> = {
  gt0: { id: "gt0", label: "> 0 km²/ano", short: ">0 km²" },
  ge10: { id: "ge10", label: "≥ 10 km²/ano", short: "≥10 km²" },
  ge50: { id: "ge50", label: "≥ 50 km²/ano", short: "≥50 km²" },
  pct025: { id: "pct025", label: "≥ 0,25% área/ano", short: "≥0,25%" },
}

export const MDCR_METRICS: Record<MdcrMetric, { id: MdcrMetric; label: string; unit: string }> = {
  volume: { id: "volume", label: "Fluxo Contratado", unit: "R$" },
  exposicao: { id: "exposicao", label: "Exposição × PRODES", unit: "R$ exp." },
  pecuaria: { id: "pecuaria", label: "% Pecuária no Fluxo", unit: "%" },
}

export const MDCR_SEGMENT_FILTERS: Array<{ id: MdcrSegmentFilter; label: string }> = [
  { id: "todos", label: "Todos" },
  { id: "custeio", label: "Custeio" },
  { id: "investimento", label: "Invest." },
  { id: "agricola", label: "Agrícola" },
  { id: "pecuaria", label: "Pecuária" },
]

export const MDCR_VOLUME_STOPS: MdcrScaleStop[] = [
  { color: "#F5F6F2", label: "Sem fluxo", max: 0.01 },
  { color: "#D6EFE9", label: "≤ 10 mi", max: 10 },
  { color: "#96D7C8", label: "10 – 50 mi", max: 50 },
  { color: "#4AB5A0", label: "50 – 150 mi", max: 150 },
  { color: "#1E7868", label: "150 – 500 mi", max: 500 },
  { color: "#123D34", label: "> 500 mi", max: Infinity },
]

export const MDCR_PECUARIA_STOPS: MdcrScaleStop[] = [
  { color: "#F5F6F2", label: "0%", max: 0.1 },
  { color: "#DCF0E8", label: "0 – 20%", max: 20 },
  { color: "#B8DFD0", label: "20 – 40%", max: 40 },
  { color: "#E6C78A", label: "40 – 60%", max: 60 },
  { color: "#D18D47", label: "60 – 80%", max: 80 },
  { color: "#8C471E", label: "> 80%", max: Infinity },
]

export function getMdcrVolumeMi(
  dataset: MdcrMunicipalDataset | null,
  munCode: string,
  yearIdx: number,
  filter: MdcrSegmentFilter
): number {
  if (!dataset || yearIdx < 0) return 0
  const rec = dataset.byMunicipio[munCode]
  if (!rec) return 0
  if (filter === "custeio") return rec.c[yearIdx] ?? 0
  if (filter === "investimento") return rec.i[yearIdx] ?? 0
  if (filter === "agricola") return rec.ag[yearIdx] ?? 0
  if (filter === "pecuaria") return rec.pc[yearIdx] ?? 0
  return rec.t[yearIdx] ?? 0
}

export function getMdcrPctPecuaria(
  dataset: MdcrMunicipalDataset | null,
  munCode: string,
  yearIdx: number
): number | null {
  if (!dataset || yearIdx < 0) return null
  const rec = dataset.byMunicipio[munCode]
  if (!rec) return null
  const total = rec.t[yearIdx] ?? 0
  if (total <= 0.001) return null
  const pec = rec.pc[yearIdx] ?? 0
  return Math.max(0, Math.min(100, (100 * pec) / total))
}

export function getMdcrContratos(
  dataset: MdcrMunicipalDataset | null,
  munCode: string,
  yearIdx: number
): number {
  if (!dataset || yearIdx < 0) return 0
  return dataset.byMunicipio[munCode]?.q[yearIdx] ?? 0
}

export function getMdcrPctAreaDesm(
  dataset: MdcrMunicipalDataset | null,
  munCode: string,
  yearIdx: number
): number | null {
  if (!dataset || yearIdx < 0) return null
  return dataset.byMunicipio[munCode]?.pctArea[yearIdx] ?? null
}

export function isMdcrMunExposed(
  prodesIncKm2: number | null,
  pctAreaDesm: number | null,
  threshold: MdcrExposureThreshold
): boolean {
  if (threshold === "pct025") {
    return pctAreaDesm !== null && !Number.isNaN(pctAreaDesm) && pctAreaDesm >= 0.25
  }
  if (prodesIncKm2 === null || Number.isNaN(prodesIncKm2)) return false
  if (threshold === "gt0") return prodesIncKm2 > 0
  if (threshold === "ge50") return prodesIncKm2 >= 50
  return prodesIncKm2 >= 10
}

export function getMdcrColor(
  metric: MdcrMetric,
  volumeMi: number,
  pctPecuaria: number | null,
  prodesIncKm2: number | null,
  pctAreaDesm: number | null,
  threshold: MdcrExposureThreshold
): string {
  if (metric === "pecuaria") {
    if (pctPecuaria === null || pctPecuaria <= 0) return MDCR_PECUARIA_STOPS[0].color
    for (let i = 1; i < MDCR_PECUARIA_STOPS.length; i++) {
      if (pctPecuaria < MDCR_PECUARIA_STOPS[i].max) return MDCR_PECUARIA_STOPS[i].color
    }
    return MDCR_PECUARIA_STOPS[MDCR_PECUARIA_STOPS.length - 1].color
  }

  if (metric === "exposicao") {
    if (volumeMi <= 0.01) return "#F5F6F2"
    const exposed = isMdcrMunExposed(prodesIncKm2, pctAreaDesm, threshold)
    if (!exposed) {
      return volumeMi >= 100 ? "#5BB8A5" : "#CBECE4"
    }
    if (volumeMi < 25) return "#EDB57E"
    if (volumeMi < 150) return "#DF7C48"
    if (volumeMi < 450) return "#C24628"
    return "#7F1D1D"
  }

  if (volumeMi <= 0.01) return MDCR_VOLUME_STOPS[0].color
  for (let i = 1; i < MDCR_VOLUME_STOPS.length; i++) {
    if (volumeMi < MDCR_VOLUME_STOPS[i].max) return MDCR_VOLUME_STOPS[i].color
  }
  return MDCR_VOLUME_STOPS[MDCR_VOLUME_STOPS.length - 1].color
}

const mdcrCache: { promise?: Promise<MdcrMunicipalDataset> } = {}

export function loadMdcrMunicipalData(): Promise<MdcrMunicipalDataset> {
  if (!mdcrCache.promise) {
    mdcrCache.promise = fetch("/data/mdcr_municipal_amazonia_legal.json")
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Falha ao carregar base municipal MDCR (${res.status})`)
        }
        return res.json() as Promise<MdcrMunicipalDataset>
      })
      .catch((err) => {
        mdcrCache.promise = undefined
        throw err
      })
  }
  return mdcrCache.promise
}
