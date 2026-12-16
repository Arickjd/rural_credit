import { CONFIG } from "@/config"
import { BRAZIL_STATES } from "@/data/brazilStates"
import type { EstbanBankFilter, EstbanMetric, ExposureThreshold } from "@/lib/estban"
import type {
  MdcrExposureThreshold,
  MdcrMetric,
  MdcrSegmentFilter,
} from "@/lib/mdcr"
import type { AnalyticsTabId } from "@/lib/mdcrAnalytics"
import type { ProdesMetric } from "@/lib/prodes"

export type ActiveMapLayer = "none" | "prodes" | "estban" | "mdcr"

export type AgentActionName =
  | "set_layer"
  | "set_prodes_metric"
  | "set_estban_metric"
  | "set_mdcr_metric"
  | "set_mdcr_filter"
  | "set_bank_filter"
  | "set_exposure_threshold"
  | "select_state"
  | "set_highlight_amazonia"
  | "set_year"
  | "play_timeline"
  | "recenter"
  | "open_analytics"
  | "close_analytics"

export interface AgentStep {
  action: AgentActionName
  label: string
  layer?: ActiveMapLayer | null
  metric?: ProdesMetric | EstbanMetric | MdcrMetric | null
  filter?: EstbanBankFilter | MdcrSegmentFilter | null
  threshold?: ExposureThreshold | MdcrExposureThreshold | null
  uf?: string | null
  enabled?: boolean | null
  year?: number | null
  startYear?: number | null
  endYear?: number | null
  speed?: 1 | 2 | null
  tab?: AnalyticsTabId | null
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
  mdcrMetric?: MdcrMetric
  mdcrFilter?: MdcrSegmentFilter
  exposureThreshold: ExposureThreshold | MdcrExposureThreshold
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
  "Abrir Curva de Pareto e mostrar concentração do crédito exposto",
  "Comparar exposição MDCR vs. ESTBAN e referência da CPI (36%)",
  "Analisar exposição por finalidade, pecuária vs. agrícola e produtos",
  "Mostrar avanço das fontes livres/LCA e cooperativas na Amazônia Legal",
  "Mostrar exposição do crédito rural (≥ 50 km²) no Pará em 2022",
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

  const wantsCloseAnalytics = /(fechar (janela|modal|estudio|grafico|pareto)|voltar ao mapa)/.test(norm)
  const wantsPareto = /(pareto|concentracao|top 10|top 50|top 100|top 15|poucos municipios)/.test(norm)
  const wantsSensComp = /(mdcr.*estban|estban.*mdcr|comparar.*base|cpi|36%|0,25|0\.25|janela.*3|sensibilidade completa)/.test(norm)
  const wantsFinalidade = /(finalidade|custeio|investimento|comercializacao|industrializacao|pecuaria|agricola|produto|bovino|soja)/.test(norm)
  const wantsPorte = /(porte|pronaf|pronamp|abc|renovagro|faixa de valor|pequeno|medio|grande|empresarial)/.test(norm)
  const wantsCoop = /(cooperativa|sicredi|sicoob|segmento|instituic.*mdcr|fatia de mercado)/.test(norm)
  const wantsFontesBioma = /(lca|fonte.*livre|nao controlada|cmn 5\.?193|cerrado|bioma)/.test(norm)

  if (wantsCloseAnalytics) {
    return {
      mode: "local",
      model: "motor-local",
      reply: "Fechei o Estúdio Analítico e retornei ao mapa interativo.",
      steps: [{ action: "close_analytics", label: "Fechar Estúdio Analítico" }],
      followUps: SUGGESTED_PROMPTS.slice(0, 2),
    }
  }

  const analyticsTab: AnalyticsTabId | null = wantsPareto
    ? "pareto"
    : wantsSensComp
      ? "sensibilidade"
      : wantsFinalidade
        ? "finalidade"
        : wantsPorte
          ? "porte"
          : wantsCoop
            ? "instituicoes"
            : wantsFontesBioma
              ? "fontes_bioma"
              : null

  const wantsMdcrMap =
    /(camada mdcr|mdcr no mapa|fluxo mdcr|credito.*empreendimento)/.test(norm) ||
    (norm.includes("mdcr") &&
      !wantsSensComp &&
      (Boolean(detectUfFromMessage(norm)) || /\b20(1[4-9]|2[0-3])\b/.test(norm) || /(mapa|exposicao|pecuaria|custeio|investimento)/.test(norm)))

