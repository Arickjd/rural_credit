import { ArrowDown, ArrowRight, FileText } from "lucide-react"

import { CartographicInstrument } from "@/components/CartographicInstrument"
import { CONFIG } from "@/config"

const OFFICIAL_SOURCE_LOGOS = [
  {
    name: "Banco Central do Brasil (BCB)",
    short: "BCB",
    src: "/logos/logo_bcb.jpeg",
    bg: "bg-white",
    imgClass: "p-1.5 object-contain",
  },
  {
    name: "Instituto Nacional de Pesquisas Espaciais (INPE · PRODES)",
    short: "INPE",
    src: "/logos/logo_inpe.jpeg",
    bg: "bg-white",
    imgClass: "p-1.5 object-contain",
  },
  {
    name: "Instituto Brasileiro de Geografia e Estatística (IBGE)",
    short: "IBGE",
    src: "/logos/logo_ibge.png",
    bg: "bg-[#004A8F]",
    imgClass: "object-cover",
  },
  {
    name: "Base dos Dados",
    short: "Base dos Dados",
    src: "/logos/logo_base_dados.png",
    bg: "bg-[#FAFAFA]",
    imgClass: "p-1.5 object-contain",
  },
] as const

interface BlockHeroProps {
  isVisible: boolean
  onOpenPlatform: () => void
  onNavigateSection: (sectionId: "inicio" | "dados" | "conhecimento") => void
  onOpenGuide: () => void
}

