import { MapPin } from "lucide-react"

const MONITORING_NODES = [
  { id: "altamira", label: "Altamira · PA", x: 355, y: 215, risk: true, delay: "0s" },
  { id: "sfx", label: "S. Félix do Xingu · PA", x: 368, y: 282, risk: true, delay: "0.7s" },
  { id: "sorriso", label: "Sorriso · MT", x: 292, y: 378, risk: true, delay: "1.3s" },
  { id: "porto-velho", label: "Porto Velho · RO", x: 184, y: 302, risk: true, delay: "0.4s" },
  { id: "labrea", label: "Lábrea · AM", x: 162, y: 256, risk: true, delay: "1.8s" },
  { id: "balsas", label: "Balsas · MA", x: 472, y: 296, risk: false, delay: "1.0s" },
  { id: "manaus", label: "Manaus · AM", x: 236, y: 188, risk: false, delay: "2.1s" },
  { id: "boa-vista", label: "Boa Vista · RR", x: 224, y: 92, risk: false, delay: "0.9s" },
]

export function HeroCartography() {
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-forest p-8 text-white lg:p-12">
      {/* Gradiente atmosférico de profundidade */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 72% 28%, rgba(58, 180, 160, 0.22) 0%, rgba(18, 37, 23, 0) 56%), radial-gradient(circle at 28% 78%, rgba(200, 75, 49, 0.14) 0%, rgba(18, 37, 23, 0) 52%)",
        }}
      />

      {/* Grade geográfica sutil (latitude / longitude) */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.09]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #3AB4A0 1px, transparent 1px), linear-gradient(to bottom, #3AB4A0 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Cabeçalho técnico discreto do painel cartográfico */}
      <div className="relative z-10 flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.14em] text-[#9BC4B7]">
        <span>Recorte Espacial · Amazônia Legal</span>
        <span>05°N – 18°S · 44°W – 74°W</span>
      </div>

      {/* Ilustração cartográfica vetorial da Bacia Amazônica e Arco do Desmatamento */}
      <div className="relative z-10 my-auto flex items-center justify-center py-4">
        <svg
          viewBox="0 0 580 460"
          className="h-auto w-full max-w-[540px] drop-shadow-[0_14px_34px_rgba(0,0,0,0.35)]"
          role="img"
          aria-label="Representação cartográfica da Amazônia Legal com polos regionais de monitoramento"
        >
          <defs>
            <linearGradient id="basinFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1D4532" stopOpacity="0.92" />
              <stop offset="60%" stopColor="#163324" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#1E3426" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id="riverStroke" x1="0%" y1="50%" x2="100%" y2="30%">
              <stop offset="0%" stopColor="#3AB4A0" stopOpacity="0.35" />
              <stop offset="55%" stopColor="#3AB4A0" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#7CE0CE" stopOpacity="0.7" />
            </linearGradient>
            <linearGradient id="arcHeat" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#C84B31" stopOpacity="0.65" />
              <stop offset="55%" stopColor="#D9822B" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#3AB4A0" stopOpacity="0.35" />
            </linearGradient>
          </defs>

          {/* Silhueta estilizada da Amazônia Legal (9 estados) */}
          <path
            d="M172 68 L238 56 L278 96 L332 104 L380 86 L418 118 L478 148 L518 192 L506 254 L496 318 L450 364 L418 398 L360 412 L292 418 L244 388 L210 356 L160 338 L108 320 L74 282 L88 228 L108 176 L142 126 Z"
            fill="url(#basinFill)"
            stroke="#3AB4A0"
            strokeOpacity="0.48"
            strokeWidth="1.6"
          />

          {/* Curvas topográficas / contorno interno de bioma */}
          <path
            d="M184 96 L246 88 L302 126 L362 122 L416 154 L452 204 L436 274 L388 330 L310 352 L228 326 L142 292 L120 232 L148 164 Z"
            fill="none"
            stroke="#3AB4A0"
            strokeOpacity="0.22"
            strokeWidth="1"
            strokeDasharray="4 6"
          />

          {/* Rede hidrográfica estilizada (Rio Amazonas, Negro, Madeira, Tapajós, Xingu, Tocantins) */}
          <path
            d="M96 226 C158 214, 212 198, 274 186 C332 175, 386 164, 456 156"
            fill="none"
            stroke="url(#riverStroke)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M168 122 C196 146, 218 168, 240 191"
            fill="none"
            stroke="#3AB4A0"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
          <path
            d="M160 322 C192 288, 224 248, 266 190"
            fill="none"
            stroke="#3AB4A0"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
          <path
            d="M286 368 C298 310, 314 252, 336 176"
            fill="none"
            stroke="#3AB4A0"
            strokeOpacity="0.4"
            strokeWidth="1.35"
          />
          <path
            d="M368 332 C366 278, 364 232, 376 168"
            fill="none"
            stroke="#3AB4A0"
            strokeOpacity="0.4"
            strokeWidth="1.35"
          />
          <path
            d="M440 356 C436 296, 434 234, 444 162"
            fill="none"
            stroke="#3AB4A0"
            strokeOpacity="0.35"
            strokeWidth="1.25"
          />

          {/* Faixa conceitual do Arco do Desmatamento */}
          <path
            d="M116 306 C176 324, 248 364, 326 366 C394 368, 446 322, 488 264"
            fill="none"
            stroke="url(#arcHeat)"
            strokeWidth="14"
            strokeLinecap="round"
            opacity="0.32"
          />
          <path
            d="M116 306 C176 324, 248 364, 326 366 C394 368, 446 322, 488 264"
            fill="none"
            stroke="#E58B68"
            strokeOpacity="0.5"
            strokeWidth="1.2"
            strokeDasharray="3 5"
          />

          {/* Nós de monitoramento territorial */}
          {MONITORING_NODES.map((node) => (
            <g key={node.id}>
              <circle
                cx={node.x}
                cy={node.y}
                r={node.risk ? 11 : 8}
                fill={node.risk ? "#C84B31" : "#3AB4A0"}
                fillOpacity="0.22"
                className="picd-node-pulse"
                style={{ animationDelay: node.delay }}
              />
              <circle
                cx={node.x}
                cy={node.y}
                r="4"
                fill={node.risk ? "#E9775A" : "#3AB4A0"}
                stroke="#122517"
                strokeWidth="1.5"
              />
              <text
                x={node.x + 9}
                y={node.y + 3}
                fill="#D7E6DE"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                opacity="0.88"
              >
                {node.label}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Barra de telemetria territorial (estilo glass institucional) */}
      <div className="relative z-10 grid grid-cols-3 gap-3 rounded-xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur-md">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#9BC4B7]">
            Cobertura
          </p>
          <p className="mt-1 font-display text-sm font-bold text-white">
            9 Estados · 772 mun.
          </p>
        </div>
        <div className="border-x border-white/10 px-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#9BC4B7]">
            Calendário
          </p>
          <p className="mt-1 whitespace-nowrap font-display text-sm font-bold text-white">
            Ano PRODES (ago–jul)
          </p>
        </div>
        <div className="flex flex-col justify-between pl-1">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#9BC4B7]">
            Legenda
          </p>
          <div className="mt-1 flex items-center gap-3 text-[11px] text-[#D7E6DE]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3 text-[#E9775A]" /> Fronteira ativa
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-teal" /> Polos
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
