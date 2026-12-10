import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { geoGraticule, geoMercator, geoPath } from "d3-geo"
import {
  ArrowLeft,
  BarChart3,
  Layers,
  Loader2,
  LocateFixed,
  MessageSquare,
  Minus,
  PanelLeft,
  PanelRight,
  Plus,
  RotateCcw,
} from "lucide-react"

import { AnalyticsStudioModal } from "@/components/AnalyticsStudioModal"
import {
  EstbanInsightsPanel,
  type EstbanRightAnalytics,
} from "@/components/EstbanInsightsPanel"
import {
  MdcrInsightsPanel,
  type MdcrRightAnalytics,
} from "@/components/MdcrInsightsPanel"
import { GhostCursorOverlay, type GhostCursorState } from "@/components/GhostCursorOverlay"
import { MapAgentChat } from "@/components/MapAgentChat"
import { ProdesTimelineBar } from "@/components/ProdesTimelineBar"
import type { AnalyticsTabId } from "@/lib/mdcrAnalytics"
import {
  BRAZIL_STATES,
  BRAZIL_STATES_SORTED,
  STATE_BY_CODE,
  type BrazilStateMeta,
} from "@/data/brazilStates"
import {
  checkAgentBackendHealth,
  requestAgentPlan,
  type AgentBackendHealth,
  type AgentChatMessage,
  type AgentStep,
  type LiveReadout,
} from "@/lib/mapAgent"
import {
  ESTBAN_METRICS,
  ESTBAN_PCT_STOPS,
  ESTBAN_SALDO_STOPS,
  EXPOSURE_THRESHOLDS,
  formatBrlMi,
  getEstbanColor,
  getEstbanPctRural,
  getEstbanSaldoMi,
  isMunExposed,
  loadEstbanAmazoniaData,
  type EstbanBankFilter,
  type EstbanDataset,
  type EstbanMetric,
  type ExposureThreshold,
} from "@/lib/estban"
import {
  fetchStateMunicipalities,
  loadAmazoniaLegalBoundary,
  loadAmazoniaLegalMunicipalities,
  loadBrazilStates,
  loadMunicipalitiesLookup,
  type AmazoniaLegalBoundary,
  type IbgeFeature,
  type IbgeFeatureCollection,
  type MunicipalityLookup,
} from "@/lib/geo"
import {
  MDCR_EXPOSURE_THRESHOLDS,
  MDCR_METRICS,
  MDCR_PECUARIA_STOPS,
  MDCR_SEGMENT_FILTERS,
  MDCR_VOLUME_STOPS,
  getMdcrColor,
  getMdcrContratos,
  getMdcrPctAreaDesm,
  getMdcrPctPecuaria,
  getMdcrVolumeMi,
  isMdcrMunExposed,
  loadMdcrMunicipalData,
  type MdcrExposureThreshold,
  type MdcrMetric,
  type MdcrMunicipalDataset,
  type MdcrSegmentFilter,
} from "@/lib/mdcr"
import {
  PRODES_METRICS,
  formatKm2,
  formatPct,
  getProdesColor,
  getProdesValue,
  loadProdesAmazoniaData,
  type ProdesDataset,
  type ProdesMetric,
} from "@/lib/prodes"

const WORLD_W = 920
const WORLD_H = 720
const INSET_SIZE = 132
const ZOOM_DURATION_MS = 560

const AMAZONIA_LINE_COLOR = "#EAB308"

type BBox = [number, number, number, number] // [minX, minY, maxX, maxY]

interface CameraState {
  cx: number // centro do viewport em coordenadas do mundo
  cy: number
  k: number // escala (unidades do mundo -> CSS px)
  dim: number // 0 = Brasil completo | 1 = foco ampliado (demais estados apagados)
}

interface CompiledState {
  code: string
  meta?: BrazilStateMeta
  isAmazoniaState: boolean
  path2d: Path2D
  bbox: BBox
  centroid: [number, number]
}

interface CompiledMun {
  code: string
  name: string
  uf: string
  amazoniaLegal: boolean
  path2d: Path2D
  bbox: BBox
}

type HoverTarget =
  | { kind: "none" }
  | { kind: "state"; index: number }
  | { kind: "mun"; index: number }
  | { kind: "amz-mun"; index: number }

function sameHoverTarget(a: HoverTarget, b: HoverTarget): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === "none") return true
  return a.index === (b as { index: number }).index
}

/** Easing editorial suave e preciso (desaceleração limpa sem overshoot) */
function easeOutEditorial(t: number): number {
  return 1 - Math.pow(1 - t, 3.6)
}

/** Interpola duas cores hex (#RRGGBB) sem criar artefatos de transparência nas bordas */
function lerpHex(hexA: string, hexB: string, t: number): string {
  if (t <= 0.001) return hexA
  if (t >= 0.999) return hexB
  const a = parseInt(hexA.slice(1), 16)
  const b = parseInt(hexB.slice(1), 16)
  const ar = (a >> 16) & 255
  const ag = (a >> 8) & 255
  const ab = a & 255
  const br = (b >> 16) & 255
  const bg = (b >> 8) & 255
  const bb = b & 255
  const r = Math.round(ar + (br - ar) * t)
  const g = Math.round(ag + (bg - ag) * t)
  const bl = Math.round(ab + (bb - ab) * t)
  return `rgb(${r},${g},${bl})`
}

function drawStateLabelScreen(
  ctx: CanvasRenderingContext2D,
  item: CompiledState,
  cam: CameraState,
  viewW: number,
  viewH: number,
  mode: "normal" | "dimmed" | "hovered" | "neighbor-hovered"
) {
  if (!item.meta || Number.isNaN(item.centroid[0])) return
  const tx = viewW / 2 - cam.cx * cam.k
  const ty = viewH / 2 - cam.cy * cam.k

  const sx = item.centroid[0] * cam.k + tx
  const sy = item.centroid[1] * cam.k + ty

  if (sx < -60 || sx > viewW + 60 || sy < -40 || sy > viewH + 40) return

  // Callout só faz sentido na visão geral do Brasil (quando não está muito ampliado)
  const useCallout = Boolean(item.meta.callout) && cam.dim < 0.45
  const [dx, dy] = item.meta.labelOffset ?? [0, 0]
  const lx = useCallout ? sx + dx * cam.k : sx
  const ly = useCallout ? sy + dy * cam.k : sy

  if (useCallout) {
    const alpha = mode === "dimmed" ? 0.35 : 1
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(lx - 11, ly - 2)
    ctx.strokeStyle = mode === "hovered" ? "#122517" : "#8FA095"
    ctx.lineWidth = 0.75
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(sx, sy, 1.7, 0, Math.PI * 2)
    ctx.fillStyle = mode === "hovered" ? "#122517" : "#6D8074"
    ctx.fill()
    ctx.restore()
  }

  ctx.font = `${mode === "hovered" || mode === "neighbor-hovered" ? "700" : "600"} 10px "JetBrains Mono", monospace`
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"

  if (mode === "hovered") {
    ctx.fillStyle = useCallout ? "#122517" : "#FFFFFF"
  } else if (mode === "neighbor-hovered") {
    ctx.fillStyle = "#122517"
  } else if (mode === "dimmed") {
    const labelAlpha = 1 - cam.dim * 0.68
    ctx.fillStyle = `rgba(18, 37, 23, ${labelAlpha.toFixed(2)})`
  } else {
    ctx.fillStyle = "#122517"
  }

  ctx.fillText(item.meta.uf, lx, ly)
}

/** Mini-mapa de contexto do Brasil (27 polígonos estáticos) acoplado na barra lateral esquerda */
const BrazilInsetMap = memo(function BrazilInsetMap({
  items,
  selectedUfCode,
  highlightAmazonia,
  onSelectState,
  onResetAll,
}: {
  items: Array<{ code: string; d: string; isAmazoniaState: boolean }>
  selectedUfCode: string | null
  highlightAmazonia: boolean
  onSelectState: (code: string) => void
  onResetAll: () => void
}) {
  return (
    <div className="border-t border-rule bg-paper/50 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
          Contexto · BR
        </span>
        {(selectedUfCode || highlightAmazonia) && (
          <button
            type="button"
            onClick={onResetAll}
            className="font-mono text-[10px] text-emerald-deep transition-colors hover:text-forest"
          >
            Ver tudo
          </button>
        )}
      </div>
      <div className="flex justify-center">
        <svg
          width={INSET_SIZE}
          height={INSET_SIZE}
          viewBox={`0 0 ${INSET_SIZE} ${INSET_SIZE}`}
          className="select-none"
          role="img"
          aria-label="Miniatura do Brasil destacando a região em foco"
        >
          <g
            onClick={(e) => {
              const code = (e.target as Element).getAttribute("data-code")
              if (code) onSelectState(code)
            }}
          >
            {items.map((st) => {
              const isCurrent = selectedUfCode
                ? st.code === selectedUfCode
                : highlightAmazonia && st.isAmazoniaState
              return (
                <path
                  key={`inset-${st.code}`}
                  data-code={st.code}
                  d={st.d}
                  fill={
                    selectedUfCode && st.code === selectedUfCode
                      ? "#3AB4A0"
                      : isCurrent
                        ? "#FFFFFF"
                        : "#EDF1EE"
                  }
                  stroke={
                    selectedUfCode && st.code === selectedUfCode
                      ? "#122517"
                      : isCurrent
                        ? "#EAB308"
                        : "#C4CEC7"
                  }
                  strokeWidth={isCurrent ? "0.85" : "0.45"}
                  className="cursor-pointer hover:fill-[#9EDBD0]"
                />
              )
            })}
          </g>
        </svg>
      </div>
    </div>
  )
})

