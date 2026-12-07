import { createPortal } from "react-dom"

export interface GhostCursorState {
  visible: boolean
  x: number
  y: number
  label: string
  clicking: boolean
}

export function GhostCursorOverlay({ state }: { state: GhostCursorState }) {
  if (!state.visible || typeof document === "undefined") return null

  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
    >
      <div
        style={{
          transform: `translate3d(${Math.round(state.x)}px, ${Math.round(state.y)}px, 0)`,
          transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="absolute top-0 left-0 will-change-transform"
      >
        {/* Anel seco de clique (sem neon/blur) */}
        <span
          className={
            state.clicking
              ? "absolute -top-3 -left-3 size-6 rounded-full border-2 border-emerald opacity-100 scale-125 transition-all duration-200 ease-editorial"
              : "absolute -top-3 -left-3 size-6 rounded-full border-2 border-emerald opacity-0 scale-50 transition-all duration-200 ease-editorial"
          }
        />

        {/* Seta cartográfica minimalista (#122517 com contorno branco nítido) */}
        <svg
          width="22"
          height="24"
          viewBox="0 0 22 24"
          fill="none"
          className={
            state.clicking
              ? "origin-top-left scale-90 transition-transform duration-100"
              : "origin-top-left scale-100 transition-transform duration-150"
          }
        >
          <path
            d="M2 2L8.2 20.5L11.4 13.2L19 10.6L2 2Z"
            fill="#122517"
            stroke="#FFFFFF"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>

        {/* Etiqueta técnica da ação em execução */}
        {state.label && (
          <div className="mt-1 ml-4 inline-flex max-w-[240px] items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-2 py-1 font-mono text-[10px] font-medium text-white">
            <span className="size-1.5 shrink-0 rounded-full bg-emerald" />
            <span className="truncate">{state.label}</span>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
