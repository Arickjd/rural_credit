import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  CalendarRange,
  Compass,
  Database,
  Globe2,
  Landmark,
  Map,
  Scale,
  ShieldAlert,
} from "lucide-react"
import { NavLink } from "react-router-dom"

import { HeroCartography } from "@/components/HeroCartography"
import { PublicationsSection } from "@/components/PublicationsSection"

const SCOPE_STATS = [
  {
    value: "772",
    label: "Municípios na Amazônia Legal",
    detail: "9 estados · Amazônia, Cerrado e Pantanal",
    icon: Globe2,
  },
  {
    value: "2013–2023",
    label: "Série Histórica Contínua",
    detail: "11 anos alinhados ao Ano PRODES",
    icon: CalendarRange,
  },
  {
    value: "4 Dimensões",
    label: "Aberturas Estruturais",
    detail: "Finalidade, porte, instituição e território",
    icon: Landmark,
  },
  {
    value: "100% Aberto",
    label: "Pipeline Auditável",
    detail: "BCB (SICOR/MDCR) · INPE (PRODES) · IBGE",
    icon: Database,
  },
]

const PLATFORM_MODULES = [
  {
    to: "/panorama",
    badge: "Série Histórica",
    title: "Panorama & Evolução (2013–2023)",
    description:
      "Acompanhe a parcela do crédito rural contratada em municípios com desmatamento recente ao longo de 11 anos, em reais constantes (IPCA) e número de contratos, com marcos regulatórios.",
    icon: BarChart3,
    accent: "text-forest",
    iconBg: "bg-subtle",
  },
  {
    to: "/mapa",
    badge: "Hub Geoespacial",
    title: "Mapa Interativo & Seleção Espacial",
    description:
      "Explore o território da Amazônia Legal por município, UF e bioma, selecione livremente regiões diretamente no mapa e visualize a curva de concentração territorial (Pareto).",
    icon: Map,
    accent: "text-teal-deep",
    iconBg: "bg-teal-soft",
  },
  {
    to: "/perfil-credito",
    badge: "Dimensões & Cobertura",
    title: "Perfil do Crédito & Auditoria SICOR × MDCR",
    description:
      "Compare a exposição por finalidade (custeio, investimento), porte do produtor (Pronaf, Pronamp, grandes) e tipo de banco, auditando a parcela de recursos livres fora do SICOR localizado.",
    icon: Compass,
    accent: "text-forest",
    iconBg: "bg-subtle",
  },
  {
    to: "/sensibilidade-cpi",
    badge: "Rigor Metodológico",
    title: "Sensibilidade & Confronto com a CPI",
    description:
      "Teste como a exposição varia sob definições alternativas (km² absoluto, % da área municipal e janela temporal) e decomponha as diferenças frente à referência de 36% da CPI/PUC-Rio.",
    icon: Scale,
    accent: "text-terracotta",
    iconBg: "bg-[#FDF0ED]",
  },
]

const DATA_SOURCES = [
  {
    org: "Banco Central do Brasil (BCB)",
    datasets: "SICOR (microdados) & MDCR (totais municipais)",
    role: "Operações de crédito rural por finalidade, programa, fonte e instituição, com auditoria de cobertura do SNCR.",
  },
  {
    org: "INPE · TerraBrasilis",
    datasets: "PRODES (incremento anual por corte raso)",
    role: "Fluxo anual de desmatamento municipal em todos os biomas que compõem a Amazônia Legal (2010–2023).",
  },
  {
    org: "IBGE",
    datasets: "Diretório Amazônia Legal, Malha Territorial & IPCA",
    role: "Espinha dorsal municipal oficial (~772 municípios), áreas territoriais (km²) e deflação monetária para valores constantes.",
  },
]