export function BrazilInteractiveMap() {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const hoverStatusRef = useRef<HTMLSpanElement | null>(null)

  const viewSizeRef = useRef<{ width: number; height: number }>({ width: 920, height: 720 })
  const cameraRef = useRef<CameraState>({ cx: WORLD_W / 2, cy: WORLD_H / 2, k: 1, dim: 0 })
  const cameraInitializedRef = useRef(false)
  const zoomRafRef = useRef<number | null>(null)

  const hoverTargetRef = useRef<HoverTarget>({ kind: "none" })
  const pinnedMunIdxRef = useRef<number>(-1)
  const pointerRafRef = useRef<number | null>(null)
  const panRafRef = useRef<number | null>(null)
  const pendingPointerRef = useRef<{ clientX: number; clientY: number } | null>(null)

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const dragRef = useRef<{
    active: boolean
    moved: boolean
    startX: number
    startY: number
    startCx: number
    startCy: number
  } | null>(null)
  const pinchRef = useRef<{
    dist: number
    midX: number
    midY: number
    worldMidX: number
    worldMidY: number
    startK: number
  } | null>(null)
  const suppressNextClickRef = useRef(false)

  // Cache de Path2D compilados dos municípios por UF (troca instantânea entre estados já visitados)
  const compiledMunCacheRef = useRef<Map<string, CompiledMun[]>>(new Map())

  // Contexto 2D isolado em escala 1:1 (independente de DPR) para hit-testing exato em coordenadas do mundo
  const hitCtxRef = useRef<CanvasRenderingContext2D | null>(null)
  if (!hitCtxRef.current && typeof document !== "undefined") {
    hitCtxRef.current = document.createElement("canvas").getContext("2d")
  }

  const [statesGeo, setStatesGeo] = useState<IbgeFeatureCollection | null>(null)
  const [amazoniaGeo, setAmazoniaGeo] = useState<AmazoniaLegalBoundary | null>(null)
  const [munLookup, setMunLookup] = useState<MunicipalityLookup>({})
  const [initialError, setInitialError] = useState<string | null>(null)

  const [selectedUfCode, setSelectedUfCode] = useState<string | null>(null)
  const [activeMunState, setActiveMunState] = useState<{
    ufCode: string
    items: CompiledMun[]
  } | null>(null)
  const [loadingMun, setLoadingMun] = useState(false)
  const [munError, setMunError] = useState<string | null>(null)

  // Começa marcado por padrão, enquadrando os 9 estados da Amazônia Legal com o limite municipal amarelo
  const [highlightAmazonia, setHighlightAmazonia] = useState(true)
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true)
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)
  const [rightTab, setRightTab] = useState<"analytics" | "agent">("analytics")
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [analyticsTab, setAnalyticsTab] = useState<AnalyticsTabId>("pareto")
  const analyticsOpenRef = useRef(false)
  analyticsOpenRef.current = analyticsOpen

  // Atalho discreto Shift+A para abrir/fechar o Estúdio Analítico (Pareto & MDCR) sob demanda na demo
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return
      if (e.shiftKey && e.key.toLowerCase() === "a") {
        e.preventDefault()
        setAnalyticsOpen((v) => !v)
      }
    }
    window.addEventListener("keydown", onShortcut)
    return () => window.removeEventListener("keydown", onShortcut)
  }, [])

  // Estado do Agente IA + Ghost Cursor
  const [agentMessages, setAgentMessages] = useState<AgentChatMessage[]>([])
  const [agentRunning, setAgentRunning] = useState(false)
  const [animatedCursor, setAnimatedCursor] = useState(true)
  const [backendHealth, setBackendHealth] = useState<AgentBackendHealth>({
    reachable: false,
    aiConfigured: false,
    model: "motor-local",
    providerHost: "local",
  })
  const [ghostCursor, setGhostCursor] = useState<GhostCursorState>({
    visible: false,
    x: 0,
    y: 0,
    label: "",
    clicking: false,
  })
  const agentRunIdRef = useRef(0)
  const agentSessionIdRef = useRef(
    `ses_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
  )
  const animatedCursorRef = useRef(animatedCursor)
  animatedCursorRef.current = animatedCursor

  // Camadas temáticas exclusivas da Amazônia Legal (PRODES, ESTBAN ou MDCR)
  const [activeLayer, setActiveLayer] = useState<"none" | "prodes" | "estban" | "mdcr">("none")
  const prodesEnabled = activeLayer === "prodes"
  const estbanEnabled = activeLayer === "estban"
  const mdcrEnabled = activeLayer === "mdcr"

  const [prodesMetric, setProdesMetric] = useState<ProdesMetric>("inc")
  const [estbanMetric, setEstbanMetric] = useState<EstbanMetric>("saldo")
  const [estbanBankFilter, setEstbanBankFilter] = useState<EstbanBankFilter>("todos")
  const [exposureThreshold, setExposureThreshold] = useState<ExposureThreshold>("ge10")

  const [mdcrMetric, setMdcrMetric] = useState<MdcrMetric>("volume")
  const [mdcrFilter, setMdcrFilter] = useState<MdcrSegmentFilter>("todos")
  const [mdcrThreshold, setMdcrThreshold] = useState<MdcrExposureThreshold>("ge10")

  const [prodesYear, setProdesYear] = useState<number>(2023)
  const [isPlaying, setIsPlaying] = useState(false)
  const [playSpeed, setPlaySpeed] = useState<1 | 2>(1)

  const [prodesData, setProdesData] = useState<ProdesDataset | null>(null)
  const [estbanData, setEstbanData] = useState<EstbanDataset | null>(null)
  const [mdcrData, setMdcrData] = useState<MdcrMunicipalDataset | null>(null)
  const [amzMunGeo, setAmzMunGeo] = useState<IbgeFeatureCollection | null>(null)
  const [loadingLayer, setLoadingLayer] = useState(false)
  const [layerError, setLayerError] = useState<string | null>(null)

  // Verifica se o micro-backend IA (OpenCode / DeepSeek) está ativo em /api/health
  useEffect(() => {
    let active = true
    checkAgentBackendHealth().then((health) => {
      if (active) setBackendHealth(health)
    })
    return () => {
      active = false
    }
  }, [])

  // Carrega malha dos 27 estados + limite municipal da Amazônia Legal + catálogo de 5.571 municípios
  useEffect(() => {
    let active = true
    Promise.all([loadBrazilStates(), loadAmazoniaLegalBoundary(), loadMunicipalitiesLookup()])
      .then(([states, amzBoundary, lookup]) => {
        if (!active) return
        setStatesGeo(states)
        setAmazoniaGeo(amzBoundary)
        setMunLookup(lookup)
      })
      .catch((err: unknown) => {
        if (!active) return
        setInitialError(err instanceof Error ? err.message : "Erro ao carregar base cartográfica.")
      })
    return () => {
      active = false
    }
  }, [])

  // Projeção unificada do Brasil em espaço de mundo (920×720) — estados, municípios e linha da Amazônia Legal
  const worldData = useMemo(() => {
    if (!statesGeo) return null
    const projection = geoMercator().fitExtent(
      [
        [44, 28],
        [WORLD_W - 44, WORLD_H - 28],
      ],
      statesGeo
    )
    const pathGen = geoPath(projection).digits(2)
    const graticule = new Path2D(pathGen(geoGraticule().step([5, 5])()) ?? "")

    let amzMinX = Infinity
    let amzMinY = Infinity
    let amzMaxX = -Infinity
    let amzMaxY = -Infinity

    const states: CompiledState[] = statesGeo.features.map((feature) => {
      const code = feature.properties.codarea
      const meta = STATE_BY_CODE[code]
      const isAmazoniaState = Boolean(meta && meta.amazoniaLegal !== "fora")
      const d = pathGen(feature) ?? ""
      const [[x0, y0], [x1, y1]] = pathGen.bounds(feature)

      if (isAmazoniaState) {
        if (x0 < amzMinX) amzMinX = x0
        if (y0 < amzMinY) amzMinY = y0
        if (x1 > amzMaxX) amzMaxX = x1
        if (y1 > amzMaxY) amzMaxY = y1
      }

      return {
        code,
        meta,
        isAmazoniaState,
        path2d: new Path2D(d),
        bbox: [x0, y0, x1, y1],
        centroid: pathGen.centroid(feature),
      }
    })

    const stateIndexByCode = new Map<string, number>()
    states.forEach((st, idx) => stateIndexByCode.set(st.code, idx))

    const amazoniaBoundaryPath2d = amazoniaGeo
      ? new Path2D(pathGen(amazoniaGeo) ?? "")
      : null

    const amazoniaStatesBbox: BBox =
      amzMinX < amzMaxX ? [amzMinX, amzMinY, amzMaxX, amzMaxY] : [0, 0, WORLD_W, WORLD_H]

    return {
      projection,
      pathGen,
      graticule,
      states,
      stateIndexByCode,
      amazoniaBoundaryPath2d,
      amazoniaStatesBbox,
    }
  }, [statesGeo, amazoniaGeo])

  // Carrega dados temáticos (PRODES / ESTBAN / MDCR) + malha dos 772 municípios da AL sob demanda
  useEffect(() => {
    if (activeLayer === "none") return
    const needProdes = !prodesData
    const needMuns = !amzMunGeo
    const needEstban = activeLayer === "estban" && !estbanData
    const needMdcr = activeLayer === "mdcr" && !mdcrData
    if (!needProdes && !needMuns && !needEstban && !needMdcr) return

    let active = true
    setLoadingLayer(true)
    setLayerError(null)

    Promise.all([
      needProdes ? loadProdesAmazoniaData() : Promise.resolve(prodesData),
      needMuns ? loadAmazoniaLegalMunicipalities() : Promise.resolve(amzMunGeo),
      needEstban ? loadEstbanAmazoniaData() : Promise.resolve(estbanData),
      needMdcr ? loadMdcrMunicipalData() : Promise.resolve(mdcrData),
    ])
      .then(([pDataset, munsFc, eDataset, mDataset]) => {
        if (!active) return
        if (pDataset) setProdesData(pDataset)
        if (munsFc) setAmzMunGeo(munsFc)
        if (eDataset) setEstbanData(eDataset)
        if (mDataset) setMdcrData(mDataset)
        setLoadingLayer(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        setLayerError(err instanceof Error ? err.message : "Erro ao carregar camada de dados.")
        setLoadingLayer(false)
      })

    return () => {
      active = false
    }
  }, [activeLayer, prodesData, amzMunGeo, estbanData, mdcrData])

  // Compila os 772 municípios da Amazônia Legal uma única vez na projeção unificada do Brasil
  const amzMunicipalities = useMemo(() => {
    if (!worldData || !amzMunGeo) return null
    const pathGen = worldData.pathGen
    return amzMunGeo.features.map((feature: IbgeFeature): CompiledMun => {
      const code = feature.properties.codarea.padStart(7, "0")
      const rec = munLookup[code]
      const d = pathGen(feature) ?? ""
      const [[x0, y0], [x1, y1]] = pathGen.bounds(feature)
      return {
        code,
        name: rec?.[0] ?? `Município ${code}`,
        uf: rec?.[1] ?? STATE_BY_CODE[code.slice(0, 2)]?.uf ?? "",
        amazoniaLegal: true,
        path2d: new Path2D(d),
        bbox: [x0, y0, x1, y1],
      }
    })
  }, [worldData, amzMunGeo, munLookup])

  const prodesYears = useMemo(() => {
    if (mdcrEnabled) {
      return mdcrData?.meta.years ?? [2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023]
    }
    if (estbanEnabled) {
      const yearsAll = estbanData?.meta.years ?? [2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023]
      const yearsExp = estbanData?.meta.exposureYears ?? [2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023]
      return estbanMetric === "exposicao" ? yearsExp : yearsAll
    }
    if (!prodesData) return [2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023]
    return prodesMetric === "inc" ? prodesData.meta.incrementYears : prodesData.meta.years
  }, [mdcrEnabled, mdcrData, estbanEnabled, estbanData, estbanMetric, prodesData, prodesMetric])

  // Garante que o ano selecionado seja válido ao alternar entre métricas (2013 vs 2014)
  useEffect(() => {
    if (!prodesYears.includes(prodesYear)) {
      setProdesYear(prodesYears[0] ?? 2014)
    }
  }, [prodesYears, prodesYear])

  const prodesYearIdx = useMemo(() => {
    const yearsRef = prodesData?.meta.years ?? estbanData?.meta.years
    if (!yearsRef) return -1
    return yearsRef.indexOf(prodesYear)
  }, [prodesData, estbanData, prodesYear])

  const mdcrYearIdx = useMemo(() => {
    if (!mdcrData) return -1
    return mdcrData.meta.years.indexOf(prodesYear)
  }, [mdcrData, prodesYear])

  // Evolução temporal (Play / Pause) compartilhada entre PRODES e ESTBAN
  useEffect(() => {
    if (!isPlaying || activeLayer === "none" || prodesYears.length === 0) return
    const delayMs = playSpeed === 2 ? 420 : 850
    const id = window.setInterval(() => {
      setProdesYear((prev) => {
        const idx = prodesYears.indexOf(prev)
        if (idx < 0 || idx >= prodesYears.length - 1) return prodesYears[0]
        return prodesYears[idx + 1]
      })
    }, delayMs)
    return () => window.clearInterval(id)
  }, [isPlaying, activeLayer, playSpeed, prodesYears])

  // Limpa cache municipal se projeção ou lookup mudarem
  useEffect(() => {
    compiledMunCacheRef.current.clear()
  }, [worldData, munLookup])

  // Carrega (ou lê do cache) os municípios do estado selecionado na MESMA projeção do Brasil
  useEffect(() => {
    hoverTargetRef.current = { kind: "none" }
    pinnedMunIdxRef.current = -1
    if (hoverStatusRef.current) hoverStatusRef.current.textContent = ""

    if (!selectedUfCode || !worldData) {
      setActiveMunState(null)
      setLoadingMun(false)
      setMunError(null)
      return
    }

    const cached = compiledMunCacheRef.current.get(selectedUfCode)
    if (cached) {
      setActiveMunState({ ufCode: selectedUfCode, items: cached })
      setLoadingMun(false)
      setMunError(null)
      return
    }

    let active = true
    setActiveMunState(null)
    setLoadingMun(true)
    setMunError(null)

    const fallbackUf = STATE_BY_CODE[selectedUfCode]?.uf ?? ""

    fetchStateMunicipalities(selectedUfCode)
      .then((fc) => {
        if (!active) return
        const pathGen = worldData.pathGen
        const compiled: CompiledMun[] = fc.features.map((feature: IbgeFeature) => {
          const code = feature.properties.codarea.padStart(7, "0")
          const rec = munLookup[code]
          const d = pathGen(feature) ?? ""
          const [[x0, y0], [x1, y1]] = pathGen.bounds(feature)
          return {
            code,
            name: rec?.[0] ?? `Município ${code}`,
            uf: rec?.[1] ?? fallbackUf,
            amazoniaLegal: rec?.[2] === 1,
            path2d: new Path2D(d),
            bbox: [x0, y0, x1, y1],
          }
        })
        compiledMunCacheRef.current.set(selectedUfCode, compiled)
        setActiveMunState({ ufCode: selectedUfCode, items: compiled })
        setLoadingMun(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        setActiveMunState(null)
        setMunError(err instanceof Error ? err.message : "Não foi possível carregar os municípios.")
        setLoadingMun(false)
      })

    return () => {
      active = false
    }
  }, [selectedUfCode, worldData, munLookup])

  const stateCounts = useMemo(() => {
    const counts: Record<string, { total: number; amz: number }> = {}
    for (const [code, [, , amz]] of Object.entries(munLookup)) {
      const ufCode = code.slice(0, 2)
      if (!counts[ufCode]) counts[ufCode] = { total: 0, amz: 0 }
      counts[ufCode].total += 1
      if (amz === 1) counts[ufCode].amz += 1
    }
    return counts
  }, [munLookup])

  const selectedStateMeta: BrazilStateMeta | null = selectedUfCode
    ? STATE_BY_CODE[selectedUfCode] ?? null
    : null

  // Mini-mapa inset
  const insetRender = useMemo(() => {
    if (!statesGeo) return null
    const projection = geoMercator().fitExtent(
      [
        [10, 10],
        [INSET_SIZE - 10, INSET_SIZE - 10],
      ],
      statesGeo
    )
    const pathGen = geoPath(projection).digits(0)
    return statesGeo.features.map((feature) => {
      const code = feature.properties.codarea
      const meta = STATE_BY_CODE[code]
      return {
        code,
        d: pathGen(feature) ?? "",
        isAmazoniaState: Boolean(meta && meta.amazoniaLegal !== "fora"),
      }
    })
  }, [statesGeo])

  // Calcula câmera alvo: (1) estado específico, (2) 9 estados da Amazônia Legal, ou (3) Brasil 27 UFs
  const computeTargetCamera = useCallback(
    (ufCode: string | null, focusAmazonia: boolean, viewW: number, viewH: number): CameraState => {
      const safeW = Math.max(viewW, 200)
      const safeH = Math.max(viewH, 200)
      const baseK = Math.min((safeW - 44) / WORLD_W, (safeH - 36) / WORLD_H)

      if (!worldData) {
        return { cx: WORLD_W / 2, cy: WORLD_H / 2, k: baseK, dim: 0 }
      }

      // 1) Zoom em um estado específico
      if (ufCode) {
        const idx = worldData.stateIndexByCode.get(ufCode)
        const st = idx !== undefined ? worldData.states[idx] : undefined
        if (st) {
          const [x0, y0, x1, y1] = st.bbox
          const bw = Math.max(x1 - x0, 1)
          const bh = Math.max(y1 - y0, 1)
          const padX = Math.max(72, safeW * 0.15)
          const padY = Math.max(52, safeH * 0.14)
          const fitK = Math.min((safeW - padX * 2) / bw, (safeH - padY * 2) / bh)
          const clampedK = Math.max(baseK * 1.4, Math.min(fitK, baseK * 22))
          return {
            cx: (x0 + x1) / 2,
            cy: (y0 + y1) / 2,
            k: clampedK,
            dim: 1,
          }
        }
      }

      // 2) Zoom nos 9 estados que fazem parte da Amazônia Legal
      if (focusAmazonia) {
        const [x0, y0, x1, y1] = worldData.amazoniaStatesBbox
        const bw = Math.max(x1 - x0, 1)
        const bh = Math.max(y1 - y0, 1)
        const padX = Math.max(64, safeW * 0.1)
        const padY = Math.max(44, safeH * 0.09)
        const fitK = Math.min((safeW - padX * 2) / bw, (safeH - padY * 2) / bh)
        return {
          cx: (x0 + x1) / 2,
          cy: (y0 + y1) / 2,
          k: Math.max(baseK * 1.15, fitK),
          dim: 1,
        }
      }

      // 3) Visão completa do Brasil (27 UFs)
      return {
        cx: WORLD_W / 2,
        cy: WORLD_H / 2,
        k: baseK,
        dim: 0,
      }
    },
    [worldData]
  )

  // Garante que nunca se renderizem municípios de um estado anterior durante troca rápida de UF
  const activeMunicipalities =
    selectedUfCode && activeMunState?.ufCode === selectedUfCode ? activeMunState.items : null

  const selectedStateIsAmazonia = Boolean(
    selectedStateMeta && selectedStateMeta.amazoniaLegal !== "fora"
  )

  // Série temporal por ano e resumo analítico da Barra Direita (escopo: Amazônia Legal ou UF da AL selecionada)
  const prodesAnalytics = useMemo(() => {
    if (!prodesEnabled || !prodesData || prodesYearIdx < 0) return null

    const filterUfCode = selectedUfCode && selectedStateIsAmazonia ? selectedUfCode : null
    const scopeLabel = filterUfCode && selectedStateMeta ? selectedStateMeta.uf : "Amazônia Legal"
    const scopeTitle =
      filterUfCode && selectedStateMeta ? selectedStateMeta.name : "Amazônia Legal"

    const seriesByYear: Record<number, number | null> = {}
    const allYears = prodesData.meta.years

    if (!filterUfCode) {
      for (const y of prodesYears) {
        const tot = prodesData.annualTotals[String(y)]
        seriesByYear[y] = tot ? tot[prodesMetric] : null
      }
    } else {
      for (const y of prodesYears) {
        const yIdx = allYears.indexOf(y)
        let sum = 0
        let areaSum = 0
        let hasAny = false
        for (const [code, rec] of Object.entries(prodesData.byMunicipio)) {
          if (!code.startsWith(filterUfCode)) continue
          if (prodesMetric === "pct") {
            const acum = rec.acum[yIdx]
            if (acum !== null && acum !== undefined) {
              sum += acum
              areaSum += rec.a
              hasAny = true
            }
          } else {
            const v = rec[prodesMetric][yIdx]
            if (v !== null && v !== undefined) {
              sum += v
              hasAny = true
            }
          }
        }
        seriesByYear[y] = !hasAny
          ? null
          : prodesMetric === "pct"
            ? areaSum > 0
              ? (100 * sum) / areaSum
              : 0
            : sum
      }
    }

    const currentVal = seriesByYear[prodesYear] ?? null
    const prevYear = prodesYears[prodesYears.indexOf(prodesYear) - 1]
    const prevVal = prevYear !== undefined ? (seriesByYear[prevYear] ?? null) : null
    const deltaPct =
      currentVal !== null && prevVal !== null && prevVal > 0
        ? ((currentVal - prevVal) / prevVal) * 100
        : null

    // Top 5 municípios no escopo e ano selecionados
    const ranked: Array<{ code: string; name: string; uf: string; value: number }> = []
    let munsCount = 0
    for (const [code, rec] of Object.entries(prodesData.byMunicipio)) {
      if (filterUfCode && !code.startsWith(filterUfCode)) continue
      munsCount += 1
      const v = rec[prodesMetric][prodesYearIdx]
      if (v !== null && v !== undefined && v > 0) {
        const info = munLookup[code]
        ranked.push({
          code,
          name: info?.[0] ?? code,
          uf: info?.[1] ?? STATE_BY_CODE[code.slice(0, 2)]?.uf ?? "",
          value: v,
        })
      }
    }
    ranked.sort((a, b) => b.value - a.value)

    const amzTotalCurrent = prodesData.annualTotals[String(prodesYear)]?.[prodesMetric] ?? null
    const shareOfAmzPct =
      filterUfCode &&
      prodesMetric !== "pct" &&
      currentVal !== null &&
      amzTotalCurrent !== null &&
      amzTotalCurrent > 0
        ? (100 * currentVal) / amzTotalCurrent
        : null

    return {
      scopeLabel,
      scopeTitle,
      munsCount,
      seriesByYear,
      currentVal,
      deltaPct,
      shareOfAmzPct,
      top5: ranked.slice(0, 5),
    }
  }, [
    prodesEnabled,
    prodesData,
    prodesYearIdx,
    prodesYears,
    prodesYear,
    prodesMetric,
    selectedUfCode,
    selectedStateIsAmazonia,
    selectedStateMeta,
    munLookup,
  ])

  // Resumo analítico e série temporal da camada ESTBAN (crédito rural × exposição PRODES)
  const estbanAnalytics = useMemo(() => {
    if (!estbanEnabled || !estbanData || prodesYearIdx < 0) return null

    const filterUfCode = selectedUfCode && selectedStateIsAmazonia ? selectedUfCode : null
    const scopeLabel = filterUfCode && selectedStateMeta ? selectedStateMeta.uf : "Amazônia Legal"
    const scopeTitle =
      filterUfCode && selectedStateMeta ? selectedStateMeta.name : "Amazônia Legal"
    const allYears = estbanData.meta.years
    const allAmzCodes = prodesData
      ? Object.keys(prodesData.byMunicipio)
      : Object.keys(estbanData.byMunicipio)
    const scopeCodes = filterUfCode
      ? allAmzCodes.filter((c) => c.startsWith(filterUfCode))
      : allAmzCodes

    // Série anual para o eixo temporal
    const seriesByYear: Record<number, number | null> = {}
    for (const y of prodesYears) {
      const yIdx = allYears.indexOf(y)
      if (!filterUfCode && estbanBankFilter === "todos") {
        const s = estbanData.annualSummary[String(y)]
        if (!s) {
          seriesByYear[y] = null
        } else if (estbanMetric === "pctRural") {
          seriesByYear[y] = s.pctRural
        } else if (estbanMetric === "exposicao") {
          seriesByYear[y] =
            exposureThreshold === "gt0"
              ? s.expGt0Mi
              : exposureThreshold === "ge50"
                ? s.expGe50Mi
                : s.expGe10Mi
        } else {
          seriesByYear[y] = s.ruralMi
        }
        continue
      }

      let sumVal = 0
      let sumPctWeighted = 0
      let countPct = 0
      for (const code of scopeCodes) {
        const saldo = getEstbanSaldoMi(estbanData, code, yIdx, estbanBankFilter)
        if (estbanMetric === "exposicao") {
          const incKm2 = getProdesValue(prodesData, code, "inc", yIdx)
          if (saldo > 0 && isMunExposed(incKm2, exposureThreshold)) sumVal += saldo
        } else if (estbanMetric === "pctRural") {
          const pct = getEstbanPctRural(estbanData, code, yIdx)
          if (pct !== null && saldo > 0) {
            sumPctWeighted += pct
            countPct += 1
          }
        } else {
          sumVal += saldo
        }
      }
      seriesByYear[y] =
        estbanMetric === "pctRural" ? (countPct > 0 ? sumPctWeighted / countPct : 0) : sumVal
    }

    // Métricas detalhadas para o ano selecionado
    let ruralMi = 0
    let pubMi = 0
    let privMi = 0
    let munsWithRural = 0
    let agencias = 0
    let gt0Mi = 0
    let ge10Mi = 0
    let ge50Mi = 0
    const rankedMuns: EstbanRightAnalytics["top5Muns"] = []

    const hasProdesFlow = prodesYear >= 2014 && Boolean(prodesData)

    for (const code of scopeCodes) {
      const rec = estbanData.byMunicipio[code]
      if (!rec) continue
      const ag = rec.ag[prodesYearIdx] ?? 0
      agencias += ag
      const pub = rec.pub[prodesYearIdx] ?? 0
      const priv = rec.priv[prodesYearIdx] ?? 0
      pubMi += pub
      privMi += priv

      const saldo =
        estbanBankFilter === "publico"
          ? pub
          : estbanBankFilter === "privado"
            ? priv
            : (rec.r[prodesYearIdx] ?? 0)

      if (saldo > 0) {
        ruralMi += saldo
        munsWithRural += 1
        const incKm2 = getProdesValue(prodesData, code, "inc", prodesYearIdx)
        if (hasProdesFlow && incKm2 !== null) {
          if (incKm2 > 0) gt0Mi += saldo
          if (incKm2 >= 10) ge10Mi += saldo
          if (incKm2 >= 50) ge50Mi += saldo
        }
        const info = munLookup[code]
        rankedMuns.push({
          code,
          name: info?.[0] ?? code,
          uf: info?.[1] ?? STATE_BY_CODE[code.slice(0, 2)]?.uf ?? "",
          saldoMi: saldo,
          exposed: hasProdesFlow && isMunExposed(incKm2, exposureThreshold),
        })
      }
    }

    rankedMuns.sort((a, b) => b.saldoMi - a.saldoMi)

    // Variação a/a do saldo rural no escopo
    const prevYear = allYears[prodesYearIdx - 1]
    let prevRuralMi: number | null = null
    if (prevYear !== undefined) {
      let sPrev = 0
      for (const code of scopeCodes) {
        sPrev += getEstbanSaldoMi(estbanData, code, prodesYearIdx - 1, estbanBankFilter)
      }
      prevRuralMi = sPrev > 0 ? sPrev : null
    }
    const deltaPct =
      prevRuralMi !== null && prevRuralMi > 0 ? ((ruralMi - prevRuralMi) / prevRuralMi) * 100 : null

    const ann = estbanData.annualSummary[String(prodesYear)]
    const pctRuralCarteira =
      !filterUfCode && estbanBankFilter === "todos" && ann ? ann.pctRural : null

    const rawBanks = estbanData.banksByYear[String(prodesYear)] ?? []
    const banks =
      estbanBankFilter === "todos"
        ? rawBanks
        : rawBanks.filter((b) => b.tipo === estbanBankFilter)

    const denom = ruralMi > 0 ? ruralMi : 1

    const panel: EstbanRightAnalytics = {
      scopeTitle,
      scopeIsState: Boolean(filterUfCode),
      year: prodesYear,
      ruralMi,
      deltaPct,
      pctRuralCarteira,
      munsWithRural,
      totalMunsScope: scopeCodes.length,
      agencias,
      pubMi,
      privMi,
      exposure: {
        hasProdesFlow,
        gt0Mi,
        ge10Mi,
        ge50Mi,
        gt0Pct: hasProdesFlow && ruralMi > 0 ? (100 * gt0Mi) / denom : 0,
        ge10Pct: hasProdesFlow && ruralMi > 0 ? (100 * ge10Mi) / denom : 0,
        ge50Pct: hasProdesFlow && ruralMi > 0 ? (100 * ge50Mi) / denom : 0,
      },
      banks,
      top5Muns: rankedMuns.slice(0, 5),
    }

    return { scopeLabel, seriesByYear, panel }
  }, [
    estbanEnabled,
    estbanData,
    prodesData,
    prodesYearIdx,
    prodesYears,
    prodesYear,
    estbanMetric,
    estbanBankFilter,
    exposureThreshold,
    selectedUfCode,
    selectedStateIsAmazonia,
    selectedStateMeta,
    munLookup,
  ])

  // Resumo analítico e série temporal da 3ª camada: MDCR (fluxo no município do empreendimento)
  const mdcrAnalytics = useMemo(() => {
    if (!mdcrEnabled || !mdcrData || mdcrYearIdx < 0) return null

    const filterUfCode = selectedUfCode && selectedStateIsAmazonia ? selectedUfCode : null
    const scopeLabel = filterUfCode && selectedStateMeta ? selectedStateMeta.uf : "Amazônia Legal"
    const scopeTitle =
      filterUfCode && selectedStateMeta ? selectedStateMeta.name : "Amazônia Legal"
    const mdcrYears = mdcrData.meta.years
    const prodesAllYears = prodesData?.meta.years ?? []
    const allAmzCodes = Object.keys(mdcrData.byMunicipio)
    const scopeCodes = filterUfCode
      ? allAmzCodes.filter((c) => c.startsWith(filterUfCode))
      : allAmzCodes

    // Série anual para o eixo temporal
    const seriesByYear: Record<number, number | null> = {}
    for (const y of prodesYears) {
      const mIdx = mdcrYears.indexOf(y)
      if (mIdx < 0) {
        seriesByYear[y] = null
        continue
      }
      if (!filterUfCode && mdcrFilter === "todos") {
        const s = mdcrData.annualSummary[String(y)]
        if (!s) {
          seriesByYear[y] = null
        } else if (mdcrMetric === "pecuaria") {
          const tot = s.agricolaMi + s.pecuariaMi
          seriesByYear[y] = tot > 0 ? (100 * s.pecuariaMi) / tot : 0
        } else if (mdcrMetric === "exposicao") {
          seriesByYear[y] =
            mdcrThreshold === "gt0"
              ? s.expGt0Mi
              : mdcrThreshold === "ge50"
                ? s.expGe50Mi
                : mdcrThreshold === "pct025"
                  ? s.expPct025Mi
                  : s.expGe10Mi
        } else {
          seriesByYear[y] = s.totalMi
        }
        continue
      }

      const pIdx = prodesAllYears.indexOf(y)
      let sumVal = 0
      let sumPec = 0
      let sumTot = 0
      for (const code of scopeCodes) {
        const vol = getMdcrVolumeMi(mdcrData, code, mIdx, mdcrFilter)
        if (mdcrMetric === "pecuaria") {
          const rec = mdcrData.byMunicipio[code]
          if (rec) {
            sumTot += rec.t[mIdx] ?? 0
            sumPec += rec.pc[mIdx] ?? 0
          }
        } else if (mdcrMetric === "exposicao") {
          const incKm2 = pIdx >= 0 ? getProdesValue(prodesData, code, "inc", pIdx) : null
          const pctArea = getMdcrPctAreaDesm(mdcrData, code, mIdx)
          if (vol > 0 && isMdcrMunExposed(incKm2, pctArea, mdcrThreshold)) sumVal += vol
        } else {
          sumVal += vol
        }
      }
      seriesByYear[y] =
        mdcrMetric === "pecuaria" ? (sumTot > 0 ? (100 * sumPec) / sumTot : 0) : sumVal
    }

    // Métricas detalhadas no ano selecionado
    let volumeMi = 0
    let custeioMi = 0
    let investMi = 0
    let agricolaMi = 0
    let pecuariaMi = 0
    let contratos = 0
    let munsAtivos = 0
    let gt0Mi = 0
    let ge10Mi = 0
    let ge50Mi = 0
    let pct025Mi = 0
    const rankedMuns: MdcrRightAnalytics["top5Muns"] = []

    for (const code of scopeCodes) {
      const rec = mdcrData.byMunicipio[code]
      if (!rec) continue
      custeioMi += rec.c[mdcrYearIdx] ?? 0
      investMi += rec.i[mdcrYearIdx] ?? 0
      agricolaMi += rec.ag[mdcrYearIdx] ?? 0
      pecuariaMi += rec.pc[mdcrYearIdx] ?? 0
      contratos += rec.q[mdcrYearIdx] ?? 0

      const vol = getMdcrVolumeMi(mdcrData, code, mdcrYearIdx, mdcrFilter)
      if (vol > 0) {
        volumeMi += vol
        munsAtivos += 1
        const incKm2 = prodesYearIdx >= 0 ? getProdesValue(prodesData, code, "inc", prodesYearIdx) : null
        const pctArea = getMdcrPctAreaDesm(mdcrData, code, mdcrYearIdx)
        if (incKm2 !== null) {
          if (incKm2 > 0) gt0Mi += vol
          if (incKm2 >= 10) ge10Mi += vol
          if (incKm2 >= 50) ge50Mi += vol
        }
        if (pctArea !== null && pctArea >= 0.25) pct025Mi += vol
        const info = munLookup[code]
        rankedMuns.push({
          code,
          name: info?.[0] ?? code,
          uf: info?.[1] ?? STATE_BY_CODE[code.slice(0, 2)]?.uf ?? "",
          volumeMi: vol,
          exposed: isMdcrMunExposed(incKm2, pctArea, mdcrThreshold),
        })
      }
    }

    rankedMuns.sort((a, b) => b.volumeMi - a.volumeMi)

    let prevVolMi: number | null = null
    if (mdcrYearIdx > 0) {
      let sPrev = 0
      for (const code of scopeCodes) {
        sPrev += getMdcrVolumeMi(mdcrData, code, mdcrYearIdx - 1, mdcrFilter)
      }
      prevVolMi = sPrev > 0 ? sPrev : null
    }
    const deltaPct =
      prevVolMi !== null && prevVolMi > 0 ? ((volumeMi - prevVolMi) / prevVolMi) * 100 : null

    const denom = volumeMi > 0 ? volumeMi : 1
    const panel: MdcrRightAnalytics = {
      scopeTitle,
      scopeIsState: Boolean(filterUfCode),
      year: prodesYear,
      volumeMi,
      deltaPct,
      contratos,
      munsAtivos,
      totalMunsScope: scopeCodes.length,
      custeioMi,
      investMi,
      agricolaMi,
      pecuariaMi,
      exposure: {
        gt0Mi,
        ge10Mi,
        ge50Mi,
        pct025Mi,
        gt0Pct: volumeMi > 0 ? (100 * gt0Mi) / denom : 0,
        ge10Pct: volumeMi > 0 ? (100 * ge10Mi) / denom : 0,
        ge50Pct: volumeMi > 0 ? (100 * ge50Mi) / denom : 0,
        pct025Pct: volumeMi > 0 ? (100 * pct025Mi) / denom : 0,
      },
      top5Muns: rankedMuns.slice(0, 5),
    }

    return { scopeLabel, seriesByYear, panel }
  }, [
    mdcrEnabled,
    mdcrData,
    prodesData,
    mdcrYearIdx,
    prodesYearIdx,
    prodesYears,
    prodesYear,
    mdcrMetric,
    mdcrFilter,
    mdcrThreshold,
    selectedUfCode,
    selectedStateIsAmazonia,
    selectedStateMeta,
    munLookup,
  ])

  const renderStateRef = useRef({
    selectedUfCode,
    worldData,
    activeMunicipalities,
    amzMunicipalities,
    highlightAmazonia,
    activeLayer,
    prodesEnabled,
    estbanEnabled,
    mdcrEnabled,
    prodesData,
    estbanData,
    mdcrData,
    prodesMetric,
    estbanMetric,
    estbanBankFilter,
    exposureThreshold,
    mdcrMetric,
    mdcrFilter,
    mdcrThreshold,
    prodesYear,
    prodesYearIdx,
    mdcrYearIdx,
  })
  renderStateRef.current = {
    selectedUfCode,
    worldData,
    activeMunicipalities,
    amzMunicipalities,
    highlightAmazonia,
    activeLayer,
    prodesEnabled,
    estbanEnabled,
    mdcrEnabled,
    prodesData,
    estbanData,
    mdcrData,
    prodesMetric,
    estbanMetric,
    estbanBankFilter,
    exposureThreshold,
    mdcrMetric,
    mdcrFilter,
    mdcrThreshold,
    prodesYear,
    prodesYearIdx,
    mdcrYearIdx,
  }

  // Camada de hover leve (APENAS 1 polígono em foco + linha amarela por cima se ativa — < 0.2ms!)
  const drawOverlay = useCallback(() => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const { width: viewW, height: viewH } = viewSizeRef.current
    if (viewW === 0 || viewH === 0) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const targetW = Math.round(viewW * dpr)
    const targetH = Math.round(viewH * dpr)
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, viewW, viewH)

    const {
      selectedUfCode: uf,
      worldData: wd,
      activeMunicipalities: muns,
      amzMunicipalities: amzMuns,
      highlightAmazonia: hlAmz,
    } = renderStateRef.current
    if (!wd) return

    const cam = cameraRef.current
    const tx = viewW / 2 - cam.cx * cam.k
    const ty = viewH / 2 - cam.cy * cam.k
    const hover = hoverTargetRef.current

    ctx.save()
    ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * tx, dpr * ty)
    ctx.lineJoin = "round"
    ctx.lineCap = "round"

    // Município fixado (clique no estado aberto)
    const pIdx = pinnedMunIdxRef.current
    if (
      uf &&
      muns &&
      pIdx >= 0 &&
      pIdx < muns.length &&
      !(hover.kind === "mun" && hover.index === pIdx)
    ) {
      const pinned = muns[pIdx]
      ctx.fillStyle = "rgba(58, 180, 160, 0.35)"
      ctx.fill(pinned.path2d)
      ctx.strokeStyle = "#1E7A6B"
      ctx.lineWidth = 1.4 / cam.k
      ctx.stroke(pinned.path2d)
    }

    // Município em hover (estado aberto)
    if (hover.kind === "mun" && muns && hover.index < muns.length) {
      const mun = muns[hover.index]
      ctx.fillStyle = "rgba(58, 180, 160, 0.88)"
      ctx.fill(mun.path2d)
      ctx.strokeStyle = "#122517"
      ctx.lineWidth = 1.35 / cam.k
      ctx.stroke(mun.path2d)
    }

    // Município da Amazônia Legal em hover (visão geral PRODES dos 9 estados)
    if (hover.kind === "amz-mun" && amzMuns && hover.index < amzMuns.length) {
      const mun = amzMuns[hover.index]
      ctx.fillStyle = "rgba(58, 180, 160, 0.88)"
      ctx.fill(mun.path2d)
      ctx.strokeStyle = "#122517"
      ctx.lineWidth = 1.35 / cam.k
      ctx.stroke(mun.path2d)
    }

    // Estado em hover (seja em foco ou um vizinho apagado)
    let hoveredStateObj: { st: CompiledState; isDimmedNeighbor: boolean } | null = null
    if (hover.kind === "state" && hover.index < wd.states.length) {
      const st = wd.states[hover.index]
      const isDimmedNeighbor = Boolean(
        (uf && st.code !== uf) || (!uf && hlAmz && !st.isAmazoniaState)
      )
      hoveredStateObj = { st, isDimmedNeighbor }

      if (isDimmedNeighbor) {
        ctx.fillStyle = "rgba(58, 180, 160, 0.22)"
        ctx.fill(st.path2d)
        ctx.strokeStyle = "#3AB4A0"
        ctx.lineWidth = 1.35 / cam.k
        ctx.stroke(st.path2d)
      } else {
        ctx.fillStyle = "rgba(58, 180, 160, 0.88)"
        ctx.fill(st.path2d)
        ctx.strokeStyle = "#122517"
        ctx.lineWidth = 1.5 / cam.k
        ctx.stroke(st.path2d)
      }
    }

    // Mantém a linha amarela da Amazônia Legal sempre nítida por cima do polígono em hover
    if (hlAmz && wd.amazoniaBoundaryPath2d && (hover.kind !== "none" || pIdx >= 0)) {
      ctx.strokeStyle = AMAZONIA_LINE_COLOR
      ctx.lineWidth = (uf ? 2.4 : 2.1) / cam.k
      ctx.stroke(wd.amazoniaBoundaryPath2d)
    }

    ctx.restore()

    if (hoveredStateObj) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawStateLabelScreen(
        ctx,
        hoveredStateObj.st,
        cam,
        viewW,
        viewH,
        hoveredStateObj.isDimmedNeighbor ? "neighbor-hovered" : "hovered"
      )
    }
  }, [])

  // Camada base: desenha Brasil + vizinhos apagados + municípios do estado em foco + linha amarela
  const drawBase = useCallback(() => {
    const canvas = baseCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const { width: viewW, height: viewH } = viewSizeRef.current
    if (viewW === 0 || viewH === 0) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const targetW = Math.round(viewW * dpr)
    const targetH = Math.round(viewH * dpr)
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, viewW, viewH)

    const {
      selectedUfCode: uf,
      worldData: wd,
      activeMunicipalities: muns,
      amzMunicipalities: amzMuns,
      highlightAmazonia: hlAmz,
      prodesEnabled: showProdes,
      estbanEnabled: showEstban,
      mdcrEnabled: showMdcr,
      prodesData: pData,
      estbanData: eData,
      mdcrData: mData,
      prodesMetric: pMetric,
      estbanMetric: eMetric,
      estbanBankFilter: eBankFilter,
      exposureThreshold: eThreshold,
      mdcrMetric: mMetric,
      mdcrFilter: mFilter,
      mdcrThreshold: mThreshold,
      prodesYearIdx: pYearIdx,
      mdcrYearIdx: mYearIdx,
    } = renderStateRef.current

    if (!wd) return

    const cam = cameraRef.current
    const tx = viewW / 2 - cam.cx * cam.k
    const ty = viewH / 2 - cam.cy * cam.k
    const canPaintProdes = Boolean(showProdes && pData && pYearIdx >= 0)
    const canPaintEstban = Boolean(showEstban && eData && pYearIdx >= 0)
    const canPaintMdcr = Boolean(showMdcr && mData && mYearIdx >= 0)
    const canPaintThematic = canPaintProdes || canPaintEstban || canPaintMdcr

    const getThematicFill = (munCode: string): string => {
      if (canPaintProdes) {
        return getProdesColor(pMetric, getProdesValue(pData, munCode, pMetric, pYearIdx))
      }
      if (canPaintMdcr) {
        const volMi = getMdcrVolumeMi(mData, munCode, mYearIdx, mFilter)
        const pctPec = getMdcrPctPecuaria(mData, munCode, mYearIdx)
        const incKm2 = pYearIdx >= 0 ? getProdesValue(pData, munCode, "inc", pYearIdx) : null
        const pctArea = getMdcrPctAreaDesm(mData, munCode, mYearIdx)
        return getMdcrColor(mMetric, volMi, pctPec, incKm2, pctArea, mThreshold)
      }
      const saldoMi = getEstbanSaldoMi(eData, munCode, pYearIdx, eBankFilter)
      const pctR = getEstbanPctRural(eData, munCode, pYearIdx)
      const incKm2 = getProdesValue(pData, munCode, "inc", pYearIdx)
      return getEstbanColor(eMetric, saldoMi, pctR, incKm2, eThreshold)
    }

    ctx.save()
    ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * tx, dpr * ty)
    ctx.lineJoin = "round"
    ctx.lineCap = "round"

    // 1) Grade geográfica 5°×5° sutil
    ctx.save()
    ctx.setLineDash([2 / cam.k, 3 / cam.k])
    ctx.strokeStyle = "#E3E8E2"
    ctx.lineWidth = 0.7 / cam.k
    ctx.stroke(wd.graticule)
    ctx.restore()

    // 2) Estados — estados fora do foco ficam suavemente apagados
    let selectedStateObj: CompiledState | null = null
    for (const st of wd.states) {
      if (uf && st.code === uf) {
        selectedStateObj = st
        continue
      }

      const isFocusedInGroup = !uf && hlAmz && st.isAmazoniaState
      const shouldDim = !isFocusedInGroup && cam.dim > 0

      ctx.fillStyle = shouldDim ? lerpHex("#FFFFFF", "#EEF1EE", cam.dim) : "#FFFFFF"
      ctx.fill(st.path2d)
      ctx.strokeStyle = shouldDim ? lerpHex("#BCC6BF", "#D4DBD6", cam.dim) : "#BCC6BF"
      ctx.lineWidth = 0.85 / cam.k
      ctx.stroke(st.path2d)
    }

    // 2b) Camada temática (PRODES ou ESTBAN) nos 772 municípios da AL na visão panorâmica
    if (!uf && canPaintThematic && amzMuns && amzMuns.length > 0) {
      const amzMunLw = 0.4 / cam.k
      for (const mun of amzMuns) {
        ctx.fillStyle = getThematicFill(mun.code)
        ctx.fill(mun.path2d)
        ctx.strokeStyle = "rgba(18, 37, 23, 0.16)"
        ctx.lineWidth = amzMunLw
        ctx.stroke(mun.path2d)
      }

      // Divisas estaduais suaves por cima dos municípios para preservar leitura das 9 UFs
      ctx.strokeStyle = "rgba(18, 37, 23, 0.42)"
      ctx.lineWidth = 0.9 / cam.k
      for (const st of wd.states) {
        if (st.isAmazoniaState) ctx.stroke(st.path2d)
      }
    }

    // 3) Estado selecionado em primeiro plano (com seus municípios quando carregados)
    if (selectedStateObj) {
      ctx.fillStyle = "#FFFFFF"
      ctx.fill(selectedStateObj.path2d)

      if (muns && muns.length > 0) {
        const munLw = (muns.length > 350 ? 0.5 : 0.7) / cam.k
        for (const mun of muns) {
          if (canPaintThematic && mun.amazoniaLegal) {
            ctx.fillStyle = getThematicFill(mun.code)
            ctx.fill(mun.path2d)
            ctx.strokeStyle = "rgba(18, 37, 23, 0.24)"
          } else {
            ctx.fillStyle = "#FFFFFF"
            ctx.fill(mun.path2d)
            ctx.strokeStyle = "#BCC7C0"
          }
          ctx.lineWidth = munLw
          ctx.stroke(mun.path2d)
        }
      }

      // Contorno estadual nítido destacando o estado selecionado sobre os vizinhos apagados
      ctx.strokeStyle = "rgba(18, 37, 23, 0.78)"
      ctx.lineWidth = 1.35 / cam.k
      ctx.stroke(selectedStateObj.path2d)
    }

    // 4) Limite oficial da Amazônia Legal em granularidade municipal — APENAS linha amarela
    if (hlAmz && wd.amazoniaBoundaryPath2d) {
      ctx.strokeStyle = AMAZONIA_LINE_COLOR
      ctx.lineWidth = (uf ? 2.4 : 2.1) / cam.k
      ctx.stroke(wd.amazoniaBoundaryPath2d)
    }

    ctx.restore()

    // 5) Siglas dos estados em coordenadas de tela (sempre 10px nítidos)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (const st of wd.states) {
      if (uf && st.code === uf && muns && muns.length > 0) continue
      const isFocusedInGroup = !uf && hlAmz && st.isAmazoniaState
      const isDimmed =
        (Boolean(uf) && st.code !== uf) || (!uf && !isFocusedInGroup && cam.dim > 0.01)
      drawStateLabelScreen(ctx, st, cam, viewW, viewH, isDimmed ? "dimmed" : "normal")
    }

    drawOverlay()
  }, [drawOverlay])

  // Anima suavemente a câmera entre a pose atual e o novo destino (zoom logarítmico + pan + dim)
  const animateCameraTo = useCallback(
    (target: CameraState, instant = false, duration = ZOOM_DURATION_MS) => {
      if (zoomRafRef.current !== null) {
        window.cancelAnimationFrame(zoomRafRef.current)
        zoomRafRef.current = null
      }

      const start: CameraState = { ...cameraRef.current }
      const alreadyAtTarget =
        Math.abs(start.cx - target.cx) < 0.05 &&
        Math.abs(start.cy - target.cy) < 0.05 &&
        Math.abs(start.k - target.k) < 0.0005 &&
        Math.abs(start.dim - target.dim) < 0.005

      if (instant || alreadyAtTarget) {
        cameraRef.current = { ...target }
        drawBase()
        return
      }

      const startTime = performance.now()
      const kRatio = target.k / Math.max(start.k, 0.0001)

      const step = (now: number) => {
        const rawT = Math.min((now - startTime) / duration, 1)
        const e = easeOutEditorial(rawT)

        cameraRef.current = {
          cx: start.cx + (target.cx - start.cx) * e,
          cy: start.cy + (target.cy - start.cy) * e,
          k: start.k * Math.pow(kRatio, e),
          dim: start.dim + (target.dim - start.dim) * e,
        }

        drawBase()

        if (rawT < 1) {
          zoomRafRef.current = window.requestAnimationFrame(step)
        } else {
          zoomRafRef.current = null
        }
      }

      zoomRafRef.current = window.requestAnimationFrame(step)
    },
    [drawBase]
  )

  const clampCamera = useCallback((cam: CameraState, viewW: number, viewH: number): CameraState => {
    const safeW = Math.max(viewW, 200)
    const safeH = Math.max(viewH, 200)
    const baseK = Math.min((safeW - 44) / WORLD_W, (safeH - 36) / WORLD_H)
    return {
      cx: Math.max(-180, Math.min(WORLD_W + 180, cam.cx)),
      cy: Math.max(-180, Math.min(WORLD_H + 180, cam.cy)),
      k: Math.max(baseK * 0.72, Math.min(baseK * 38, cam.k)),
      dim: cam.dim,
    }
  }, [])

  const scheduleCameraDraw = useCallback(() => {
    if (panRafRef.current !== null) return
    panRafRef.current = window.requestAnimationFrame(() => {
      panRafRef.current = null
      drawBase()
    })
  }, [drawBase])

  // Observa o tamanho real do palco do mapa (full-bleed responsivo sem recompilar Path2D!)
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    const syncSize = () => {
      const rect = stage.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      viewSizeRef.current = { width: rect.width, height: rect.height }
      if (worldData) {
        const { selectedUfCode: uf, highlightAmazonia: hlAmz } = renderStateRef.current
        const target = computeTargetCamera(uf, hlAmz, rect.width, rect.height)
        cameraInitializedRef.current = true
        animateCameraTo(target, true)
      }
    }

    syncSize()
    const observer = new ResizeObserver(syncSize)
    observer.observe(stage)
    return () => {
      observer.disconnect()
      if (zoomRafRef.current !== null) window.cancelAnimationFrame(zoomRafRef.current)
      if (pointerRafRef.current !== null) window.cancelAnimationFrame(pointerRafRef.current)
      if (panRafRef.current !== null) window.cancelAnimationFrame(panRafRef.current)
    }
  }, [worldData, computeTargetCamera, animateCameraTo])

  // Zoom livre com scroll do mouse / pinça do trackpad ancorado na posição do cursor
  useEffect(() => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return

    const onWheel = (e: WheelEvent) => {
      if (!renderStateRef.current.worldData) return
      e.preventDefault()

      if (zoomRafRef.current !== null) {
        window.cancelAnimationFrame(zoomRafRef.current)
        zoomRafRef.current = null
      }

      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top

      const { width: viewW, height: viewH } = viewSizeRef.current
      const cur = cameraRef.current

      // Mantém o ponto geográfico sob o cursor fixo durante o zoom
      const wx = (sx - viewW / 2) / cur.k + cur.cx
      const wy = (sy - viewH / 2) / cur.k + cur.cy

      const sensitivity = e.ctrlKey ? 0.0065 : 0.0018
      const factor = Math.exp(-e.deltaY * sensitivity)
      const clampedK = clampCamera({ ...cur, k: cur.k * factor }, viewW, viewH).k

      const nextCx = wx - (sx - viewW / 2) / clampedK
      const nextCy = wy - (sy - viewH / 2) / clampedK

      cameraRef.current = clampCamera(
        { cx: nextCx, cy: nextCy, k: clampedK, dim: cur.dim },
        viewW,
        viewH
      )
      scheduleCameraDraw()
    }

    canvas.addEventListener("wheel", onWheel, { passive: false })
    return () => {
      canvas.removeEventListener("wheel", onWheel)
    }
  }, [clampCamera, scheduleCameraDraw])

  // Dispara animação de zoom quando muda estado selecionado ou o modo Amazônia Legal
  useEffect(() => {
    if (!worldData) return
    const { width, height } = viewSizeRef.current
    const target = computeTargetCamera(selectedUfCode, highlightAmazonia, width, height)
    const shouldSnap = !cameraInitializedRef.current
    cameraInitializedRef.current = true
    animateCameraTo(target, shouldSnap)
  }, [selectedUfCode, highlightAmazonia, worldData, computeTargetCamera, animateCameraTo])

  // Redesenha camada base quando chegam municípios ou muda camada/métrica/filtro/ano
  useEffect(() => {
    if (!worldData || !cameraInitializedRef.current) return
    drawBase()
  }, [
    activeMunicipalities,
    amzMunicipalities,
    activeLayer,
    prodesData,
    estbanData,
    mdcrData,
    prodesMetric,
    estbanMetric,
    estbanBankFilter,
    exposureThreshold,
    mdcrMetric,
    mdcrFilter,
    mdcrThreshold,
    prodesYear,
    worldData,
    drawBase,
  ])

  // Converte ponto de tela (CSS px relativo ao canvas) em coordenadas do mundo e testa hit
  const findHitTarget = useCallback((screenX: number, screenY: number): HoverTarget => {
    const hitCtx = hitCtxRef.current
    const {
      selectedUfCode: uf,
      worldData: wd,
      activeMunicipalities: muns,
      amzMunicipalities: amzMuns,
      activeLayer: layer,
      prodesData: pData,
      estbanData: eData,
      mdcrData: mData,
    } = renderStateRef.current
    if (!hitCtx || !wd) return { kind: "none" }

    const { width: viewW, height: viewH } = viewSizeRef.current
    const cam = cameraRef.current
    const tx = viewW / 2 - cam.cx * cam.k
    const ty = viewH / 2 - cam.cy * cam.k

    const wx = (screenX - tx) / cam.k
    const wy = (screenY - ty) / cam.k

    // 1) Se há estado selecionado, prioriza os municípios dentro da bbox dele
    if (uf && muns && muns.length > 0) {
      const selIdx = wd.stateIndexByCode.get(uf)
      const selState = selIdx !== undefined ? wd.states[selIdx] : undefined
      const inStateBbox =
        !selState ||
        (wx >= selState.bbox[0] &&
          wx <= selState.bbox[2] &&
          wy >= selState.bbox[1] &&
          wy <= selState.bbox[3])

      if (inStateBbox) {
        for (let i = muns.length - 1; i >= 0; i--) {
          const [x0, y0, x1, y1] = muns[i].bbox
          if (wx < x0 || wx > x1 || wy < y0 || wy > y1) continue
          if (hitCtx.isPointInPath(muns[i].path2d, wx, wy)) {
            return { kind: "mun", index: i }
          }
        }
      }
    }

    // 1b) Se alguma camada temática (PRODES, ESTBAN ou MDCR) está ativa na visão panorâmica, inspeciona os 772 mun.
    const hasLayerData =
      (layer === "prodes" && pData) ||
      (layer === "estban" && eData) ||
      (layer === "mdcr" && mData)
    if (!uf && hasLayerData && amzMuns && amzMuns.length > 0) {
      const [ax0, ay0, ax1, ay1] = wd.amazoniaStatesBbox
      if (wx >= ax0 && wx <= ax1 && wy >= ay0 && wy <= ay1) {
        for (let i = amzMuns.length - 1; i >= 0; i--) {
          const [x0, y0, x1, y1] = amzMuns[i].bbox
          if (wx < x0 || wx > x1 || wy < y0 || wy > y1) continue
          if (hitCtx.isPointInPath(amzMuns[i].path2d, wx, wy)) {
            return { kind: "amz-mun", index: i }
          }
        }
      }
    }

    // 2) Testa os estados (na visão geral todos; no zoom, todos os vizinhos para alternar direto)
    for (let i = wd.states.length - 1; i >= 0; i--) {
      const st = wd.states[i]
      if (uf && st.code === uf) continue
      const [x0, y0, x1, y1] = st.bbox
      if (wx < x0 || wx > x1 || wy < y0 || wy > y1) continue
      if (hitCtx.isPointInPath(st.path2d, wx, wy)) {
        return { kind: "state", index: i }
      }
    }

    return { kind: "none" }
  }, [])

  // Atualiza texto discreto na barra superior via DOM ref (ZERO re-renders React!)
  const updateInlineLabel = useCallback(
    (target: HoverTarget) => {
      const el = hoverStatusRef.current
      if (!el) return
      const {
        selectedUfCode: uf,
        worldData: wd,
        activeMunicipalities: muns,
        amzMunicipalities: amzMuns,
        highlightAmazonia: hlAmz,
        prodesEnabled: showProdes,
        estbanEnabled: showEstban,
        mdcrEnabled: showMdcr,
        prodesData: pData,
        estbanData: eData,
        mdcrData: mData,
        prodesMetric: pMetric,
        estbanMetric: eMetric,
        estbanBankFilter: eBankFilter,
        exposureThreshold: eThreshold,
        mdcrMetric: mMetric,
        mdcrFilter: mFilter,
        mdcrThreshold: mThreshold,
        prodesYear: pYear,
        prodesYearIdx: pYearIdx,
        mdcrYearIdx: mYearIdx,
      } = renderStateRef.current

      const formatMunLabel = (mun: CompiledMun) => {
        if (showProdes && pData && pYearIdx >= 0 && mun.amazoniaLegal) {
          const val = getProdesValue(pData, mun.code, pMetric, pYearIdx)
          const valStr =
            pMetric === "pct"
              ? formatPct(val, 1)
              : pMetric === "inc"
                ? `+${formatKm2(val, 1)}`
                : formatKm2(val, 1)
          return `${mun.name} (${mun.uf}) · ${pYear}: ${valStr}`
        }
        if (showMdcr && mData && mYearIdx >= 0 && mun.amazoniaLegal) {
          const volMi = getMdcrVolumeMi(mData, mun.code, mYearIdx, mFilter)
          if (volMi <= 0.01) {
            return `${mun.name} (${mun.uf}) · Ciclo ${pYear}: Sem contratação MDCR no recorte`
          }
          const contratos = getMdcrContratos(mData, mun.code, mYearIdx)
          if (mMetric === "pecuaria") {
            const pctPec = getMdcrPctPecuaria(mData, mun.code, mYearIdx)
            return `${mun.name} (${mun.uf}) · ${pYear}: ${formatPct(pctPec, 1)} pecuária (${formatBrlMi(volMi, 1)})`
          }
          if (mMetric === "exposicao") {
            const incKm2 = pYearIdx >= 0 ? getProdesValue(pData, mun.code, "inc", pYearIdx) : null
            const pctArea = getMdcrPctAreaDesm(mData, mun.code, mYearIdx)
            const expTag = isMdcrMunExposed(incKm2, pctArea, mThreshold)
              ? "exposto"
              : "abaixo do limiar"
            const prodesTxt =
              mThreshold === "pct025" && pctArea !== null
                ? `${pctArea.toFixed(2).replace(".", ",")}% área`
                : `+${formatKm2(incKm2, 1)}`
            return `${mun.name} (${mun.uf}) · ${pYear}: ${formatBrlMi(volMi, 1)} · PRODES ${prodesTxt} (${expTag})`
          }
          return `${mun.name} (${mun.uf}) · ${pYear}: ${formatBrlMi(volMi, 1)}${contratos > 0 ? ` · ${contratos.toLocaleString("pt-BR")} contr.` : ""}`
        }
        if (showEstban && eData && pYearIdx >= 0 && mun.amazoniaLegal) {
          const saldoMi = getEstbanSaldoMi(eData, mun.code, pYearIdx, eBankFilter)
          if (saldoMi <= 0.01) {
            return `${mun.name} (${mun.uf}) · ${pYear}: Sem saldo rural na agência`
          }
          const rec = eData.byMunicipio[mun.code]
          const ag = rec?.ag[pYearIdx] ?? 0
          const topB = rec?.topB[pYearIdx]
          if (eMetric === "pctRural") {
            const pctR = getEstbanPctRural(eData, mun.code, pYearIdx)
            return `${mun.name} (${mun.uf}) · ${pYear}: ${formatPct(pctR, 1)} rural (${formatBrlMi(saldoMi, 1)})`
          }
          if (eMetric === "exposicao") {
            const incKm2 = getProdesValue(pData, mun.code, "inc", pYearIdx)
            const expTag = isMunExposed(incKm2, eThreshold) ? "exposto" : "abaixo do limiar"
            return `${mun.name} (${mun.uf}) · ${pYear}: ${formatBrlMi(saldoMi, 1)} · PRODES +${formatKm2(incKm2, 1)} (${expTag})`
          }
          return `${mun.name} (${mun.uf}) · ${pYear}: ${formatBrlMi(saldoMi, 1)}${ag > 0 ? ` · ${ag} ag.` : ""}${topB ? ` · ${topB}` : ""}`
        }
        return `${mun.name} · IBGE ${mun.code}${mun.amazoniaLegal ? " · Amazônia Legal" : ""}`
      }

      if (target.kind === "none") {
        const pIdx = pinnedMunIdxRef.current
        if (uf && muns && pIdx >= 0 && pIdx < muns.length) {
          el.textContent = formatMunLabel(muns[pIdx])
        } else {
          el.textContent = ""
        }
        return
      }

      if (target.kind === "mun" && muns && target.index < muns.length) {
        el.textContent = formatMunLabel(muns[target.index])
        return
      }

      if (target.kind === "amz-mun" && amzMuns && target.index < amzMuns.length) {
        el.textContent = formatMunLabel(amzMuns[target.index])
        return
      }

      if (target.kind === "state" && wd && target.index < wd.states.length) {
        const st = wd.states[target.index]
        if (st.meta) {
          const stats = stateCounts[st.code]
          const isSwitch = Boolean(uf || (hlAmz && !st.isAmazoniaState))
          const prefix = isSwitch ? "Alternar para " : ""
          el.textContent = `${prefix}${st.meta.name} (${st.meta.uf})${stats ? ` · ${stats.total} mun.` : ""}`
        }
      }
    },
    [stateCounts]
  )

  // Mantém a leitura inline do município em foco/hover sincronizada durante o Play da linha do tempo
  useEffect(() => {
    updateInlineLabel(hoverTargetRef.current)
  }, [
    activeLayer,
    prodesMetric,
    estbanMetric,
    estbanBankFilter,
    exposureThreshold,
    mdcrMetric,
    mdcrFilter,
    mdcrThreshold,
    prodesYear,
    prodesData,
    estbanData,
    mdcrData,
    updateInlineLabel,
  ])

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return
    if (!renderStateRef.current.worldData) return

    if (zoomRafRef.current !== null) {
      window.cancelAnimationFrame(zoomRafRef.current)
      zoomRafRef.current = null
    }

    const canvas = e.currentTarget
    canvas.setPointerCapture(e.pointerId)
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (activePointersRef.current.size === 1) {
      pinchRef.current = null
      dragRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        startCx: cameraRef.current.cx,
        startCy: cameraRef.current.cy,
      }
    } else if (activePointersRef.current.size === 2) {
      dragRef.current = null
      suppressNextClickRef.current = true
      const pts = Array.from(activePointersRef.current.values())
      const rect = canvas.getBoundingClientRect()
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top
      const dist = Math.max(Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y), 1)
      const { width: viewW, height: viewH } = viewSizeRef.current
      const cur = cameraRef.current
      pinchRef.current = {
        dist,
        midX,
        midY,
        worldMidX: (midX - viewW / 2) / cur.k + cur.cx,
        worldMidY: (midY - viewH / 2) / cur.k + cur.cy,
        startK: cur.k,
      }
    }
  }, [])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = overlayCanvasRef.current
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      }

      // Pinça com 2 dedos (touch)
      if (activePointersRef.current.size === 2 && pinchRef.current && canvas) {
        const pts = Array.from(activePointersRef.current.values())
        const rect = canvas.getBoundingClientRect()
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top
        const dist = Math.max(Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y), 1)
        const { width: viewW, height: viewH } = viewSizeRef.current
        const pinch = pinchRef.current
        const cur = cameraRef.current

        const nextK = clampCamera(
          { ...cur, k: pinch.startK * (dist / pinch.dist) },
          viewW,
          viewH
        ).k
        const nextCx = pinch.worldMidX - (midX - viewW / 2) / nextK
        const nextCy = pinch.worldMidY - (midY - viewH / 2) / nextK

        cameraRef.current = clampCamera(
          { cx: nextCx, cy: nextCy, k: nextK, dim: cur.dim },
          viewW,
          viewH
        )
        scheduleCameraDraw()
        return
      }

      // Arraste livre (pan com mouse ou toque)
      const drag = dragRef.current
      if (drag?.active) {
        const dx = e.clientX - drag.startX
        const dy = e.clientY - drag.startY
        if (!drag.moved && Math.hypot(dx, dy) > 4) {
          drag.moved = true
          suppressNextClickRef.current = true
          if (hoverTargetRef.current.kind !== "none") {
            hoverTargetRef.current = { kind: "none" }
            updateInlineLabel({ kind: "none" })
          }
          if (canvas) canvas.style.cursor = "grabbing"
        }

        if (drag.moved) {
          const { width: viewW, height: viewH } = viewSizeRef.current
          const cur = cameraRef.current
          cameraRef.current = clampCamera(
            {
              cx: drag.startCx - dx / cur.k,
              cy: drag.startCy - dy / cur.k,
              k: cur.k,
              dim: cur.dim,
            },
            viewW,
            viewH
          )
          scheduleCameraDraw()
          return
        }
      }

      // Hover normal (apenas quando não está arrastando)
      if (e.pointerType === "touch") return
      pendingPointerRef.current = { clientX: e.clientX, clientY: e.clientY }

      if (pointerRafRef.current !== null) return
      pointerRafRef.current = window.requestAnimationFrame(() => {
        pointerRafRef.current = null
        const coords = pendingPointerRef.current
        const el = overlayCanvasRef.current
        if (!coords || !el || dragRef.current?.moved) return
        const rect = el.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) return

        const nextTarget = findHitTarget(coords.clientX - rect.left, coords.clientY - rect.top)
        if (!sameHoverTarget(nextTarget, hoverTargetRef.current)) {
          hoverTargetRef.current = nextTarget
          el.style.cursor = nextTarget.kind !== "none" ? "pointer" : "grab"
          drawOverlay()
          updateInlineLabel(nextTarget)
        }
      })
    },
    [clampCamera, scheduleCameraDraw, findHitTarget, drawOverlay, updateInlineLabel]
  )

  const handlePointerUpOrCancel = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }

    if (activePointersRef.current.size < 2) {
      pinchRef.current = null
    }

    if (activePointersRef.current.size === 0) {
      const wasDragging = Boolean(dragRef.current?.moved)
      dragRef.current = null
      if (wasDragging) {
        if (overlayCanvasRef.current) overlayCanvasRef.current.style.cursor = "grab"
        // Limpa o bloqueio após o ciclo de click imediato (caso pointerup ocorra fora do canvas)
        window.setTimeout(() => {
          suppressNextClickRef.current = false
        }, 0)
      }
    }
  }, [])

  const handlePointerLeave = useCallback(() => {
    if (dragRef.current?.active) return
    pendingPointerRef.current = null
    if (pointerRafRef.current !== null) {
      window.cancelAnimationFrame(pointerRafRef.current)
      pointerRafRef.current = null
    }
    if (hoverTargetRef.current.kind !== "none") {
      hoverTargetRef.current = { kind: "none" }
      if (overlayCanvasRef.current) overlayCanvasRef.current.style.cursor = "grab"
      drawOverlay()
      updateInlineLabel({ kind: "none" })
    }
  }, [drawOverlay, updateInlineLabel])

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false
        return
      }
      const rect = overlayCanvasRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0 || rect.height === 0) return

      const hit = findHitTarget(e.clientX - rect.left, e.clientY - rect.top)
      const { selectedUfCode: uf, worldData: wd, amzMunicipalities: amzMuns } = renderStateRef.current

      if (hit.kind === "state" && wd && hit.index < wd.states.length) {
        setSelectedUfCode(wd.states[hit.index].code)
        return
      }

      if (hit.kind === "amz-mun" && amzMuns && hit.index < amzMuns.length) {
        // Clicar em um município na visão panorâmica PRODES dá zoom diretamente no estado dele
        setSelectedUfCode(amzMuns[hit.index].code.slice(0, 2))
        return
      }

      if (hit.kind === "mun") {
        pinnedMunIdxRef.current = pinnedMunIdxRef.current === hit.index ? -1 : hit.index
        drawOverlay()
        updateInlineLabel(hit)
        return
      }

      // Clicar fora do mapa sai apenas do estado selecionado (nunca desmarca "Destacar Amazônia Legal")
      if (hit.kind === "none" && uf) {
        setSelectedUfCode(null)
      }
    },
    [findHitTarget, drawOverlay, updateInlineLabel]
  )

  const handleZoomBy = useCallback(
    (factor: number) => {
      const { width: viewW, height: viewH } = viewSizeRef.current
      const cur = cameraRef.current
      const next = clampCamera({ ...cur, k: cur.k * factor }, viewW, viewH)
      animateCameraTo(next, false, 240)
    },
    [clampCamera, animateCameraTo]
  )

  const handleRecenter = useCallback(() => {
    const { width: viewW, height: viewH } = viewSizeRef.current
    const { selectedUfCode: uf, highlightAmazonia: hlAmz } = renderStateRef.current
    const target = computeTargetCamera(uf, hlAmz, viewW, viewH)
    animateCameraTo(target, false, 420)
  }, [computeTargetCamera, animateCameraTo])

  const handleSelectState = useCallback((code: string) => {
    setSelectedUfCode(code)
  }, [])

  const handleBackLevel = useCallback(() => {
    setSelectedUfCode(null)
  }, [])

  const handleResetAll = useCallback(() => {
    setSelectedUfCode(null)
    setHighlightAmazonia(false)
  }, [])

  const handleToggleAmazonia = useCallback((checked: boolean) => {
    setHighlightAmazonia(checked)
    if (checked) {
      // Ao selecionar "Destacar Amazônia Legal", enquadra com zoom os 9 estados que fazem parte dela
      setSelectedUfCode(null)
    }
  }, [])

  const handleSelectLayer = useCallback((layer: "prodes" | "estban" | "mdcr", checked: boolean) => {
    if (checked) {
      setActiveLayer(layer)
      setHighlightAmazonia(true)
      // Se estiver em um estado fora da Amazônia Legal, volta ao enquadramento dos 9 estados
      const curUf = renderStateRef.current.selectedUfCode
      if (curUf && STATE_BY_CODE[curUf]?.amazoniaLegal === "fora") {
        setSelectedUfCode(null)
      }
    } else {
      setActiveLayer("none")
      setIsPlaying(false)
    }
  }, [])

  const handleSelectProdesYear = useCallback((year: number) => {
    setIsPlaying(false)
    setProdesYear(year)
  }, [])

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && prodesYears.length > 0 && prodesYear === prodesYears[prodesYears.length - 1]) {
        setProdesYear(prodesYears[0])
      }
      return !prev
    })
  }, [prodesYears, prodesYear])

  // Snapshot ao vivo das métricas para anexar leituras auditadas às respostas do agente
  const latestAnalyticsRef = useRef({
    prodesAnalytics,
    estbanAnalytics,
    mdcrAnalytics,
    prodesMetric,
    estbanMetric,
    mdcrMetric,
    exposureThreshold,
    mdcrThreshold,
    prodesYear,
  })
  latestAnalyticsRef.current = {
    prodesAnalytics,
    estbanAnalytics,
    mdcrAnalytics,
    prodesMetric,
    estbanMetric,
    mdcrMetric,
    exposureThreshold,
    mdcrThreshold,
    prodesYear,
  }

  const handleCancelAgent = useCallback(() => {
    agentRunIdRef.current += 1
    setAgentRunning(false)
    setGhostCursor((prev) => ({ ...prev, visible: false, clicking: false, label: "" }))
    setAgentMessages((prev) =>
      prev.map((m) =>
        m.steps
          ? {
              ...m,
              steps: m.steps.map((s) =>
                s.status === "running" || s.status === "pending"
                  ? { ...s, status: "cancelled" }
                  : s
              ),
            }
          : m
      )
    )
  }, [])

  const getStateCanvasScreenPoint = useCallback((ufAcronym: string): { x: number; y: number } | null => {
    const wd = renderStateRef.current.worldData
    const canvas = overlayCanvasRef.current
    if (!wd || !canvas) return null
    const stMeta = BRAZIL_STATES.find((s) => s.uf === ufAcronym)
    if (!stMeta) return null
    const idx = wd.stateIndexByCode.get(stMeta.code)
    if (idx === undefined) return null
    const st = wd.states[idx]
    if (!st || Number.isNaN(st.centroid[0])) return null

    const rect = canvas.getBoundingClientRect()
    const { width: viewW, height: viewH } = viewSizeRef.current
    const cam = cameraRef.current
    const tx = viewW / 2 - cam.cx * cam.k
    const ty = viewH / 2 - cam.cy * cam.k
    const sx = st.centroid[0] * cam.k + tx
    const sy = st.centroid[1] * cam.k + ty

    if (sx < 16 || sx > rect.width - 16 || sy < 16 || sy > rect.height - 16) return null
    return { x: rect.left + sx, y: rect.top + sy }
  }, [])

  const handleSubmitAgentPrompt = useCallback(
    async (promptText: string) => {
      const runId = agentRunIdRef.current + 1
      agentRunIdRef.current = runId

      const userMsgId = `u-${Date.now()}`
      const assistantMsgId = `a-${Date.now() + 1}`

      const historySnapshot = agentMessages
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }))

      setAgentMessages((prev) => [
        ...prev,
        { id: userMsgId, role: "user", content: promptText },
        { id: assistantMsgId, role: "assistant", content: "Planejando ações no painel..." },
      ])
      setAgentRunning(true)

      const cur = renderStateRef.current
      const currentUf = cur.selectedUfCode ? STATE_BY_CODE[cur.selectedUfCode]?.uf ?? null : null
      const runtimeState = {
        activeLayer: cur.activeLayer,
        selectedUf: currentUf,
        highlightAmazonia: cur.highlightAmazonia,
        prodesMetric: cur.prodesMetric,
        estbanMetric: cur.estbanMetric,
        estbanBankFilter: cur.estbanBankFilter,
        mdcrMetric: cur.mdcrMetric,
        mdcrFilter: cur.mdcrFilter,
        exposureThreshold: cur.activeLayer === "mdcr" ? cur.mdcrThreshold : cur.exposureThreshold,
        year: cur.prodesYear,
      }

      const waitMs = (ms: number) =>
        new Promise<void>((resolve, reject) => {
          window.setTimeout(() => {
            if (agentRunIdRef.current !== runId) reject(new Error("ABORTED"))
            else resolve()
          }, ms)
        })

      const waitForElement = async (targetKey: string, timeoutMs = 6000): Promise<HTMLElement | null> => {
        const deadline = performance.now() + timeoutMs
        while (performance.now() < deadline) {
          if (agentRunIdRef.current !== runId) throw new Error("ABORTED")
          const el = document.querySelector<HTMLElement>(`[data-agent-target="${targetKey}"]`)
          if (el) {
            const r = el.getBoundingClientRect()
            if (r.width > 0 && r.height > 0) return el
          }
          await waitMs(80)
        }
        return null
      }

      const moveAndClick = async (point: { x: number; y: number }, label: string) => {
        if (!animatedCursorRef.current) return
        setGhostCursor((prev) => ({
          visible: true,
          x: prev.visible ? prev.x : Math.max(40, window.innerWidth - 320),
          y: prev.visible ? prev.y : 140,
          label,
          clicking: false,
        }))
        await waitMs(35)
        setGhostCursor({ visible: true, x: point.x, y: point.y, label, clicking: false })
        await waitMs(520)
        setGhostCursor({ visible: true, x: point.x, y: point.y, label, clicking: true })
        await waitMs(200)
        setGhostCursor({ visible: true, x: point.x, y: point.y, label, clicking: false })
      }

      const resolveDomTargetKey = (step: AgentStep): string | null => {
        switch (step.action) {
          case "set_highlight_amazonia":
            return "toggle-amazonia"
          case "set_layer":
            if (step.layer === "prodes") return "layer-prodes"
            if (step.layer === "estban") return "layer-estban"
            if (step.layer === "mdcr") return "layer-mdcr"
            return renderStateRef.current.activeLayer === "estban"
              ? "layer-estban"
              : renderStateRef.current.activeLayer === "mdcr"
                ? "layer-mdcr"
                : "layer-prodes"
          case "set_prodes_metric":
            return step.metric ? `prodes-metric-${step.metric}` : null
          case "set_estban_metric":
            return step.metric ? `estban-metric-${step.metric}` : null
          case "set_mdcr_metric":
            return step.metric ? `mdcr-metric-${step.metric}` : null
          case "set_mdcr_filter":
            return step.filter ? `mdcr-filter-${step.filter}` : null
          case "set_bank_filter":
            return step.filter ? `bank-filter-${step.filter}` : null
          case "set_exposure_threshold":
            if (!step.threshold) return null
            return renderStateRef.current.activeLayer === "mdcr"
              ? `mdcr-threshold-${step.threshold}`
              : `threshold-${step.threshold}`
          case "select_state":
            return step.uf ? "uf-select" : "btn-back-level"
          case "set_year":
            return step.year ? `timeline-year-${step.year}` : null
          case "play_timeline":
            return "timeline-play"
          case "recenter":
            return "nav-recenter"
          case "open_analytics":
            return analyticsOpenRef.current && step.tab
              ? `analytics-tab-${step.tab}`
              : "open-analytics-studio"
          case "close_analytics":
            return "close-analytics-studio"
          default:
            return null
        }
      }

      const needsLeftSidebar = (action: AgentStep["action"]) =>
        action === "set_layer" ||
        action === "set_prodes_metric" ||
        action === "set_estban_metric" ||
        action === "set_mdcr_metric" ||
        action === "set_mdcr_filter" ||
        action === "set_bank_filter" ||
        action === "set_exposure_threshold" ||
        action === "set_highlight_amazonia"

      const updateStepStatus = (stepIdx: number, status: "running" | "done") => {
        setAgentMessages((prev) =>
          prev.map((m) => {
            if (m.id !== assistantMsgId || !m.steps) return m
            return {
              ...m,
              steps: m.steps.map((s, i) => (i === stepIdx ? { ...s, status } : s)),
            }
          })
        )
      }

      try {
        const plan = await requestAgentPlan(
          promptText,
          runtimeState,
          historySnapshot,
          agentSessionIdRef.current
        )
        if (agentRunIdRef.current !== runId) return

        setAgentMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: plan.steps.length > 0 ? "" : plan.reply,
                  mode: plan.mode,
                  model: plan.model,
                  warning: plan.warning,
                  steps: plan.steps.map((step) => ({ step, status: "pending" })),
                  followUps: plan.followUps,
                }
              : m
          )
        )

        for (let i = 0; i < plan.steps.length; i++) {
          const step = plan.steps[i]
          updateStepStatus(i, "running")

          if (needsLeftSidebar(step.action)) {
            setLeftSidebarOpen(true)
            await waitMs(60)
          }

          // Localiza alvo visual (polígono real no Canvas para select_state, ou elemento DOM)
          let targetPoint: { x: number; y: number } | null = null
          if (step.action === "select_state" && step.uf) {
            targetPoint = getStateCanvasScreenPoint(step.uf)
          }

          if (!targetPoint) {
            const key = resolveDomTargetKey(step)
            if (key) {
              const el = await waitForElement(key, 6000)
              if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "nearest" })
                await waitMs(120)
                const rect = el.getBoundingClientRect()
                targetPoint = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
              }
            }
          }

          if (targetPoint) {
            await moveAndClick(targetPoint, step.label)
          } else if (animatedCursorRef.current) {
            await waitMs(220)
          }

          // Dispara a ação real no dashboard
          switch (step.action) {
            case "set_highlight_amazonia":
              if (typeof step.enabled === "boolean") handleToggleAmazonia(step.enabled)
              await waitMs(animatedCursorRef.current ? 560 : 120)
              break
            case "set_layer":
              if (step.layer === "prodes") handleSelectLayer("prodes", true)
              else if (step.layer === "estban") handleSelectLayer("estban", true)
              else if (step.layer === "mdcr") handleSelectLayer("mdcr", true)
              else {
                setActiveLayer("none")
                setIsPlaying(false)
              }
              await waitMs(animatedCursorRef.current ? 420 : 120)
              break
            case "set_prodes_metric":
              if (step.metric === "inc" || step.metric === "acum" || step.metric === "pct") {
                setProdesMetric(step.metric)
              }
              await waitMs(animatedCursorRef.current ? 240 : 80)
              break
            case "set_estban_metric":
              if (
                step.metric === "saldo" ||
                step.metric === "exposicao" ||
                step.metric === "pctRural"
              ) {
                setEstbanMetric(step.metric)
              }
              await waitMs(animatedCursorRef.current ? 240 : 80)
              break
            case "set_mdcr_metric":
              if (
                step.metric === "volume" ||
                step.metric === "exposicao" ||
                step.metric === "pecuaria"
              ) {
                setMdcrMetric(step.metric)
              }
              await waitMs(animatedCursorRef.current ? 240 : 80)
              break
            case "set_mdcr_filter":
              if (
                step.filter === "todos" ||
                step.filter === "custeio" ||
                step.filter === "investimento" ||
                step.filter === "agricola" ||
                step.filter === "pecuaria"
              ) {
                setMdcrFilter(step.filter)
              }
              await waitMs(animatedCursorRef.current ? 220 : 80)
              break
            case "set_bank_filter":
              if (
                step.filter === "todos" ||
                step.filter === "publico" ||
                step.filter === "privado"
              ) {
                setEstbanBankFilter(step.filter)
              }
              await waitMs(animatedCursorRef.current ? 220 : 80)
              break
            case "set_exposure_threshold":
              if (step.threshold) {
                setMdcrThreshold(step.threshold)
                if (
                  step.threshold === "gt0" ||
                  step.threshold === "ge10" ||
                  step.threshold === "ge50"
                ) {
                  setExposureThreshold(step.threshold)
                }
              }
              await waitMs(animatedCursorRef.current ? 220 : 80)
              break
            case "select_state":
              if (step.uf) {
                const stMeta = BRAZIL_STATES.find((s) => s.uf === step.uf)
                if (stMeta) handleSelectState(stMeta.code)
              } else {
                handleBackLevel()
              }
              await waitMs(animatedCursorRef.current ? 640 : 180)
              break
            case "set_year":
              if (typeof step.year === "number") {
                setIsPlaying(false)
                setProdesYear(step.year)
              }
              await waitMs(animatedCursorRef.current ? 260 : 80)
              break
            case "play_timeline": {
              const fromY = step.startYear ?? 2014
              setProdesYear(fromY)
              if (step.speed === 1 || step.speed === 2) setPlaySpeed(step.speed)
              setIsPlaying(true)
              await waitMs(animatedCursorRef.current ? 420 : 120)
              break
            }
            case "recenter":
              handleRecenter()
              await waitMs(animatedCursorRef.current ? 460 : 120)
              break
            case "open_analytics": {
              const targetTab: AnalyticsTabId = step.tab ?? "pareto"
              const wasClosed = !analyticsOpenRef.current
              setAnalyticsOpen(true)
              if (wasClosed) {
                await waitMs(animatedCursorRef.current ? 280 : 60)
                const tabEl = await waitForElement(`analytics-tab-${targetTab}`, 2000)
                if (tabEl) {
                  const r = tabEl.getBoundingClientRect()
                  await moveAndClick({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, step.label)
                }
              }
              setAnalyticsTab(targetTab)
              await waitMs(animatedCursorRef.current ? 320 : 80)
              break
            }
            case "close_analytics":
              setAnalyticsOpen(false)
              await waitMs(animatedCursorRef.current ? 240 : 60)
              break
          }

          updateStepStatus(i, "done")
        }

        // Aguarda um ciclo para os memos analíticos refletirem o estado final e anexa leitura real
        await waitMs(180)
        const snap = latestAnalyticsRef.current
        let readout: LiveReadout | undefined

        if (renderStateRef.current.activeLayer === "mdcr" && snap.mdcrAnalytics) {
          const p = snap.mdcrAnalytics.panel
          const expPct =
            snap.mdcrThreshold === "gt0"
              ? p.exposure.gt0Pct
              : snap.mdcrThreshold === "ge50"
                ? p.exposure.ge50Pct
                : snap.mdcrThreshold === "pct025"
                  ? p.exposure.pct025Pct
                  : p.exposure.ge10Pct
          readout = {
            title: `MDCR · Ciclo ${p.year} · ${p.scopeTitle}`,
            primaryValue: formatBrlMi(p.volumeMi, 1),
            secondaryNote: `Exposição (${MDCR_EXPOSURE_THRESHOLDS[snap.mdcrThreshold].label}): ${expPct.toFixed(1)}% · ${p.munsAtivos}/${p.totalMunsScope} mun.`,
          }
        } else if (renderStateRef.current.activeLayer === "estban" && snap.estbanAnalytics) {
          const p = snap.estbanAnalytics.panel
          const expPct =
            snap.exposureThreshold === "gt0"
              ? p.exposure.gt0Pct
              : snap.exposureThreshold === "ge50"
                ? p.exposure.ge50Pct
                : p.exposure.ge10Pct
          readout = {
            title: `ESTBAN · Dez/${p.year} · ${p.scopeTitle}`,
            primaryValue: formatBrlMi(p.ruralMi, 1),
            secondaryNote: p.exposure.hasProdesFlow
              ? `Exposição (${EXPOSURE_THRESHOLDS[snap.exposureThreshold].label}): ${expPct.toFixed(1)}% · ${p.munsWithRural}/${p.totalMunsScope} mun.`
              : `${p.munsWithRural}/${p.totalMunsScope} mun. · ${p.agencias.toLocaleString("pt-BR")} agências`,
          }
        } else if (renderStateRef.current.activeLayer === "prodes" && snap.prodesAnalytics) {
          const a = snap.prodesAnalytics
          readout = {
            title: `PRODES · ${snap.prodesYear} · ${a.scopeTitle}`,
            primaryValue:
              snap.prodesMetric === "pct"
                ? formatPct(a.currentVal, 1)
                : formatKm2(a.currentVal, 1),
            secondaryNote: `${PRODES_METRICS[snap.prodesMetric].label} · ${a.munsCount} municípios`,
          }
        }

        setAgentMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, content: plan.reply, readout } : m
          )
        )
      } catch (err) {
        if (err instanceof Error && err.message === "ABORTED") return
        setAgentMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: "Não foi possível completar a solicitação. Tente novamente.",
                }
              : m
          )
        )
      } finally {
        if (agentRunIdRef.current === runId) {
          setAgentRunning(false)
          setGhostCursor((prev) => ({ ...prev, visible: false, clicking: false, label: "" }))
        }
      }
    },
    [
      agentMessages,
      getStateCanvasScreenPoint,
      handleBackLevel,
      handleRecenter,
      handleSelectLayer,
      handleSelectState,
      handleToggleAmazonia,
    ]
  )

  const activeStateStats = selectedUfCode ? stateCounts[selectedUfCode] : null

  return (
    <div className="flex h-full w-full flex-col bg-paper">
      {/* Barra superior compacta de contexto geográfico + alternância dos painéis laterais */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-rule bg-surface px-4 py-2 lg:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLeftSidebarOpen((v) => !v)}
            title={leftSidebarOpen ? "Ocultar barra esquerda" : "Mostrar barra esquerda"}
            aria-label={leftSidebarOpen ? "Ocultar barra esquerda" : "Mostrar barra esquerda"}
            aria-pressed={leftSidebarOpen}
            className="hidden size-7 items-center justify-center rounded-[2px] border border-rule text-ink-muted transition-colors hover:border-forest hover:text-forest lg:inline-flex"
          >
            <PanelLeft className="size-3.5" />
          </button>

          {selectedStateMeta ? (
            <>
              <button
                type="button"
                data-agent-target="btn-back-level"
                onClick={handleBackLevel}
                className="group inline-flex items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-2.5 py-1 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-emerald"
              >
                <ArrowLeft className="size-3.5 text-emerald transition-transform group-hover:-translate-x-0.5" />
                <span>{highlightAmazonia ? "Amazônia Legal (9 UFs)" : "Brasil (27 UFs)"}</span>
              </button>
              <span className="font-mono text-xs text-rule-strong">/</span>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold text-forest">
                  {selectedStateMeta.name}
                </span>
                <span className="rounded-[2px] border border-rule bg-paper px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-forest">
                  {selectedStateMeta.uf}
                </span>
                {activeStateStats && (
                  <span className="hidden font-mono text-[11px] text-ink-muted tabular-nums sm:inline">
                    {activeStateStats.total.toLocaleString("pt-BR")} mun.
                  </span>
                )}
              </div>
            </>
          ) : highlightAmazonia ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleResetAll}
                className="group inline-flex items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-2.5 py-1 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-emerald"
              >
                <ArrowLeft className="size-3.5 text-emerald transition-transform group-hover:-translate-x-0.5" />
                <span>Brasil (27 UFs)</span>
              </button>
              <span className="font-mono text-xs text-rule-strong">/</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-forest">
                <span className="h-[2.5px] w-3 bg-[#EAB308]" />
                Amazônia Legal · 9 Estados
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-forest">
                <span className="size-2 rounded-[1px] bg-emerald" />
                Brasil · 27 Estados
              </span>
              <span className="hidden h-3 w-px bg-rule-strong sm:inline-block" />
              <span className="hidden text-xs text-ink-muted md:inline">
                Clique em um estado para aproximar · arraste ou use scroll para navegar
              </span>
            </div>
          )}

          {/* Leitura inline discreta do estado/município sob o cursor (atualizada via DOM ref) */}
          <span
            ref={hoverStatusRef}
            aria-live="polite"
            className="truncate font-mono text-[11.5px] font-medium text-emerald-deep"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-agent-target="open-analytics-studio"
            onClick={() => setAnalyticsOpen(true)}
            title="Abrir Estúdio Analítico sob demanda: Curva de Pareto, MDCR vs. ESTBAN, Finalidade, Porte, Cooperativas e Fontes LCA (Shift+A)"
            aria-pressed={analyticsOpen}
            className={
              analyticsOpen
                ? "inline-flex items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-2.5 py-1 font-mono text-[10.5px] font-medium text-white transition-colors"
                : "inline-flex items-center gap-1.5 rounded-[2px] border border-rule-strong bg-surface px-2.5 py-1 font-mono text-[10.5px] font-medium text-forest transition-colors hover:border-forest hover:bg-paper"
            }
          >
            <BarChart3 className="size-3 text-emerald" />
            <span className="hidden sm:inline">Análises · Pareto</span>
            <span className="sm:hidden">Pareto</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!rightSidebarOpen) {
                setRightSidebarOpen(true)
                setRightTab("agent")
              } else {
                setRightTab((t) => (t === "agent" ? "analytics" : "agent"))
              }
            }}
            aria-pressed={rightSidebarOpen && rightTab === "agent"}
            className={
              rightSidebarOpen && rightTab === "agent"
                ? "hidden items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-2.5 py-1 font-mono text-[10.5px] font-medium text-white transition-colors lg:inline-flex"
                : "hidden items-center gap-1.5 rounded-[2px] border border-rule-strong bg-surface px-2.5 py-1 font-mono text-[10.5px] font-medium text-forest transition-colors hover:border-forest hover:bg-paper lg:inline-flex"
            }
          >
            <MessageSquare className="size-3 text-emerald" />
            <span>Agente IA</span>
          </button>

          <button
            type="button"
            onClick={() => setRightSidebarOpen((v) => !v)}
            title={rightSidebarOpen ? "Ocultar barra direita" : "Mostrar barra direita"}
            aria-label={rightSidebarOpen ? "Ocultar barra direita" : "Mostrar barra direita"}
            aria-pressed={rightSidebarOpen}
            className="hidden size-7 items-center justify-center rounded-[2px] border border-rule text-ink-muted transition-colors hover:border-forest hover:text-forest lg:inline-flex"
          >
            <PanelRight className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Área de trabalho em 3 colunas: Barra Esquerda | Mapa Central | Barra Direita */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* BARRA LATERAL ESQUERDA — Controles territoriais + espaço livre para filtros e ferramentas */}
        {leftSidebarOpen && (
          <aside
            aria-label="Ferramentas e filtros do mapa"
            className="hidden w-64 shrink-0 flex-col border-r border-rule bg-surface lg:flex xl:w-72"
          >
            {/* Controles territoriais reorganizados */}
            <div className="space-y-2.5 border-b border-rule p-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="uf-select"
                  className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle"
                >
                  Unidade da Federação
                </label>
                <select
                  id="uf-select"
                  data-agent-target="uf-select"
                  aria-label="Selecionar estado brasileiro"
                  value={selectedUfCode ?? ""}
                  onChange={(e) => {
                    const next = e.target.value || null
                    if (next) handleSelectState(next)
                    else handleResetAll()
                  }}
                  className="w-full rounded-[2px] border border-rule-strong bg-surface px-2.5 py-1.5 font-mono text-[11px] text-forest transition-colors hover:border-forest focus-visible:outline-2 focus-visible:outline-emerald"
                >
                  <option value="">Todos os estados (Brasil)</option>
                  {BRAZIL_STATES_SORTED.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.uf} — {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <label
                data-agent-target="toggle-amazonia"
                className={
                  highlightAmazonia
                    ? "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[2px] border border-[#EAB308] bg-[#FEFCE8] px-2.5 py-1.5 text-[11.5px] font-medium text-forest transition-colors"
                    : "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[2px] border border-rule bg-paper px-2.5 py-1.5 text-[11.5px] text-ink-muted transition-colors hover:border-rule-strong hover:text-forest"
                }
              >
                <span className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={highlightAmazonia}
                    onChange={(e) => handleToggleAmazonia(e.target.checked)}
                    className="size-3.5 accent-[#CA8A04]"
                  />
                  <span>Destacar Amazônia Legal</span>
                </span>
                <span className="h-[2.5px] w-3.5 shrink-0 bg-[#EAB308]" aria-hidden="true" />
              </label>
            </div>

            {/* Camadas de dados e visualizações temáticas (com rolagem interna se necessário) */}
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                  <Layers className="size-3 text-emerald-deep" />
                  Camadas de Dados
                </span>
                <span className="font-mono text-[9.5px] text-ink-subtle">Amazônia Legal</span>
              </div>

              {/* Camada 1: PRODES */}
              <div className="space-y-1.5">
                <label
                  data-agent-target="layer-prodes"
                  className={
                    prodesEnabled
                      ? "flex w-full cursor-pointer items-start justify-between gap-2 rounded-[2px] border border-[#C24628] bg-[#FDF6F3] px-2.5 py-2 text-forest transition-colors"
                      : "flex w-full cursor-pointer items-start justify-between gap-2 rounded-[2px] border border-rule bg-paper px-2.5 py-2 text-ink-muted transition-colors hover:border-rule-strong hover:text-forest"
                  }
                >
                  <span className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={prodesEnabled}
                      onChange={(e) => handleSelectLayer("prodes", e.target.checked)}
                      className="mt-0.5 size-3.5 accent-[#C24628]"
                    />
                    <span className="flex flex-col">
                      <span className="text-[11.5px] font-semibold leading-tight text-forest">
                        Desmatamento · PRODES
                      </span>
                      <span className="mt-0.5 font-mono text-[9.5px] text-ink-muted">
                        INPE · 772 mun. · 2013–2023
                      </span>
                    </span>
                  </span>
                  <span
                    className="mt-1 size-2 shrink-0 rounded-[1px] bg-[#C24628]"
                    aria-hidden="true"
                  />
                </label>

                {prodesEnabled && (
                  <div className="space-y-1 pl-1">
                    <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
                      Indicador PRODES
                    </span>
                    <div className="grid grid-cols-1 gap-1">
                      {(["inc", "acum", "pct"] as ProdesMetric[]).map((m) => {
                        const cfg = PRODES_METRICS[m]
                        const isActive = prodesMetric === m
                        return (
                          <button
                            key={m}
                            type="button"
                            data-agent-target={`prodes-metric-${m}`}
                            onClick={() => setProdesMetric(m)}
                            aria-pressed={isActive}
                            className={
                              isActive
                                ? "flex items-center justify-between rounded-[2px] border border-forest bg-forest px-2.5 py-1.5 text-left text-[11px] font-medium text-white"
                                : "flex items-center justify-between rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-left text-[11px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
                            }
                          >
                            <span>{cfg.label}</span>
                            <span
                              className={
                                isActive
                                  ? "font-mono text-[9.5px] text-emerald"
                                  : "font-mono text-[9.5px] text-ink-subtle"
                              }
                            >
                              {cfg.unit}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Camada 2: ESTBAN (Crédito Rural por Agência + Exposição PRODES) */}
              <div className="space-y-1.5">
                <label
                  data-agent-target="layer-estban"
                  className={
                    estbanEnabled
                      ? "flex w-full cursor-pointer items-start justify-between gap-2 rounded-[2px] border border-[#1E7868] bg-[#F1F9F7] px-2.5 py-2 text-forest transition-colors"
                      : "flex w-full cursor-pointer items-start justify-between gap-2 rounded-[2px] border border-rule bg-paper px-2.5 py-2 text-ink-muted transition-colors hover:border-rule-strong hover:text-forest"
                  }
                >
                  <span className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={estbanEnabled}
                      onChange={(e) => handleSelectLayer("estban", e.target.checked)}
                      className="mt-0.5 size-3.5 accent-[#1E7868]"
                    />
                    <span className="flex flex-col">
                      <span className="text-[11.5px] font-semibold leading-tight text-forest">
                        Crédito Rural · ESTBAN
                      </span>
                      <span className="mt-0.5 font-mono text-[9.5px] text-ink-muted">
                        BCB · Agências · 2013–2023
                      </span>
                    </span>
                  </span>
                  <span
                    className="mt-1 size-2 shrink-0 rounded-[1px] bg-[#1E7868]"
                    aria-hidden="true"
                  />
                </label>

                {estbanEnabled && (
                  <div className="space-y-2.5 pl-1 pt-0.5">
                    <div className="space-y-1">
                      <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
                        Visualização no Mapa
                      </span>
                      <div className="grid grid-cols-1 gap-1">
                        {(["saldo", "exposicao", "pctRural"] as EstbanMetric[]).map((m) => {
                          const cfg = ESTBAN_METRICS[m]
                          const isActive = estbanMetric === m
                          return (
                            <button
                              key={m}
                              type="button"
                              data-agent-target={`estban-metric-${m}`}
                              onClick={() => setEstbanMetric(m)}
                              aria-pressed={isActive}
                              className={
                                isActive
                                  ? "flex items-center justify-between rounded-[2px] border border-forest bg-forest px-2.5 py-1.5 text-left text-[11px] font-medium text-white"
                                  : "flex items-center justify-between rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-left text-[11px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
                              }
                            >
                              <span>{cfg.label}</span>
                              <span
                                className={
                                  isActive
                                    ? "font-mono text-[9.5px] text-emerald"
                                    : "font-mono text-[9.5px] text-ink-subtle"
                                }
                              >
                                {cfg.unit}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {estbanMetric !== "pctRural" && (
                      <div className="space-y-1">
                        <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
                          Tipo de Instituição
                        </span>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: "todos" as const, label: "Todos" },
                              { id: "publico" as const, label: "Públicos" },
                              { id: "privado" as const, label: "Privados" },
                            ]
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              data-agent-target={`bank-filter-${opt.id}`}
                              onClick={() => setEstbanBankFilter(opt.id)}
                              aria-pressed={estbanBankFilter === opt.id}
                              className={
                                estbanBankFilter === opt.id
                                  ? "rounded-[2px] border border-forest bg-forest py-1 font-mono text-[10px] font-medium text-white"
                                  : "rounded-[2px] border border-rule bg-surface py-1 font-mono text-[10px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
                              }
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {estbanMetric === "exposicao" && (
                      <div className="space-y-1">
                        <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
                          Limiar PRODES (Sensibilidade)
                        </span>
                        <div className="grid grid-cols-3 gap-1">
                          {(["gt0", "ge10", "ge50"] as ExposureThreshold[]).map((thr) => (
                            <button
                              key={thr}
                              type="button"
                              data-agent-target={`threshold-${thr}`}
                              onClick={() => setExposureThreshold(thr)}
                              aria-pressed={exposureThreshold === thr}
                              className={
                                exposureThreshold === thr
                                  ? "rounded-[2px] border border-[#C24628] bg-[#FDF6F3] py-1 font-mono text-[10px] font-semibold text-[#C24628]"
                                  : "rounded-[2px] border border-rule bg-surface py-1 font-mono text-[10px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
                              }
                            >
                              {EXPOSURE_THRESHOLDS[thr].short}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Camada 3: MDCR (Fluxo de Crédito Rural no Município do Empreendimento — 769 mun.) */}
              <div className="space-y-1.5">
                <label
                  data-agent-target="layer-mdcr"
                  className={
                    mdcrEnabled
                      ? "flex w-full cursor-pointer items-start justify-between gap-2 rounded-[2px] border border-forest bg-[#EEF7F5] px-2.5 py-2 text-forest transition-colors"
                      : "flex w-full cursor-pointer items-start justify-between gap-2 rounded-[2px] border border-rule bg-paper px-2.5 py-2 text-ink-muted transition-colors hover:border-rule-strong hover:text-forest"
                  }
                >
                  <span className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={mdcrEnabled}
                      onChange={(e) => handleSelectLayer("mdcr", e.target.checked)}
                      className="mt-0.5 size-3.5 accent-[#122517]"
                    />
                    <span className="flex flex-col">
                      <span className="text-[11.5px] font-semibold leading-tight text-forest">
                        Crédito Rural · MDCR
                      </span>
                      <span className="mt-0.5 font-mono text-[9.5px] text-ink-muted">
                        BCB · Empreendimento · 769 mun.
                      </span>
                    </span>
                  </span>
                  <span
                    className="mt-1 size-2 shrink-0 rounded-[1px] bg-forest"
                    aria-hidden="true"
                  />
                </label>

                {mdcrEnabled && (
                  <div className="space-y-2.5 pl-1 pt-0.5">
                    <div className="space-y-1">
                      <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
                        Visualização no Mapa
                      </span>
                      <div className="grid grid-cols-1 gap-1">
                        {(["volume", "exposicao", "pecuaria"] as MdcrMetric[]).map((m) => {
                          const cfg = MDCR_METRICS[m]
                          const isActive = mdcrMetric === m
                          return (
                            <button
                              key={m}
                              type="button"
                              data-agent-target={`mdcr-metric-${m}`}
                              onClick={() => setMdcrMetric(m)}
                              aria-pressed={isActive}
                              className={
                                isActive
                                  ? "flex items-center justify-between rounded-[2px] border border-forest bg-forest px-2.5 py-1.5 text-left text-[11px] font-medium text-white"
                                  : "flex items-center justify-between rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-left text-[11px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
                              }
                            >
                              <span>{cfg.label}</span>
                              <span
                                className={
                                  isActive
                                    ? "font-mono text-[9.5px] text-emerald"
                                    : "font-mono text-[9.5px] text-ink-subtle"
                                }
                              >
                                {cfg.unit}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {mdcrMetric !== "pecuaria" && (
                      <div className="space-y-1">
                        <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
                          Recorte (Finalidade / Atividade)
                        </span>
                        <div className="grid grid-cols-3 gap-1">
                          {MDCR_SEGMENT_FILTERS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              data-agent-target={`mdcr-filter-${opt.id}`}
                              onClick={() => setMdcrFilter(opt.id)}
                              aria-pressed={mdcrFilter === opt.id}
                              className={
                                mdcrFilter === opt.id
                                  ? "rounded-[2px] border border-forest bg-forest py-1 font-mono text-[9.5px] font-medium text-white"
                                  : "rounded-[2px] border border-rule bg-surface py-1 font-mono text-[9.5px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
                              }
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {mdcrMetric === "exposicao" && (
                      <div className="space-y-1">
                        <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
                          Limiar PRODES (Sensibilidade)
                        </span>
                        <div className="grid grid-cols-2 gap-1">
                          {(["gt0", "ge10", "ge50", "pct025"] as MdcrExposureThreshold[]).map(
                            (thr) => (
                              <button
                                key={thr}
                                type="button"
                                data-agent-target={`mdcr-threshold-${thr}`}
                                onClick={() => setMdcrThreshold(thr)}
                                aria-pressed={mdcrThreshold === thr}
                                className={
                                  mdcrThreshold === thr
                                    ? "rounded-[2px] border border-[#C24628] bg-[#FDF6F3] py-1 font-mono text-[10px] font-semibold text-[#C24628]"
                                    : "rounded-[2px] border border-rule bg-surface py-1 font-mono text-[10px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
                                }
                              >
                                {MDCR_EXPOSURE_THRESHOLDS[thr].short}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Mini-mapa de contexto acoplado na base da barra esquerda */}
            {insetRender && (
              <BrazilInsetMap
                items={insetRender}
                selectedUfCode={selectedUfCode}
                highlightAmazonia={highlightAmazonia}
                onSelectState={handleSelectState}
                onResetAll={handleResetAll}
              />
            )}
          </aside>
        )}

        {/* COLUNA CENTRAL — Palco do mapa + Eixo temporal na base */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div
            ref={stageRef}
            className="paper-grid relative flex-1 overflow-hidden select-none"
          >
            <canvas
              ref={baseCanvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
            <canvas
              ref={overlayCanvasRef}
              aria-label={
                selectedStateMeta
                  ? `Mapa municipal interativo de ${selectedStateMeta.name}`
                  : prodesEnabled
                    ? `Mapa de desmatamento PRODES na Amazônia Legal (${prodesYear})`
                    : estbanEnabled
                      ? `Mapa de crédito rural ESTBAN na Amazônia Legal (${prodesYear})`
                      : mdcrEnabled
                        ? `Mapa de crédito rural MDCR na Amazônia Legal (ciclo ${prodesYear})`
                        : highlightAmazonia
                        ? "Mapa dos estados da Amazônia Legal com delimitação municipal"
                        : "Mapa interativo do Brasil por estado"
              }
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUpOrCancel}
              onPointerCancel={handlePointerUpOrCancel}
              onPointerLeave={handlePointerLeave}
              onClick={handleCanvasClick}
              className="absolute inset-0 h-full w-full cursor-grab touch-none"
            />

            {initialError && (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
                <div className="border border-rule-strong bg-surface p-5 text-center rounded-[3px]">
                  <p className="font-display text-sm font-semibold text-forest">
                    Não foi possível carregar a malha do Brasil
                  </p>
                  <p className="mt-1 font-mono text-xs text-ink-muted">{initialError}</p>
                </div>
              </div>
            )}

            {!initialError && !worldData && (
              <div className="absolute inset-0 z-20 flex items-center justify-center">
                <div className="flex items-center gap-2.5 border border-rule bg-surface px-4 py-3 font-mono text-xs text-ink-muted rounded-[3px]">
                  <Loader2 className="size-4 animate-spin text-emerald-deep" />
                  <span>Carregando malha territorial do Brasil (IBGE)...</span>
                </div>
              </div>
            )}

            {/* Indicador discreto enquanto carrega camada temática ou municípios */}
            {(loadingLayer || (selectedUfCode && loadingMun)) && (
              <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2 border border-rule-strong bg-surface/95 px-3 py-1.5 font-mono text-[11px] text-forest rounded-[3px]">
                <Loader2 className="size-3.5 animate-spin text-emerald-deep" />
                <span>
                  {loadingLayer
                    ? mdcrEnabled
                      ? "Carregando fluxo municipal MDCR/SICOR (769 mun.)..."
                      : estbanEnabled
                        ? "Carregando estatísticas bancárias ESTBAN (772 mun.)..."
                        : "Carregando série PRODES e malha municipal (772 mun.)..."
                    : `Carregando municípios de ${selectedStateMeta?.name ?? selectedUfCode}...`}
                </span>
              </div>
            )}

            {/* Aviso de erro da camada temática */}
            {activeLayer !== "none" && !loadingLayer && layerError && (
              <div className="absolute top-4 left-4 z-20 max-w-sm border border-rule-strong bg-surface/95 p-3.5 rounded-[3px]">
                <p className="font-display text-xs font-bold text-forest">
                  Falha ao carregar camada de dados
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">{layerError}</p>
              </div>
            )}

            {/* Aviso de erro municipal não-destrutivo */}
            {selectedUfCode && !loadingMun && munError && (
              <div className="absolute top-4 left-4 z-20 max-w-sm border border-rule-strong bg-surface/95 p-3.5 rounded-[3px]">
                <p className="font-display text-xs font-bold text-forest">
                  Falha ao obter malha municipal
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">{munError}</p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const uf = selectedUfCode
                      setSelectedUfCode(null)
                      window.setTimeout(() => setSelectedUfCode(uf), 20)
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-2.5 py-1 text-[11px] font-medium text-white hover:bg-forest-soft"
                  >
                    <RotateCcw className="size-3" />
                    <span>Tentar novamente</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBackLevel}
                    className="rounded-[2px] border border-rule-strong bg-surface px-2.5 py-1 text-[11px] font-medium text-forest hover:border-forest"
                  >
                    Voltar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Eixo temporal acoplado na base do mapa (PRODES ou ESTBAN) */}
          {prodesEnabled && prodesAnalytics && (
            <ProdesTimelineBar
              years={prodesYears}
              selectedYear={prodesYear}
              onSelectYear={handleSelectProdesYear}
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              speed={playSpeed}
              onToggleSpeed={() => setPlaySpeed((s) => (s === 1 ? 2 : 1))}
              seriesByYear={prodesAnalytics.seriesByYear}
              formatValue={(v) => (prodesMetric === "pct" ? formatPct(v, 1) : formatKm2(v, 1))}
              scopeLabel={prodesAnalytics.scopeLabel}
              activeBarColor="#C24628"
              ariaLabel="Linha do tempo do desmatamento PRODES"
            />
          )}

          {estbanEnabled && estbanAnalytics && (
            <ProdesTimelineBar
              years={prodesYears}
              selectedYear={prodesYear}
              onSelectYear={handleSelectProdesYear}
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              speed={playSpeed}
              onToggleSpeed={() => setPlaySpeed((s) => (s === 1 ? 2 : 1))}
              seriesByYear={estbanAnalytics.seriesByYear}
              formatValue={(v) =>
                estbanMetric === "pctRural" ? formatPct(v, 1) : formatBrlMi(v, 1)
              }
              scopeLabel={estbanAnalytics.scopeLabel}
              activeBarColor={estbanMetric === "exposicao" ? "#C24628" : "#1E7868"}
              ariaLabel="Linha do tempo do crédito rural ESTBAN"
            />
          )}

          {mdcrEnabled && mdcrAnalytics && (
            <ProdesTimelineBar
              years={prodesYears}
              selectedYear={prodesYear}
              onSelectYear={handleSelectProdesYear}
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              speed={playSpeed}
              onToggleSpeed={() => setPlaySpeed((s) => (s === 1 ? 2 : 1))}
              seriesByYear={mdcrAnalytics.seriesByYear}
              formatValue={(v) =>
                mdcrMetric === "pecuaria" ? formatPct(v, 1) : formatBrlMi(v, 1)
              }
              scopeLabel={mdcrAnalytics.scopeLabel}
              activeBarColor={mdcrMetric === "exposicao" ? "#C24628" : "#123D34"}
              ariaLabel="Linha do tempo do crédito rural MDCR"
            />
          )}
        </div>

        {/* BARRA LATERAL DIREITA — Controles de câmera + insights PRODES/ESTBAN + legenda */}
        {rightSidebarOpen && (
          <aside
            aria-label="Análises, visualizações e legenda do mapa"
            className="hidden w-64 shrink-0 flex-col border-l border-rule bg-surface lg:flex xl:w-72"
          >
            {/* Controles de zoom e enquadramento reorganizados */}
            <div className="flex items-center justify-between gap-2 border-b border-rule px-3.5 py-2.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                Navegação
              </span>
              <div
                role="group"
                aria-label="Controles de navegação do mapa"
                className="inline-flex divide-x divide-rule border border-rule-strong bg-surface rounded-[2px]"
              >
                <button
                  type="button"
                  onClick={() => handleZoomBy(1.55)}
                  disabled={!worldData}
                  title="Aproximar (Scroll ↑)"
                  aria-label="Aproximar mapa"
                  className="flex h-7 w-8 items-center justify-center text-forest transition-colors hover:bg-paper hover:text-emerald-deep disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-emerald"
                >
                  <Plus className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleZoomBy(1 / 1.55)}
                  disabled={!worldData}
                  title="Afastar (Scroll ↓)"
                  aria-label="Afastar mapa"
                  className="flex h-7 w-8 items-center justify-center text-forest transition-colors hover:bg-paper hover:text-emerald-deep disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-emerald"
                >
                  <Minus className="size-3.5" />
                </button>
                <button
                  type="button"
                  data-agent-target="nav-recenter"
                  onClick={handleRecenter}
                  disabled={!worldData}
                  title="Centralizar visão atual"
                  aria-label="Centralizar mapa"
                  className="flex h-7 w-8 items-center justify-center text-forest transition-colors hover:bg-paper hover:text-emerald-deep disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-emerald"
                >
                  <LocateFixed className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Alternador de modo da barra direita: Análises vs. Agente IA */}
            <div className="grid shrink-0 grid-cols-2 border-b border-rule bg-paper p-1">
              <button
                type="button"
                onClick={() => setRightTab("analytics")}
                aria-pressed={rightTab === "analytics"}
                className={
                  rightTab === "analytics"
                    ? "inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-rule-strong bg-surface py-1.5 font-mono text-[10.5px] font-semibold text-forest"
                    : "inline-flex items-center justify-center gap-1.5 rounded-[2px] py-1.5 font-mono text-[10.5px] text-ink-muted transition-colors hover:text-forest"
                }
              >
                <BarChart3 className="size-3 text-emerald-deep" />
                <span>Análises</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab("agent")}
                aria-pressed={rightTab === "agent"}
                className={
                  rightTab === "agent"
                    ? "inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-forest bg-forest py-1.5 font-mono text-[10.5px] font-semibold text-white"
                    : "inline-flex items-center justify-center gap-1.5 rounded-[2px] py-1.5 font-mono text-[10.5px] text-ink-muted transition-colors hover:text-forest"
                }
              >
                <MessageSquare className="size-3 text-emerald" />
                <span>Agente IA</span>
              </button>
            </div>

            {/* Conteúdo principal da barra direita: Chat do Agente IA ou Painel Analítico + Legenda */}
            {rightTab === "agent" ? (
              <div className="min-h-0 flex-1 overflow-hidden">
                <MapAgentChat
                  messages={agentMessages}
                  isRunning={agentRunning}
                  animatedCursor={animatedCursor}
                  onToggleAnimatedCursor={() => setAnimatedCursor((v) => !v)}
                  backendHealth={backendHealth}
                  onSubmitPrompt={handleSubmitAgentPrompt}
                  onCancelRun={handleCancelAgent}
                />
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto bg-surface">
              {prodesEnabled && prodesAnalytics && (
                <div className="divide-y divide-rule">
                  <div className="space-y-2 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                        PRODES · {prodesYear}
                      </span>
                      <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                        {prodesAnalytics.munsCount} mun.
                      </span>
                    </div>
                    <p className="font-display text-xs font-semibold text-forest">
                      {prodesAnalytics.scopeTitle}
                    </p>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono text-lg font-bold text-forest tabular-nums">
                        {prodesMetric === "pct"
                          ? formatPct(prodesAnalytics.currentVal, 1)
                          : formatKm2(prodesAnalytics.currentVal, 1)}
                      </span>
                      {prodesAnalytics.deltaPct !== null && (
                        <span
                          className={
                            prodesAnalytics.deltaPct > 0
                              ? "font-mono text-[10.5px] font-semibold text-[#C24628] tabular-nums"
                              : "font-mono text-[10.5px] font-semibold text-emerald-deep tabular-nums"
                          }
                        >
                          {prodesAnalytics.deltaPct > 0 ? "+" : ""}
                          {prodesAnalytics.deltaPct.toFixed(1)}% a/a
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[10px] text-ink-muted">
                      {PRODES_METRICS[prodesMetric].label}
                      {prodesAnalytics.shareOfAmzPct !== null
                        ? ` · ${prodesAnalytics.shareOfAmzPct.toFixed(1)}% da Amazônia Legal`
                        : " · todos os biomas na AL"}
                    </p>
                  </div>

                  {/* Top 5 municípios no ano selecionado */}
                  <div className="space-y-2 p-3.5">
                    <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                      Maiores registros ({prodesYear})
                    </span>
                    <ol className="space-y-1.5">
                      {prodesAnalytics.top5.map((item, idx) => (
                        <li key={item.code}>
                          <button
                            type="button"
                            onClick={() => handleSelectState(item.code.slice(0, 2))}
                            className="group flex w-full items-center justify-between gap-2 rounded-[2px] border border-transparent px-1.5 py-1 text-left transition-colors hover:border-rule hover:bg-paper"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className="font-mono text-[10px] text-ink-subtle tabular-nums">
                                0{idx + 1}
                              </span>
                              <span className="truncate text-[11px] font-medium text-forest group-hover:text-emerald-deep">
                                {item.name}
                              </span>
                              <span className="font-mono text-[9.5px] text-ink-subtle">
                                {item.uf}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono text-[10.5px] font-semibold text-forest tabular-nums">
                              {prodesMetric === "pct"
                                ? formatPct(item.value, 1)
                                : formatKm2(item.value, 1)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}

              {estbanEnabled && estbanAnalytics && (
                <EstbanInsightsPanel
                  analytics={estbanAnalytics.panel}
                  bankFilter={estbanBankFilter}
                  threshold={exposureThreshold}
                  onSelectThreshold={setExposureThreshold}
                  onSelectState={handleSelectState}
                />
              )}

              {mdcrEnabled && mdcrAnalytics && (
                <MdcrInsightsPanel
                  analytics={mdcrAnalytics.panel}
                  segmentFilter={mdcrFilter}
                  threshold={mdcrThreshold}
                  onSelectThreshold={setMdcrThreshold}
                  onSelectState={handleSelectState}
                  onOpenAnalyticsStudio={() => {
                    setAnalyticsTab("sensibilidade")
                    setAnalyticsOpen(true)
                  }}
                />
              )}
            </div>

            {/* Legenda cartográfica reorganizada na base da barra direita */}
            <div className="space-y-2.5 border-t border-rule bg-paper/50 p-3.5 font-mono text-[10px] text-ink-muted">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                  Legenda
                </span>
                <span className="text-[9.5px] text-ink-subtle">
                  {prodesEnabled
                    ? "PRODES · IBGE"
                    : estbanEnabled
                      ? "ESTBAN/BCB · PRODES"
                      : mdcrEnabled
                        ? "MDCR/BCB · PRODES"
                        : "Malhas IBGE"}
                </span>
              </div>

              {prodesEnabled && (
                <div className="space-y-1 border-b border-rule pb-2">
                  <span className="block text-[9.5px] text-forest">
                    {PRODES_METRICS[prodesMetric].label} ({PRODES_METRICS[prodesMetric].unit})
                  </span>
                  <div className="grid grid-cols-6 gap-0.5">
                    {PRODES_METRICS[prodesMetric].stops.map((stop) => (
                      <span
                        key={stop.label}
                        title={stop.label}
                        style={{ backgroundColor: stop.color }}
                        className="h-2.5 border border-black/10"
                      />
                    ))}
                  </div>
                  <div className="flex justify-between text-[9px] text-ink-subtle tabular-nums">
                    <span>{PRODES_METRICS[prodesMetric].stops[0].label}</span>
                    <span>
                      {PRODES_METRICS[prodesMetric].stops[
                        PRODES_METRICS[prodesMetric].stops.length - 1
                      ].label}
                    </span>
                  </div>
                </div>
              )}

              {estbanEnabled && estbanMetric !== "exposicao" && (
                <div className="space-y-1 border-b border-rule pb-2">
                  <span className="block text-[9.5px] text-forest">
                    {ESTBAN_METRICS[estbanMetric].label} ({ESTBAN_METRICS[estbanMetric].unit})
                  </span>
                  <div className="grid grid-cols-6 gap-0.5">
                    {(estbanMetric === "pctRural" ? ESTBAN_PCT_STOPS : ESTBAN_SALDO_STOPS).map(
                      (stop) => (
                        <span
                          key={stop.label}
                          title={stop.label}
                          style={{ backgroundColor: stop.color }}
                          className="h-2.5 border border-black/10"
                        />
                      )
                    )}
                  </div>
                  <div className="flex justify-between text-[9px] text-ink-subtle tabular-nums">
                    <span>
                      {(estbanMetric === "pctRural" ? ESTBAN_PCT_STOPS : ESTBAN_SALDO_STOPS)[0]
                        .label}
                    </span>
                    <span>
                      {
                        (estbanMetric === "pctRural" ? ESTBAN_PCT_STOPS : ESTBAN_SALDO_STOPS)[5]
                          .label
                      }
                    </span>
                  </div>
                </div>
              )}

              {estbanEnabled && estbanMetric === "exposicao" && (
                <div className="space-y-1.5 border-b border-rule pb-2 text-[9.5px]">
                  <span className="block text-forest">
                    Crédito × PRODES ({EXPOSURE_THRESHOLDS[exposureThreshold].label})
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 border border-black/15 bg-[#C24628]" />
                    Saldo rural exposto ao desmatamento
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 border border-black/15 bg-[#5BB8A5]" />
                    Saldo rural abaixo do limiar
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 border border-black/15 bg-[#F5F6F2]" />
                    Sem agência / saldo rural na ESTBAN
                  </span>
                </div>
              )}

              {mdcrEnabled && mdcrMetric !== "exposicao" && (
                <div className="space-y-1 border-b border-rule pb-2">
                  <span className="block text-[9.5px] text-forest">
                    {MDCR_METRICS[mdcrMetric].label} ({MDCR_METRICS[mdcrMetric].unit})
                  </span>
                  <div className="grid grid-cols-6 gap-0.5">
                    {(mdcrMetric === "pecuaria" ? MDCR_PECUARIA_STOPS : MDCR_VOLUME_STOPS).map(
                      (stop) => (
                        <span
                          key={stop.label}
                          title={stop.label}
                          style={{ backgroundColor: stop.color }}
                          className="h-2.5 border border-black/10"
                        />
                      )
                    )}
                  </div>
                  <div className="flex justify-between text-[9px] text-ink-subtle tabular-nums">
                    <span>
                      {(mdcrMetric === "pecuaria" ? MDCR_PECUARIA_STOPS : MDCR_VOLUME_STOPS)[0]
                        .label}
                    </span>
                    <span>
                      {(mdcrMetric === "pecuaria" ? MDCR_PECUARIA_STOPS : MDCR_VOLUME_STOPS)[5]
                        .label}
                    </span>
                  </div>
                </div>
              )}

              {mdcrEnabled && mdcrMetric === "exposicao" && (
                <div className="space-y-1.5 border-b border-rule pb-2 text-[9.5px]">
                  <span className="block text-forest">
                    MDCR × PRODES ({MDCR_EXPOSURE_THRESHOLDS[mdcrThreshold].label})
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 border border-black/15 bg-[#C24628]" />
                    Fluxo MDCR exposto ao desmatamento
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 border border-black/15 bg-[#5BB8A5]" />
                    Fluxo MDCR abaixo do limiar
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 border border-black/15 bg-[#F5F6F2]" />
                    Sem contratação no recorte
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                {highlightAmazonia && (
                  <span className="inline-flex items-center gap-2 text-forest">
                    <span className="h-[2.5px] w-4 shrink-0 bg-[#EAB308]" />
                    Amazônia Legal (limite municipal)
                  </span>
                )}
                <span className="inline-flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-[1px] border border-[#BCC6BF] bg-surface" />
                  Território em foco
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-[1px] border border-[#D4DBD6] bg-[#EEF1EE]" />
                  Estados vizinhos
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-[1px] border border-forest bg-emerald" />
                  Região selecionada / cursor
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setAnalyticsTab("pareto")
                  setAnalyticsOpen(true)
                }}
                className="mt-1 flex w-full items-center justify-between rounded-[2px] border border-rule-strong bg-surface px-2.5 py-1.5 font-mono text-[10px] font-medium text-forest transition-colors hover:border-forest hover:bg-emerald-tint"
              >
                <span className="inline-flex items-center gap-1.5">
                  <BarChart3 className="size-3 text-emerald-deep" />
                  <span>Curva de Pareto &amp; MDCR</span>
                </span>
                <span className="text-[9px] text-ink-subtle">Shift+A</span>
              </button>
            </div>
              </>
            )}
          </aside>
        )}
      </div>

      {/* Estúdio Analítico sob demanda (Curva de Pareto + MDCR × ESTBAN) */}
      <AnalyticsStudioModal
        open={analyticsOpen}
        activeTab={analyticsTab}
        onChangeTab={setAnalyticsTab}
        onClose={() => setAnalyticsOpen(false)}
        onFocusStateOnMap={(uf) => {
          const stMeta = BRAZIL_STATES.find((s) => s.uf === uf)
          if (stMeta) handleSelectState(stMeta.code)
        }}
      />

      {/* Overlay do cursor guiado do Agente IA */}
      <GhostCursorOverlay state={ghostCursor} />
    </div>
  )
}
