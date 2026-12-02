import { useState } from "react"
import { Menu, X } from "lucide-react"
import { NavLink, Outlet } from "react-router-dom"

import impactaLogo from "@/assets/impacta-logo.png"
import { PicdLogo } from "@/components/PicdLogo"
import { cn } from "@/lib/utils"

type NavItem = {
  to: string
  label: string
  end?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Início", end: true },
  { to: "/panorama", label: "Panorama" },
  { to: "/mapa", label: "Mapa Espacial" },
  { to: "/perfil-credito", label: "Perfil do Crédito" },
  { to: "/sensibilidade-cpi", label: "Sensibilidade & CPI" },
  { to: "/guia", label: "Guia" },
  { to: "/fact-sheet", label: "Fact Sheet" },
  { to: "/metodologia", label: "Metodologia" },
]

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="flex min-h-svh flex-col bg-canvas text-ink">
      {/* ── HEADER INSTITUCIONAL (sem logo da Impacta — apenas identidade PICD) ── */}
      <header className="sticky top-0 z-50 border-b border-border/80 bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between gap-6 px-6">
          <NavLink to="/" aria-label="Ir para o início da PICD">
            <PicdLogo />
          </NavLink>

          {/* Navegação horizontal desktop */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Navegação principal">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "relative rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "text-forest after:absolute after:inset-x-3 after:-bottom-[21px] after:h-[2.5px] after:rounded-full after:bg-teal"
                      : "text-ink-muted hover:bg-subtle/70 hover:text-forest"
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Botão mobile */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-forest transition-colors hover:bg-subtle lg:hidden"
            aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>

        {/* Menu mobile */}
        {mobileOpen && (
          <div className="border-t border-border bg-surface px-6 py-4 shadow-md lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Navegação mobile">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-teal-soft text-forest font-semibold"
                        : "text-ink-muted hover:bg-subtle hover:text-forest"
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* ── CONTEÚDO PRINCIPAL ── */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* ── RODAPÉ INSTITUCIONAL (Único local com a logo oficial da Impacta: Powered by Impacta) ── */}
      <footer className="border-t border-forest-soft bg-forest text-white">
        <div className="mx-auto max-w-7xl px-6 py-12">
          <div className="flex flex-col justify-between gap-10 md:flex-row md:items-center">
            {/* Informações da plataforma */}
            <div className="max-w-lg space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-teal" />
                <span className="font-display text-base font-bold tracking-tight text-white">
                  PICD — Plataforma Interativa de Crédito Rural e Desmatamento
                </span>
              </div>
              <p className="text-xs leading-6 text-[#B7CEC0]">
                Plataforma aberta de análise territorial dedicada ao acompanhamento da
                exposição do crédito rural oficial a municípios com desmatamento recente na
                Amazônia Legal (2013–2023), construída com microdados públicos do BCB, INPE
                e IBGE.
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[#9BC4B7]">
                <NavLink to="/" className="transition-colors hover:text-white">
                  Início
                </NavLink>
                <NavLink to="/guia" className="transition-colors hover:text-white">
                  Guia da Plataforma
                </NavLink>
                <NavLink to="/fact-sheet" className="transition-colors hover:text-white">
                  Fact Sheet
                </NavLink>
                <NavLink to="/metodologia" className="transition-colors hover:text-white">
                  Metodologia &amp; Limitações
                </NavLink>
              </div>
            </div>

            {/* Bloco "Powered by Impacta" — única aparição da marca Impacta */}
            <div className="flex flex-col items-start gap-2.5 border-t border-white/10 pt-6 md:items-end md:border-t-0 md:border-l md:pl-10 md:pt-0">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9BC4B7]">
                Powered by
              </span>
              <a
                href="https://www.impacta.biz/"
                target="_blank"
                rel="noreferrer"
                className="transition-opacity hover:opacity-85"
                aria-label="Impacta Finanças Sustentáveis"
              >
                <img
                  src={impactaLogo}
                  alt="Impacta Finanças Sustentáveis"
                  className="h-10 w-auto object-contain"
                />
              </a>
              <span className="text-[11px] text-[#8EB09C]">
                Finanças Sustentáveis · Economia de Baixo Carbono
              </span>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-[11px] text-[#8EB09C] sm:flex-row">
            <p>
              Dados públicos oficiais: Banco Central do Brasil (SICOR / MDCR) · INPE
              (PRODES / TerraBrasilis) · IBGE.
            </p>
            <p className="font-mono">
              Build{" "}
              {new Date(__BUILD_DATE__).toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })}
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