  if (analyticsTab && !wantsMdcrMap) {
    const tabReplies: Record<AnalyticsTabId, string> = {
      pareto:
        "Abri a Curva de Pareto (2014–2023): os Top 50 municípios (6,5% da Amazônia Legal) concentram 51,4% do crédito MDCR exposto (≥ 10 km²) e 47,3% do desmatamento; os Top 100 concentram 71,8% do crédito exposto e 63,3% do desmatamento.",
      sensibilidade:
        "Abri a comparação MDCR (empreendimento, 769 mun.) vs. ESTBAN (agência, 427 mun.) em 7 critérios de sensibilidade frente à referência da CPI (36% no CAR): em ≥ 10 km²/ano, o MDCR marca 57,5% contra 46,8% na ESTBAN (capturando 91% do desmatamento).",
      finalidade:
        "Abri a análise de Finalidade, Atividade e Produtos (MDCR 2014–2023): Custeio (59,3%) e Investimento (57,8%) lideram a exposição ≥ 10 km²; no critério relativo (≥ 0,25% área), Pecuária (48,4%) supera Agrícola (43,9%).",
      porte:
        "Abri a análise de Porte e Faixas de Valor: crédito empresarial sem programa concentra 73,4% do volume (R$ 282,2 bi; 57,7% exposto), Pronaf tem 9,7% (55,2% exposto) e Linhas Verdes ABC/Renovagro (2,0%) atuam em 62,7% de municípios expostos.",
      instituicoes:
        "Abri a visão institucional combinada: no MDCR (9 UFs), bancos públicos respondem por 65,5%, privados por 20,0% e cooperativas por 14,5% — fatia relevante que a ESTBAN por agência não enxerga.",
      fontes_bioma:
        "Abri Fontes de Recursos e Biomas: fontes não controladas/LCA saltaram de 11,7% (2014) para 51,1% (2023) — justamente a fatia excluída das travas PRODES da Res. CMN 5.193/2024; o Cerrado na Amazônia Legal responde por 48,0% do crédito e 32,4% do desmatamento.",
    }
    const tabLabels: Record<AnalyticsTabId, string> = {
      pareto: "Abrir Curva de Pareto",
      sensibilidade: "Abrir Sensibilidade & MDCR vs. ESTBAN",
      finalidade: "Abrir Finalidade & Produtos",
      porte: "Abrir Porte & Faixas",
      instituicoes: "Abrir Bancos & Cooperativas",
      fontes_bioma: "Abrir Fontes LCA & Biomas",
    }
    return {
      mode: "local",
      model: "motor-local",
      reply: tabReplies[analyticsTab],
      steps: [{ action: "open_analytics", tab: analyticsTab, label: tabLabels[analyticsTab] }],
      followUps: [
        "Comparar exposição MDCR vs. ESTBAN e referência da CPI (36%)",
        "Mostrar avanço das fontes livres/LCA e cooperativas na Amazônia Legal",
      ],
    }
  }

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
  if (wantsMdcrMap) {
    nextLayer = "mdcr"
    steps.push({
      action: "set_layer",
      layer: "mdcr",
      label: "Ativar Crédito Rural · MDCR",
    })
    if (wantsExposure) {
      steps.push({
        action: "set_mdcr_metric",
        metric: "exposicao",
        label: "Selecionar Exposição × PRODES (MDCR)",
      })
      if (norm.includes("0,25") || norm.includes("0.25") || norm.includes("relativ")) {
        steps.push({
          action: "set_exposure_threshold",
          threshold: "pct025",
          label: "Aplicar limiar ≥ 0,25% área",
        })
      } else if (norm.includes("50") || norm.includes("critico")) {
        steps.push({
          action: "set_exposure_threshold",
          threshold: "ge50",
          label: "Aplicar limiar ≥ 50 km²",
        })
      } else if (norm.includes("> 0") || norm.includes(">0")) {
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
    } else if (norm.includes("% pecuaria") || norm.includes("participacao pecuaria")) {
      steps.push({
        action: "set_mdcr_metric",
        metric: "pecuaria",
        label: "Selecionar % Pecuária no Fluxo",
      })
    } else {
      steps.push({
        action: "set_mdcr_metric",
        metric: "volume",
        label: "Selecionar Fluxo Contratado MDCR",
      })
    }

    if (norm.includes("custeio")) {
      steps.push({ action: "set_mdcr_filter", filter: "custeio", label: "Filtrar Custeio" })
    } else if (norm.includes("investimento")) {
      steps.push({ action: "set_mdcr_filter", filter: "investimento", label: "Filtrar Investimento" })
    } else if (norm.includes("pecuaria")) {
      steps.push({ action: "set_mdcr_filter", filter: "pecuaria", label: "Filtrar Pecuária" })
    } else if (norm.includes("agricola")) {
      steps.push({ action: "set_mdcr_filter", filter: "agricola", label: "Filtrar Agrícola" })
    }
  } else if (wantsEstban || wantsExposure) {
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
    const res = await fetch(`${CONFIG.links.apiOrigin}/api/health`, { signal: controller.signal })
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
    const res = await fetch(`${CONFIG.links.apiOrigin}/api/agent/plan`, {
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
