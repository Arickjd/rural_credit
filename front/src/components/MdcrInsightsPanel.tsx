import { BarChart3 } from "lucide-react"

import { formatBrlMi } from "@/lib/estban"
import {
  MDCR_EXPOSURE_THRESHOLDS,
  MDCR_SEGMENT_FILTERS,
  type MdcrExposureThreshold,
  type MdcrSegmentFilter,
} from "@/lib/mdcr"

export interface MdcrRightAnalytics {
  scopeTitle: string
  scopeIsState: boolean
  year: number
  volumeMi: number
  deltaPct: number | null
  contratos: number
  munsAtivos: number
  totalMunsScope: number
  custeioMi: number
  investMi: number
  agricolaMi: number
  pecuariaMi: number
  exposure: {
    gt0Mi: number
    ge10Mi: number
    ge50Mi: number
    pct025Mi: number
    gt0Pct: number
    ge10Pct: number
    ge50Pct: number
    pct025Pct: number
  }
  top5Muns: Array<{
    code: string
    name: string
    uf: string
    volumeMi: number
    exposed: boolean
  }>
}

interface MdcrInsightsPanelProps {
  analytics: MdcrRightAnalytics
  segmentFilter: MdcrSegmentFilter
  threshold: MdcrExposureThreshold
  onSelectThreshold: (thr: MdcrExposureThreshold) => void
  onSelectState: (ufCode: string) => void
  onOpenAnalyticsStudio: () => void
}

