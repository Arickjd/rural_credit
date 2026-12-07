import { useEffect, useState } from "react"
import { Pause, Play } from "lucide-react"

import { CONFIG } from "@/config"
import { cn } from "@/lib/utils"

interface HubNode {
  id: string
  name: string
  uf: string
  biome: "Amazônia" | "Cerrado"
  x: number
  y: number
}

const HUBS: HubNode[] = [
  { id: "manaus", name: "Manaus", uf: "AM", biome: "Amazônia", x: 188, y: 128 },
  { id: "labrea", name: "Lábrea", uf: "AM", biome: "Amazônia", x: 136, y: 184 },
  { id: "apui", name: "Apuí", uf: "AM", biome: "Amazônia", x: 194, y: 196 },
  { id: "porto-velho", name: "Porto Velho", uf: "RO", biome: "Amazônia", x: 146, y: 222 },
  { id: "colniza", name: "Colniza", uf: "MT", biome: "Amazônia", x: 204, y: 242 },
  { id: "novo-progresso", name: "Novo Progresso", uf: "PA", biome: "Amazônia", x: 254, y: 212 },
  { id: "altamira", name: "Altamira", uf: "PA", biome: "Amazônia", x: 288, y: 158 },
  { id: "pacaja", name: "Pacajá", uf: "PA", biome: "Amazônia", x: 326, y: 162 },
  { id: "portel", name: "Portel", uf: "PA", biome: "Amazônia", x: 318, y: 126 },
  { id: "sfx", name: "S. Félix do Xingu", uf: "PA", biome: "Amazônia", x: 306, y: 218 },
  { id: "balsas", name: "Balsas", uf: "MA", biome: "Cerrado", x: 392, y: 224 },
]

// Células geométricas discretas distribuídas dentro da silhueta da Amazônia Legal
const GRID_CELLS: Array<{ x: number; y: number; frontier?: boolean }> = [
  { x: 162, y: 74 }, { x: 186, y: 74 }, { x: 210, y: 74 },
  { x: 138, y: 98 }, { x: 162, y: 98 }, { x: 186, y: 98 }, { x: 210, y: 98 }, { x: 234, y: 98 }, { x: 258, y: 98 }, { x: 282, y: 98 }, { x: 306, y: 98 },
  { x: 114, y: 122 }, { x: 138, y: 122 }, { x: 162, y: 122 }, { x: 186, y: 122 }, { x: 210, y: 122 }, { x: 234, y: 122 }, { x: 258, y: 122 }, { x: 282, y: 122 }, { x: 306, y: 122 }, { x: 330, y: 122 }, { x: 354, y: 122 },
  { x: 90, y: 146 }, { x: 114, y: 146 }, { x: 138, y: 146 }, { x: 162, y: 146 }, { x: 186, y: 146 }, { x: 210, y: 146 }, { x: 234, y: 146 }, { x: 258, y: 146 }, { x: 282, y: 146, frontier: true }, { x: 306, y: 146, frontier: true }, { x: 330, y: 146, frontier: true }, { x: 354, y: 146 }, { x: 378, y: 146 },
  { x: 90, y: 170 }, { x: 114, y: 170 }, { x: 138, y: 170, frontier: true }, { x: 162, y: 170 }, { x: 186, y: 170, frontier: true }, { x: 210, y: 170 }, { x: 234, y: 170 }, { x: 258, y: 170, frontier: true }, { x: 282, y: 170, frontier: true }, { x: 306, y: 170, frontier: true }, { x: 330, y: 170, frontier: true }, { x: 354, y: 170 }, { x: 378, y: 170 }, { x: 402, y: 170 },
  { x: 90, y: 194, frontier: true }, { x: 114, y: 194, frontier: true }, { x: 138, y: 194, frontier: true }, { x: 162, y: 194, frontier: true }, { x: 186, y: 194, frontier: true }, { x: 210, y: 194, frontier: true }, { x: 234, y: 194, frontier: true }, { x: 258, y: 194, frontier: true }, { x: 282, y: 194, frontier: true }, { x: 306, y: 194, frontier: true }, { x: 330, y: 194, frontier: true }, { x: 354, y: 194, frontier: true }, { x: 378, y: 194, frontier: true }, { x: 402, y: 194 },
  { x: 114, y: 218, frontier: true }, { x: 138, y: 218, frontier: true }, { x: 162, y: 218, frontier: true }, { x: 186, y: 218, frontier: true }, { x: 210, y: 218, frontier: true }, { x: 234, y: 218, frontier: true }, { x: 258, y: 218, frontier: true }, { x: 282, y: 218, frontier: true }, { x: 306, y: 218, frontier: true }, { x: 330, y: 218, frontier: true }, { x: 354, y: 218, frontier: true }, { x: 378, y: 218, frontier: true },
  { x: 186, y: 242, frontier: true }, { x: 210, y: 242, frontier: true }, { x: 234, y: 242, frontier: true }, { x: 258, y: 242, frontier: true }, { x: 282, y: 242, frontier: true }, { x: 306, y: 242 }, { x: 330, y: 242 }, { x: 354, y: 242 },
  { x: 210, y: 266 }, { x: 234, y: 266 }, { x: 258, y: 266 }, { x: 282, y: 266 }, { x: 306, y: 266 },
]

