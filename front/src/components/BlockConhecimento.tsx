import { useEffect, useMemo, useState } from "react"
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  FileText,
} from "lucide-react"

import { CONFIG, isConfiguredUrl } from "@/config"
import { WikiReaderModal } from "@/components/WikiReaderModal"
import {
  WIKI_TYPE_META,
  WIKI_TYPE_ORDER,
  loadLlmWiki,
  type WikiBundle,
  type WikiPageType,
} from "@/lib/llmWiki"
import { cn } from "@/lib/utils"

interface BlockConhecimentoProps {
  onBackToTop: () => void
  onOpenGuide: () => void
}

interface FactSheetMeta {
  file: string
  generatedAtUtc: string
  buildDatePt: string
  dataHashShort: string
  period: {
    calendarStart: number
    calendarEnd: number
    prodesStart: number
    prodesEnd: number
  }
}

export function BlockConhecimento({ onBackToTop, onOpenGuide }: BlockConhecimentoProps) {
  const [wikiBundle, setWikiBundle] = useState<WikiBundle | null>(null)
  const [factSheetMeta, setFactSheetMeta] = useState<FactSheetMeta | null>(null)
  const [activeFolder, setActiveFolder] = useState<WikiPageType>("synthesis")
  const [selectedSlug, setSelectedSlug] = useState<string>("resposta-central-case-2013-2023")
  const [wikiModalOpen, setWikiModalOpen] = useState(false)
  const [modalInitialSlug, setModalInitialSlug] = useState<string | null>(null)
  const [fallbackIndex, setFallbackIndex] = useState(0)

  useEffect(() => {
    let active = true
    loadLlmWiki()
      .then((data) => {
        if (!active) return
        setWikiBundle(data)
        const firstSynth = data.pages.find((p) => p.type === "synthesis") ?? data.pages[0]
        if (firstSynth) {
          setActiveFolder(firstSynth.type)
          setSelectedSlug(firstSynth.slug)
        }
      })
      .catch(() => {
        // Mantém fallback estático de CONFIG.wikiTree se JSON não estiver acessível
      })

    fetch(CONFIG.links.factSheetMeta)
      .then((res) => (res.ok ? res.json() : null))
      .then((meta: FactSheetMeta | null) => {
        if (active && meta?.buildDatePt) setFactSheetMeta(meta)
      })
      .catch(() => {
        // Metadados opcionais do PDF
      })

    return () => {
      active = false
    }
  }, [])

  const pagesInFolder = useMemo(() => {
    if (!wikiBundle) return []
    return wikiBundle.pages.filter((p) => p.type === activeFolder)
  }, [wikiBundle, activeFolder])

  const selectedPage = useMemo(() => {
    if (!wikiBundle) return null
    return (
      wikiBundle.pages.find((p) => p.slug === selectedSlug) ??
      pagesInFolder[0] ??
      wikiBundle.pages[0] ??
      null
    )
  }, [wikiBundle, selectedSlug, pagesInFolder])

  const handleFolderChange = (folder: WikiPageType) => {
    setActiveFolder(folder)
    const first = wikiBundle?.pages.find((p) => p.type === folder)
    if (first) setSelectedSlug(first.slug)
  }

  const openWikiReader = (slug?: string) => {
    setModalInitialSlug(slug ?? selectedPage?.slug ?? null)
    setWikiModalOpen(true)
  }

  const fallbackDoc = CONFIG.wikiTree[fallbackIndex]
  const hasWikiUrl = isConfiguredUrl(CONFIG.links.wikiUrl)
  const hasFactSheetPdf = isConfiguredUrl(CONFIG.links.factSheetPdf)
  const hasGuiaPdf = isConfiguredUrl(CONFIG.links.guiaPdf)

  return (
    <section
      id="conhecimento"
      className="relative flex min-h-dvh w-full flex-col justify-between bg-surface lg:snap-start lg:snap-always"
    >
      {/* Área principal (duas colunas equivalentes com divisória vertical 1px) */}
      <div className="mx-auto my-auto w-full max-w-[1320px] px-6 py-14 lg:px-10 lg:py-0">
        {/* Identificador de seção */}
        <div className="mb-7 flex items-center justify-between border-b border-rule pb-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold tracking-[0.14em] text-emerald-deep">
              02 / CONHECIMENTO &amp; SÍNTESE
            </span>
            <span className="h-3 w-px bg-rule-strong" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-subtle">
              Fact Sheet Executivo · Guia Operacional · LLM-Wiki
            </span>
          </div>
          <span className="hidden font-mono text-[10.5px] text-ink-subtle md:inline">
            REFERÊNCIA ABERTA &amp; AUDITÁVEL
          </span>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-0">
          {/* Coluna Esquerda — Fact Sheet Executivo (2 Páginas) & Guia */}
          <div className="flex flex-col justify-between lg:border-r lg:border-rule lg:pr-10">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-emerald-deep">
                  Síntese Executiva · LaTeX Automatizado
                </p>
                {factSheetMeta && (
                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-deep/30 bg-emerald-tint px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-emerald-deep">
                    <CheckCircle2 className="size-2.5" />
                    Sync {factSheetMeta.buildDatePt} · #{factSheetMeta.dataHashShort}
                  </span>
                )}
              </div>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-forest">
                Fact Sheet &amp; Guia da Plataforma
              </h2>
              <p className="mt-3 text-sm leading-[1.65] text-ink-muted">
                Documento editorial atualizado automaticamente pelo pipeline de dados. Consolida os
                achados empíricos (MDCR × ESTBAN × PRODES), Curva de Pareto, sensibilidade de
                limiares, confronto com os 36% da CPI/PUC-Rio e limites metodológicos.
              </p>

              {/* Miniatura sóbria espelhando a diagramação minimalista do Fact Sheet LaTeX */}
              <div className="mt-6 flex flex-col gap-4 rounded-[3px] border border-rule bg-paper p-5 sm:flex-row sm:items-stretch">
                {/* Folha A4 esquemática */}
                <div
                  aria-hidden="true"
                  className="flex w-full shrink-0 flex-col justify-between border border-rule-strong bg-surface sm:w-[178px]"
                >
                  <div className="p-3">
                    <div className="h-[2.5px] w-full bg-forest" />
                    <div className="mt-2 flex items-baseline justify-between gap-1">
                      <p className="font-display text-[9.5px] font-bold leading-tight text-forest">
                        Crédito Rural e Desmatamento na Amazônia Legal
                      </p>
                    </div>
                    <p className="mt-1 font-mono text-[6.5px] text-emerald-deep">
                      Arick Jurdan dos Reis · UFRJ
                    </p>

                    {/* Mini grade 2 cols: pilha KPI + rosca esmeralda */}
                    <div className="mt-2.5 grid grid-cols-2 items-center gap-2 border-t border-rule pt-2">
                      <div className="space-y-1.5">
                        <div className="border-t border-forest pt-1">
                          <div className="font-mono text-[8px] font-bold text-forest">57,5%</div>
                          <div className="h-[2px] w-4/5 bg-emerald/70" />
                        </div>
                        <div className="border-t border-rule pt-1">
                          <div className="font-mono text-[7.5px] font-bold text-forest">R$ 384 bi</div>
                          <div className="h-[2px] w-3/4 bg-rule-strong" />
                        </div>
                        <div className="border-t border-rule pt-1">
                          <div className="font-mono text-[7.5px] font-bold text-forest">47,3%</div>
                          <div className="h-[2px] w-2/3 bg-rule-strong" />
                        </div>
                      </div>

                      <div className="flex flex-col items-center justify-center">
                        <svg viewBox="0 0 40 40" className="size-12">
                          <circle cx="20" cy="20" r="13" fill="none" stroke="#122517" strokeWidth="5.5" strokeDasharray="44 82" strokeDashoffset="0" />
                          <circle cx="20" cy="20" r="13" fill="none" stroke="#1E7A6B" strokeWidth="5.5" strokeDasharray="31 82" strokeDashoffset="-44" />
                          <circle cx="20" cy="20" r="13" fill="none" stroke="#3AB4A0" strokeWidth="5.5" strokeDasharray="7 82" strokeDashoffset="-75" />
                        </svg>
                        <span className="mt-1 font-mono text-[5.8px] uppercase text-ink-subtle">
                          Finalidade
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-emerald bg-forest px-2.5 py-1 font-mono text-[6px] text-white/85">
                    <span>PICD · BCB · INPE</span>
                    <span className="font-semibold text-white">01 / 02</span>
                  </div>
                </div>

                {/* Índice de conteúdo do Fact Sheet */}
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                      Estrutura do documento
                    </p>
                    <ol className="mt-2.5 space-y-2 text-xs text-forest">
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-emerald-deep">p. 01</span>
                        <span>Panorama executivo, KPIs centrais (MDCR × ESTBAN) e finalidade</span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-emerald-deep">p. 01</span>
                        <span>Avanço das fontes livres/LCA (11,7% → 51,1%) e premissas</span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-emerald-deep">p. 02</span>
                        <span>Curva de Pareto (772 mun.) e matriz de sensibilidade (7 limiares)</span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-emerald-deep">p. 02</span>
                        <span>Porte, instituições, confronto CPI (36%) e limitações</span>
                      </li>
                    </ol>
                  </div>
                  <p className="mt-3 border-t border-rule pt-2 font-mono text-[10px] text-ink-subtle">
                    Compilação automática via pipeline · Gráficos vetoriais PDF · Hash auditável
                  </p>
                </div>
              </div>
            </div>

            {/* Botões diretos de download, visualização e código-fonte LaTeX */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5 pt-2">
              {hasFactSheetPdf ? (
                <>
                  <a
                    href={CONFIG.links.factSheetPdf}
                    download="fact_sheet_picd.pdf"
                    className="inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                  >
                    <ArrowDownToLine className="size-3.5 text-emerald" />
                    <span>Baixar Fact Sheet (PDF)</span>
                  </a>

                  <a
                    href={CONFIG.links.factSheetPdf}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[3px] border border-rule-strong bg-surface px-3.5 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                  >
                    <FileText className="size-3.5 text-emerald-deep" />
                    <span>Visualizar PDF</span>
                  </a>
                </>
              ) : (
                <a
                  href={`${CONFIG.links.githubUrl}/tree/${CONFIG.links.gitBranch}/fact_sheet`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald" />
                  <span>Fact Sheet LaTeX (GitHub)</span>
                </a>
              )}

              {hasGuiaPdf ? (
                <a
                  href={CONFIG.links.guiaPdf}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-rule-strong bg-surface px-3.5 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald-deep" />
                  <span>Guia (PDF)</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-rule-strong bg-surface px-3.5 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <span>Guia da Plataforma</span>
                </button>
              )}

              <a
                href={`${CONFIG.links.githubUrl}/tree/${CONFIG.links.gitBranch}/fact_sheet`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-1.5 py-2 font-mono text-[11px] text-ink-muted transition-colors hover:text-forest"
              >
                <span>LaTeX</span>
                <ArrowUpRight className="size-3 text-emerald-deep" />
              </a>
            </div>
          </div>

          {/* Coluna Direita — Base de Conhecimento (LLM-Wiki) */}
          <div className="flex flex-col justify-between border-t border-rule pt-8 lg:border-t-0 lg:pl-10 lg:pt-0">
            <div>
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-emerald-deep">
                Base de Conhecimento · LLM-Wiki
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-forest">
                Grafo compilado de domínio, normas e literatura
              </h2>
              <p className="mt-3 text-sm leading-[1.65] text-ink-muted">
                Base de conhecimento no padrão{" "}
                <strong className="font-semibold text-forest">LLM-Wiki (Karpathy)</strong> em
                Markdown interligado por{" "}
                <code className="rounded-[2px] border border-rule bg-paper px-1 py-0.5 font-mono text-[11px] text-forest">
                  [[wikilinks]]
                </code>
                , com schema, índice mestre, changelog e auditoria{" "}
                <code className="rounded-[2px] border border-rule bg-paper px-1 py-0.5 font-mono text-[11px] text-forest">
                  lint
                </code>
                . Alimenta diretamente o{" "}
                <strong className="font-semibold text-forest">Agente IA</strong>, a{" "}
                <strong className="font-semibold text-forest">API REST (/v1/wiki)</strong> e o{" "}
                <strong className="font-semibold text-forest">servidor MCP</strong>.
              </p>

              {/* Prévia interativa estilo árvore de arquivos ligada à wiki/ real */}
              <div className="mt-5 rounded-[3px] border border-rule bg-paper">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-3.5 py-2 font-mono text-[10.5px] text-ink-subtle">
                  <span className="flex items-center gap-1.5 font-semibold text-forest">
                    <span>wiki/</span>
                    {wikiBundle && (
                      <span className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-deep/30 bg-emerald-tint px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-deep">
                        <CheckCircle2 className="size-2.5" />
                        Lint OK
                      </span>
                    )}
                  </span>
                  <span>
                    {wikiBundle
                      ? `${wikiBundle.meta.totalPages} páginas · ${wikiBundle.meta.totalGraphEdges} links`
                      : `${CONFIG.wikiTree.length} destaques indexados`}
                  </span>
                </div>

                {/* Abas por diretório da LLM Wiki */}
                {wikiBundle && (
                  <div className="flex flex-wrap border-b border-rule bg-surface/70 font-mono text-[10px]">
                    {WIKI_TYPE_ORDER.map((folder) => {
                      const isActive = folder === activeFolder
                      const count = wikiBundle.meta.byType[folder] ?? 0
                      return (
                        <button
                          key={folder}
                          type="button"
                          onClick={() => handleFolderChange(folder)}
                          className={cn(
                            "border-r border-rule px-2.5 py-1.5 transition-colors last:border-r-0",
                            isActive
                              ? "bg-emerald-tint font-semibold text-forest"
                              : "text-ink-subtle hover:bg-paper hover:text-forest"
                          )}
                        >
                          {WIKI_TYPE_META[folder].folder} ({count})
                        </button>
                      )
                    })}
                  </div>
                )}

                {wikiBundle && selectedPage ? (
                  <>
                    <ul className="max-h-[210px] divide-y divide-rule/70 overflow-y-auto font-mono text-xs">
                      {pagesInFolder.map((page, idx) => {
                        const isLast = idx === pagesInFolder.length - 1
                        const isSelected = page.slug === selectedPage.slug
                        return (
                          <li key={page.slug}>
                            <button
                              type="button"
                              onClick={() => setSelectedSlug(page.slug)}
                              className={cn(
                                "flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-emerald",
                                isSelected
                                  ? "bg-emerald-tint text-forest"
                                  : "text-ink-muted hover:bg-surface hover:text-forest"
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span className="shrink-0 text-ink-subtle">
                                  {isLast ? "└──" : "├──"}
                                </span>
                                <span className={cn("truncate", isSelected && "font-semibold")}>
                                  {page.slug}.md
                                </span>
                              </span>
                              <span className="shrink-0 text-[10px] text-emerald-deep">
                                {page.outlinks.length + page.backlinks.length} links
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>

                    {/* Nota editorial + wikilinks clicáveis da página selecionada */}
                    <div className="border-t border-rule bg-surface px-3.5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-mono text-[10px] uppercase tracking-[0.08em] text-emerald-deep">
                          {selectedPage.path}
                        </p>
                        <button
                          type="button"
                          onClick={() => openWikiReader(selectedPage.slug)}
                          className="shrink-0 font-mono text-[10px] font-medium text-forest underline decoration-emerald-deep/60 underline-offset-2 transition-colors hover:text-emerald-deep"
                        >
                          Ler completa →
                        </button>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {selectedPage.summary}
                      </p>
                      {selectedPage.outlinks.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          <span className="font-mono text-[9.5px] text-ink-subtle">Grafo:</span>
                          {selectedPage.outlinks.slice(0, 4).map((slug) => (
                            <button
                              key={slug}
                              type="button"
                              onClick={() => openWikiReader(slug)}
                              className="rounded-[2px] border border-rule bg-paper px-1.5 py-0.5 font-mono text-[9.5px] text-forest transition-colors hover:border-emerald-deep hover:bg-emerald-tint"
                            >
                              [[{slug}]]
                            </button>
                          ))}
                          {selectedPage.outlinks.length > 4 && (
                            <span className="font-mono text-[9.5px] text-ink-subtle">
                              +{selectedPage.outlinks.length - 4}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <ul className="divide-y divide-rule/70 font-mono text-xs">
                      {CONFIG.wikiTree.map((item, idx) => {
                        const isLast = idx === CONFIG.wikiTree.length - 1
                        const isSelected = idx === fallbackIndex
                        return (
                          <li key={item.path}>
                            <button
                              type="button"
                              onClick={() => setFallbackIndex(idx)}
                              className={cn(
                                "flex w-full items-center justify-between px-3.5 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-emerald",
                                isSelected
                                  ? "bg-emerald-tint text-forest"
                                  : "text-ink-muted hover:bg-surface hover:text-forest"
                              )}
                            >
                              <span className="flex items-center gap-2">
                                <span className="text-ink-subtle">{isLast ? "└──" : "├──"}</span>
                                <span className={cn(isSelected && "font-semibold")}>{item.path}</span>
                              </span>
                              <span className="text-[10px] text-emerald-deep">{item.section}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>

                    <div className="border-t border-rule bg-surface px-3.5 py-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-deep">
                        Resumo · wiki/{fallbackDoc.path}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {fallbackDoc.summary}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5 pt-2">
              {wikiBundle ? (
                <button
                  type="button"
                  onClick={() => openWikiReader(selectedPage?.slug)}
                  className="group inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <BookOpen className="size-3.5 text-emerald" />
                  <span>Explorar LLM-Wiki</span>
                  <ArrowRight className="size-3.5 text-emerald transition-transform group-hover:translate-x-0.5" />
                </button>
              ) : null}

              <a
                href={hasWikiUrl ? CONFIG.links.wikiUrl : `${CONFIG.links.githubUrl}/tree/${CONFIG.links.gitBranch}/wiki`}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "group inline-flex items-center gap-1.5 rounded-[3px] px-3.5 py-2.5 text-xs font-medium transition-colors duration-150 ease-editorial focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald",
                  wikiBundle
                    ? "border border-rule-strong bg-surface text-forest hover:border-forest hover:bg-paper-alt"
                    : "border border-forest bg-forest text-white hover:bg-forest-soft"
                )}
              >
                <span>Ver pasta wiki/ no GitHub</span>
                <ArrowUpRight className="size-3.5 text-emerald-deep" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Rodapé Editorial Minimalista */}
      <footer className="w-full border-t border-rule bg-paper">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-6 py-4 lg:px-10">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span className="font-display font-semibold text-forest">
              {CONFIG.project.code} · Amazônia Legal ({CONFIG.project.period})
            </span>
            <span className="hidden text-rule-strong sm:inline">|</span>
            <span className="font-mono text-[10.5px] text-ink-subtle">
              Fontes oficiais: {CONFIG.project.sourcesShort}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <a
              href={CONFIG.links.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted transition-colors hover:text-forest"
            >
              <span>GitHub</span>
              <ArrowUpRight className="size-3" />
            </a>
            <span className="h-3 w-px bg-rule-strong" aria-hidden="true" />
            <button
              type="button"
              onClick={onBackToTop}
              className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-forest transition-colors hover:text-emerald-deep focus-visible:outline-2 focus-visible:outline-emerald"
            >
              <ArrowUp className="size-3" />
              <span>Voltar ao topo</span>
            </button>
          </div>
        </div>
      </footer>
      {/* Modal leitor completo da LLM-Wiki com navegação por [[wikilinks]] */}
      <WikiReaderModal
        open={wikiModalOpen}
        bundle={wikiBundle}
        initialSlug={modalInitialSlug}
        onClose={() => setWikiModalOpen(false)}
      />
    </section>
  )
}
