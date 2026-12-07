import { useCallback, useEffect, useRef, useState } from "react"

import { BlockConhecimento } from "@/components/BlockConhecimento"
import { BlockDadosApi } from "@/components/BlockDadosApi"
import { BlockHero } from "@/components/BlockHero"
import { GuideModal } from "@/components/GuideModal"
import { PlatformView } from "@/components/PlatformView"
import { SpatialNavigator, type SectionId } from "@/components/SpatialNavigator"
import { cn } from "@/lib/utils"

type HorizontalView = "landing" | "platform"

export function App() {
  const [view, setView] = useState<HorizontalView>("landing")
  const [activeSection, setActiveSection] = useState<SectionId>("inicio")
  const [guideOpen, setGuideOpen] = useState(false)

  const verticalContainerRef = useRef<HTMLDivElement | null>(null)

  const navigateToSection = useCallback((sectionId: SectionId) => {
    setView("landing")
    // Aguarda um frame caso venha da vista horizontal da plataforma
    window.requestAnimationFrame(() => {
      const container = verticalContainerRef.current
      if (!container) return
      const target = container.querySelector<HTMLElement>(`#${sectionId}`)
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" })
      }
    })
  }, [])

  // Observa qual bloco vertical está ativo dentro do container rolável
  useEffect(() => {
    const container = verticalContainerRef.current
    if (!container) return

    const sections = Array.from(
      container.querySelectorAll<HTMLElement>("section[id]")
    )
    if (sections.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id as SectionId)
        }
      },
      {
        root: container,
        threshold: [0.35, 0.6],
      }
    )

    sections.forEach((sec) => observer.observe(sec))
    return () => observer.disconnect()
  }, [])

  // Atalhos discretos de teclado (ESC / setas horizontais)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (guideOpen) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return

      if ((e.key === "Escape" || e.key === "ArrowLeft") && view === "platform") {
        setView("landing")
      } else if (e.key === "ArrowRight" && view === "landing" && activeSection === "inicio") {
        setView("platform")
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [view, activeSection, guideOpen])

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-paper text-forest">
      {/* Plano 2D: faixa horizontal de 200% (Esquerda: Blocos Verticais | Direita: Plataforma) */}
      <div
        className={cn(
          "flex h-full w-[200%] transition-transform duration-500 ease-editorial",
          view === "platform" ? "-translate-x-1/2" : "translate-x-0"
        )}
      >
        {/* EIXO VERTICAL — Landing (Bloco 1) + Blocos 2 e 3 */}
        <div
          ref={verticalContainerRef}
          aria-hidden={view === "platform"}
          className="editorial-scroll relative h-full w-1/2 overflow-y-auto overflow-x-hidden scroll-smooth lg:snap-y lg:snap-mandatory"
        >
          <BlockHero
            isVisible={view === "landing" && activeSection === "inicio"}
            onOpenPlatform={() => setView("platform")}
            onNavigateSection={navigateToSection}
            onOpenGuide={() => setGuideOpen(true)}
          />

          <BlockDadosApi
            onOpenPlatform={() => setView("platform")}
            onNavigateNext={() => navigateToSection("conhecimento")}
          />

          <BlockConhecimento
            onBackToTop={() => navigateToSection("inicio")}
            onOpenGuide={() => setGuideOpen(true)}
          />
        </div>

        {/* EIXO HORIZONTAL (Direita →) — Bloco Lateral: Plataforma Interativa */}
        <div
          aria-hidden={view === "landing"}
          className="h-full w-1/2 shrink-0 overflow-hidden border-l border-rule"
        >
          <PlatformView
            isActive={view === "platform"}
            onBackHome={() => setView("landing")}
            onOpenGuide={() => setGuideOpen(true)}
          />
        </div>
      </div>

      {/* Navegador espacial fixo discreto (visível apenas no plano da Landing) */}
      {view === "landing" && (
        <SpatialNavigator
          activeSection={activeSection}
          onSelectSection={navigateToSection}
          onOpenPlatform={() => setView("platform")}
        />
      )}

      {/* Modal leve do Guia de Utilização (acessível do Hero, Bloco Lateral e Bloco 3) */}
      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  )
}

export default App
