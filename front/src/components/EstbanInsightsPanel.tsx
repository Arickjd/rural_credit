import {
  EXPOSURE_THRESHOLDS,
  formatBrlMi,
  type EstbanBankFilter,
  type EstbanBankRow,
  type ExposureThreshold,
} from "@/lib/estban"

export interface EstbanRightAnalytics {
  scopeTitle: string
  scopeIsState: boolean
  year: number
  ruralMi: number
  deltaPct: number | null
  pctRuralCarteira: number | null
  munsWithRural: number
  totalMunsScope: number
  agencias: number
  pubMi: number
  privMi: number
  /** Exposição (R$ mi e %) nos 3 critérios de sensibilidade para o ano e escopo ativos */
  exposure: {
    hasProdesFlow: boolean
    gt0Mi: number
    ge10Mi: number
    ge50Mi: number
    gt0Pct: number
    ge10Pct: number
    ge50Pct: number
  }
  /** Ranking de bancos da Amazônia Legal no ano (filtrado se bankFilter != todos) */
  banks: EstbanBankRow[]
  top5Muns: Array<{
    code: string
    name: string
    uf: string
    saldoMi: number
    exposed: boolean
  }>
}

interface EstbanInsightsPanelProps {
  analytics: EstbanRightAnalytics
  bankFilter: EstbanBankFilter
  threshold: ExposureThreshold
  onSelectThreshold: (thr: ExposureThreshold) => void
  onSelectState: (ufCode: string) => void
}

