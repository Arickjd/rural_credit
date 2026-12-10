"""Leitor, buscador em grafo e auditor (lint) da LLM Wiki em ``wiki/``.

Implementa as operações centrais do padrão LLM Wiki (Andrej Karpathy) usando apenas
a biblioteca padrão do Python (sem dependência de banco vetorial externo):

- Carrega páginas Markdown com frontmatter YAML leve em ``wiki/{concepts,entities,sources,syntheses}/``;
- Constrói o grafo bidirecional de ``[[wikilinks]]`` (``outlinks`` e ``backlinks``);
- Executa busca agêntica ponderada (título, aliases, tags, cabeçalhos e corpo) com
  expansão opcional de 1 salto no grafo para fornecer contexto compacto ao agente;
- Executa auditoria estrutural (``lint``) verificando links quebrados, páginas órfãs,
  ausência no ``index.md``, metadados obrigatórios e proveniência de ``sources``.

Uso via linha de comando:
    python -m src.wiki.store --lint
    python -m src.wiki.store --index
    python -m src.wiki.store --query "o que muda na CMN 5.193 sobre LCA?"
    python -m src.wiki.store --page ponto-cego-lca-recursos-livres
"""

from __future__ import annotations

import argparse
import json
import re
import unicodedata
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_WIKI_DIR = PROJECT_ROOT / "wiki"
DEFAULT_FRONTEND_JSON = PROJECT_ROOT / "front" / "public" / "data" / "llm_wiki.json"

PAGE_SUBDIRS: tuple[str, ...] = ("concepts", "entities", "sources", "syntheses")
VALID_TYPES: set[str] = {"concept", "entity", "source", "synthesis"}
REQUIRED_FRONTMATTER: tuple[str, ...] = ("id", "title", "type", "sources", "updated")

WIKILINK_RE = re.compile(r"\[\[([a-z0-9][a-z0-9_-]*)(?:\|[^\]]+)?\]\]")
HEADING_RE = re.compile(r"^#{1,3}\s+(.+)$", flags=re.MULTILINE)

STOPWORDS_PT: set[str] = {
    "a", "ao", "aos", "as", "com", "como", "da", "das", "de", "do", "dos", "e",
    "em", "entre", "era", "essa", "esse", "esta", "este", "foi", "ha", "isso",
    "mais", "mas", "na", "nas", "no", "nos", "o", "os", "ou", "para", "pela",
    "pelas", "pelo", "pelos", "por", "qual", "quais", "quando", "que", "se",
    "sem", "ser", "seu", "sua", "sobre", "sao", "um", "uma", "uns", "umas",
    "voce", "nao", "sim", "ja", "ate", "muito", "bem", "onde", "porque",
}


def normalize_text(text: str) -> str:
    """Remove acentos e normaliza para minúsculas."""
    nfkd = unicodedata.normalize("NFKD", text.lower())
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def tokenize_query(text: str) -> list[str]:
    """Extrai tokens informativos (incluindo siglas/códigos como c1, c5, 36, lca, car)."""
    norm = normalize_text(text)
    raw = re.findall(r"[a-z0-9]+", norm)
    tokens: list[str] = []
    for tok in raw:
        if tok in STOPWORDS_PT:
            continue
        if len(tok) >= 2:
            tokens.append(tok)
    return tokens


def _parse_frontmatter(raw_text: str) -> tuple[dict[str, Any], str]:
    """Parser YAML minimalista (stdlib) para frontmatter plano + listas simples."""
    if not raw_text.startswith("---\n"):
        return {}, raw_text

    end_idx = raw_text.find("\n---\n", 4)
    if end_idx == -1:
        return {}, raw_text

    fm_block = raw_text[4:end_idx]
    body = raw_text[end_idx + 5 :].lstrip("\n")

    meta: dict[str, Any] = {}
    current_list_key: str | None = None

    for raw_line in fm_block.splitlines():
        line = raw_line.rstrip()
        if not line.strip() or line.strip().startswith("#"):
            continue

        if current_list_key and line.lstrip().startswith("- "):
            val = line.lstrip()[2:].strip().strip("'\"")
            meta[current_list_key].append(val)
            continue

        current_list_key = None
        if ":" not in line:
            continue

        key, raw_val = line.split(":", 1)
        key = key.strip()
        val = raw_val.strip()

        if val == "":
            meta[key] = []
            current_list_key = key
        elif val.startswith("[") and val.endswith("]"):
            inner = val[1:-1].strip()
            meta[key] = (
                [item.strip().strip("'\"") for item in inner.split(",") if item.strip()]
                if inner
                else []
            )
        else:
            meta[key] = val.strip("'\"")

    return meta, body


