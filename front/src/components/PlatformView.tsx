import { useEffect, useState } from "react"
import { ArrowLeft, ExternalLink, FileText } from "lucide-react"

import { BrazilInteractiveMap } from "@/components/BrazilInteractiveMap"
import { CONFIG, isConfiguredUrl } from "@/config"

interface PlatformViewProps {
  isActive: boolean
  onBackHome: () => void
  onOpenGuide: () => void
}

export function PlatformView({
  isActive,
  onBackHome,
  onOpenGuide,
}: PlatformViewProps) {
  const hasExternalEmbed = (() => {
    if (!isConfiguredUrl(CONFIG.links.plataformaUrl)) return false
    if (typeof window === "undefined") return true
    try {
      const target = new URL(CONFIG.links.plataformaUrl, window.location.origin)
      // Evita loop recursivo de <iframe> caso a URL aponte para a própria SPA
      return target.origin !== window.location.origin
    } catch {
      return false
    }
  })()
  const [iframeLoaded, setIframeLoaded] = useState(false)
  const [hasMountedMap, setHasMountedMap] = useState(isActive)

  useEffect(() => {
    if (isActive && !hasMountedMap) setHasMountedMap(true)
  }, [isActive, hasMountedMap])

  return (
    <div className="flex h-dvh w-full flex-col bg-paper">
      {/* Barra superior ultra-compacta: 48px exatos (h-12) */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-rule bg-surface px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="group inline-flex items-center gap-2 rounded-[2px] border border-rule px-2.5 py-1 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-emerald"
          >
            <ArrowLeft className="size-3.5 text-emerald-deep transition-transform duration-150 ease-editorial group-hover:-translate-x-0.5" />
            <span>Voltar ao Início</span>
          </button>
          <kbd className="hidden rounded-[2px] border border-rule bg-paper px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle md:inline-block">
            ESC
          </kbd>
        </div>

        <div className="flex items-center gap-2 truncate px-2">
          <span className="size-1.5 shrink-0 rounded-full bg-emerald" aria-hidden="true" />
          <span className="truncate font-mono text-[11px] font-medium tracking-[0.04em] text-forest">
            Plataforma Interativa · Brasil &amp; Amazônia Legal (2013–2023)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-rule-strong bg-surface px-2.5 py-1 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-emerald-tint focus-visible:outline-2 focus-visible:outline-emerald"
          >
            <FileText className="size-3.5 text-emerald-deep" />
            <span className="hidden sm:inline">Guia de Utilização (PDF)</span>
            <span className="sm:hidden">Guia</span>
          </button>

          {hasExternalEmbed && (
            <a
              href={CONFIG.links.plataformaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-[2px] border border-rule px-2.5 py-1 font-mono text-[11px] text-ink-muted transition-colors hover:border-forest hover:text-forest focus-visible:outline-2 focus-visible:outline-emerald"
            >
              <span className="hidden md:inline">Abrir em nova aba</span>
              <ExternalLink className="size-3" />
            </a>
          )}
        </div>
      </header>

      {/* Área principal restante da tela */}
      <main className="relative flex-1 overflow-hidden">
        {hasExternalEmbed ? (
          <>
            {!iframeLoaded && (
              <div
                aria-busy="true"
                className="paper-grid absolute inset-0 z-10 flex items-center justify-center p-6"
              >
                <div className="border border-rule bg-surface px-4 py-3 font-mono text-xs text-forest rounded-[3px]">
                  Carregando aplicativo interativo...
                </div>
              </div>
            )}
            {isActive && (
              <iframe
                src={CONFIG.links.plataformaUrl}
                title="Plataforma Interativa de Crédito Rural e Desmatamento na Amazônia Legal"
                onLoad={() => setIframeLoaded(true)}
                className="h-full w-full border-0 bg-surface"
              />
            )}
          </>
        ) : (
          hasMountedMap && <BrazilInteractiveMap />
        )}
      </main>
    </div>
  )
}
