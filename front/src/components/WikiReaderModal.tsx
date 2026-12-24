import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  FileCode2,
  GitBranch,
  Link2,
  Search,
  X,
} from "lucide-react"

import { CONFIG } from "@/config"
import {
  WIKI_TYPE_META,
  WIKI_TYPE_ORDER,
  searchWikiPages,
  type WikiBundle,
  type WikiPageData,
  type WikiPageType,
} from "@/lib/llmWiki"
import { cn } from "@/lib/utils"

interface WikiReaderModalProps {
  open: boolean
  bundle: WikiBundle | null
  initialSlug?: string | null
  onClose: () => void
}

/** Renderiza formatação inline simples (**negrito**, *itálico*, `código` e [[wikilinks]] clicáveis). */
function renderInline(
  text: string,
  pageBySlug: Map<string, WikiPageData>,
  onNavigate: (slug: string) => void
): ReactNode[] {
  const pattern = /(\[\[[a-z0-9_-]+(?:\|[^\]]+)?\]\]|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g
  const parts = text.split(pattern)

  return parts.map((part, idx) => {
    if (!part) return null

    if (part.startsWith("[[") && part.endsWith("]]")) {
      const inner = part.slice(2, -2)
      const [slug, customLabel] = inner.split("|")
      const target = pageBySlug.get(slug)
      const label = customLabel || target?.title || slug
      if (!target) {
        return (
          <span key={idx} className="font-mono text-[11px] text-ink-subtle">
            {label}
          </span>
        )
      }
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onNavigate(slug)}
          title={`Abrir página da wiki: ${target.path}`}
          className="inline-flex items-baseline gap-0.5 rounded-[2px] border-b border-emerald-deep/50 bg-emerald-tint/60 px-1 py-0 text-left font-medium text-forest transition-colors hover:border-emerald-deep hover:bg-emerald-tint"
        >
          <span>{label}</span>
        </button>
      )
    }

    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-forest">
          {renderInline(part.slice(2, -2), pageBySlug, onNavigate)}
        </strong>
      )
    }

    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded-[2px] border border-rule bg-paper px-1 py-0.5 font-mono text-[11px] text-forest"
        >
          {part.slice(1, -1)}
        </code>
      )
    }

    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={idx} className="italic text-ink-muted">
          {part.slice(1, -1)}
        </em>
      )
    }

    return <Fragment key={idx}>{part}</Fragment>
  })
}

