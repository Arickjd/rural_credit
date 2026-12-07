import { BRAZIL_STATES } from "@/data/brazilStates"
import type { EstbanBankFilter, EstbanMetric, ExposureThreshold } from "@/lib/estban"
import type { ProdesMetric } from "@/lib/prodes"

export type ActiveMapLayer = "none" | "prodes" | "estban"

export type AgentActionName =
  | "set_layer"
  | "set_prodes_metric"
  | "set_estban_metric"
  | "set_bank_filter"
  | "set_exposure_threshold"
  | "select_state"
  | "set_highlight_amazonia"
  | "set_year"
  | "play_timeline"
  | "recenter"

export interface AgentStep {
  action: AgentActionName
  label: string
  layer?: ActiveMapLayer | null
  metric?: ProdesMetric | EstbanMetric | null
  filter?: EstbanBankFilter | null
  threshold?: ExposureThreshold | null
  uf?: string | null
  enabled?: boolean | null
  year?: number | null
  startYear?: number | null
  endYear?: number | null
  speed?: 1 | 2 | null
}

export interface AgentPlanResponse {
  mode: "llm" | "local"
  model: string
  reply: string
  steps: AgentStep[]
  followUps?: string[]
  warning?: string
}

export interface AgentBackendHealth {
  reachable: boolean
  aiConfigured: boolean
  model: string
  providerHost: string
}

export interface MapRuntimeState {
  activeLayer: ActiveMapLayer
  selectedUf: string | null
  highlightAmazonia: boolean
  prodesMetric: ProdesMetric
  estbanMetric: EstbanMetric
  estbanBankFilter: EstbanBankFilter
  exposureThreshold: ExposureThreshold
  year: number
}

export type StepExecState = "pending" | "running" | "done" | "cancelled"

export interface LiveReadout {
  title: string
  primaryValue: string
  secondaryNote: string
}

export interface AgentChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  mode?: "llm" | "local"
  model?: string
  steps?: Array<{ step: AgentStep; status: StepExecState }>
  readout?: LiveReadout
  followUps?: string[]
  warning?: string
}

export const SUGGESTED_PROMPTS: string[] = [
  "Mostrar exposição do crédito rural (≥ 50 km²) no Pará em 2022",
  "Simular evolução do desmatamento PRODES (2014–2023) em Mato Grosso",
  "Filtrar bancos privados na Amazônia Legal em 2023",
  "Ver desmatamento acumulado no Maranhão em 2023",
]

