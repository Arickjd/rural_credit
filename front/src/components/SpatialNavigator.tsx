import { ArrowRight, ArrowUp } from "lucide-react"

import { cn } from "@/lib/utils"

export type SectionId = "inicio" | "dados" | "conhecimento"

interface SpatialNavigatorProps {
  activeSection: SectionId
  onSelectSection: (id: SectionId) => void
  onOpenPlatform: () => void
}

const ITEMS: Array<{ id: SectionId; index: string; label: string }> = [
  { id: "inicio", index: "00", label: "Início" },
  { id: "dados", index: "01", label: "Banco & API" },
  { id: "conhecimento", index: "02", label: "Fact Sheet & Wiki" },
]

export function SpatialNavigator({
  activeSection,
  onSelectSection,
  onOpenPlatform,
}: SpatialNavigatorProps) {
  const activeItem = ITEMS.find((i) => i.id === activeSection) ?? ITEMS[0]

  return (
    <>
      {/* Breadcrumb flutuante discreto quando o usuário desce para os Blocos 2 ou 3 */}
      {activeSection !== "inicio" && (
        <nav
          aria-label="Localização atual e atalhos"
          className="fixed top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[3px] border border-rule-strong bg-surface/95 px-3 py-1.5 font-mono text-[11px] text-forest"
        >
          <button
            type="button"
            onClick={() => onSelectSection("inicio")}
            className="inline-flex items-center gap-1 text-ink-muted transition-colors hover:text-forest focus-visible:outline-2 focus-visible:outline-emerald"
          >
            <ArrowUp className="size-3 text-emerald-deep" />
            <span>00 Início</span>
          </button>

          <span className="text-rule-strong" aria-hidden="true">
            /
          </span>

          <span className="font-semibold text-forest">
            {activeItem.index} {activeItem.label}
          </span>

          <span className="h-3 w-px bg-rule-strong" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenPlatform}
            className="inline-flex items-center gap-1 font-medium text-emerald-deep transition-colors hover:text-forest focus-visible:outline-2 focus-visible:outline-emerald"
          >
            <span>Plataforma</span>
            <ArrowRight className="size-3" />
          </button>
        </nav>
      )}

      {/* Trilho lateral minimalista (eixo vertical + eixo horizontal) em telas largas */}
      <aside
        aria-label="Navegação espacial em blocos"
        className="fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 flex-col border border-rule bg-surface/95 rounded-[3px] xl:flex"
      >
        <div className="flex flex-col divide-y divide-rule">
          {ITEMS.map((item) => {
            const isActive = activeSection === item.id
            return (
              <button
                key={item.id}
                type="button"
                title={`${item.index} / ${item.label}`}
                aria-label={`Ir para ${item.label}`}
                aria-current={isActive ? "location" : undefined}
                onClick={() => onSelectSection(item.id)}
                className={cn(
                  "relative flex h-9 w-9 items-center justify-center font-mono text-[10.5px] transition-colors duration-150 ease-editorial focus-visible:outline-2 focus-visible:outline-emerald",
                  isActive
                    ? "bg-emerald-tint font-semibold text-forest"
                    : "text-ink-subtle hover:bg-paper hover:text-forest"
                )}
              >
                {isActive && (
                  <span
                    className="absolute inset-y-0 left-0 w-[2px] bg-emerald"
                    aria-hidden="true"
                  />
                )}
                {item.index}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          title="Abrir Plataforma Interativa (→)"
          aria-label="Abrir Plataforma Interativa"
          onClick={onOpenPlatform}
          className="flex h-9 w-9 items-center justify-center border-t border-rule-strong bg-forest text-emerald transition-colors hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-emerald"
        >
          <ArrowRight className="size-3.5" />
        </button>
      </aside>
    </>
  )
}
