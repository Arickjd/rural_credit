import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Download,
  FileBarChart2,
  FileText,
  Layers,
  ShieldCheck,
} from "lucide-react"
import { NavLink } from "react-router-dom"

const GUIDE_TOPICS = [
  "Como navegar pelos filtros, mapa e seleção espacial por área",
  "Diferença entre Amazônia Legal (9 estados) e Bioma Amazônia",
  "Alinhamento temporal (Ano PRODES ago–jul) e deflação via IPCA",
  "Glossário de siglas (SICOR, MDCR, CAR, ASV, PRSAC e normas CMN)",
]

const FACTSHEET_TOPICS = [
  "Síntese executiva em 2 páginas da parcela de crédito exposta (2013–2023)",
  "Abertura por finalidade, porte do produtor e tipo de instituição financeira",
  "Confronto metodológico com a referência da CPI/PUC-Rio (36% · 17% · 7%)",
  "O que a exposição municipal permite — e não permite — afirmar",
]

export function PublicationsSection() {
  return (
    <section
      id="publicacoes"
      className="scroll-mt-24 border-y border-border bg-subtle/75 py-20"
    >
      <div className="mx-auto max-w-7xl px-6">
        {/* Cabeçalho da seção */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal/35 bg-teal-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-deep">
              <FileText className="size-3.5" />
              Publicações e Documentação
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-forest sm:text-4xl">
              Guia da Plataforma &amp; Fact Sheet Executivo
            </h2>
            <p className="text-sm leading-6 text-ink-muted sm:text-base">
              Acesse os documentos técnicos que acompanham a PICD: um guia completo de
              leitura e metodologia e o fact sheet executivo com a síntese dos achados e
              limites de interpretação.
            </p>
          </div>
          <NavLink
            to="/metodologia"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-deep transition-colors hover:text-forest"
          >
            Ver notas metodológicas completas
            <ArrowUpRight className="size-4" />
          </NavLink>
        </div>

        {/* Dois cards editoriais em destaque: Guia + Fact Sheet */}
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {/* Card 1 — Guia da Plataforma */}
          <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface shadow-xs transition-all duration-200 hover:border-teal/50 hover:shadow-md">
            <div>
              {/* Mini capa editorial do Guia */}
              <div className="relative flex items-center justify-between border-b border-border bg-gradient-to-r from-[#EEF6F3] via-[#F7FBF9] to-white px-7 py-6">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-teal-deep ring-1 ring-border">
                    <BookOpen className="size-3.5" />
                    Guia · Uso &amp; Metodologia
                  </span>
                  <h3 className="pt-1 text-xl font-bold leading-snug text-forest">
                    Guia da Plataforma PICD
                  </h3>
                </div>
                <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-teal/25 bg-white text-teal-deep shadow-xs sm:flex">
                  <Layers className="size-7" />
                </div>
              </div>

              <div className="space-y-5 p-7">
                <p className="text-sm leading-6 text-ink-muted">
                  Referência prática para analistas, gestores públicos e equipes de risco
                  socioambiental entenderem como os dados abertos foram integrados e como
                  interpretar cada indicador com rigor.
                </p>

                <ul className="space-y-2.5">
                  {GUIDE_TOPICS.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm leading-5 text-ink"
                    >
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-deep" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/80 bg-canvas/60 px-7 py-4">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
                <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-border">
                  Dicionário de Dados
                </span>
                <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-border">
                  Glossário &amp; Normas
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <NavLink
                  to="/guia"
                  className="inline-flex items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-forest-mid"
                >
                  Acessar Guia
                  <ArrowUpRight className="size-3.5" />
                </NavLink>
                <NavLink
                  to="/guia#download-guia"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3.5 py-2 text-xs font-semibold text-forest transition-colors hover:border-forest"
                >
                  <Download className="size-3.5" />
                  PDF
                </NavLink>
              </div>
            </div>
          </article>

          {/* Card 2 — Fact Sheet Executivo (destaque institucional escuro) */}
          <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-forest-soft bg-forest text-white shadow-sm transition-all duration-200 hover:border-teal/70 hover:shadow-lg">
            <div>
              {/* Cabeçalho editorial do Fact Sheet */}
              <div className="relative flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-forest via-forest-mid to-[#1D4231] px-7 py-6">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-teal/15 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-teal ring-1 ring-teal/35">
                    <FileBarChart2 className="size-3.5" />
                    Fact Sheet · Síntese (2 páginas)
                  </span>
                  <h3 className="pt-1 text-xl font-bold leading-snug text-white">
                    Fact Sheet: Crédito Rural &amp; Desmatamento
                  </h3>
                </div>
                <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-teal/30 bg-white/[0.06] text-teal sm:flex">
                  <ShieldCheck className="size-7" />
                </div>
              </div>

              <div className="space-y-5 p-7">
                <p className="text-sm leading-6 text-[#C9DAD0]">
                  Documento executivo autocontido com os principais números de exposição
                  territorial na Amazônia Legal (2013–2023), análise de sensibilidade e
                  recomendações de leitura para tomadores de decisão.
                </p>

                <ul className="space-y-2.5">
                  {FACTSHEET_TOPICS.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm leading-5 text-[#E8F2EC]"
                    >
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-black/15 px-7 py-4">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#B7CEC0]">
                <span className="rounded-full bg-white/[0.07] px-2.5 py-1 ring-1 ring-white/10">
                  2 páginas
                </span>
                <span className="rounded-full bg-white/[0.07] px-2.5 py-1 ring-1 ring-white/10">
                  Confronto CPI (36%)
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <NavLink
                  to="/fact-sheet"
                  className="inline-flex items-center gap-1.5 rounded-full bg-teal px-4 py-2 text-xs font-bold text-forest transition-opacity hover:opacity-90"
                >
                  Ler Fact Sheet
                  <ArrowUpRight className="size-3.5" />
                </NavLink>
                <NavLink
                  to="/fact-sheet#download"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-teal hover:text-teal"
                >
                  <Download className="size-3.5" />
                  PDF
                </NavLink>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}