/** Renderizador editorial minimalista para o Markdown da LLM Wiki. */
function WikiMarkdownBody({
  content,
  pageBySlug,
  onNavigate,
}: {
  content: string
  pageBySlug: Map<string, WikiPageData>
  onNavigate: (slug: string) => void
}) {
  const lines = content.split("\n")
  const nodes: ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // Bloco matemático $$ ... $$
    if (trimmed.startsWith("$$")) {
      const expr = trimmed.replace(/^\$\$/, "").replace(/\$\$$/, "").trim()
      nodes.push(
        <div
          key={`math-${i}`}
          className="my-3 overflow-x-auto rounded-[3px] border border-rule bg-paper px-3.5 py-2.5 font-mono text-[11.5px] text-forest"
        >
          {expr}
        </div>
      )
      i += 1
      continue
    }

    // Cabeçalhos
    if (trimmed.startsWith("# ")) {
      // H1 já exibido no cabeçalho da página
      i += 1
      continue
    }
    if (trimmed.startsWith("## ")) {
      nodes.push(
        <h3
          key={`h2-${i}`}
          className="mt-5 mb-2 border-b border-rule pb-1.5 font-display text-base font-bold text-forest"
        >
          {renderInline(trimmed.slice(3), pageBySlug, onNavigate)}
        </h3>
      )
      i += 1
      continue
    }
    if (trimmed.startsWith("### ")) {
      nodes.push(
        <h4
          key={`h3-${i}`}
          className="mt-4 mb-1.5 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-emerald-deep"
        >
          {renderInline(trimmed.slice(4), pageBySlug, onNavigate)}
        </h4>
      )
      i += 1
      continue
    }

    // Blockquote
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoteLines.push(lines[i].trim().slice(2))
        i += 1
      }
      nodes.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3 border-l-2 border-emerald-deep bg-emerald-tint/40 px-3.5 py-2.5 text-xs leading-relaxed text-forest"
        >
          {renderInline(quoteLines.join(" "), pageBySlug, onNavigate)}
        </blockquote>
      )
      continue
    }

    // Tabela Markdown
    if (trimmed.startsWith("|")) {
      const tableLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim())
        i += 1
      }
      if (tableLines.length >= 2) {
        const parseRow = (row: string) =>
          row
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((c) => c.trim())
        const headers = parseRow(tableLines[0])
        const bodyRows = tableLines.slice(2).map(parseRow)

        nodes.push(
          <div
            key={`tbl-${i}`}
            className="my-3 overflow-x-auto rounded-[3px] border border-rule bg-surface"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-rule bg-paper font-mono text-[10.5px] text-forest">
                  {headers.map((h, hIdx) => (
                    <th key={hIdx} className="px-3 py-2 font-semibold">
                      {renderInline(h, pageBySlug, onNavigate)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-paper/60">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 align-top text-ink-muted">
                        {renderInline(cell, pageBySlug, onNavigate)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
        continue
      }
    }

    // Listas não ordenadas ou ordenadas
    if (/^(\*|-|\d+\.)\s+/.test(trimmed)) {
      const isOrdered = /^\d+\.\s+/.test(trimmed)
      const items: string[] = []
      while (i < lines.length) {
        const cur = lines[i].trim()
        if (/^(\*|-|\d+\.)\s+/.test(cur)) {
          items.push(cur.replace(/^(\*|-|\d+\.)\s+/, ""))
          i += 1
        } else if (cur && lines[i].startsWith("  ") && items.length > 0) {
          items[items.length - 1] += " " + cur.replace(/^-\s+/, "• ")
          i += 1
        } else {
          break
        }
      }

      const ListTag = isOrdered ? "ol" : "ul"
      nodes.push(
        <ListTag
          key={`list-${i}`}
          className={cn(
            "my-2.5 space-y-1.5 pl-5 text-[13px] leading-[1.65] text-ink-muted",
            isOrdered ? "list-decimal" : "list-disc"
          )}
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, pageBySlug, onNavigate)}</li>
          ))}
        </ListTag>
      )
      continue
    }

    // Parágrafo comum
    const paraLines: string[] = [trimmed]
    i += 1
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith("|") &&
      !lines[i].trim().startsWith("> ") &&
      !lines[i].trim().startsWith("$$") &&
      !/^(\*|-|\d+\.)\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim())
      i += 1
    }

    nodes.push(
      <p key={`p-${i}`} className="my-2.5 text-[13px] leading-[1.7] text-ink-muted">
        {renderInline(paraLines.join(" "), pageBySlug, onNavigate)}
      </p>
    )
  }

  return <div>{nodes}</div>
}