function stripAccents(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

function detectUfFromMessage(norm: string): string | null {
  for (const st of BRAZIL_STATES) {
    const cleanName = stripAccents(st.name)
    if (new RegExp(`\\b${cleanName}\\b`, "i").test(norm)) {
      return st.uf
    }
  }
  const safeAcronyms = new Set([
    "PA",
    "MT",
    "AM",
    "RO",
    "AC",
    "AP",
    "RR",
    "TO",
    "SP",
    "MG",
    "RJ",
    "BA",
    "GO",
    "RS",
    "PR",
    "SC",
    "CE",
    "PE",
    "DF",
  ])
  for (const st of BRAZIL_STATES) {
    if (!safeAcronyms.has(st.uf)) continue
    if (new RegExp(`\\b${st.uf.toLowerCase()}\\b`).test(norm)) {
      return st.uf
    }
  }
  return null
}

/** Fallback local determinístico (funciona mesmo sem o backend Python rodando) */
export function buildLocalFallbackPlan(
  message: string,
  state: MapRuntimeState
): AgentPlanResponse {
  const norm = stripAccents(message)
  const steps: AgentStep[] = []

  const wantsProdes = /(prodes|desmat|corte raso|florest)/.test(norm)
  const wantsEstban = /(estban|credito|banco|agencia|expos|carteira|financi)/.test(norm)
  const wantsExposure = /(expos|cruz|limiar|sensibil)/.test(norm)
  const wantsPlay = /(evoluc|play|anim|ao longo|simula)/.test(norm)
  const wantsReset = /(brasil todo|todos os estados|limpar|reset)/.test(norm)

  const uf = detectUfFromMessage(norm)
  const stateObj = uf ? BRAZIL_STATES.find((s) => s.uf === uf) : null
  const yearMatches = Array.from(norm.matchAll(/\b(201[3-9]|202[0-3])\b/g)).map((m) =>
    Number(m[1])
  )
  const targetYear = yearMatches.length > 0 ? yearMatches[yearMatches.length - 1] : null
  const startYear = yearMatches.length >= 2 ? yearMatches[0] : null

  if (wantsReset) {
    steps.push(
      { action: "set_layer", layer: "none", label: "Limpar camadas temáticas" },
      { action: "select_state", uf: null, label: "Voltar à visão geral" },
      { action: "set_highlight_amazonia", enabled: false, label: "Exibir Brasil (27 UFs)" }
    )
    return {
      mode: "local",
      model: "motor-local",
      reply:
        "Restaurei o mapa para a visão completa do Brasil (27 UFs), sem camadas temáticas ativas.",
      steps,
      followUps: SUGGESTED_PROMPTS.slice(0, 2),
    }
  }

  let nextLayer: ActiveMapLayer = state.activeLayer
  if (wantsEstban || wantsExposure) {
    nextLayer = "estban"
    steps.push({
      action: "set_layer",
      layer: "estban",
      label: "Ativar Crédito Rural · ESTBAN",
    })
    if (wantsExposure) {
      steps.push({
        action: "set_estban_metric",
        metric: "exposicao",
        label: "Selecionar Exposição × PRODES",
      })
      if (norm.includes("50") || norm.includes("critico") || norm.includes("severo")) {
        steps.push({
          action: "set_exposure_threshold",
          threshold: "ge50",
          label: "Aplicar limiar ≥ 50 km²",
        })
      } else if (norm.includes("> 0") || norm.includes(">0") || norm.includes("qualquer")) {
        steps.push({
          action: "set_exposure_threshold",
          threshold: "gt0",
          label: "Aplicar limiar > 0 km²",
        })
      } else {
        steps.push({
          action: "set_exposure_threshold",
          threshold: "ge10",
          label: "Aplicar limiar ≥ 10 km²",
        })
      }
    } else if (norm.includes("carteira") || norm.includes("%") || norm.includes("participacao")) {
      steps.push({
        action: "set_estban_metric",
        metric: "pctRural",
        label: "Selecionar % Rural na Carteira",
      })
    } else {
      steps.push({
        action: "set_estban_metric",
        metric: "saldo",
        label: "Selecionar Saldo de Crédito Rural",
      })
    }

    if (norm.includes("privad")) {
      steps.push({
        action: "set_bank_filter",
        filter: "privado",
        label: "Filtrar Bancos Privados",
      })
    } else if (norm.includes("public")) {
      steps.push({
        action: "set_bank_filter",
        filter: "publico",
        label: "Filtrar Bancos Públicos",
      })
    } else {
      steps.push({
        action: "set_bank_filter",
        filter: "todos",
        label: "Considerar todos os bancos",
      })
    }
  } else if (wantsProdes) {
    nextLayer = "prodes"
    steps.push({
      action: "set_layer",
      layer: "prodes",
      label: "Ativar Desmatamento · PRODES",
    })
    if (norm.includes("acumulad") || norm.includes("estoque")) {
      steps.push({
        action: "set_prodes_metric",
        metric: "acum",
        label: "Selecionar Desmatamento acumulado",
      })
    } else if (norm.includes("%") || norm.includes("percent") || norm.includes("area")) {
      steps.push({
        action: "set_prodes_metric",
        metric: "pct",
        label: "Selecionar % da área desmatada",
      })
    } else {
      steps.push({
        action: "set_prodes_metric",
        metric: "inc",
        label: "Selecionar Incremento anual",
      })
    }
  }

  if (stateObj) {
    steps.push({
      action: "select_state",
      uf: stateObj.uf,
      label: `Aproximar em ${stateObj.name} (${stateObj.uf})`,
    })
  } else if (norm.includes("amazonia")) {
    steps.push(
      { action: "set_highlight_amazonia", enabled: true, label: "Destacar Amazônia Legal" },
      { action: "select_state", uf: null, label: "Enquadrar 9 estados da Amazônia Legal" }
    )
  }

  if (nextLayer !== "none") {
    if (wantsPlay) {
      const fromY = startYear ?? 2014
      const toY = targetYear ?? 2023
      steps.push({
        action: "play_timeline",
        startYear: fromY,
        endYear: toY,
        speed: 2,
        label: `Reproduzir evolução ${fromY}–${toY}`,
      })
    } else if (targetYear !== null) {
      steps.push({
        action: "set_year",
        year: targetYear,
        label: `Selecionar ano ${targetYear}`,
      })
    }
  }

  if (steps.length === 0) {
    return {
      mode: "local",
      model: "motor-local",
      reply:
        "Posso controlar as camadas PRODES e ESTBAN, filtros de bancos, limiares de exposição (>0, ≥10, ≥50 km²), zoom por estado e linha do tempo. Experimente um pedido como os exemplos abaixo.",
      steps: [],
      followUps: SUGGESTED_PROMPTS.slice(0, 3),
    }
  }

  const scopeDesc = stateObj ? `${stateObj.name} (${stateObj.uf})` : "a Amazônia Legal"
  return {
    mode: "local",
    model: "motor-local",
    reply: `Configurei a visualização para ${scopeDesc}. A leitura numérica auditada da tela está resumida abaixo (exposição municipal não implica causalidade).`,
    steps,
    followUps: [
      "Testar sensibilidade com limiar ≥ 50 km²",
      "Reproduzir evolução temporal 2014–2023",
    ],
  }
}

export async function checkAgentBackendHealth(): Promise<AgentBackendHealth> {
  try {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 2500)
    const res = await fetch("/api/health", { signal: controller.signal })
    window.clearTimeout(timer)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as {
      ok?: boolean
      aiConfigured?: boolean
      model?: string
      providerHost?: string
    }
    return {
      reachable: Boolean(data.ok),
      aiConfigured: Boolean(data.aiConfigured),
      model: data.model ?? "local-parser",
      providerHost: data.providerHost ?? "local",
    }
  } catch {
    return {
      reachable: false,
      aiConfigured: false,
      model: "motor-local",
      providerHost: "local",
    }
  }
}

export async function requestAgentPlan(
  message: string,
  state: MapRuntimeState,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  sessionId?: string
): Promise<AgentPlanResponse> {
  try {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 35_000)
    const res = await fetch("/api/agent/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, state, history, sessionId }),
      signal: controller.signal,
    })
    window.clearTimeout(timer)

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    return (await res.json()) as AgentPlanResponse
  } catch {
    return buildLocalFallbackPlan(message, state)
  }
}
