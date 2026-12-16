import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import {
  AlertTriangle,
  BarChart3,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react"

import {
  ANALYTICS_TABS,
  loadMdcrAnalyticsData,
  type AnalyticsTabId,
  type MdcrAnalyticsDataset,
} from "@/lib/mdcrAnalytics"
import { cn } from "@/lib/utils"

interface AnalyticsStudioModalProps {
  open: boolean
  activeTab: AnalyticsTabId
  onChangeTab: (tab: AnalyticsTabId) => void
  onClose: () => void
  onFocusStateOnMap?: (uf: string) => void
}

function fmtPt(val: number | null | undefined, digits = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—"
  return val.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function AnalyticsStudioModal({
  open,
  activeTab,
  onChangeTab,
  onClose,
  onFocusStateOnMap,
}: AnalyticsStudioModalProps) {
  const [data, setData] = useState<MdcrAnalyticsDataset | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!open || data) return
    setLoading(true)
    setError(null)
    loadMdcrAnalyticsData()
      .then((d) => setData(d))
      .catch((err) => setError(err instanceof Error ? err.message : "Erro ao carregar análises."))
      .finally(() => setLoading(false))
  }, [open, data])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open, onClose])

  if (!open || typeof document === "undefined") return null

  const currentTabMeta =
    ANALYTICS_TABS.find((t) => t.id === activeTab) ?? ANALYTICS_TABS[0]

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Estúdio Analítico PICD — Curva de Pareto e Análises MDCR × ESTBAN"
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-forest/35 backdrop-blur-[2px] transition-all",
        expanded ? "p-2 sm:p-3" : "p-3 sm:p-6"
      )}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={cn(
          "flex flex-col overflow-hidden rounded-[3px] border border-rule-strong bg-surface shadow-2xl transition-all",
          expanded
            ? "h-[95dvh] w-full max-w-[1440px]"
            : "h-[88dvh] w-full max-w-[1180px]"
        )}
      >
        {/* Cabeçalho da janela */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-rule bg-paper px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-[2px] border border-forest bg-forest text-emerald">
              <BarChart3 className="size-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-sm font-bold text-forest sm:text-[15px]">
                  Estúdio Analítico · MDCR × ESTBAN × PRODES
                </h2>
                <span className="hidden rounded-[2px] border border-emerald/40 bg-emerald-tint px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-emerald-deep sm:inline-block">
                  2014–2023 · 772 MUN.
                </span>
              </div>
              <p className="truncate font-mono text-[10px] text-ink-muted">
                {currentTabMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? "Restaurar janela" : "Expandir janela"}
              aria-label={expanded ? "Restaurar janela" : "Expandir janela"}
              className="inline-flex size-7 items-center justify-center rounded-[2px] border border-rule bg-surface text-ink-muted transition-colors hover:border-forest hover:text-forest"
            >
              {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </button>
            <button
              type="button"
              data-agent-target="close-analytics-studio"
              onClick={onClose}
              aria-label="Fechar Estúdio Analítico"
              className="inline-flex h-7 items-center gap-1 rounded-[2px] border border-rule bg-surface px-2 font-mono text-[10.5px] text-ink-muted transition-colors hover:border-forest hover:bg-forest hover:text-white"
            >
              <X className="size-3.5" />
              <span className="hidden sm:inline">Fechar</span>
            </button>
          </div>
        </header>

        {/* Barra de abas analíticas */}
        <nav
          role="tablist"
          aria-label="Seções do Estúdio Analítico"
          className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-rule bg-surface px-4 py-1.5 sm:px-5"
        >
          {ANALYTICS_TABS.map((tab) => {
            const selected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-agent-target={`analytics-tab-${tab.id}`}
                onClick={() => onChangeTab(tab.id)}
                className={cn(
                  "shrink-0 rounded-[2px] border px-2.5 py-1.5 font-mono text-[11px] font-medium transition-colors",
                  selected
                    ? "border-forest bg-forest text-white"
                    : "border-transparent bg-paper/70 text-ink-muted hover:border-rule-strong hover:text-forest"
                )}
              >
                {tab.label}
              </button>
            )
          })}
        </nav>

        {/* Conteúdo rolável da aba ativa */}
        <div className="editorial-scroll flex-1 overflow-y-auto bg-paper/50 p-4 sm:p-5">
          {loading && (
            <div className="flex h-64 items-center justify-center gap-2 font-mono text-xs text-ink-muted">
              <Loader2 className="size-4 animate-spin text-emerald-deep" />
              <span>Carregando análises auditadas MDCR × ESTBAN × PRODES...</span>
            </div>
          )}

          {error && (
            <div className="rounded-[2px] border border-[#C24628]/40 bg-[#FDF6F3] p-4 font-mono text-xs text-[#9C351C]">
              {error}
            </div>
          )}

          {data && !loading && (
            <div className="space-y-4">
              {activeTab === "pareto" && (
                <ParetoTab data={data} onFocusStateOnMap={onFocusStateOnMap} onClose={onClose} />
              )}
              {activeTab === "sensibilidade" && <SensibilidadeTab data={data} />}
              {activeTab === "finalidade" && <FinalidadeTab data={data} />}
              {activeTab === "porte" && <PorteTab data={data} />}
              {activeTab === "instituicoes" && <InstituicoesTab data={data} />}
              {activeTab === "fontes_bioma" && <FontesBiomasTab data={data} />}
            </div>
          )}
        </div>

        {/* Rodapé com guardrails metodológicos */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-rule bg-surface px-4 py-2 font-mono text-[10px] text-ink-subtle sm:px-5">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="size-3 shrink-0 text-[#C24628]" />
            <span>
              Leitura descritiva de <strong>exposição territorial municipal</strong> (valores nominais R$; exposição ≠ causalidade; ESTBAN = estoque agência, MDCR = fluxo empreendimento).
            </span>
          </div>
          {data && (
            <span className="tabular-nums text-ink-muted">
              MDCR AL: R$ {fmtPt(data.meta.mdcrVolumeProdes1423Bi, 2)} bi · {data.meta.municipiosAtivosMDCR}/{data.meta.municipiosTotalAL} mun.
            </span>
          )}
        </footer>
      </div>
    </div>,
    document.body
  )
}

/* ============================================================================
 * ABA 1: CURVA DE PARETO & CONCENTRAÇÃO ESPACIAL
 * ========================================================================== */

function ParetoTab({
  data,
  onFocusStateOnMap,
  onClose,
}: {
  data: MdcrAnalyticsDataset
  onFocusStateOnMap?: (uf: string) => void
  onClose: () => void
}) {
  const [rankingMode, setRankingMode] = useState<"cred" | "desm">("cred")
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const { curva, marcos, top15CreditoExposto, top15Desmatamento, totalMunicipios } = data.pareto

  const W = 560
  const H = 300
  const pad = { top: 20, right: 20, bottom: 42, left: 46 }
  const iw = W - pad.left - pad.right
  const ih = H - pad.top - pad.bottom

  const xScale = (pct: number) => pad.left + (pct / 100) * iw
  const yScale = (pct: number) => pad.top + ih - (pct / 100) * ih

  const credPath = curva
    .map((pt, i) => `${i === 0 ? "M" : "L"}${xScale(pt.pctMuns).toFixed(1)},${yScale(pt.credExpPct).toFixed(1)}`)
    .join(" ")
  const desmPath = curva
    .map((pt, i) => `${i === 0 ? "M" : "L"}${xScale(pt.pctMuns).toFixed(1)},${yScale(pt.desmPct).toFixed(1)}`)
    .join(" ")

  const credArea = `${credPath} L${xScale(100).toFixed(1)},${yScale(0).toFixed(1)} L${xScale(0).toFixed(1)},${yScale(0).toFixed(1)} Z`
  const hoveredPt = hoverIdx !== null ? curva[hoverIdx] : null
  const tableRows = rankingMode === "cred" ? top15CreditoExposto : top15Desmatamento

  return (
    <div className="space-y-4">
      {/* Marcos de Concentração (Top 10, 25, 50, 100, 200) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {marcos.map((m) => (
          <div
            key={m.k}
            className="rounded-[2px] border border-rule bg-surface p-2.5"
          >
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[10.5px] font-bold text-forest">
                Top {m.k} mun.
              </span>
              <span className="font-mono text-[9.5px] text-ink-subtle tabular-nums">
                {fmtPt(m.pctMuns, 1)}% dos {totalMunicipios}
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <div>
                <span className="block font-mono text-[9px] uppercase text-ink-subtle">
                  Créd. exposto
                </span>
                <span className="font-mono text-sm font-bold text-[#C24628] tabular-nums">
                  {fmtPt(m.credExpPct, 1)}%
                </span>
              </div>
              <div className="text-right">
                <span className="block font-mono text-[9px] uppercase text-ink-subtle">
                  Desmatamento
                </span>
                <span className="font-mono text-sm font-bold text-[#1E7868] tabular-nums">
                  {fmtPt(m.desmPct, 1)}%
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Gráfico SVG Curva de Pareto + Tabela Top 15 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-[2px] border border-rule bg-surface p-4 lg:col-span-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xs font-bold text-forest">
                Curva de Pareto — Concentração nos 772 municípios (2014–2023)
              </h3>
              <p className="font-mono text-[10px] text-ink-muted">
                Passe o cursor sobre a curva para inspecionar o ponto exato de concentração
              </p>
            </div>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
            {/* Gridlines */}
            {[0, 20, 40, 60, 80, 100].map((v) => (
              <g key={v}>
                <line
                  x1={pad.left}
                  y1={yScale(v)}
                  x2={W - pad.right}
                  y2={yScale(v)}
                  stroke="#E5E7EB"
                  strokeDasharray={v === 0 ? undefined : "2 3"}
                />
                <text
                  x={pad.left - 8}
                  y={yScale(v) + 3}
                  textAnchor="end"
                  className="fill-[#64748B] font-mono text-[9.5px]"
                >
                  {v}%
                </text>
                <line
                  x1={xScale(v)}
                  y1={pad.top}
                  x2={xScale(v)}
                  y2={H - pad.bottom}
                  stroke="#F1F5F9"
                />
                <text
                  x={xScale(v)}
                  y={H - pad.bottom + 14}
                  textAnchor="middle"
                  className="fill-[#64748B] font-mono text-[9.5px]"
                >
                  {v}%
                </text>
              </g>
            ))}

            {/* Linha de igualdade (distribuição uniforme) */}
            <line
              x1={xScale(0)}
              y1={yScale(0)}
              x2={xScale(100)}
              y2={yScale(100)}
              stroke="#94A3B8"
              strokeWidth={1.2}
              strokeDasharray="4 4"
            />

            {/* Área sutil sob crédito exposto */}
            <path d={credArea} fill="#C24628" fillOpacity={0.08} />

            {/* Curva Desmatamento PRODES */}
            <path d={desmPath} fill="none" stroke="#1E7868" strokeWidth={2.2} />

            {/* Curva Crédito MDCR Exposto (>= 10 km²) */}
            <path d={credPath} fill="none" stroke="#C24628" strokeWidth={2.6} />

            {/* Pontos dos marcos Top 10, 50, 100 */}
            {marcos
              .filter((m) => [10, 50, 100].includes(m.k))
              .map((m) => (
                <g key={m.k}>
                  <circle
                    cx={xScale(m.pctMuns)}
                    cy={yScale(m.credExpPct)}
                    r={4}
                    fill="#C24628"
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                  <text
                    x={xScale(m.pctMuns) + 7}
                    y={yScale(m.credExpPct) + (m.k === 10 ? 3 : -5)}
                    className="fill-[#9C351C] font-mono text-[9.5px] font-semibold"
                  >
                    Top {m.k}: {fmtPt(m.credExpPct, 1)}%
                  </text>
                </g>
              ))}

            {/* Alvos invisíveis de hover */}
            {curva.map((pt, idx) => (
              <circle
                key={pt.k}
                cx={xScale(pt.pctMuns)}
                cy={yScale(pt.credExpPct)}
                r={9}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            ))}

            {/* Linha vertical de hover */}
            {hoveredPt && (
              <g>
                <line
                  x1={xScale(hoveredPt.pctMuns)}
                  y1={pad.top}
                  x2={xScale(hoveredPt.pctMuns)}
                  y2={H - pad.bottom}
                  stroke="#122517"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                <circle
                  cx={xScale(hoveredPt.pctMuns)}
                  cy={yScale(hoveredPt.credExpPct)}
                  r={4.5}
                  fill="#C24628"
                  stroke="#FFF"
                  strokeWidth={1.5}
                />
                <circle
                  cx={xScale(hoveredPt.pctMuns)}
                  cy={yScale(hoveredPt.desmPct)}
                  r={4}
                  fill="#1E7868"
                  stroke="#FFF"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* Rótulos dos eixos */}
            <text
              x={pad.left + iw / 2}
              y={H - 6}
              textAnchor="middle"
              className="fill-[#475569] font-mono text-[10px]"
            >
              % acumulada dos municípios (ordenados do maior ao menor)
            </text>
          </svg>

          {/* Legenda + leitura do ponto sob hover */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2 font-mono text-[10px]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-forest">
                <span className="h-0.5 w-3.5 bg-[#C24628]" />
                Crédito MDCR exposto (≥ 10 km²)
              </span>
              <span className="inline-flex items-center gap-1.5 text-forest">
                <span className="h-0.5 w-3.5 bg-[#1E7868]" />
                Desmatamento PRODES (km²)
              </span>
            </div>
            {hoveredPt && (
              <span className="rounded-[2px] border border-forest/20 bg-paper px-2 py-0.5 text-forest tabular-nums">
                Top {hoveredPt.k} ({fmtPt(hoveredPt.pctMuns, 1)}%):{" "}
                <strong className="text-[#C24628]">{fmtPt(hoveredPt.credExpPct, 1)}% créd.</strong> ·{" "}
                <strong className="text-[#1E7868]">{fmtPt(hoveredPt.desmPct, 1)}% desm.</strong>
              </span>
            )}
          </div>
        </div>

        {/* Tabela Top 15 Municípios (alternável Crédito Exposto vs. Desmatamento) */}
        <div className="flex flex-col rounded-[2px] border border-rule bg-surface lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-3.5 py-2.5">
            <h3 className="font-display text-xs font-bold text-forest">
              Top 15 municípios (2014–2023)
            </h3>
            <div className="inline-flex rounded-[2px] border border-rule bg-paper p-0.5 font-mono text-[10px]">
              <button
                type="button"
                onClick={() => setRankingMode("cred")}
                className={cn(
                  "rounded-[1px] px-2 py-0.5 transition-colors",
                  rankingMode === "cred"
                    ? "bg-forest font-semibold text-white"
                    : "text-ink-muted hover:text-forest"
                )}
              >
                Crédito Exposto
              </button>
              <button
                type="button"
                onClick={() => setRankingMode("desm")}
                className={cn(
                  "rounded-[1px] px-2 py-0.5 transition-colors",
                  rankingMode === "desm"
                    ? "bg-forest font-semibold text-white"
                    : "text-ink-muted hover:text-forest"
                )}
              >
                Desmatamento km²
              </button>
            </div>
          </div>

          <div className="max-h-[340px] overflow-auto">
            <table className="w-full border-collapse text-left font-mono text-[10.5px] tabular-nums">
              <thead className="sticky top-0 bg-paper text-[9.5px] uppercase text-ink-subtle">
                <tr className="border-b border-rule">
                  <th className="px-2.5 py-2">#</th>
                  <th className="px-2.5 py-2">Município</th>
                  <th className="px-2 py-2">Bioma</th>
                  <th className="px-2 py-2 text-right">Créd. Exp.</th>
                  <th className="px-2 py-2 text-right">Desm. km²</th>
                  <th className="px-2.5 py-2 text-right">Acum.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {tableRows.map((row) => (
                  <tr key={row.id} className="hover:bg-paper/70">
                    <td className="px-2.5 py-1.5 text-ink-subtle">
                      {String(row.rank).padStart(2, "0")}
                    </td>
                    <td className="px-2.5 py-1.5 font-sans text-[11px] font-medium text-forest">
                      {onFocusStateOnMap ? (
                        <button
                          type="button"
                          onClick={() => {
                            onFocusStateOnMap(row.uf)
                            onClose()
                          }}
                          className="inline-flex items-center gap-1 hover:text-emerald-deep hover:underline"
                          title={`Focar ${row.uf} no mapa`}
                        >
                          <span>{row.nome}</span>
                          <span className="font-mono text-[9.5px] text-ink-subtle">{row.uf}</span>
                          <ExternalLink className="size-2.5 text-ink-subtle" />
                        </button>
                      ) : (
                        <>
                          {row.nome} <span className="font-mono text-[9.5px] text-ink-subtle">{row.uf}</span>
                        </>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-[10px] text-ink-muted">{row.bioma}</td>
                    <td className="px-2 py-1.5 text-right font-medium text-[#C24628]">
                      R$ {fmtPt(row.mdcrExpGe10Bi, 2)} bi
                    </td>
                    <td className="px-2 py-1.5 text-right text-forest">
                      {fmtPt(row.incKm2, 0)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-semibold text-forest">
                      {fmtPt(row.acumPct, 1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * ABA 2: SENSIBILIDADE & COMPARAÇÃO ESTBAN vs. MDCR vs. CPI
 * ========================================================================== */

function SensibilidadeTab({ data }: { data: MdcrAnalyticsDataset }) {
  const { sensibilidade, evolucaoAnual, meta } = data
  const compRows = sensibilidade.filter((s) =>
    ["gt0", "ge10", "ge25", "ge50", "pct025"].includes(s.id)
  )

  // SVG série temporal 2014–2023 (Banda de sensibilidade + linha CPI 36%)
  const W = 540
  const H = 240
  const pad = { top: 18, right: 16, bottom: 32, left: 40 }
  const iw = W - pad.left - pad.right
  const ih = H - pad.top - pad.bottom

  const xPos = (i: number) =>
    pad.left + (evolucaoAnual.length > 1 ? (i / (evolucaoAnual.length - 1)) * iw : 0)
  const yPos = (pct: number) => pad.top + ih - (pct / 100) * ih

  const buildLine = (key: keyof (typeof evolucaoAnual)[number]) =>
    evolucaoAnual
      .map((row, i) => `${i === 0 ? "M" : "L"}${xPos(i).toFixed(1)},${yPos(Number(row[key] ?? 0)).toFixed(1)}`)
      .join(" ")

  return (
    <div className="space-y-4">
      {/* KPIs comparativos de universo */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-[2px] border border-rule bg-surface p-3">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-subtle">
            MDCR · Fluxo no Empreendimento
          </span>
          <p className="mt-1 font-mono text-base font-bold text-forest tabular-nums">
            R$ {fmtPt(meta.mdcrVolumeProdes1423Bi, 2)} bi
          </p>
          <p className="font-mono text-[10px] text-ink-muted">
            {meta.municipiosAtivosMDCR}/{meta.municipiosTotalAL} mun. ativos · 10 ciclos PRODES · inclui cooperativas
          </p>
        </div>

        <div className="rounded-[2px] border border-rule bg-surface p-3">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-subtle">
            ESTBAN · Estoque na Agência
          </span>
          <p className="mt-1 font-mono text-base font-bold text-[#1E7868] tabular-nums">
            {meta.municipiosAtivosESTBAN}/{meta.municipiosTotalAL} municípios
          </p>
          <p className="font-mono text-[10px] text-ink-muted">
            Concentrado em polos com agência física · sem cooperativas singulares
          </p>
        </div>

        <div className="rounded-[2px] border border-[#1E7868]/40 bg-[#F1F9F7] p-3">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#1E7868]">
            Referência CPI/PUC-Rio (Imóvel CAR)
          </span>
          <p className="mt-1 font-mono text-base font-bold text-forest tabular-nums">
            36,0% <span className="text-xs font-normal text-ink-muted">(2009–2023)</span>
          </p>
          <p className="font-mono text-[10px] text-ink-muted">
            Em 2020–2023: 17% por CAR vs. 7% por gleba — controle da falácia ecológica
          </p>
        </div>
      </div>

      {/* 2 Gráficos lado a lado: MDCR vs. ESTBAN | Evolução temporal da banda */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-[2px] border border-rule bg-surface p-4 lg:col-span-6">
          <h3 className="font-display text-xs font-bold text-forest">
            Efeito da base: MDCR (empreendimento) vs. ESTBAN (agência)
          </h3>
          <p className="mb-3 font-mono text-[10px] text-ink-muted">
            % do crédito rural classificado como exposto em 5 critérios (2014–2023)
          </p>

          <div className="space-y-3">
            {compRows.map((row) => (
              <div key={row.id} className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[10.5px]">
                  <span className="font-medium text-forest">{row.labelCurto}</span>
                  <span className="text-ink-subtle tabular-nums">
                    captura {fmtPt(row.desmatamentoCapturadoPct, 1)}% do desmatamento
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-12 font-mono text-[9.5px] text-ink-muted">MDCR</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-[1px] bg-paper">
                      <div
                        className="h-full bg-[#122517]"
                        style={{ width: `${Math.min(100, row.mdcrValorExpostoPct)}%` }}
                      />
                    </div>
                    <span className="w-11 text-right font-mono text-[10px] font-semibold text-forest tabular-nums">
                      {fmtPt(row.mdcrValorExpostoPct, 1)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-12 font-mono text-[9.5px] text-ink-muted">ESTBAN</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-[1px] bg-paper">
                      <div
                        className="h-full bg-[#3AB4A0]"
                        style={{ width: `${Math.min(100, row.estbanSaldoExpostoPct)}%` }}
                      />
                    </div>
                    <span className="w-11 text-right font-mono text-[10px] font-semibold text-[#1E7868] tabular-nums">
                      {fmtPt(row.estbanSaldoExpostoPct, 1)}%
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[2px] border border-rule bg-surface p-4 lg:col-span-6">
          <h3 className="font-display text-xs font-bold text-forest">
            Banda de sensibilidade anual no MDCR (2014–2023) vs. Ref. CPI (36%)
          </h3>
          <p className="mb-2 font-mono text-[10px] text-ink-muted">
            % do volume contratado no ciclo PRODES classificado como exposto
          </p>

          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line
                  x1={pad.left}
                  y1={yPos(v)}
                  x2={W - pad.right}
                  y2={yPos(v)}
                  stroke="#E5E7EB"
                  strokeDasharray={v === 0 ? undefined : "2 3"}
                />
                <text
                  x={pad.left - 6}
                  y={yPos(v) + 3}
                  textAnchor="end"
                  className="fill-[#64748B] font-mono text-[9px]"
                >
                  {v}%
                </text>
              </g>
            ))}

            {/* Linha de referência CPI 36% */}
            <line
              x1={pad.left}
              y1={yPos(36)}
              x2={W - pad.right}
              y2={yPos(36)}
              stroke="#1E7868"
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />
            <text
              x={W - pad.right - 2}
              y={yPos(36) - 4}
              textAnchor="end"
              className="fill-[#1E7868] font-mono text-[9px] font-semibold"
            >
              Ref. CPI (CAR: 36%)
            </text>

            {/* 4 curvas */}
            <path d={buildLine("mdcrExpGt0Pct")} fill="none" stroke="#94A3B8" strokeWidth={1.5} strokeDasharray="3 3" />
            <path d={buildLine("mdcrExpGe10Pct")} fill="none" stroke="#C24628" strokeWidth={2.4} />
            <path d={buildLine("mdcrExpPct025Pct")} fill="none" stroke="#D97706" strokeWidth={2} />
            <path d={buildLine("mdcrExpGe50Pct")} fill="none" stroke="#122517" strokeWidth={1.8} />

            {/* Pontos e anos */}
            {evolucaoAnual.map((row, i) => (
              <g key={row.ano}>
                <circle cx={xPos(i)} cy={yPos(row.mdcrExpGe10Pct)} r={3} fill="#C24628" />
                <text
                  x={xPos(i)}
                  y={H - 10}
                  textAnchor="middle"
                  className="fill-[#475569] font-mono text-[9.5px]"
                >
                  {row.ano}
                </text>
              </g>
            ))}
          </svg>

          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-rule pt-2 font-mono text-[9.5px]">
            <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-[#94A3B8]" /> &gt; 0 km²</span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#C24628]"><span className="h-0.5 w-3 bg-[#C24628]" /> ≥ 10 km² (principal)</span>
            <span className="inline-flex items-center gap-1 text-[#B45309]"><span className="h-0.5 w-3 bg-[#D97706]" /> ≥ 0,25% área</span>
            <span className="inline-flex items-center gap-1 text-forest"><span className="h-0.5 w-3 bg-[#122517]" /> ≥ 50 km²</span>
          </div>
        </div>
      </div>

      {/* Tabela completa dos 7 critérios */}
      <div className="overflow-x-auto rounded-[2px] border border-rule bg-surface">
        <table className="w-full border-collapse text-left font-mono text-[10.5px] tabular-nums">
          <thead>
            <tr className="border-b border-rule bg-paper text-[9.5px] uppercase text-ink-subtle">
              <th className="px-3 py-2">Critério de Exposição</th>
              <th className="px-3 py-2 text-right">Mun.-Ano Expostos</th>
              <th className="px-3 py-2 text-right">Desmat. Capturado</th>
              <th className="px-3 py-2 text-right">MDCR Valor</th>
              <th className="px-3 py-2 text-right">MDCR Contratos</th>
              <th className="px-3 py-2 text-right">ESTBAN Saldo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {sensibilidade.map((row) => (
              <tr
                key={row.id}
                className={row.id === "ge10" ? "bg-[#FDF6F3] font-semibold" : "hover:bg-paper/60"}
              >
                <td className="px-3 py-2 font-sans text-[11px] font-medium text-forest">
                  {row.criterio}
                </td>
                <td className="px-3 py-2 text-right text-ink-muted">{fmtPt(row.munAnoExpostosPct, 1)}%</td>
                <td className="px-3 py-2 text-right text-[#1E7868]">{fmtPt(row.desmatamentoCapturadoPct, 1)}%</td>
                <td className="px-3 py-2 text-right text-[#C24628]">{fmtPt(row.mdcrValorExpostoPct, 1)}%</td>
                <td className="px-3 py-2 text-right text-forest">{fmtPt(row.mdcrContratosExpostosPct, 1)}%</td>
                <td className="px-3 py-2 text-right text-forest">{fmtPt(row.estbanSaldoExpostoPct, 1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ============================================================================
 * ABA 3: FINALIDADE, ATIVIDADE (AGRÍCOLA VS. PECUÁRIA) & PRODUTOS
 * ========================================================================== */

function FinalidadeTab({ data }: { data: MdcrAnalyticsDataset }) {
  const [prodTab, setProdTab] = useState<"invest" | "cust">("invest")
  const { finalidades, atividades, topProdutosCusteio, topProdutosInvestimento } =
    data.finalidadeAtividade
  const prodList = prodTab === "invest" ? topProdutosInvestimento : topProdutosCusteio

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Esquerda: Finalidades + Atividades */}
      <div className="space-y-4 lg:col-span-6">
        <div className="rounded-[2px] border border-rule bg-surface p-4">
          <h3 className="font-display text-xs font-bold text-forest">
            Exposição por Finalidade do Crédito (MDCR, 2014–2023)
          </h3>
          <p className="mb-3 font-mono text-[10px] text-ink-muted">
            Barras: vermelho = ≥ 10 km²/ano · âmbar = ≥ 0,25% da área municipal/ano
          </p>
          <div className="space-y-3">
            {finalidades.map((f) => (
              <div key={f.finalidade} className="space-y-1">
                <div className="flex items-baseline justify-between font-mono text-[10.5px]">
                  <span className="font-sans text-xs font-semibold text-forest">{f.finalidade}</span>
                  <span className="text-ink-muted tabular-nums">
                    R$ {fmtPt(f.volumeBi, 1)} bi ({fmtPt(f.partPct, 1)}%)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-[1px] bg-paper">
                    <div className="h-full bg-[#C24628]" style={{ width: `${Math.min(100, f.expGe10Pct)}%` }} />
                  </div>
                  <span className="w-16 text-right font-mono text-[10px] font-semibold text-[#C24628] tabular-nums">
                    {fmtPt(f.expGe10Pct, 1)}% ≥10
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-[1px] bg-paper">
                    <div className="h-full bg-[#D97706]" style={{ width: `${Math.min(100, f.expPct025Pct)}%` }} />
                  </div>
                  <span className="w-16 text-right font-mono text-[10px] text-[#B45309] tabular-nums">
                    {fmtPt(f.expPct025Pct, 1)}% rel.
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[2px] border border-rule bg-surface p-4">
          <h3 className="font-display text-xs font-bold text-forest">
            Agrícola vs. Pecuária (separação preservada no MDCR até 2023)
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {atividades.map((a) => (
              <div key={a.atividade} className="rounded-[2px] border border-rule bg-paper/60 p-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-xs font-bold text-forest">{a.atividade}</span>
                  <span className="font-mono text-[10px] text-ink-muted">{fmtPt(a.partPct, 1)}%</span>
                </div>
                <p className="mt-1 font-mono text-sm font-bold text-forest tabular-nums">
                  R$ {fmtPt(a.volumeBi, 2)} bi
                </p>
                <dl className="mt-2 space-y-1 border-t border-rule pt-2 font-mono text-[10px] tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Exposto ≥ 10 km²:</dt>
                    <dd className="font-semibold text-[#C24628]">{fmtPt(a.expGe10Pct, 1)}%</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Exposto ≥ 0,25% área:</dt>
                    <dd className="font-semibold text-[#B45309]">{fmtPt(a.expPct025Pct, 1)}%</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Custeio / Invest. (≥10):</dt>
                    <dd className="text-forest">
                      {fmtPt(a.expGe10CusteioPct, 1)}% / {fmtPt(a.expGe10InvestPct, 1)}%
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Direita: Top Produtos de Investimento / Custeio */}
      <div className="rounded-[2px] border border-rule bg-surface p-4 lg:col-span-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xs font-bold text-forest">
              Top Produtos Financiados (Exposição ≥ 10 km²/ano)
            </h3>
            <p className="font-mono text-[10px] text-ink-muted">
              Terracota/Roxo = Pecuária · Verde = Agrícola
            </p>
          </div>
          <div className="inline-flex rounded-[2px] border border-rule bg-paper p-0.5 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => setProdTab("invest")}
              className={cn(
                "rounded-[1px] px-2 py-0.5",
                prodTab === "invest" ? "bg-forest font-semibold text-white" : "text-ink-muted"
              )}
            >
              Investimento (Top 10)
            </button>
            <button
              type="button"
              onClick={() => setProdTab("cust")}
              className={cn(
                "rounded-[1px] px-2 py-0.5",
                prodTab === "cust" ? "bg-forest font-semibold text-white" : "text-ink-muted"
              )}
            >
              Custeio (Top 8)
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {prodList.map((p) => {
            const isPec = p.atividade === "Pecuária"
            return (
              <div key={`${p.produto}-${p.atividade}`} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 font-mono text-[10px]">
                  <span className="truncate font-sans text-[11px] font-medium text-forest" title={p.produto}>
                    {p.produto}
                  </span>
                  <span className="shrink-0 text-ink-muted tabular-nums">
                    R$ {fmtPt(p.volumeBi, 2)} bi ·{" "}
                    <strong className={isPec ? "text-[#7C3AED]" : "text-[#1E7868]"}>
                      {fmtPt(p.expGe10Pct, 1)}%
                    </strong>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-[1px] bg-paper">
                  <div
                    className={isPec ? "h-full bg-[#7C3AED]" : "h-full bg-[#1E7868]"}
                    style={{ width: `${Math.min(100, p.expGe10Pct)}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * ABA 4: PORTE DO PRODUTOR & FAIXAS DE VALOR
 * ========================================================================== */

function PorteTab({ data }: { data: MdcrAnalyticsDataset }) {
  const { gruposPorte, faixasValor9Ufs } = data.porteFaixa

  return (
    <div className="space-y-4">
      <div className="rounded-[2px] border border-rule bg-surface p-4">
        <h3 className="font-display text-xs font-bold text-forest">
          Exposição por Enquadramento de Programa / Porte (Amazônia Legal, 2014–2023)
        </h3>
        <p className="mb-3 font-mono text-[10px] text-ink-muted">
          Crédito empresarial responde por 73,4% do volume; Linhas Verdes (ABC/Renovagro) têm maior concentração em fronteiras ativas (62,7%).
        </p>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left font-mono text-[10.5px] tabular-nums">
            <thead>
              <tr className="border-b border-rule bg-paper text-[9.5px] uppercase text-ink-subtle">
                <th className="px-3 py-2">Grupo de Porte / Programa</th>
                <th className="px-3 py-2 text-right">Volume (R$ bi)</th>
                <th className="px-3 py-2 text-right">% Vol.</th>
                <th className="px-3 py-2 text-right">% Contr.</th>
                <th className="px-3 py-2 text-right">Ticket (R$ mil)</th>
                <th className="px-3 py-2 text-right">Exp. ≥10 km²</th>
                <th className="px-3 py-2 text-right">Exp. ≥0,25%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {gruposPorte.map((g) => (
                <tr key={g.grupo} className="hover:bg-paper/60">
                  <td className="px-3 py-2 font-sans text-[11px] font-medium text-forest">{g.grupo}</td>
                  <td className="px-3 py-2 text-right font-semibold text-forest">{fmtPt(g.volumeBi, 2)}</td>
                  <td className="px-3 py-2 text-right text-ink-muted">{fmtPt(g.partVolumePct, 1)}%</td>
                  <td className="px-3 py-2 text-right text-ink-muted">{fmtPt(g.partContratosPct, 1)}%</td>
                  <td className="px-3 py-2 text-right text-forest">{fmtPt(g.ticketMedioMil, 1)}</td>
                  <td className="px-3 py-2 text-right font-semibold text-[#C24628]">{fmtPt(g.expGe10Pct, 1)}%</td>
                  <td className="px-3 py-2 text-right text-[#B45309]">{fmtPt(g.expPct025Pct, 1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Concentração por Faixa de Valor (9 UFs) */}
      <div className="rounded-[2px] border border-rule bg-surface p-4">
        <h3 className="font-display text-xs font-bold text-forest">
          Assimetria Contratos × Volume por Faixa de Valor (9 UFs, 2013–2023)
        </h3>
        <p className="mb-3 font-mono text-[10px] text-ink-muted">
          Comparação direta entre % do número de contratos (verde) e % do volume financeiro em R$ (escuro)
        </p>

        <div className="space-y-3">
          {faixasValor9Ufs.map((fx) => (
            <div key={fx.faixa} className="space-y-1">
              <div className="flex items-baseline justify-between font-mono text-[10.5px]">
                <span className="font-sans text-xs font-medium text-forest">{fx.faixa}</span>
                <span className="text-ink-muted tabular-nums">
                  R$ {fmtPt(fx.volumeBi, 1)} bi · {fx.contratos.toLocaleString("pt-BR")} contratos
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <span className="w-16 font-mono text-[9.5px] text-ink-subtle">% Volume</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-[1px] bg-paper">
                    <div className="h-full bg-[#122517]" style={{ width: `${Math.min(100, fx.partVolumePct)}%` }} />
                  </div>
                  <span className="w-11 text-right font-mono text-[10px] font-semibold text-forest tabular-nums">
                    {fmtPt(fx.partVolumePct, 1)}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-16 font-mono text-[9.5px] text-ink-subtle">% Contr.</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-[1px] bg-paper">
                    <div className="h-full bg-[#3AB4A0]" style={{ width: `${Math.min(100, fx.partContratosPct)}%` }} />
                  </div>
                  <span className="w-11 text-right font-mono text-[10px] font-semibold text-[#1E7868] tabular-nums">
                    {fmtPt(fx.partContratosPct, 1)}%
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * ABA 5: BANCOS & COOPERATIVAS (ESTBAN vs. MDCR)
 * ========================================================================== */

function InstituicoesTab({ data }: { data: MdcrAnalyticsDataset }) {
  const { estbanBancos, mdcrGruposIf9Ufs, mdcrGruposIfAnual9Ufs } = data.instituicoes

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {mdcrGruposIf9Ufs.map((g) => (
          <div key={g.grupo} className="rounded-[2px] border border-rule bg-surface p-3">
            <span className="font-mono text-[9.5px] uppercase text-ink-subtle">
              MDCR (9 UFs) · {g.nInstituicoes} IFs
            </span>
            <p className="mt-0.5 font-display text-xs font-bold text-forest">{g.grupo}</p>
            <p className="mt-1 font-mono text-base font-bold text-forest tabular-nums">
              {fmtPt(g.part1323Pct, 1)}%{" "}
              <span className="text-[11px] font-normal text-ink-muted">
                (R$ {fmtPt(g.volume1323Bi, 1)} bi)
              </span>
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-ink-muted tabular-nums">
              2013: {fmtPt(g.part2013Pct, 1)}% → 2023: <strong>{fmtPt(g.part2023Pct, 1)}%</strong>
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Esquerda: Evolução empilhada 2013–2023 no MDCR (revelando cooperativas) */}
        <div className="rounded-[2px] border border-rule bg-surface p-4 lg:col-span-6">
          <h3 className="font-display text-xs font-bold text-forest">
            O que a ESTBAN não enxerga: fatia de mercado no MDCR (2013–2023)
          </h3>
          <p className="mb-3 font-mono text-[10px] text-ink-muted">
            Bancos públicos seguem majoritários (~65,5%); cooperativas respondem por ~14,5% no período
          </p>

          <div className="flex h-48 items-end gap-1.5 border-b border-rule pb-1 pt-2">
            {mdcrGruposIfAnual9Ufs.map((row) => (
              <div key={row.ano} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="flex h-full w-full flex-col justify-end overflow-hidden rounded-[1px]">
                  <div
                    className="w-full bg-[#3AB4A0]"
                    style={{ height: `${row.cooperativasPct}%` }}
                    title={`${row.ano} Cooperativas: ${row.cooperativasPct}%`}
                  />
                  <div
                    className="w-full bg-[#D97706]"
                    style={{ height: `${row.privadosPct}%` }}
                    title={`${row.ano} Privados: ${row.privadosPct}%`}
                  />
                  <div
                    className="w-full bg-[#122517]"
                    style={{ height: `${row.publicosPct}%` }}
                    title={`${row.ano} Públicos: ${row.publicosPct}%`}
                  />
                </div>
                <span className="font-mono text-[9px] text-ink-muted">{String(row.ano).slice(2)}</span>
              </div>
            ))}
          </div>

          <div className="mt-2.5 flex flex-wrap gap-3 font-mono text-[9.5px]">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 bg-[#122517]" /> Bancos Públicos</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 bg-[#D97706]" /> Privados &amp; Financeiras</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 bg-[#3AB4A0]" /> Cooperativas (ausentes na ESTBAN)</span>
          </div>
        </div>

        {/* Direita: Exposição municipal (>= 10 km²) dos maiores bancos na ESTBAN */}
        <div className="rounded-[2px] border border-rule bg-surface p-4 lg:col-span-6">
          <h3 className="font-display text-xs font-bold text-forest">
            ESTBAN municipal: exposição (≥ 10 km²) dos principais bancos (2014–2023)
          </h3>
          <p className="mb-3 font-mono text-[10px] text-ink-muted">
            Escuro = Banco Público · Âmbar = Banco Privado (% do saldo rural da instituição)
          </p>

          <div className="space-y-2.5">
            {estbanBancos.map((b) => {
              const isPub = b.tipo === "Banco Público"
              return (
                <div key={b.cnpj} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 font-mono text-[10px]">
                    <span className="font-sans text-[11px] font-medium text-forest">{b.banco}</span>
                    <span className="text-ink-muted tabular-nums">
                      <strong className="text-[#C24628]">{fmtPt(b.expGe10Pct, 1)}%</strong> · {fmtPt(b.partAcumPct, 1)}% do saldo AL
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-[1px] bg-paper">
                    <div
                      className={isPub ? "h-full bg-[#122517]" : "h-full bg-[#D97706]"}
                      style={{ width: `${Math.min(100, b.expGe10Pct)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * ABA 6: FONTES DE RECURSOS (CONTROLADAS vs. LIVRES/LCA) & BIOMAS
 * ========================================================================== */

function FontesBiomasTab({ data }: { data: MdcrAnalyticsDataset }) {
  const { regimesFonte, fontesAnual, biomas } = data.fontesBiomas
  const mainBiomas = biomas.filter((b) => b.bioma === "Amazônia" || b.bioma === "Cerrado")

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Esquerda: Avanço das Fontes Não Controladas / LCA */}
        <div className="rounded-[2px] border border-rule bg-surface p-4 lg:col-span-7">
          <h3 className="font-display text-xs font-bold text-forest">
            Escalada das Fontes Não Controladas / LCA na Amazônia Legal (2014–2023)
          </h3>
          <p className="mb-3 font-mono text-[10px] text-ink-muted">
            Fontes livres/LCA saltaram de 11,7% (2014) para 51,1% (2023) — excluídas das travas PRODES da Res. CMN 5.193/2024
          </p>

          <div className="flex h-48 items-end gap-1.5 border-b border-rule pb-1 pt-2">
            {fontesAnual.map((row) => (
              <div key={row.ano} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="flex h-full w-full flex-col justify-end overflow-hidden rounded-[1px]">
                  <div
                    className="w-full bg-[#EAB308]"
                    style={{ height: `${row.lcaFavorecidaPct}%` }}
                    title={`${row.ano} LCA Taxa Favorecida: ${row.lcaFavorecidaPct}%`}
                  />
                  <div
                    className="w-full bg-[#D97706]"
                    style={{ height: `${row.outrasLivresPct}%` }}
                    title={`${row.ano} Outras Não Controladas: ${row.outrasLivresPct}%`}
                  />
                  <div
                    className="w-full bg-[#C24628]"
                    style={{ height: `${row.lcaLivrePct}%` }}
                    title={`${row.ano} LCA Livre (Não Controlada): ${row.lcaLivrePct}%`}
                  />
                  <div
                    className="w-full bg-[#122517]"
                    style={{ height: `${row.controladaPct}%` }}
                    title={`${row.ano} Controlada / Equalizada: ${row.controladaPct}%`}
                  />
                </div>
                <span className="font-mono text-[9px] text-ink-muted">{String(row.ano).slice(2)}</span>
              </div>
            ))}
          </div>

          <div className="mt-2.5 flex flex-wrap gap-3 font-mono text-[9.5px]">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 bg-[#122517]" /> Controlada / Equalizada</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 bg-[#C24628]" /> LCA Livre (Não Controlada)</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 bg-[#D97706]" /> Outras Livres</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 bg-[#EAB308]" /> LCA Taxa Favorecida</span>
          </div>
        </div>

        {/* Direita: Assimetria Bioma Amazônia vs. Cerrado */}
        <div className="rounded-[2px] border border-rule bg-surface p-4 lg:col-span-5">
          <h3 className="font-display text-xs font-bold text-forest">
            Bioma Amazônia vs. Cerrado (dentro da Amazônia Legal)
          </h3>
          <p className="mb-3 font-mono text-[10px] text-ink-muted">
            O Cerrado na Amazônia Legal concentra quase metade (48%) do crédito MDCR e 32,4% do desmatamento
          </p>

          <div className="space-y-4">
            {mainBiomas.map((b) => (
              <div key={b.bioma} className="rounded-[2px] border border-rule bg-paper/60 p-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-xs font-bold text-forest">Bioma {b.bioma}</span>
                  <span className="font-mono text-[10px] text-ink-muted">{b.nMunicipios} mun.</span>
                </div>
                <div className="mt-2 space-y-1.5 font-mono text-[10px] tabular-nums">
                  {[
                    { label: "% Crédito MDCR", val: b.partMdcrPct, color: "bg-[#122517]" },
                    { label: "% Desmatamento", val: b.partDesmPct, color: "bg-[#1E7868]" },
                    { label: "Exposto ≥ 10 km²", val: b.expGe10Pct, color: "bg-[#C24628]" },
                  ].map((bar) => (
                    <div key={bar.label} className="flex items-center gap-2">
                      <span className="w-28 text-ink-muted">{bar.label}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-[1px] bg-surface">
                        <div className={cn("h-full", bar.color)} style={{ width: `${Math.min(100, bar.val)}%` }} />
                      </div>
                      <span className="w-11 text-right font-semibold text-forest">{fmtPt(bar.val, 1)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabela resumo dos regimes de fonte */}
      <div className="overflow-x-auto rounded-[2px] border border-rule bg-surface">
        <table className="w-full border-collapse text-left font-mono text-[10.5px] tabular-nums">
          <thead>
            <tr className="border-b border-rule bg-paper text-[9.5px] uppercase text-ink-subtle">
              <th className="px-3 py-2">Regime de Fonte de Recursos</th>
              <th className="px-3 py-2 text-right">Volume (R$ bi)</th>
              <th className="px-3 py-2 text-right">2014</th>
              <th className="px-3 py-2 text-right">2023</th>
              <th className="px-3 py-2 text-right">Exp. ≥10 km²</th>
              <th className="px-3 py-2 text-right">Exp. ≥0,25%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {regimesFonte.slice(0, 4).map((r) => (
              <tr key={r.regime} className="hover:bg-paper/60">
                <td className="px-3 py-2 font-sans text-[11px] font-medium text-forest">{r.regime}</td>
                <td className="px-3 py-2 text-right font-semibold text-forest">{fmtPt(r.volumeBi, 2)}</td>
                <td className="px-3 py-2 text-right text-ink-muted">{fmtPt(r.part2014Pct, 1)}%</td>
                <td className="px-3 py-2 text-right font-semibold text-forest">{fmtPt(r.part2023Pct, 1)}%</td>
                <td className="px-3 py-2 text-right font-semibold text-[#C24628]">{fmtPt(r.expGe10Pct, 1)}%</td>
                <td className="px-3 py-2 text-right text-[#B45309]">{fmtPt(r.expPct025Pct, 1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