export function BlockHero({
  isVisible,
  onOpenPlatform,
  onNavigateSection,
  onOpenGuide,
}: BlockHeroProps) {
  return (
    <section
      id="inicio"
      className="paper-grid relative flex min-h-dvh w-full flex-col justify-between border-b border-rule lg:snap-start lg:snap-always"
    >
      {/* Cabeçalho editorial minimalista */}
      <header className="w-full border-b border-rule bg-surface/90">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <svg
              width="24"
              height="24"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="64" height="64" rx="8" fill="#122517" />
              <path d="M16 46L30 16H36.5L22.5 46H16Z" fill="#FFFFFF" />
              <path d="M35 46L48 26V46H35Z" fill="#3AB4A0" />
              <circle cx="45" cy="18" r="3.5" fill="#3AB4A0" />
            </svg>
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-sm font-bold tracking-tight text-forest">
                {CONFIG.project.code}
              </span>
              <span className="hidden h-3 w-px bg-rule-strong sm:inline-block" aria-hidden="true" />
              <span className="hidden text-xs text-ink-muted sm:inline">
                {CONFIG.project.shortName}
              </span>
            </div>
          </div>

          <nav aria-label="Navegação principal" className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={onOpenPlatform}
              className="inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:bg-emerald-tint hover:text-emerald-deep focus-visible:outline-2 focus-visible:outline-emerald"
            >
              <span>Plataforma</span>
              <ArrowRight className="size-3 text-emerald-deep" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection("dados")}
              className="rounded-[2px] px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors duration-150 ease-editorial hover:bg-paper-alt hover:text-forest focus-visible:outline-2 focus-visible:outline-emerald"
            >
              Banco &amp; API
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection("conhecimento")}
              className="hidden rounded-[2px] px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors duration-150 ease-editorial hover:bg-paper-alt hover:text-forest focus-visible:outline-2 focus-visible:outline-emerald sm:inline-block"
            >
              Fact Sheet
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection("conhecimento")}
              className="hidden rounded-[2px] px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors duration-150 ease-editorial hover:bg-paper-alt hover:text-forest focus-visible:outline-2 focus-visible:outline-emerald sm:inline-block"
            >
              Wiki
            </button>
          </nav>
        </div>
      </header>

      {/* Corpo central assimétrico (60% esquerda / 40% direita) */}
      <div className="mx-auto my-auto w-full max-w-[1320px] px-6 py-10 lg:px-10 lg:py-0">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Coluna Esquerda (~60% -> 7/12) */}
          <div className="flex flex-col lg:col-span-7">
            <div className="inline-flex w-fit items-center gap-2 border border-rule bg-surface px-2.5 py-1 rounded-[2px]">
              <span className="size-1.5 rounded-full bg-emerald" aria-hidden="true" />
              <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-forest">
                {CONFIG.project.eyebrow}
              </span>
            </div>

            <h1 className="mt-6 max-w-2xl font-display text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-forest sm:text-5xl xl:text-[3.35rem]">
              Crédito Rural e Desmatamento na Amazônia Legal
            </h1>

            <p className="mt-5 max-w-xl text-[15.5px] leading-[1.65] text-ink-muted">
              Plataforma aberta de monitoramento territorial que integra microdados públicos de
              crédito rural, desmatamento anual por corte raso e bases oficiais em uma série
              municipal auditável e atualizada automaticamente.
            </p>

            {/* Fontes oficiais dos dados (selos estáticos) */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {OFFICIAL_SOURCE_LOGOS.map((source) => (
                <div
                  key={source.short}
                  title={source.name}
                  className={`flex size-13 select-none items-center justify-center overflow-hidden rounded-[10px] border border-rule-strong/70 shadow-xs sm:size-14 ${source.bg}`}
                >
                  <img
                    src={source.src}
                    alt={source.name}
                    className={`pointer-events-none size-full ${source.imgClass}`}
                    loading="eager"
                  />
                </div>
              ))}
            </div>

            {/* Hierarquia de ações */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenPlatform}
                className="group inline-flex items-center gap-2.5 rounded-[3px] border border-forest bg-forest px-5 py-3 text-sm font-medium text-white transition-colors duration-200 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
              >
                <span>Abrir Plataforma Interativa</span>
                <ArrowRight className="size-4 text-emerald transition-transform duration-200 ease-editorial group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("dados")}
                className="group inline-flex items-center gap-2 rounded-[3px] border border-rule-strong bg-surface px-5 py-3 text-sm font-medium text-forest transition-colors duration-200 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
              >
                <span>Explorar Dados, API e Documentos</span>
                <ArrowDown className="size-4 text-ink-muted transition-transform duration-200 ease-editorial group-hover:translate-y-0.5 group-hover:text-forest" />
              </button>
            </div>

            {/* Link terciário discreto */}
            <div className="mt-4 flex items-center gap-4">
              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted underline decoration-rule-strong underline-offset-4 transition-colors duration-150 ease-editorial hover:text-forest hover:decoration-emerald focus-visible:outline-2 focus-visible:outline-emerald"
              >
                <FileText className="size-3.5 text-emerald-deep" />
                <span>Guia de Utilização (PDF)</span>
              </button>
            </div>

            {/* Faixa técnica de metadados tabulares */}
            <dl className="mt-7 grid max-w-md grid-cols-2 border-t border-rule pt-4">
              <div className="pr-4">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                  Cobertura
                </dt>
                <dd className="mt-1 font-mono text-base font-semibold text-forest tabular-nums">
                  772 mun.
                </dd>
                <dd className="mt-0.5 text-[11px] text-ink-muted">9 UFs · 3 biomas</dd>
              </div>

              <div className="border-l border-rule pl-4">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                  Série histórica
                </dt>
                <dd className="mt-1 font-mono text-base font-semibold text-forest tabular-nums">
                  2013–2023
                </dd>
              </div>
            </dl>
          </div>

          {/* Coluna Direita (~40% -> 5/12) */}
          <div className="lg:col-span-5">
            <CartographicInstrument active={isVisible} />
          </div>
        </div>
      </div>

      {/* Faixa inferior de orientação espacial 2D */}
      <div className="w-full border-t border-rule bg-surface/80">
        <div className="mx-auto flex h-10 max-w-[1320px] items-center justify-between px-6 font-mono text-[10.5px] text-ink-subtle lg:px-10">
          <button
            type="button"
            onClick={() => onNavigateSection("dados")}
            className="inline-flex items-center gap-1.5 transition-colors hover:text-forest"
          >
            <span>↓</span>
            <span>01 / DADOS, API &amp; MCP</span>
          </button>
          <button
            type="button"
            onClick={onOpenPlatform}
            className="inline-flex items-center gap-1.5 text-forest transition-colors hover:text-emerald-deep"
          >
            <span>PAINEL INTERATIVO</span>
            <span>→</span>
          </button>
        </div>
      </div>
    </section>
  )
}