export function WikiReaderModal({ open, bundle, initialSlug, onClose }: WikiReaderModalProps) {
  const [query, setQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState<WikiPageType | "all">("all")
  const [activeSlug, setActiveSlug] = useState<string>("")
  const [history, setHistory] = useState<string[]>([])

  const pageBySlug = useMemo(() => {
    const map = new Map<string, WikiPageData>()
    for (const p of bundle?.pages ?? []) {
      map.set(p.slug, p)
    }
    return map
  }, [bundle])

  useEffect(() => {
    if (!open || !bundle?.pages.length) return
    const target =
      initialSlug && pageBySlug.has(initialSlug)
        ? initialSlug
        : bundle.pages[0].slug
    setActiveSlug(target)
    setHistory([])
  }, [open, initialSlug, bundle, pageBySlug])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [open, onClose])

  const filteredPages = useMemo(() => {
    if (!bundle) return []
    const byType =
      typeFilter === "all"
        ? bundle.pages
        : bundle.pages.filter((p) => p.type === typeFilter)
    return searchWikiPages(byType, query)
  }, [bundle, typeFilter, query])

  if (!open || !bundle) return null

  const activePage = pageBySlug.get(activeSlug) ?? bundle.pages[0]

  const navigateTo = (nextSlug: string) => {
    if (!pageBySlug.has(nextSlug) || nextSlug === activePage.slug) return
    setHistory((prev) => [...prev.slice(-15), activePage.slug])
    setActiveSlug(nextSlug)
  }

  const goBack = () => {
    if (history.length === 0) return
    const prevSlug = history[history.length - 1]
    setHistory((prev) => prev.slice(0, -1))
    setActiveSlug(prevSlug)
  }

  if (typeof document === "undefined") return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wiki-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-forest/35 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[3px] border border-rule-strong bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-paper px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="size-4 text-emerald-deep" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-subtle">
                  LLM-Wiki · Padrão Karpathy (Grafo Markdown)
                </p>
                <span className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-deep/30 bg-emerald-tint px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-emerald-deep">
                  <CheckCircle2 className="size-2.5" />
                  Lint OK · {bundle.meta.totalPages} págs · {bundle.meta.totalGraphEdges} links
                </span>
              </div>
              <h2 id="wiki-modal-title" className="font-display text-base font-bold text-forest">
                Base de Conhecimento Auditada do Agente
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1 rounded-[2px] border border-rule-strong bg-surface px-2.5 py-1.5 font-mono text-[11px] text-forest transition-colors hover:border-forest"
              >
                <ArrowLeft className="size-3" />
                <span>Voltar</span>
              </button>
            )}
            <a
              href={`${CONFIG.links.githubUrl}/tree/${CONFIG.links.gitBranch}/wiki`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1 rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 font-mono text-[10.5px] text-ink-muted transition-colors hover:border-forest hover:text-forest sm:inline-flex"
            >
              <span>wiki/ no GitHub</span>
              <ArrowUpRight className="size-3" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar LLM-Wiki"
              className="rounded-[2px] border border-rule p-1.5 text-ink-muted transition-colors hover:border-forest hover:text-forest focus-visible:outline-2 focus-visible:outline-emerald"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Corpo 2 colunas: Sidebar de navegação + Leitor */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[290px_1fr]">
          {/* Sidebar esquerda */}
          <aside className="flex min-h-0 flex-col border-b border-rule bg-paper/60 md:border-r md:border-b-0">
            <div className="border-b border-rule p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-subtle" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar conceito, norma, artigo..."
                  className="w-full rounded-[2px] border border-rule-strong bg-surface py-1.5 pr-2.5 pl-8 text-xs text-forest placeholder:text-ink-subtle focus:border-emerald-deep focus:outline-none"
                />
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className={cn(
                    "rounded-[2px] border px-2 py-0.5 font-mono text-[10px] transition-colors",
                    typeFilter === "all"
                      ? "border-forest bg-forest text-white"
                      : "border-rule bg-surface text-ink-muted hover:border-forest hover:text-forest"
                  )}
                >
                  Todas ({bundle.meta.totalPages})
                </button>
                {WIKI_TYPE_ORDER.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={cn(
                      "rounded-[2px] border px-2 py-0.5 font-mono text-[10px] transition-colors",
                      typeFilter === t
                        ? "border-forest bg-forest text-white"
                        : "border-rule bg-surface text-ink-muted hover:border-forest hover:text-forest"
                    )}
                  >
                    {WIKI_TYPE_META[t].plural} ({bundle.meta.byType[t] ?? 0})
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {filteredPages.length === 0 ? (
                <p className="p-4 text-xs text-ink-subtle">
                  Nenhuma página encontrada para &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <ul className="divide-y divide-rule/60">
                  {filteredPages.map((p) => {
                    const isSelected = p.slug === activePage.slug
                    return (
                      <li key={p.slug}>
                        <button
                          type="button"
                          onClick={() => navigateTo(p.slug)}
                          className={cn(
                            "flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition-colors",
                            isSelected
                              ? "bg-emerald-tint text-forest"
                              : "text-ink-muted hover:bg-surface hover:text-forest"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-emerald-deep">
                              {WIKI_TYPE_META[p.type].folder}
                            </span>
                            <span className="font-mono text-[9.5px] text-ink-subtle">
                              {p.outlinks.length + p.backlinks.length} links
                            </span>
                          </div>
                          <span className={cn("text-xs leading-snug", isSelected && "font-semibold")}>
                            {p.title}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </aside>

          {/* Leitor principal */}
          <article className="min-h-0 overflow-y-auto px-6 py-5">
            <div className="border-b border-rule pb-3.5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
                <span className="rounded-[2px] border border-emerald-deep/30 bg-emerald-tint px-1.5 py-0.5 font-medium text-emerald-deep">
                  {WIKI_TYPE_META[activePage.type].label}
                </span>
                <span className="text-ink-subtle">{activePage.path}</span>
                {activePage.updated && (
                  <>
                    <span className="text-rule-strong">·</span>
                    <span className="text-ink-subtle">atualizado em {activePage.updated}</span>
                  </>
                )}
              </div>

              <h3 className="mt-2 font-display text-xl font-bold leading-tight text-forest">
                {activePage.title}
              </h3>

              {activePage.tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {activePage.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-[2px] border border-rule bg-paper px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Corpo Markdown com wikilinks clicáveis */}
            <div className="py-2">
              <WikiMarkdownBody
                content={activePage.content}
                pageBySlug={pageBySlug}
                onNavigate={navigateTo}
              />
            </div>

            {/* Grafo de Conexões (Outlinks & Backlinks) + Proveniência */}
            <div className="mt-6 space-y-3 border-t border-rule pt-4">
              {(activePage.outlinks.length > 0 || activePage.backlinks.length > 0) && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-[3px] border border-rule bg-paper p-3">
                    <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-deep">
                      <Link2 className="size-3" />
                      <span>Referencia ({activePage.outlinks.length})</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {activePage.outlinks.map((slug) => {
                        const target = pageBySlug.get(slug)
                        if (!target) return null
                        return (
                          <button
                            key={slug}
                            type="button"
                            onClick={() => navigateTo(slug)}
                            className="rounded-[2px] border border-rule-strong bg-surface px-2 py-1 font-mono text-[10px] text-forest transition-colors hover:border-emerald-deep hover:bg-emerald-tint"
                          >
                            [[{slug}]]
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-[3px] border border-rule bg-paper p-3">
                    <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-emerald-deep">
                      <GitBranch className="size-3" />
                      <span>Referenciado por ({activePage.backlinks.length})</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {activePage.backlinks.map((slug) => {
                        const target = pageBySlug.get(slug)
                        if (!target) return null
                        return (
                          <button
                            key={slug}
                            type="button"
                            onClick={() => navigateTo(slug)}
                            className="rounded-[2px] border border-rule-strong bg-surface px-2 py-1 font-mono text-[10px] text-forest transition-colors hover:border-emerald-deep hover:bg-emerald-tint"
                          >
                            [[{slug}]]
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activePage.sources.length > 0 && (
                <div className="rounded-[3px] border border-rule bg-paper p-3">
                  <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                    <FileCode2 className="size-3 text-emerald-deep" />
                    <span>Fontes Brutas Imutáveis (Proveniência)</span>
                  </p>
                  <ul className="mt-1.5 space-y-1 font-mono text-[10.5px] text-ink-muted">
                    {activePage.sources.map((src) => (
                      <li key={src}>{src}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </article>
        </div>
      </div>
    </div>,
    document.body
  )
}
