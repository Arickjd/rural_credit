import { useState } from "react"
import { ArrowDownToLine, ArrowRight, ArrowUp, ArrowUpRight } from "lucide-react"

import { CONFIG, isConfiguredUrl } from "@/config"
import { cn } from "@/lib/utils"

interface BlockConhecimentoProps {
  onBackToTop: () => void
  onOpenGuide: () => void
}

export function BlockConhecimento({ onBackToTop, onOpenGuide }: BlockConhecimentoProps) {
  const [selectedDocIndex, setSelectedDocIndex] = useState(0)
  const selectedDoc = CONFIG.wikiTree[selectedDocIndex]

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
              LLM-Wiki · Fact Sheet Executivo · Guia Operacional
            </span>
          </div>
          <span className="hidden font-mono text-[10.5px] text-ink-subtle md:inline">
            REFERÊNCIA ABERTA &amp; AUDITÁVEL
          </span>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-0">
          {/* Coluna Esquerda — Base de Conhecimento (LLM-Wiki) */}
          <div className="flex flex-col justify-between lg:border-r lg:border-rule lg:pr-10">
            <div>
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-emerald-deep">
                Base de Conhecimento · LLM-Wiki
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-forest">
                Repositório estruturado de domínio, normas e metodologia
              </h2>
              <p className="mt-3 text-sm leading-[1.65] text-ink-muted">
                Documentação curada sobre crédito rural (SNCR), resoluções do CMN/BCB, calendários
                (Ano PRODES vs. Plano Safra), cobertura SICOR × MDCR e literatura empírica. Atua
                simultaneamente como{" "}
                <strong className="font-semibold text-forest">
                  fonte auditada para o Agente conversacional do painel
                </strong>{" "}
                e{" "}
                <strong className="font-semibold text-forest">
                  referência aberta para pesquisadores
                </strong>
                .
              </p>

              {/* Prévia estilo árvore de arquivos de documentação (tipografia pura) */}
              <div className="mt-6 border border-rule bg-paper rounded-[3px]">
                <div className="flex items-center justify-between border-b border-rule px-3.5 py-2 font-mono text-[10.5px] text-ink-subtle">
                  <span>wiki/</span>
                  <span>5 documentos indexados</span>
                </div>

                <ul className="divide-y divide-rule/70 font-mono text-xs">
                  {CONFIG.wikiTree.map((item, idx) => {
                    const isLast = idx === CONFIG.wikiTree.length - 1
                    const isSelected = idx === selectedDocIndex
                    return (
                      <li key={item.path}>
                        <button
                          type="button"
                          onClick={() => setSelectedDocIndex(idx)}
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

                {/* Nota editorial do documento selecionado */}
                <div className="border-t border-rule bg-surface px-3.5 py-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-deep">
                    Resumo · wiki/{selectedDoc.path}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {selectedDoc.summary}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-2">
              {hasWikiUrl ? (
                <a
                  href={CONFIG.links.wikiUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <span>Acessar Base de Conhecimento</span>
                  <ArrowRight className="size-3.5 text-emerald transition-transform group-hover:translate-x-0.5" />
                </a>
              ) : (
                <a
                  href={`${CONFIG.links.githubUrl}/tree/dev/docs`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Placeholder de Wiki dedicada: ${CONFIG.links.wikiUrl}`}
                  className="group inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <span>Acessar Base de Conhecimento</span>
                  <ArrowRight className="size-3.5 text-emerald transition-transform group-hover:translate-x-0.5" />
                </a>
              )}
            </div>
          </div>

          {/* Coluna Direita — Fact Sheet Executivo (2 Páginas) & Guia */}
          <div className="flex flex-col justify-between border-t border-rule pt-8 lg:border-t-0 lg:pl-10 lg:pt-0">
            <div>
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-emerald-deep">
                Síntese Executiva · Publicações PDF
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-forest">
                Fact Sheet Executivo (2 páginas) &amp; Guia da Plataforma
              </h2>
              <p className="mt-3 text-sm leading-[1.65] text-ink-muted">
                Leitura direta dos principais achados empíricos, decisões de engenharia de dados,
                confronto quantitativo com a referência de 36% da CPI/PUC-Rio e limites de
                interpretação da análise municipal.
              </p>

              {/* Miniatura sóbria e esquemática da folha A4 editorial (1px border, zero mockup 3D) */}
              <div className="mt-6 flex flex-col gap-4 border border-rule bg-paper p-5 rounded-[3px] sm:flex-row sm:items-stretch">
                {/* Folha A4 esquemática */}
                <div
                  aria-hidden="true"
                  className="flex w-full shrink-0 flex-col justify-between border border-rule-strong bg-surface p-3.5 sm:w-[178px]"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-forest pb-1.5">
                      <span className="font-mono text-[7.5px] font-semibold tracking-[0.12em] text-forest">
                        FACT SHEET
                      </span>
                      <span className="font-mono text-[7px] text-emerald-deep">2013–2023</span>
                    </div>
                    <p className="mt-2 font-display text-[10px] font-bold leading-snug text-forest">
                      Crédito Rural e Desmatamento na Amazônia Legal
                    </p>
                    <div className="mt-2 space-y-1">
                      <div className="h-[3px] w-full bg-rule" />
                      <div className="h-[3px] w-11/12 bg-rule" />
                      <div className="h-[3px] w-4/5 bg-rule" />
                    </div>

                    {/* Mini gráfico de barras esquemático */}
                    <div className="mt-3 border-t border-rule pt-2">
                      <span className="font-mono text-[6.5px] uppercase tracking-wider text-ink-subtle">
                        Exposição por perfil
                      </span>
                      <div className="mt-1.5 flex items-end gap-1.5 h-8">
                        <div className="w-3 bg-forest/85 h-[58%]" />
                        <div className="w-3 bg-emerald h-[82%]" />
                        <div className="w-3 bg-forest/55 h-[44%]" />
                        <div className="w-3 bg-emerald/70 h-[92%]" />
                        <div className="w-3 bg-forest/70 h-[66%]" />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-rule pt-1.5 font-mono text-[6.5px] text-ink-subtle">
                    <span>01 / 02</span>
                    <span>BCB · INPE</span>
                  </div>
                </div>

                {/* Índice de conteúdo do Fact Sheet */}
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                      Estrutura do documento (2 págs.)
                    </p>
                    <ol className="mt-2.5 space-y-2 text-xs text-forest">
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-emerald-deep">p. 01</span>
                        <span>Evolução da exposição municipal (2013–2023) e heterogeneidade</span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-emerald-deep">p. 01</span>
                        <span>Perfil por finalidade, porte do produtor e tipo de banco</span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-emerald-deep">p. 02</span>
                        <span>Sensibilidade de limiares e confronto com a CPI (36%)</span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-emerald-deep">p. 02</span>
                        <span>Limitações de inferência e agenda regulatória (CMN 5.193)</span>
                      </li>
                    </ol>
                  </div>
                  <p className="mt-3 border-t border-rule pt-2 font-mono text-[10px] text-ink-subtle">
                    Formato A4 · Leitura autônoma · Referências auditáveis
                  </p>
                </div>
              </div>
            </div>

            {/* Botões diretos de download */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5 pt-2">
              {hasFactSheetPdf ? (
                <a
                  href={CONFIG.links.factSheetPdf}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald" />
                  <span>Baixar Fact Sheet (PDF · 2 págs.)</span>
                </a>
              ) : (
                <a
                  href={`${CONFIG.links.githubUrl}/blob/dev/docs/dicionario_dados.md`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Placeholder do PDF: ${CONFIG.links.factSheetPdf}`}
                  className="inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald" />
                  <span>Baixar Fact Sheet (PDF · 2 págs.)</span>
                </a>
              )}

              {hasGuiaPdf ? (
                <a
                  href={CONFIG.links.guiaPdf}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex items-center gap-2 rounded-[3px] border border-rule-strong bg-surface px-4 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald-deep" />
                  <span>Baixar Guia da Plataforma (PDF)</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="inline-flex items-center gap-2 rounded-[3px] border border-rule-strong bg-surface px-4 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald-deep" />
                  <span>Baixar Guia da Plataforma (PDF)</span>
                </button>
              )}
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
    </section>
  )
}