def _extract_wikilinks(text: str) -> list[str]:
    """Extrai slugs únicos referenciados via ``[[slug]]`` preservando ordem."""
    seen: set[str] = set()
    ordered: list[str] = []
    for match in WIKILINK_RE.finditer(text):
        slug = match.group(1)
        if slug not in seen:
            seen.add(slug)
            ordered.append(slug)
    return ordered


def _best_excerpt(body: str, tokens: list[str], max_chars: int = 750) -> str:
    """Seleciona o trecho mais informativo da página para a query."""
    # Quebra por seções (##) mantendo cabeçalhos
    sections: list[str] = []
    buf: list[str] = []
    for line in body.splitlines():
        if re.match(r"^#{1,3}\s+", line) and buf:
            sections.append("\n".join(buf).strip())
            buf = [line]
        else:
            buf.append(line)
    if buf:
        sections.append("\n".join(buf).strip())

    if not sections:
        return body[:max_chars].strip()

    if not tokens:
        return "\n\n".join(sections[:2])[:max_chars].strip()

    scored: list[tuple[float, int, str]] = []
    for idx, sec in enumerate(sections):
        first_line = normalize_text(sec.splitlines()[0]) if sec.splitlines() else ""
        if first_line.startswith("## ver tambem") or first_line.startswith("## referencias"):
            continue
        norm_sec = normalize_text(sec)
        hits = sum(1 for t in tokens if t in norm_sec)
        tf = sum(norm_sec.count(t) for t in tokens)
        # Dá pequeno bônus à introdução (idx == 0) em empates
        score = hits * 3.0 + min(tf, 12) * 0.5 + (0.2 if idx == 0 else 0.0)
        scored.append((score, idx, sec))

    scored.sort(key=lambda x: (-x[0], x[1]))
    chosen_parts: list[str] = []
    total_len = 0
    for _score, _idx, sec in scored:
        if total_len >= max_chars:
            break
        remaining = max_chars - total_len
        snippet = sec if len(sec) <= remaining else sec[: remaining - 1].rstrip() + "…"
        chosen_parts.append(snippet)
        total_len += len(snippet) + 2
        if len(chosen_parts) >= 2:
            break

    return "\n\n".join(chosen_parts)


@dataclass
class WikiPage:
    slug: str
    title: str
    page_type: str
    rel_path: str
    aliases: list[str]
    tags: list[str]
    sources: list[str]
    updated: str
    body: str
    meta_raw: dict[str, Any] = field(default_factory=dict)
    outlinks: list[str] = field(default_factory=list)
    backlinks: list[str] = field(default_factory=list)

    def to_summary_dict(self) -> dict[str, Any]:
        return {
            "slug": self.slug,
            "title": self.title,
            "type": self.page_type,
            "path": self.rel_path,
            "aliases": self.aliases,
            "tags": self.tags,
            "sources": self.sources,
            "updated": self.updated,
            "outlinks": self.outlinks,
            "backlinks": self.backlinks,
        }

    def to_full_dict(self) -> dict[str, Any]:
        data = self.to_summary_dict()
        data["content"] = self.body
        return data


@dataclass
class WikiSearchHit:
    slug: str
    title: str
    page_type: str
    path: str
    score: float
    matched_via: str
    excerpt: str
    outlinks: list[str]
    backlinks: list[str]
    sources: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "slug": self.slug,
            "title": self.title,
            "type": self.page_type,
            "path": self.path,
            "score": round(self.score, 2),
            "matchedVia": self.matched_via,
            "excerpt": self.excerpt,
            "outlinks": self.outlinks,
            "backlinks": self.backlinks,
            "sources": self.sources,
        }


@dataclass
class WikiLintReport:
    ok: bool
    total_pages: int
    total_links: int
    broken_links: list[dict[str, str]]
    orphan_pages: list[str]
    missing_from_index: list[str]
    missing_frontmatter: list[dict[str, Any]]
    id_mismatches: list[dict[str, str]]
    missing_sources: list[dict[str, str]]
    duplicate_ids: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": self.ok,
            "totalPages": self.total_pages,
            "totalLinks": self.total_links,
            "brokenLinks": self.broken_links,
            "orphanPages": self.orphan_pages,
            "missingFromIndex": self.missing_from_index,
            "missingFrontmatter": self.missing_frontmatter,
            "idMismatches": self.id_mismatches,
            "missingSources": self.missing_sources,
            "duplicateIds": self.duplicate_ids,
        }