export function HomePage() {
  return (
    <div className="bg-canvas">
      {/* ── 1. SPLIT EDITORIAL HERO (inspirado na PID, com identidade Impacta/PICD) ── */}
      <section className="relative flex min-h-[82vh] overflow-hidden border-b border-border bg-surface">
        {/* Fundo full-bleed verde floresta na metade direita em telas desktop */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 bg-forest lg:block"
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto grid w-full max-w-7xl lg:grid-cols-12">
          {/* Coluna Editorial Esquerda */}
          <div className="flex flex-col items-start justify-center gap-7 px-6 py-16 lg:col-span-6 lg:py-20 lg:pr-14">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal/40 bg-teal-soft px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.1em] text-teal-deep">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-deep" />
              Amazônia Legal · Dados Abertos · 2013–2023
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.07] tracking-tight text-forest sm:text-5xl lg:text-[3.35rem]">
              Plataforma Interativa de{" "}
              <span className="text-teal-deep">Crédito Rural</span> e Desmatamento
            </h1>

            <p className="max-w-lg text-base leading-7 text-ink-muted">
              Um olhar auditável, municipal e de série longa sobre quanto do crédito rural
              oficial chegou a municípios com desmatamento recente — e como essa exposição
              varia por finalidade, porte do produtor e tipo de instituição financeira.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <a
                href="#modulos"
                className="inline-flex items-center gap-2 rounded-full bg-forest px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-forest-mid"
              >
                Explorar módulos
                <ArrowRight className="size-4" />
              </a>

              <a
                href="#publicacoes"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-6 py-3.5 text-sm font-semibold text-forest transition-colors hover:border-forest hover:bg-subtle/60"
              >
                Guia &amp; Fact Sheet
              </a>
            </div>

            <a
              href="#escopo"
              className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-ink-muted transition-colors hover:text-forest"
            >
              <ArrowDown className="size-3.5 animate-bounce text-teal-deep" />
              <span>Role para conhecer a estrutura da plataforma</span>
            </a>
          </div>

          {/* Coluna Visual Direita — Cartografia Vetorial da Amazônia Legal */}
          <div className="min-h-[420px] lg:col-span-6 lg:min-h-full">
            <HeroCartography />
          </div>
        </div>
      </section>

      {/* ── 2. FAIXA DE ESCOPO ESTRUTURAL (4 CARDS FACTUAIS) ── */}
      <section id="escopo" className="mx-auto max-w-7xl px-6 py-14">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SCOPE_STATS.map(({ value, label, detail, icon: Icon }) => (
            <div
              key={label}
              className="rounded-2xl border border-border bg-surface p-6 shadow-2xs transition-shadow hover:shadow-sm"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-soft text-teal-deep">
                <Icon className="size-5" />
              </div>
              <p className="mt-4 font-display text-2xl font-extrabold tracking-tight text-forest">
                {value}
              </p>
              <p className="mt-1 text-sm font-semibold text-forest">{label}</p>
              <p className="mt-1 text-xs leading-5 text-ink-muted">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── 3. MÓDULOS DA PLATAFORMA ("O QUE VOCÊ ENCONTRA NA PICD") ── */}
      <section id="modulos" className="scroll-mt-24 mx-auto max-w-7xl px-6 pb-20 pt-2">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-teal-deep">
              Arquitetura Analítica
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-forest">
              O que você encontra na PICD
            </h2>
            <p className="text-sm leading-6 text-ink-muted sm:text-base">
              A plataforma organiza a investigação em quatro módulos integrados — do
              panorama histórico à análise espacial interativa e à reconciliação com a
              literatura.
            </p>
          </div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {PLATFORM_MODULES.map(
            ({ to, badge, title, description, icon: Icon, accent, iconBg }) => (
              <NavLink
                key={to}
                to={to}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-surface p-7 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-teal/55 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl ${iconBg} ${accent}`}
                    >
                      <Icon className="size-5" />
                    </div>
                    <span className="rounded-full border border-border bg-canvas px-3 py-1 font-mono text-[11px] font-medium text-ink-muted">
                      {badge}
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-bold tracking-tight text-forest group-hover:text-teal-deep transition-colors">
                    {title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-6 text-ink-muted">
                    {description}
                  </p>
                </div>

                <div className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-deep">
                  <span>Explorar módulo</span>
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </NavLink>
            )
          )}
        </div>
      </section>

      {/* ── 4. SEÇÃO DEDICADA: GUIA DA PLATAFORMA & FACT SHEET ── */}
      <PublicationsSection />

      {/* ── 5. FONTES PÚBLICAS & RIGOR DE INTERPRETAÇÃO ── */}
      <section className="mx-auto max-w-7xl space-y-6 px-6 py-16">
        <div className="space-y-1.5">
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-teal-deep">
            Transparência &amp; Rastreabilidade
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-forest">
            Bases públicas integradas
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {DATA_SOURCES.map((src) => (
            <div
              key={src.org}
              className="rounded-xl border border-border bg-surface p-5"
            >
              <p className="font-display text-sm font-bold text-forest">{src.org}</p>
              <p className="mt-1 font-mono text-[11px] font-medium text-teal-deep">
                {src.datasets}
              </p>
              <p className="mt-2.5 text-xs leading-5 text-ink-muted">{src.role}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-forest/25 bg-surface px-6 py-5 sm:flex-row sm:items-start">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-terracotta" />
          <p className="text-xs leading-6 text-ink-muted">
            <span className="font-semibold text-forest">
              Nota de cautela metodológica:
            </span>{" "}
            A PICD mede a{" "}
            <strong className="text-forest">exposição territorial municipal</strong> do
            crédito rural a áreas com desmatamento recente. Trata-se de uma leitura
            descritiva e complementar aos estudos por imóvel (CAR): não estabelece relação
            causal entre crédito e desmatamento, não atribui irregularidade a produtores
            individuais (falácia ecológica) e não distingue supressão legal de ilegal sem
            Autorização de Supressão de Vegetação (ASV).
          </p>
        </div>
      </section>
    </div>
  )
}
