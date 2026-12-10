export type WikiPageType = "synthesis" | "concept" | "entity" | "source"

export interface WikiPageData {
  slug: string
  title: string
  type: WikiPageType
  path: string
  aliases: string[]
  tags: string[]
  sources: string[]
  updated: string
  outlinks: string[]
  backlinks: string[]
  summary: string
  content: string
}

export interface WikiMeta {
  totalPages: number
  totalGraphEdges: number
  lintOk: boolean
  brokenLinks: number
  orphanPages: number
  byType: Record<string, number>
  updated: string
}

export interface WikiBundle {
  meta: WikiMeta
  pages: WikiPageData[]
}

export const WIKI_TYPE_META: Record<
  WikiPageType,
  { label: string; plural: string; folder: string; code: string }
> = {
  synthesis: { label: "Síntese", plural: "Sínteses", folder: "syntheses/", code: "01" },
  concept: { label: "Conceito", plural: "Conceitos", folder: "concepts/", code: "02" },
  entity: { label: "Entidade", plural: "Entidades", folder: "entities/", code: "03" },
  source: { label: "Literatura", plural: "Literatura", folder: "sources/", code: "04" },
}

export const WIKI_TYPE_ORDER: WikiPageType[] = ["synthesis", "concept", "entity", "source"]

let cachedBundle: WikiBundle | null = null
let pendingPromise: Promise<WikiBundle> | null = null

export async function loadLlmWiki(): Promise<WikiBundle> {
  if (cachedBundle) return cachedBundle
  if (pendingPromise) return pendingPromise

  pendingPromise = fetch("/data/llm_wiki.json")
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Falha ao carregar LLM Wiki (HTTP ${res.status})`)
      }
      return res.json() as Promise<WikiBundle>
    })
    .then((data) => {
      cachedBundle = data
      return data
    })
    .finally(() => {
      pendingPromise = null
    })

  return pendingPromise
}

export function normalizeWikiText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
}

export function searchWikiPages(pages: WikiPageData[], query: string): WikiPageData[] {
  const norm = normalizeWikiText(query).trim()
  if (!norm) return pages

  const tokens = norm.split(/[^a-z0-9]+/).filter((t) => t.length >= 2)
  if (tokens.length === 0) return pages

  return pages
    .map((page) => {
      const titleNorm = normalizeWikiText(`${page.slug.replace(/-/g, " ")} ${page.title}`)
      const aliasNorm = normalizeWikiText(page.aliases.join(" "))
      const tagNorm = normalizeWikiText(page.tags.join(" "))
      const bodyNorm = normalizeWikiText(page.content)

      let score = 0
      for (const tok of tokens) {
        if (titleNorm.includes(tok)) score += 6
        if (aliasNorm.includes(tok)) score += 5
        if (tagNorm.includes(tok)) score += 4
        if (bodyNorm.includes(tok)) score += 1.5
      }
      return { page, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.page)
}