export function EstbanInsightsPanel({
  analytics,
  bankFilter,
  threshold,
  onSelectThreshold,
  onSelectState,
}: EstbanInsightsPanelProps) {
  const { exposure } = analytics
  const activeExpMi =
    threshold === "gt0"
      ? exposure.gt0Mi
      : threshold === "ge50"
        ? exposure.ge50Mi
        : exposure.ge10Mi
  const activeExpPct =
    threshold === "gt0"
      ? exposure.gt0Pct
      : threshold === "ge50"
        ? exposure.ge50Pct
        : exposure.ge10Pct

  const pubPrivTotal = analytics.pubMi + analytics.privMi
  const pubShare = pubPrivTotal > 0 ? (100 * analytics.pubMi) / pubPrivTotal : 0
  const privShare = pubPrivTotal > 0 ? (100 * analytics.privMi) / pubPrivTotal : 0

  const getBankExpPct = (bank: EstbanBankRow) => {
    if (threshold === "gt0") return bank.pctGt0
    if (threshold === "ge50") return bank.pctGe50
    return bank.pctGe10
  }

  return (
    <div className="divide-y divide-rule">
      {/* 1) KPI Principal — Saldo Rural & Cobertura Bancária */}
      <div className="space-y-2 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
            ESTBAN · Dez/{analytics.year}
          </span>
          <span className="font-mono text-[10px] text-ink-muted tabular-nums">
            {analytics.munsWithRural}/{analytics.totalMunsScope} mun.
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-xs font-semibold text-forest">
            {analytics.scopeTitle}
          </p>
          {bankFilter !== "todos" && (
            <span className="rounded-[2px] border border-rule bg-paper px-1.5 py-0.5 font-mono text-[9px] uppercase text-forest">
              {bankFilter === "publico" ? "Públicos" : "Privados"}
            </span>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-lg font-bold text-forest tabular-nums">
            {formatBrlMi(analytics.ruralMi, 1)}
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
          {analytics.agencias.toLocaleString("pt-BR")} agências
          {analytics.pctRuralCarteira !== null
            ? ` · ${analytics.pctRuralCarteira.toFixed(1)}% da carteira`
            : ""}
        </p>
      </div>

      {/* 2) Exposição ao Desmatamento + Sensibilidade (3 critérios) */}
      <div className="space-y-2 p-3.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
            Exposição × PRODES
          </span>
          <span className="font-mono text-[9.5px] text-ink-muted">
            {EXPOSURE_THRESHOLDS[threshold].label}
          </span>
        </div>

        {exposure.hasProdesFlow ? (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-base font-bold text-[#C24628] tabular-nums">
                {activeExpPct.toFixed(1)}%
              </span>
              <span className="font-mono text-[11px] font-medium text-forest tabular-nums">
                {formatBrlMi(activeExpMi, 1)}
              </span>
            </div>

            {/* Sensibilidade comparativa dos 3 limiares */}
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "gt0" as const, label: ">0 km²", pct: exposure.gt0Pct },
                  { id: "ge10" as const, label: "≥10 km²", pct: exposure.ge10Pct },
                  { id: "ge50" as const, label: "≥50 km²", pct: exposure.ge50Pct },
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
                        ? "flex flex-col items-center rounded-[2px] border border-[#C24628] bg-[#FDF6F3] px-1 py-1 text-center"
                        : "flex flex-col items-center rounded-[2px] border border-rule bg-paper px-1 py-1 text-center transition-colors hover:border-forest"
                    }
                  >
                    <span className="font-mono text-[9px] text-ink-muted">{item.label}</span>
                    <span className="font-mono text-[10.5px] font-bold text-forest tabular-nums">
                      {item.pct.toFixed(0)}%
                    </span>
                  </button>
                )
              })}
            </div>

            <p className="text-[10px] leading-snug text-ink-muted">
              Sensibilidade do recorte municipal vs. ref. CPI (36% por imóvel CAR, 2009–2023).
            </p>
          </>
        ) : (
          <p className="text-[10.5px] leading-snug text-ink-muted">
            2013 é ano-base do estoque PRODES. Selecione 2014–2023 na linha do tempo para ver a
            exposição ao incremento anual.
          </p>
        )}
      </div>

      {/* 3) Estrutura Institucional (Públicos vs. Privados + Ranking de Bancos AL) */}
      <div className="space-y-2 p-3.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
            Instituições {analytics.scopeIsState ? "(AL)" : ""}
          </span>
          <span className="font-mono text-[9.5px] text-ink-muted tabular-nums">
            {pubShare.toFixed(0)}% Pub · {privShare.toFixed(0)}% Priv
          </span>
        </div>

        {/* Barra proporcional Públicos vs Privados */}
        <div className="flex h-2 w-full overflow-hidden rounded-[1px] bg-paper">
          <span
            style={{ width: `${pubShare}%` }}
            className="bg-forest transition-all duration-200"
            title={`Bancos Públicos: ${pubShare.toFixed(1)}%`}
          />
          <span
            style={{ width: `${privShare}%` }}
            className="bg-emerald transition-all duration-200"
            title={`Bancos Privados: ${privShare.toFixed(1)}%`}
          />
        </div>

        <ul className="space-y-1 pt-0.5">
          {analytics.banks.slice(0, 6).map((b) => {
            const expPct = getBankExpPct(b)
            return (
              <li
                key={b.cnpj}
                className="flex items-center justify-between gap-2 text-[10.5px]"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={
                      b.tipo === "publico"
                        ? "size-1.5 shrink-0 rounded-full bg-forest"
                        : "size-1.5 shrink-0 rounded-full bg-emerald"
                    }
                    title={b.tipo === "publico" ? "Banco Público" : "Banco Privado"}
                  />
                  <span className="truncate font-medium text-forest">{b.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] tabular-nums">
                  <span className="text-forest">{formatBrlMi(b.ruralMi, 1)}</span>
                  {exposure.hasProdesFlow && expPct !== null && (
                    <span
                      title={`Exposição em ${EXPOSURE_THRESHOLDS[threshold].label}`}
                      className="w-9 text-right text-[#C24628]"
                    >
                      {expPct.toFixed(0)}%
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>

        <p className="text-[9.5px] leading-snug text-ink-subtle">
          ESTBAN (Doc. 4500/BCB) cobre bancos comerciais/múltiplos; cooperativas singulares não
          constam nesta base.
        </p>
      </div>

      {/* 4) Top 5 Municípios-Polo (Agências) */}
      {analytics.top5Muns.length > 0 && (
        <div className="space-y-2 p-3.5">
          <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
            Principais Polos Bancários ({analytics.year})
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
                    {exposure.hasProdesFlow && item.exposed && (
                      <span
                        title={`Exposto (${EXPOSURE_THRESHOLDS[threshold].label})`}
                        className="size-1.5 shrink-0 rounded-full bg-[#C24628]"
                      />
                    )}
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] font-semibold text-forest tabular-nums">
                    {formatBrlMi(item.saldoMi, 1)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* 5) Nota Metodológica Auditável */}
      <div className="bg-paper/40 px-3.5 py-2.5 text-[9.5px] leading-relaxed text-ink-subtle">
        <strong className="font-semibold text-ink-muted">Nota:</strong> saldos nominais de
        fechamento (dez.) contabilizados no <em>município da agência bancária</em> — mede
        exposição territorial, não localização do imóvel (CAR) nem causalidade.
      </div>
    </div>
  )
}
