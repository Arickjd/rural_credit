import { Pause, Play } from "lucide-react"

interface ProdesTimelineBarProps {
  years: number[]
  selectedYear: number
  onSelectYear: (year: number) => void
  isPlaying: boolean
  onTogglePlay: () => void
  speed: 1 | 2
  onToggleSpeed: () => void
  /** Valores agregados por ano para a série de barras do eixo temporal */
  seriesByYear: Record<number, number | null>
  formatValue: (value: number | null | undefined) => string
  scopeLabel: string
  activeBarColor?: string
  ariaLabel?: string
}

export function ProdesTimelineBar({
  years,
  selectedYear,
  onSelectYear,
  isPlaying,
  onTogglePlay,
  speed,
  onToggleSpeed,
  seriesByYear,
  formatValue,
  scopeLabel,
  activeBarColor = "#C24628",
  ariaLabel = "Linha do tempo da série histórica",
}: ProdesTimelineBarProps) {
  const activeIdx = Math.max(0, years.indexOf(selectedYear))

  const maxVal = years.reduce((acc, y) => {
    const v = seriesByYear[y]
    return v !== null && v !== undefined && v > acc ? v : acc
  }, 0)

  const formattedCurrent = formatValue(seriesByYear[selectedYear])

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className="flex shrink-0 flex-wrap items-center gap-3 border-t border-rule bg-surface px-4 py-2.5 lg:flex-nowrap lg:gap-4"
    >
      {/* Controles de reprodução */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          data-agent-target="timeline-play"
          onClick={onTogglePlay}
          title={isPlaying ? "Pausar evolução temporal" : "Reproduzir evolução temporal"}
          aria-label={isPlaying ? "Pausar evolução temporal" : "Reproduzir evolução temporal"}
          className="inline-flex size-8 items-center justify-center rounded-[2px] border border-forest bg-forest text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-emerald"
        >
          {isPlaying ? (
            <Pause className="size-3.5 fill-emerald text-emerald" />
          ) : (
            <Play className="size-3.5 translate-x-[0.5px] fill-emerald text-emerald" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleSpeed}
          title="Alterar velocidade da animação"
          aria-label={`Velocidade atual ${speed}x`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-rule bg-paper font-mono text-[10.5px] font-semibold text-forest transition-colors hover:border-forest focus-visible:outline-2 focus-visible:outline-emerald"
        >
          {speed}×
        </button>
      </div>

      {/* Eixo temporal clicável com mini-barras proporcionais + slider */}
      <div className="flex min-w-[220px] flex-1 flex-col gap-1">
        <div
          className="grid items-end gap-1"
          style={{ gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))` }}
        >
          {years.map((year) => {
            const isSelected = year === selectedYear
            const val = seriesByYear[year]
            const heightPct =
              maxVal > 0 && val !== null && val !== undefined
                ? Math.max(12, Math.round((val / maxVal) * 100))
                : 8

            return (
              <button
                key={year}
                type="button"
                data-agent-target={`timeline-year-${year}`}
                onClick={() => onSelectYear(year)}
                aria-pressed={isSelected}
                title={`${year}: ${formatValue(val)}`}
                className="group flex flex-col items-center gap-1 rounded-[2px] pt-0.5 focus-visible:outline-2 focus-visible:outline-emerald"
              >
                <span className="flex h-5 w-full items-end justify-center px-0.5">
                  <span
                    style={{
                      height: `${heightPct}%`,
                      backgroundColor: isSelected ? activeBarColor : undefined,
                    }}
                    className={
                      isSelected
                        ? "w-full max-w-[18px] rounded-t-[1px] transition-all duration-150"
                        : "w-full max-w-[18px] rounded-t-[1px] bg-[#D6DDD8] transition-all duration-150 group-hover:bg-[#9FB5A9]"
                    }
                  />
                </span>
                <span
                  className={
                    isSelected
                      ? "border-b-2 border-emerald pb-0.5 font-mono text-[10.5px] font-bold text-forest tabular-nums"
                      : "border-b-2 border-transparent pb-0.5 font-mono text-[10px] text-ink-muted tabular-nums transition-colors group-hover:text-forest"
                  }
                >
                  {year}
                </span>
              </button>
            )
          })}
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(0, years.length - 1)}
          step={1}
          value={activeIdx}
          aria-label="Selecionar ano"
          onChange={(e) => {
            const nextYear = years[Number(e.target.value)]
            if (nextYear !== undefined) onSelectYear(nextYear)
          }}
          className="h-1 w-full cursor-pointer appearance-none rounded-none bg-rule accent-[#122517]"
        />
      </div>

      {/* Resumo tabular do ano selecionado */}
      <div className="hidden shrink-0 flex-col items-end border-l border-rule pl-4 sm:flex">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-subtle">
          {scopeLabel} · {selectedYear}
        </span>
        <span className="font-mono text-xs font-bold text-forest tabular-nums">
          {formattedCurrent}
        </span>
      </div>
    </div>
  )
}