class WikiStore:
    """Repositório em memória da LLM Wiki com grafo de links, busca agêntica e lint."""

    def __init__(self, wiki_dir: Path = DEFAULT_WIKI_DIR, project_root: Path = PROJECT_ROOT) -> None:
        self.wiki_dir = wiki_dir
        self.project_root = project_root
        self.pages: dict[str, WikiPage] = {}
        self._duplicate_ids: list[str] = []
        self._load()

    def _load(self) -> None:
        self.pages.clear()
        self._duplicate_ids.clear()

        if not self.wiki_dir.exists():
            return

        for subdir in PAGE_SUBDIRS:
            folder = self.wiki_dir / subdir
            if not folder.exists():
                continue
            for md_path in sorted(folder.glob("*.md")):
                raw = md_path.read_text(encoding="utf-8")
                meta, body = _parse_frontmatter(raw)
                slug = str(meta.get("id") or md_path.stem).strip()
                if slug in self.pages:
                    self._duplicate_ids.append(slug)

                rel_path = (
                    md_path.relative_to(self.project_root).as_posix()
                    if md_path.is_relative_to(self.project_root)
                    else md_path.as_posix()
                )
                aliases = meta.get("aliases") if isinstance(meta.get("aliases"), list) else []
                tags = meta.get("tags") if isinstance(meta.get("tags"), list) else []
                sources = meta.get("sources") if isinstance(meta.get("sources"), list) else []

                page = WikiPage(
                    slug=slug,
                    title=str(meta.get("title") or md_path.stem).strip(),
                    page_type=str(meta.get("type") or subdir.rstrip("s")).strip(),
                    rel_path=rel_path,
                    aliases=[str(a) for a in aliases],
                    tags=[str(t) for t in tags],
                    sources=[str(s) for s in sources],
                    updated=str(meta.get("updated") or "").strip(),
                    body=body,
                    meta_raw=meta,
                    outlinks=_extract_wikilinks(body),
                )
                self.pages[slug] = page

        # Constrói backlinks bidirecionais entre páginas da wiki
        for page in self.pages.values():
            for target in page.outlinks:
                if target in self.pages and target != page.slug:
                    if page.slug not in self.pages[target].backlinks:
                        self.pages[target].backlinks.append(page.slug)

    def reload(self) -> None:
        self._load()

    def get_page(self, slug: str) -> WikiPage | None:
        return self.pages.get(slug.strip())

    def list_pages(self, page_type: str | None = None) -> list[dict[str, Any]]:
        items = list(self.pages.values())
        if page_type:
            items = [p for p in items if p.page_type == page_type]
        return [p.to_summary_dict() for p in sorted(items, key=lambda p: (p.page_type, p.slug))]

    def get_index_payload(self) -> dict[str, Any]:
        by_type: dict[str, int] = {}
        total_edges = 0
        for p in self.pages.values():
            by_type[p.page_type] = by_type.get(p.page_type, 0) + 1
            total_edges += len([t for t in p.outlinks if t in self.pages])
        return {
            "wikiDir": self.wiki_dir.relative_to(self.project_root).as_posix()
            if self.wiki_dir.is_relative_to(self.project_root)
            else self.wiki_dir.as_posix(),
            "totalPages": len(self.pages),
            "totalGraphEdges": total_edges,
            "byType": by_type,
            "pages": self.list_pages(),
        }

    def search(
        self,
        query: str,
        top_k: int = 4,
        expand_links: bool = True,
        max_excerpt_chars: int = 850,
    ) -> list[WikiSearchHit]:
        """Busca léxica ponderada + expansão de 1 salto no grafo de wikilinks."""
        tokens = tokenize_query(query)
        norm_query = normalize_text(query).strip()
        if not self.pages:
            return []

        if not tokens:
            # Retorna sínteses principais quando a query é vazia/genérica
            defaults = [p for p in self.pages.values() if p.page_type == "synthesis"]
            return [
                WikiSearchHit(
                    slug=p.slug,
                    title=p.title,
                    page_type=p.page_type,
                    path=p.rel_path,
                    score=1.0,
                    matched_via="default",
                    excerpt=_best_excerpt(p.body, [], max_excerpt_chars),
                    outlinks=p.outlinks,
                    backlinks=p.backlinks,
                    sources=p.sources,
                )
                for p in defaults[:top_k]
            ]

        raw_scores: dict[str, float] = {}
        for slug, page in self.pages.items():
            title_norm = normalize_text(f"{page.slug.replace('-', ' ')} {page.title}")
            aliases_norm = normalize_text(" ".join(page.aliases))
            tags_norm = normalize_text(" ".join(page.tags))
            headings_norm = normalize_text(" ".join(HEADING_RE.findall(page.body)))
            body_norm = normalize_text(page.body)

            score = 0.0
            matched_tokens = 0
            for tok in tokens:
                hit_here = False
                if re.search(rf"\b{re.escape(tok)}", title_norm):
                    score += 6.0
                    hit_here = True
                if re.search(rf"\b{re.escape(tok)}", aliases_norm):
                    score += 5.5
                    hit_here = True
                if re.search(rf"\b{re.escape(tok)}", tags_norm):
                    score += 4.0
                    hit_here = True
                if re.search(rf"\b{re.escape(tok)}", headings_norm):
                    score += 3.0
                    hit_here = True
                body_cnt = len(re.findall(rf"\b{re.escape(tok)}", body_norm))
                if body_cnt > 0:
                    score += min(body_cnt, 6) * 0.9
                    hit_here = True
                if hit_here:
                    matched_tokens += 1

            if matched_tokens == 0:
                continue

            # Bônus de cobertura (quantos tokens distintos da pergunta a página cobre)
            coverage = matched_tokens / len(tokens)
            score *= 0.65 + 0.75 * coverage

            # Bônus de correspondência de frase exata em título ou aliases
            if len(norm_query) >= 4 and (norm_query in title_norm or norm_query in aliases_norm):
                score += 8.0

            raw_scores[slug] = score

        ranked = sorted(raw_scores.items(), key=lambda item: -item[1])
        top_direct = ranked[:top_k]
        selected_slugs: list[tuple[str, float, str]] = [
            (slug, sc, "direct") for slug, sc in top_direct
        ]
        selected_set = {slug for slug, _, _ in selected_slugs}

        # Expansão de 1 salto no grafo (traz página vizinha fortemente conectada quando relevante)
        if expand_links and top_direct and len(selected_slugs) < top_k:
            neighbor_boost: dict[str, float] = {}
            for seed_slug, seed_score in top_direct[:2]:
                seed_page = self.pages[seed_slug]
                for nb in seed_page.outlinks + seed_page.backlinks:
                    if nb in self.pages and nb not in selected_set:
                        base = raw_scores.get(nb, 0.0)
                        neighbor_boost[nb] = max(neighbor_boost.get(nb, 0.0), base + seed_score * 0.25)

            for nb_slug, nb_score in sorted(neighbor_boost.items(), key=lambda x: -x[1]):
                if len(selected_slugs) >= top_k:
                    break
                selected_slugs.append((nb_slug, nb_score, "graph_hop"))
                selected_set.add(nb_slug)

        hits: list[WikiSearchHit] = []
        for slug, sc, via in selected_slugs:
            p = self.pages[slug]
            hits.append(
                WikiSearchHit(
                    slug=p.slug,
                    title=p.title,
                    page_type=p.page_type,
                    path=p.rel_path,
                    score=sc,
                    matched_via=via,
                    excerpt=_best_excerpt(p.body, tokens, max_excerpt_chars),
                    outlinks=p.outlinks,
                    backlinks=p.backlinks,
                    sources=p.sources,
                )
            )
        return hits

    def retrieve_context(
        self,
        query: str,
        max_pages: int = 3,
        max_chars: int = 3400,
    ) -> tuple[str, list[str]]:
        """Monta bloco compacto de conhecimento da LLM Wiki para injetar no prompt do agente."""
        hits = self.search(query, top_k=max_pages, expand_links=True, max_excerpt_chars=1100)
        if not hits:
            return "", []

        # Filtra ruído fraco demais
        strong_hits = [h for h in hits if h.score >= 2.5]
        if not strong_hits:
            return "", []

        blocks: list[str] = []
        used_slugs: list[str] = []
        total_len = 0

        for hit in strong_hits:
            header = f"#### [[{hit.slug}]] — {hit.title} ({hit.path})"
            block = f"{header}\n{hit.excerpt}"
            if total_len + len(block) > max_chars and blocks:
                break
            blocks.append(block)
            used_slugs.append(hit.slug)
            total_len += len(block) + 2

        return "\n\n".join(blocks), used_slugs

    def answer_conceptual_query(self, query: str) -> tuple[str, list[str]]:
        """Gera resposta técnica concisa baseada na wiki (usada no fallback local do agente)."""
        hits = self.search(query, top_k=2, expand_links=False, max_excerpt_chars=700)
        strong = [h for h in hits if h.score >= 3.5]
        if not strong:
            return "", []

        top = strong[0]
        # Extrai as 2-3 primeiras linhas substantivas do trecho (sem tabelas cruas nem títulos puros)
        clean_lines: list[str] = []
        for raw_line in top.excerpt.splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or line.startswith("|") or line.startswith("$$"):
                continue
            # Converte [[slug|Rotulo]] -> Rotulo e [[slug]] -> slug
            line = re.sub(r"\[\[[a-z0-9_-]+\|([^\]]+)\]\]", r"\1", line)
            line = re.sub(r"\[\[([a-z0-9_-]+)\]\]", r"\1", line)
            line = line.lstrip("*-• ").strip()
            if len(line) >= 25:
                clean_lines.append(line)
            if len(clean_lines) >= 2:
                break

        summary = " ".join(clean_lines)[:520].rstrip()
        if not summary:
            summary = f"Consulte a síntese compilada '{top.title}' na base de conhecimento do projeto."
        if not summary.endswith((".", "!", "?")):
            summary += "."

        reply = f"Segundo a LLM Wiki ({top.title}): {summary}"
        return reply, [h.slug for h in strong]

    def lint(self) -> WikiLintReport:
        """Executa auditoria estrutural da LLM Wiki (operação Lint do padrão Karpathy)."""
        broken_links: list[dict[str, str]] = []
        missing_frontmatter: list[dict[str, Any]] = []
        id_mismatches: list[dict[str, str]] = []
        missing_sources: list[dict[str, str]] = []
        total_links = 0

        # Lê links presentes em wiki/index.md
        index_path = self.wiki_dir / "index.md"
        indexed_slugs: set[str] = set()
        if index_path.exists():
            index_links = _extract_wikilinks(index_path.read_text(encoding="utf-8"))
            indexed_slugs = set(index_links)
            for target in index_links:
                if target not in self.pages:
                    broken_links.append({"from": "wiki/index.md", "to": target})

        for slug, page in sorted(self.pages.items()):
            # 1. Links quebrados
            for target in page.outlinks:
                total_links += 1
                if target not in self.pages:
                    broken_links.append({"from": page.rel_path, "to": target})

            # 2. Frontmatter obrigatório e tipo válido
            missing_keys = [k for k in REQUIRED_FRONTMATTER if not page.meta_raw.get(k)]
            if page.page_type not in VALID_TYPES:
                missing_keys.append(f"type_invalido({page.page_type})")
            if missing_keys:
                missing_frontmatter.append({"path": page.rel_path, "missing": missing_keys})

            # 3. Consistência id == nome do arquivo
            file_stem = Path(page.rel_path).stem
            if slug != file_stem:
                id_mismatches.append({"path": page.rel_path, "id": slug, "filename": file_stem})

            # 4. Proveniência de sources existentes no repositório
            for src in page.sources:
                src_path = self.project_root / src
                if not src_path.exists():
                    missing_sources.append({"path": page.rel_path, "missingSource": src})

        # 5. Páginas ausentes do index.md
        missing_from_index = sorted(slug for slug in self.pages if slug not in indexed_slugs)

        # 6. Páginas órfãs (sem nenhum backlink vindo de outra página da wiki)
        orphan_pages = sorted(slug for slug, page in self.pages.items() if not page.backlinks)

        ok = not (
            broken_links
            or orphan_pages
            or missing_from_index
            or missing_frontmatter
            or id_mismatches
            or missing_sources
            or self._duplicate_ids
        )

        return WikiLintReport(
            ok=ok,
            total_pages=len(self.pages),
            total_links=total_links,
            broken_links=broken_links,
            orphan_pages=orphan_pages,
            missing_from_index=missing_from_index,
            missing_frontmatter=missing_frontmatter,
            id_mismatches=id_mismatches,
            missing_sources=missing_sources,
            duplicate_ids=sorted(set(self._duplicate_ids)),
        )

    def export_frontend_json(self, output_path: Path = DEFAULT_FRONTEND_JSON) -> Path:
        """Exporta payload compacto da LLM Wiki para consumo estático no frontend."""
        report = self.lint()
        idx = self.get_index_payload()

        def _extract_summary(body: str) -> str:
            for raw_line in body.splitlines():
                line = raw_line.strip()
                if (
                    not line
                    or line.startswith("#")
                    or line.startswith("|")
                    or line.startswith("$$")
                    or line.startswith("> **Pergunta")
                ):
                    continue
                clean = re.sub(r"\[\[[a-z0-9_-]+\|([^\]]+)\]\]", r"\1", line)
                clean = re.sub(r"\[\[([a-z0-9_-]+)\]\]", r"\1", clean)
                clean = re.sub(r"\*\*([^*]+)\*\*", r"\1", clean)
                clean = re.sub(r"\*([^*]+)\*", r"\1", clean)
                clean = re.sub(r"`([^`]+)`", r"\1", clean)
                clean = clean.lstrip("*-•> ").strip()
                if len(clean) >= 35:
                    return clean[:240].rstrip() + ("…" if len(clean) > 240 else "")
            return ""

        type_order = {"synthesis": 0, "concept": 1, "entity": 2, "source": 3}
        ordered_pages = sorted(
            self.pages.values(),
            key=lambda p: (type_order.get(p.page_type, 9), p.slug),
        )

        payload = {
            "meta": {
                "totalPages": report.total_pages,
                "totalGraphEdges": idx["totalGraphEdges"],
                "lintOk": report.ok,
                "brokenLinks": len(report.broken_links),
                "orphanPages": len(report.orphan_pages),
                "byType": idx["byType"],
                "updated": max((p.updated for p in ordered_pages if p.updated), default=""),
            },
            "pages": [
                {
                    **p.to_full_dict(),
                    "summary": _extract_summary(p.body),
                }
                for p in ordered_pages
            ],
        }
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return output_path

    def append_log(self, heading: str, bullets: list[str]) -> Path:
        """Anexa uma entrada datada ao changelog ``wiki/log.md`` (append-only)."""
        log_path = self.wiki_dir / "log.md"
        today = date.today().isoformat()
        lines = [f"\n## {today} — {heading}"]
        lines.extend(f"- {b}" for b in bullets)
        entry = "\n".join(lines) + "\n"
        with log_path.open("a", encoding="utf-8") as fh:
            fh.write(entry)
        return log_path