export function CartographicInstrument({ active = true }: { active?: boolean }) {
  const [stepIndex, setStepIndex] = useState(CONFIG.timelineSeries.length - 1)
  const [isPlaying, setIsPlaying] = useState(true)
  const [hoveredHub, setHoveredHub] = useState<HubNode | null>(null)

  useEffect(() => {
    if (!isPlaying || !active) return
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % CONFIG.timelineSeries.length)
    }, 1850)
    return () => window.clearInterval(timer)
  }, [isPlaying, active])

  const activeFrame = CONFIG.timelineSeries[stepIndex]
  const activeSet = new Set<string>(activeFrame.activeHubs)

  // Sparkline 2013–2023 (PRODES km²)
  const values = CONFIG.timelineSeries.map((d) => d.prodesKm2)
  const minVal = Math.min(...values) * 0.9
  const maxVal = Math.max(...values) * 1.05
  const sparkW = 112
  const sparkH = 24
  const sparkPoints = CONFIG.timelineSeries.map((d, idx) => {
    const x = (idx / (CONFIG.timelineSeries.length - 1)) * (sparkW - 8) + 4
    const y = sparkH - 4 - ((d.prodesKm2 - minVal) / (maxVal - minVal)) * (sparkH - 8)
    return { x, y, year: d.year }
  })
  const sparkPath = sparkPoints.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")
  const activeSparkPt = sparkPoints[stepIndex]

  const highlightedHub =
    hoveredHub ?? HUBS.find((h) => h.id === activeFrame.activeHubs[0]) ?? HUBS[0]

  return (
    <figure className="flex w-full flex-col border border-rule bg-surface rounded-[3px]">
      {/* Cabeçalho do instrumento cartográfico */}
      <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-block size-2 rounded-[1px] bg-emerald" aria-hidden="true" />
          <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-forest">
            Monitoramento · Amazônia Legal
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden font-mono text-[10px] tracking-wider text-ink-subtle sm:inline">
            05°N–18°S · 74°W–44°W
          </span>
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? "Pausar linha do tempo" : "Reproduzir linha do tempo"}
            className="inline-flex items-center gap-1 rounded-[2px] border border-rule px-2 py-0.5 font-mono text-[10px] text-ink-muted transition-colors duration-150 ease-editorial hover:border-forest hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
          >
            {isPlaying ? <Pause className="size-2.5" /> : <Play className="size-2.5" />}
            <span>{isPlaying ? "PAUSAR" : "RODAR"}</span>
          </button>
        </div>
      </div>

      {/* Área do mapa esquemático / grade municipal */}
      <div className="relative bg-paper/55 px-3 py-2">
        <svg
          viewBox="0 0 480 326"
          className="h-auto w-full select-none"
          role="img"
          aria-label={`Grade cartográfica da Amazônia Legal no ciclo PRODES ${activeFrame.year}`}
        >
          {/* Grade técnica de coordenadas */}
          {[60, 120, 180, 240, 300, 360, 420].map((x) => (
            <line key={`vx-${x}`} x1={x} y1={16} x2={x} y2={308} stroke="#E8ECE7" strokeWidth="0.75" />
          ))}
          {[56, 112, 168, 224, 280].map((y) => (
            <line key={`hy-${y}`} x1={20} y1={y} x2={460} y2={y} stroke="#E8ECE7" strokeWidth="0.75" />
          ))}

          {/* Rótulos discretos de coordenadas na moldura */}
          <text x="24" y="28" fill="#88978C" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            05°N
          </text>
          <text x="24" y="298" fill="#88978C" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            18°S
          </text>
          <text x="424" y="28" fill="#88978C" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
            44°W
          </text>

          {/* Silhueta geométrica simplificada da Amazônia Legal (9 UFs) */}
          <path
            d="M150 48 L208 40 L244 74 L288 80 L328 68 L364 96 L406 122 L434 160 L422 206 L408 250 L368 278 L334 294 L280 298 L224 298 L184 272 L156 248 L116 232 L78 214 L56 184 L70 144 L90 108 L122 76 Z"
            fill="#FFFFFF"
            stroke="#122517"
            strokeWidth="1.2"
          />

          {/* Linha interna tracejada: limite esquemático Bioma Amazônia | Cerrado/Pantanal */}
          <path
            d="M368 122 C358 168, 344 212, 314 248 C286 276, 250 282, 214 282"
            fill="none"
            stroke="#9AA99F"
            strokeWidth="0.9"
            strokeDasharray="3 4"
          />
          <text x="366" y="274" fill="#748479" fontSize="8" fontFamily="JetBrains Mono, monospace">
            CERRADO (34,6%)
          </text>
          <text x="82" y="96" fill="#748479" fontSize="8" fontFamily="JetBrains Mono, monospace">
            BIOMA AMAZÔNIA (64,2%)
          </text>

          {/* Matriz de células municipais (pulsa sutilmente na faixa ativa conforme o ano) */}
          {GRID_CELLS.map((cell, idx) => {
            const isHighlightedCell = cell.frontier && (idx + stepIndex) % 3 === 0
            return (
              <rect
                key={`${cell.x}-${cell.y}`}
                x={cell.x}
                y={cell.y}
                width="16"
                height="16"
                rx="1.5"
                fill={isHighlightedCell ? "#3AB4A0" : cell.frontier ? "#E6F2EE" : "#F3F5F2"}
                fillOpacity={isHighlightedCell ? 0.24 : 0.9}
                stroke={isHighlightedCell ? "#3AB4A0" : "#E4E8E3"}
                strokeWidth="0.75"
                className="transition-colors duration-500 ease-editorial"
              />
            )
          })}

          {/* Eixo hidrográfico de referência (Amazonas / Madeira / Xingu / Tocantins) */}
          <path
            d="M72 158 C126 148, 178 136, 232 128 C282 120, 326 112, 382 108"
            fill="none"
            stroke="#C7D6CE"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M146 222 C172 194, 200 164, 230 130"
            fill="none"
            stroke="#D6E1DB"
            strokeWidth="0.9"
          />
          <path
            d="M306 218 C302 184, 300 154, 308 118"
            fill="none"
            stroke="#D6E1DB"
            strokeWidth="0.9"
          />

          {/* Polos municipais monitorados */}
          {HUBS.map((hub) => {
            const isActive = activeSet.has(hub.id)
            const isSelected = highlightedHub.id === hub.id
            return (
              <g
                key={hub.id}
                onMouseEnter={() => setHoveredHub(hub)}
                onMouseLeave={() => setHoveredHub(null)}
                className="cursor-pointer"
              >
                {isActive && (
                  <circle
                    cx={hub.x}
                    cy={hub.y}
                    r={isSelected ? 12 : 9.5}
                    fill="#3AB4A0"
                    fillOpacity="0.14"
                    stroke="#3AB4A0"
                    strokeWidth="1"
                    className="cell-active-pulse transition-all duration-300 ease-editorial"
                  />
                )}
                <circle
                  cx={hub.x}
                  cy={hub.y}
                  r={isActive ? 3.5 : 2.3}
                  fill={isActive ? "#122517" : "#8FA095"}
                  stroke={isActive ? "#3AB4A0" : "#FFFFFF"}
                  strokeWidth={isActive ? "1.4" : "0.8"}
                  className="transition-all duration-300 ease-editorial"
                />
                {/* Área de hit maior para hover preciso */}
                <circle cx={hub.x} cy={hub.y} r="10" fill="transparent" />
              </g>
            )
          })}

          {/* Retícula editorial apontando para o polo selecionado */}
          <g className="pointer-events-none">
            <line
              x1={highlightedHub.x + 8}
              y1={highlightedHub.y - 8}
              x2={highlightedHub.x + 22}
              y2={highlightedHub.y - 20}
              stroke="#122517"
              strokeWidth="0.85"
            />
            <rect
              x={Math.min(highlightedHub.x + 22, 338)}
              y={Math.max(highlightedHub.y - 34, 18)}
              width="124"
              height="22"
              rx="2"
              fill="#FFFFFF"
              stroke="#122517"
              strokeWidth="0.85"
            />
            <text
              x={Math.min(highlightedHub.x + 28, 344)}
              y={Math.max(highlightedHub.y - 20, 32)}
              fill="#122517"
              fontSize="8.8"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {highlightedHub.name} · {highlightedHub.uf}
            </text>
          </g>
        </svg>

        {/* Legenda discreta no canto inferior do mapa */}
        <div className="flex items-center justify-between px-1 pt-1 font-mono text-[9.5px] text-ink-subtle">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-full border border-emerald bg-forest" />
              Polo ativo no ciclo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-[1px] border border-emerald bg-emerald/25" />
              Célula em alerta
            </span>
          </div>
          <span>Passe o cursor nos polos</span>
        </div>
      </div>

      {/* Linha do tempo interativa 2013–2023 */}
      <div className="border-t border-rule px-3 py-2">
        <div className="grid grid-cols-11 gap-0.5">
          {CONFIG.timelineSeries.map((frame, idx) => {
            const active = idx === stepIndex
            return (
              <button
                key={frame.year}
                type="button"
                onClick={() => {
                  setIsPlaying(false)
                  setStepIndex(idx)
                }}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-[2px] py-1 font-mono text-[10px] tabular-nums transition-colors duration-150 ease-editorial focus-visible:outline-2 focus-visible:outline-emerald",
                  active
                    ? "bg-emerald-tint font-semibold text-forest"
                    : "text-ink-subtle hover:bg-paper hover:text-forest"
                )}
              >
                <span
                  className={cn(
                    "h-[2px] w-full transition-colors duration-200",
                    active ? "bg-emerald" : "bg-transparent"
                  )}
                />
                <span>{String(frame.year).slice(2)}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Rodapé de telemetria tabular em tempo real */}
      <div className="grid grid-cols-3 divide-x divide-rule border-t border-rule bg-surface">
        <div className="px-3.5 py-3">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
            Ciclo PRODES
          </p>
          <p className="mt-1 font-mono text-lg font-semibold leading-none text-forest tabular-nums">
            {activeFrame.year}
          </p>
          <p className="mt-1 font-mono text-[10px] text-ink-muted">ago/{activeFrame.year - 1}–jul/{activeFrame.year}</p>
        </div>

        <div className="px-3.5 py-3">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
            Corte raso anual
          </p>
          <p className="mt-1 font-mono text-base font-semibold leading-none text-forest tabular-nums">
            {activeFrame.prodesKm2.toLocaleString("pt-BR")}{" "}
            <span className="text-[11px] font-normal text-ink-muted">km²</span>
          </p>
          <svg
            width={sparkW}
            height={sparkH}
            viewBox={`0 0 ${sparkW} ${sparkH}`}
            className="mt-1 overflow-visible"
            aria-hidden="true"
          >
            <path d={sparkPath} fill="none" stroke="#122517" strokeOpacity="0.3" strokeWidth="1.2" />
            <circle cx={activeSparkPt.x} cy={activeSparkPt.y} r="3" fill="#3AB4A0" stroke="#122517" strokeWidth="1" />
          </svg>
        </div>

        <div className="px-3.5 py-3">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
            Expostos (≥10 km²)
          </p>
          <p className="mt-1 font-mono text-lg font-semibold leading-none text-emerald-deep tabular-nums">
            {activeFrame.exposedMunPct.toFixed(1).replace(".", ",")}%
          </p>
          <p className="mt-1 font-mono text-[10px] text-ink-muted">de 772 mun. · 9 UFs</p>
        </div>
      </div>
    </figure>
  )
}