export function MdcrInsightsPanel({
  analytics,
  segmentFilter,
  threshold,
  onSelectThreshold,
  onSelectState,
  onOpenAnalyticsStudio,
}: MdcrInsightsPanelProps) {
  const { exposure } = analytics
  const activeExpMi =
    threshold === "gt0"
      ? exposure.gt0Mi
      : threshold === "ge50"
        ? exposure.ge50Mi
        : threshold === "pct025"
          ? exposure.pct025Mi
          : exposure.ge10Mi
  const activeExpPct =
    threshold === "gt0"
      ? exposure.gt0Pct
      : threshold === "ge50"
        ? exposure.ge50Pct
        : threshold === "pct025"
          ? exposure.pct025Pct
          : exposure.ge10Pct

  const finTotal = analytics.custeioMi + analytics.investMi
  const custShare = finTotal > 0 ? (100 * analytics.custeioMi) / finTotal : 0
  const invShare = finTotal > 0 ? (100 * analytics.investMi) / finTotal : 0

  const ativTotal = analytics.agricolaMi + analytics.pecuariaMi
  const agrShare = ativTotal > 0 ? (100 * analytics.agricolaMi) / ativTotal : 0
  const pecShare = ativTotal > 0 ? (100 * analytics.pecuariaMi) / ativTotal : 0

  const filterLabel =
    MDCR_SEGMENT_FILTERS.find((f) => f.id === segmentFilter)?.label ?? segmentFilter

  return (
    <div className="divide-y divide-rule">
      {/* 1) KPI Principal — Fluxo MDCR no Empreendimento */}
      <div className="space-y-2 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
            MDCR · Ciclo {analytics.year}
          </span>
          <span className="font-mono text-[10px] text-emerald-deep tabular-nums">
            {analytics.munsAtivos}/{analytics.totalMunsScope} mun.
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-xs font-semibold text-forest">
            {analytics.scopeTitle}
          </p>
          {segmentFilter !== "todos" && (
            <span className="rounded-[2px] border border-rule bg-paper px-1.5 py-0.5 font-mono text-[9px] uppercase text-forest">
              {filterLabel}
            </span>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-lg font-bold text-forest tabular-nums">
            {formatBrlMi(analytics.volumeMi, 1)}
          </span>
          {analytics.deltaPct !== null && (
            <span
              className={
                analytics.deltaPct >= 0
                  ? "font-mono text-[10.5px] font-semibold text-emerald-deep tabular-nums"
                  : "font-mono text-[10.5px] font-semibold text-[#C24628] tabular-nums"
              }
            >
              {analytics.deltaPct >= 0 ? "+" : ""}
              {analytics.deltaPct.toFixed(1)}% a/a
            </span>
          )}
        </div>

        <p className="font-mono text-[10px] text-ink-muted tabular-nums">
          {analytics.contratos.toLocaleString("pt-BR")} contratos · empreendimento
        </p>
      </div>

      {/* 2) Exposição × PRODES + Sensibilidade em 4 critérios (inclui relativo ≥0,25%) */}
      <div className="space-y-2 p-3.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
            Exposição × PRODES
          </span>
          <span className="font-mono text-[9.5px] text-ink-muted">
            {MDCR_EXPOSURE_THRESHOLDS[threshold].label}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-base font-bold text-[#C24628] tabular-nums">
            {activeExpPct.toFixed(1)}%
          </span>
          <span className="font-mono text-[11px] font-medium text-forest tabular-nums">
            {formatBrlMi(activeExpMi, 1)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {(
            [
              { id: "gt0" as const, label: ">0 km²", pct: exposure.gt0Pct },
              { id: "ge10" as const, label: "≥10 km²", pct: exposure.ge10Pct },
              { id: "ge50" as const, label: "≥50 km²", pct: exposure.ge50Pct },
              { id: "pct025" as const, label: "≥0,25% área", pct: exposure.pct025Pct },
            ]
          ).map((item) => {
            const isSelected = threshold === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectThreshold(item.id)}
                aria-pressed={isSelected}
                className={
                  isSelected
                    ? "flex items-center justify-between rounded-[2px] border border-[#C24628] bg-[#FDF6F3] px-2 py-1"
                    : "flex items-center justify-between rounded-[2px] border border-rule bg-paper px-2 py-1 transition-colors hover:border-forest"
                }
              >
                <span className="font-mono text-[9px] text-ink-muted">{item.label}</span>
                <span className="font-mono text-[10px] font-bold text-forest tabular-nums">
                  {item.pct.toFixed(0)}%
                </span>
              </button>
            )
          })}
        </div>

        <p className="text-[10px] leading-snug text-ink-muted">
          Fluxo no empreendimento (bancos + cooperativas + LCA) vs. ref. CPI (36% CAR).
        </p>
      </div>

      {/* 3) Composição por Finalidade e Atividade */}
      <div className="space-y-2.5 p-3.5">
        <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
          Perfil no Escopo ({analytics.year})
        </span>

        <div className="space-y-1">
          <div className="flex justify-between font-mono text-[9.5px] text-ink-muted tabular-nums">
            <span>Custeio {custShare.toFixed(0)}%</span>
            <span>Invest. {invShare.toFixed(0)}%</span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-[1px] bg-paper">
            <span style={{ width: `${custShare}%` }} className="bg-forest" />
            <span style={{ width: `${invShare}%` }} className="bg-emerald" />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between font-mono text-[9.5px] text-ink-muted tabular-nums">
            <span>Agrícola {agrShare.toFixed(0)}%</span>
            <span>Pecuária {pecShare.toFixed(0)}%</span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-[1px] bg-paper">
            <span style={{ width: `${agrShare}%` }} className="bg-emerald-deep" />
            <span style={{ width: `${pecShare}%` }} className="bg-[#D18D47]" />
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenAnalyticsStudio}
          className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-[2px] border border-rule-strong bg-paper px-2 py-1 font-mono text-[9.5px] font-medium text-forest transition-colors hover:border-forest hover:bg-emerald-tint"
        >
          <BarChart3 className="size-3 text-emerald-deep" />
          <span>Ver Porte, Cooperativas &amp; LCA</span>
        </button>
      </div>

      {/* 4) Top 5 Municípios no Empreendimento */}
      {analytics.top5Muns.length > 0 && (
        <div className="space-y-2 p-3.5">
          <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
            Maiores Volumes MDCR ({analytics.year})
          </span>
          <ol className="space-y-1">
            {analytics.top5Muns.map((item, idx) => (
              <li key={item.code}>
                <button
                  type="button"
                  onClick={() => onSelectState(item.code.slice(0, 2))}
                  className="group flex w-full items-center justify-between gap-2 rounded-[2px] border border-transparent px-1.5 py-1 text-left transition-colors hover:border-rule hover:bg-paper"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="font-mono text-[10px] text-ink-subtle tabular-nums">
                      0{idx + 1}
                    </span>
                    <span className="truncate text-[11px] font-medium text-forest group-hover:text-emerald-deep">
                      {item.name}
                    </span>
                    <span className="font-mono text-[9.5px] text-ink-subtle">{item.uf}</span>
                    {item.exposed && (
                      <span
                        title={`Exposto (${MDCR_EXPOSURE_THRESHOLDS[threshold].label})`}
                        className="size-1.5 shrink-0 rounded-full bg-[#C24628]"
                      />
                    )}
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] font-semibold text-forest tabular-nums">
                    {formatBrlMi(item.volumeMi, 1)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* 5) Nota Metodológica */}
      <div className="bg-paper/40 px-3.5 py-2.5 text-[9.5px] leading-relaxed text-ink-subtle">
        <strong className="font-semibold text-ink-muted">Nota:</strong> fluxo anual nominal no{" "}
        <em>município do empreendimento</em> alinhado ao ciclo PRODES (ago/t-1 a jul/t); cobre 769
        dos 772 municípios da Amazônia Legal.
      </div>
    </div>
  )
}