_STORE: WikiStore | None = None


def get_wiki_store() -> WikiStore:
    global _STORE
    if _STORE is None:
        _STORE = WikiStore()
    return _STORE


def reset_wiki_store() -> None:
    global _STORE
    _STORE = None


def main() -> None:
    parser = argparse.ArgumentParser(description="CLI da LLM Wiki (Query, Index e Lint).")
    parser.add_argument("--lint", action="store_true", help="Audita integridade estrutural da wiki.")
    parser.add_argument("--index", action="store_true", help="Lista o catálogo de páginas e grafo.")
    parser.add_argument("--query", type=str, default=None, help="Executa busca agêntica na wiki.")
    parser.add_argument("--page", type=str, default=None, help="Exibe uma página pelo slug.")
    parser.add_argument("--top-k", type=int, default=4, help="Número máximo de resultados em --query.")
    parser.add_argument(
        "--export-json",
        action="store_true",
        help="Exporta a LLM Wiki para front/public/data/llm_wiki.json.",
    )
    args = parser.parse_args()

    store = WikiStore()
    if args.export_json:
        out = store.export_frontend_json()
        size_kb = out.stat().st_size / 1024
        print(f"LLM Wiki exportada para {out} ({size_kb:.1f} KB | {len(store.pages)} páginas).")
        return
    if args.lint:
        report = store.lint()
        print(json.dumps(report.to_dict(), ensure_ascii=False, indent=2))
        raise SystemExit(0 if report.ok else 1)

    if args.index:
        print(json.dumps(store.get_index_payload(), ensure_ascii=False, indent=2))
        return

    if args.page:
        page = store.get_page(args.page)
        if page is None:
            print(f"Página não encontrada: {args.page}")
            raise SystemExit(1)
        print(json.dumps(page.to_full_dict(), ensure_ascii=False, indent=2))
        return

    if args.query:
        hits = store.search(args.query, top_k=args.top_k)
        print(json.dumps([h.to_dict() for h in hits], ensure_ascii=False, indent=2))
        return

    parser.print_help()


if __name__ == "__main__":
    main()
