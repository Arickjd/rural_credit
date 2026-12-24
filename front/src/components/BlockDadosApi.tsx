import { useState } from "react"
import { ArrowDownToLine, ArrowRight, ArrowUpRight, Database } from "lucide-react"

import { CopyButton } from "@/components/CopyButton"
import { CONFIG, isConfiguredUrl } from "@/config"
import { cn } from "@/lib/utils"

interface BlockDadosApiProps {
  onOpenPlatform: () => void
  onNavigateNext: () => void
}

type AccessTab = "postgres" | "preview" | "api" | "mcp"
type SchemaView = "marts" | "core"
type ApiLang = "curl" | "python"
type McpTransport = "http" | "stdio"
type RowFilter = "all" | "exposed" | "non_exposed"

const MCP_TOOLS = [
  {
    name: "descrever_schema_postgres",
    desc: "Inspeciona schemas core/marts, colunas e contagens vivas",
    badge: "SQL",
  },
  {
    name: "consultar_sql_postgres",
    desc: "Executa SELECT/WITH read-only (timeout 8s, máx. 200 linhas)",
    badge: "SQL",
  },
  {
    name: "query_exposicao_municipal",
    desc: "Consulta exposição em marts por UF, ano e limiar",
  },
  {
    name: "comparar_limiares_estban_mdcr",
    desc: "7 limiares: MDCR vs. ESTBAN vs. ref. CPI (36%)",
  },
  {
    name: "consultar_curva_pareto",
    desc: "Curva de Pareto e Top 15 municípios (772 mun.)",
  },
  {
    name: "analisar_fontes_lca_biomas",
    desc: "Fontes livres/LCA (CMN 5.193), cooperativas e biomas",
  },
]

const REST_ENDPOINTS = [
  { method: "GET", path: "/v1/exposicao", desc: "Crédito × PRODES com agrupar_por" },
  { method: "GET", path: "/v1/sensibilidade", desc: "Matriz sob múltiplos limiares" },
  { method: "GET", path: "/v1/analytics/pareto", desc: "Concentração espacial (772 mun.)" },
  { method: "GET", path: "/v1/prodes", desc: "Série municipal e anual PRODES" },
  { method: "GET", path: "/v1/estban", desc: "Saldos e ranking bancário ESTBAN" },
  { method: "POST", path: "/mcp", desc: "MCP remoto JSON-RPC 2.0 (10 tools)" },
]

function formatBrlCompact(value: number): string {
  if (value >= 1_000_000_000) {
    return `R$ ${(value / 1_000_000_000).toFixed(2).replace(".", ",")} bi`
  }
  return `R$ ${(value / 1_000_000).toFixed(1).replace(".", ",")} mi`
}

export function BlockDadosApi({ onNavigateNext }: BlockDadosApiProps) {
  const [activeTab, setActiveTab] = useState<AccessTab>("postgres")
  const [schemaView, setSchemaView] = useState<SchemaView>("marts")
  const [apiLang, setApiLang] = useState<ApiLang>("curl")
  const [mcpTransport, setMcpTransport] = useState<McpTransport>("http")
  const [rowFilter, setRowFilter] = useState<RowFilter>("all")

  const filteredRows = CONFIG.previewRows.filter((row) => {
    if (rowFilter === "exposed") return row.exposto_flag
    if (rowFilter === "non_exposed") return !row.exposto_flag
    return true
  })

  const schemaObjects =
    schemaView === "marts" ? CONFIG.database.martsObjects : CONFIG.database.coreObjects
  const sqlSnippet = CONFIG.database.sqlSnippets[schemaView]
  const hasBasesLink = isConfiguredUrl(CONFIG.links.basesDownloadUrl)

  return (
    <section
      id="dados"
      className="relative flex min-h-dvh w-full flex-col justify-between border-b border-rule bg-paper lg:snap-start lg:snap-always"
    >
      {/* Conteúdo principal centralizado */}
      <div className="mx-auto my-auto w-full max-w-[1320px] px-6 py-14 lg:px-10 lg:py-0">
        {/* Identificador de seção */}
        <div className="mb-6 flex items-center justify-between border-b border-rule pb-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold tracking-[0.14em] text-emerald-deep">
              01 / BANCO DE DADOS &amp; API
            </span>
            <span className="h-3 w-px bg-rule-strong" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-subtle">
              PostgreSQL 16 · REST v1 · MCP Remoto
            </span>
          </div>
        </div>

        {/* Grid assimétrico 5/12 esquerda + 7/12 direita */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Coluna Esquerda: Arquitetura do Banco Publicado e Documentação SQL */}
          <div className="flex flex-col justify-between lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-[2px] border border-emerald-deep/30 bg-emerald-tint px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-deep">
                <Database className="size-3" />
                <span>{CONFIG.database.engine}</span>
              </div>

              <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-forest sm:text-3xl">
                Banco relacional para consulta via SQL ou Protocolos de programação
              </h2>
              <p className="mt-3.5 text-sm leading-[1.65] text-ink-muted">
                O banco PostgreSQL consolida diretamente as fontes granulares de{" "}
                <span className="font-mono text-xs text-forest">PRODES/INPE</span>,{" "}
                <span className="font-mono text-xs text-forest">ESTBAN/BCB</span> e das 7 tabelas{" "}
                <span className="font-mono text-xs text-forest">MDCR/SICOR</span> em um modelo
                normalizado (<span className="font-mono text-xs text-forest">core</span>), derivando
                100% em SQL as visões materializadas analíticas (
                <span className="font-mono text-xs text-forest">marts</span>) servidas pela API e
                pelo servidor MCP somente leitura.
              </p>

              {/* 4 blocos técnicos do banco publicado (1px hairline) */}
              <div className="mt-5 grid grid-cols-2 gap-px border border-rule bg-rule">
                {CONFIG.database.highlights.map((item) => (
                  <div key={item.step} className="bg-surface p-3">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-[10.5px] font-semibold text-emerald-deep">
                        {item.step}
                      </span>
                      <span className="text-xs font-semibold text-forest">{item.label}</span>
                    </div>
                    <p className="mt-1 font-mono text-[10.5px] text-ink-muted">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Ações diretas dedicadas ao banco publicado */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-rule pt-5">
              <a
                href={`${CONFIG.links.githubUrl}/blob/${CONFIG.links.gitBranch}/docs/modelagem_postgres.md`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
              >
                <span>Modelagem &amp; Dicionário SQL</span>
                <ArrowUpRight className="size-3.5 text-emerald" />
              </a>

              <a
                href={`${CONFIG.links.githubUrl}/tree/${CONFIG.links.gitBranch}/sql`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[3px] border border-rule-strong bg-surface px-3.5 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
              >
                <span>Schemas DDL (.sql)</span>
                <ArrowUpRight className="size-3.5 text-emerald-deep" />
              </a>

              {hasBasesLink && (
                <a
                  href={CONFIG.links.basesDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-rule-strong bg-surface px-3.5 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald-deep" />
                  <span>Parquet / CSV</span>
                </a>
              )}
            </div>
          </div>

          {/* Coluna Direita: Console de Acesso ao Banco Publicado (4 abas) */}
          <div className="flex flex-col border border-rule bg-surface rounded-[3px] lg:col-span-7">
            {/* Barra de abas */}
            <div
              role="tablist"
              aria-label="Formas de acesso ao banco de dados publicado"
              className="flex items-center justify-between border-b border-rule px-2"
            >
              <div className="flex flex-wrap items-center">
                {[
                  { id: "postgres" as const, label: "PostgreSQL" },
                  { id: "preview" as const, label: "Amostra" },
                  { id: "api" as const, label: "API REST" },
                  { id: "mcp" as const, label: "MCP (10 tools)" },
                ].map((tab) => {
                  const selected = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "relative px-3.5 py-3 font-mono text-[11px] font-medium transition-colors duration-150 ease-editorial focus-visible:outline-2 focus-visible:outline-emerald",
                        selected ? "text-forest" : "text-ink-subtle hover:text-forest"
                      )}
                    >
                      {tab.label}
                      {selected && (
                        <span
                          className="absolute inset-x-0 -bottom-px h-[2px] bg-emerald"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              <span className="hidden pr-2 font-mono text-[10px] text-ink-subtle sm:inline">
                {activeTab === "postgres" && "CATÁLOGO & SQL READ-ONLY"}
                {activeTab === "preview" && "marts.fato_mdcr_municipal · 2023"}
                {activeTab === "api" && "JSON · REST v1"}
                {activeTab === "mcp" && "HTTP REMOTO & STDIO"}
              </span>
            </div>

            {/* Painel da Aba 1: Catálogo PostgreSQL + Consultas SQL prontas */}
            {activeTab === "postgres" && (
              <div role="tabpanel" className="flex flex-1 flex-col justify-between p-4">
                <div>
                  {/* Switcher marts vs core */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-[2px] border border-rule bg-paper p-0.5">
                      {(
                        [
                          { id: "marts", label: "Schema marts (analítico)" },
                          { id: "core", label: "Schema core (normalizado)" },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSchemaView(item.id)}
                          className={cn(
                            "rounded-[1px] px-2.5 py-1 font-mono text-[10px] transition-colors",
                            schemaView === item.id
                              ? "bg-surface font-semibold text-forest"
                              : "text-ink-subtle hover:text-forest"
                          )}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    <CopyButton text={sqlSnippet} />
                  </div>

                  {/* Grade compacta de tabelas / views */}
                  <div className="grid max-h-[168px] grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
                    {schemaObjects.map((obj) => (
                      <div
                        key={obj.name}
                        className="rounded-[2px] border border-rule bg-paper/70 px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <code className="truncate font-mono text-[10.5px] font-semibold text-forest">
                            {obj.name}
                          </code>
                          <span className="shrink-0 rounded-[2px] border border-emerald-deep/30 bg-emerald-tint px-1 py-0.2 font-mono text-[9px] font-medium text-emerald-deep">
                            {obj.kind}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[9.5px] text-emerald-deep">
                          {obj.grain}
                        </p>
                        <p className="mt-0.5 text-[10px] leading-snug text-ink-muted">
                          {obj.detail}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Consulta SQL pronta */}
                  <pre className="mt-3 overflow-x-auto rounded-[2px] border border-rule bg-paper p-3 font-mono text-[11px] leading-relaxed text-forest">
                    <code>{sqlSnippet}</code>
                  </pre>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5 font-mono text-[10px] text-ink-subtle">
                  <span>
                    Atualização em SQL: <code className="text-forest">SELECT marts.refresh_all(TRUE);</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab("mcp")}
                    className="inline-flex items-center gap-1 font-medium text-emerald-deep transition-colors hover:text-forest"
                  >
                    <span>Consultar via MCP</span>
                    <ArrowRight className="size-3" />
                  </button>
                </div>
              </div>
            )}

            {/* Painel da Aba 2: Amostra da Visão Analítica */}
            {activeTab === "preview" && (
              <div role="tabpanel" className="flex flex-1 flex-col justify-between">
                {/* Barra de filtro simples */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper/60 px-4 py-2">
                  <div className="flex items-center gap-1">
                    {[
                      { id: "all" as const, label: "Todos (6)" },
                      { id: "exposed" as const, label: "Expostos (4)" },
                      { id: "non_exposed" as const, label: "Não expostos (2)" },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setRowFilter(f.id)}
                        className={cn(
                          "rounded-[2px] border px-2 py-0.5 font-mono text-[10px] transition-colors duration-150",
                          rowFilter === f.id
                            ? "border-emerald bg-emerald-tint font-medium text-forest"
                            : "border-transparent text-ink-muted hover:border-rule hover:bg-surface hover:text-forest"
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[10px] text-ink-subtle">
                    limiar ref.: ≥ 10 km²/ano · R$ nominal
                  </span>
                </div>

                {/* Tabela estilo resultado SQL */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-mono text-[11.5px] tabular-nums">
                    <thead>
                      <tr className="border-b border-rule bg-paper text-[10px] uppercase tracking-[0.06em] text-ink-subtle">
                        <th className="px-3.5 py-2.5 font-medium">id_municipio</th>
                        <th className="px-3.5 py-2.5 font-medium">municipio</th>
                        <th className="px-2.5 py-2.5 font-medium">uf</th>
                        <th className="px-2.5 py-2.5 text-right font-medium">ano</th>
                        <th className="px-3.5 py-2.5 text-right font-medium">credito_brl</th>
                        <th className="px-3.5 py-2.5 text-right font-medium">inc_km2</th>
                        <th className="px-3.5 py-2.5 text-center font-medium">exp_ge10</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {filteredRows.map((row) => (
                        <tr
                          key={row.id_municipio}
                          className="transition-colors hover:bg-paper/70"
                        >
                          <td className="px-3.5 py-2.5 text-ink-muted">{row.id_municipio}</td>
                          <td className="px-3.5 py-2.5 font-sans text-xs font-medium text-forest">
                            {row.municipio}
                          </td>
                          <td className="px-2.5 py-2.5 text-ink-muted">{row.uf}</td>
                          <td className="px-2.5 py-2.5 text-right text-ink-muted">
                            {row.ano_prodes}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-forest">
                            {formatBrlCompact(row.valor_credito_brl)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-forest">
                            {row.desmatamento_km2.toFixed(1).replace(".", ",")}
                          </td>
                          <td className="px-3.5 py-2.5 text-center">
                            <span
                              className={cn(
                                "inline-block rounded-[2px] border px-1.5 py-0.5 text-[10px] font-medium",
                                row.exposto_flag
                                  ? "border-emerald/50 bg-emerald-tint text-emerald-deep"
                                  : "border-rule bg-paper text-ink-subtle"
                              )}
                            >
                              {row.exposto_flag ? "TRUE" : "FALSE"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Rodapé da tabela */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule bg-paper/50 px-4 py-2.5">
                  <span className="font-mono text-[10px] text-ink-subtle">
                    Exibindo {filteredRows.length} de 7.720 registros (772 mun. × 10 ciclos PRODES)
                  </span>
                </div>
              </div>
            )}

            {/* Painel da Aba 3: API REST */}
            {activeTab === "api" && (
              <div role="tabpanel" className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-[2px] border border-emerald/40 bg-emerald-tint px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-deep">
                        GET
                      </span>
                      <code className="font-mono text-xs text-forest">/v1/exposicao</code>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-[2px] border border-rule bg-paper p-0.5">
                        {(["curl", "python"] as const).map((lang) => (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => setApiLang(lang)}
                            className={cn(
                              "rounded-[1px] px-2 py-0.5 font-mono text-[10px] uppercase transition-colors",
                              apiLang === lang
                                ? "bg-surface font-semibold text-forest"
                                : "text-ink-subtle hover:text-forest"
                            )}
                          >
                            {lang}
                          </button>
                        ))}
                      </div>
                      <CopyButton text={CONFIG.apiSnippets[apiLang]} />
                    </div>
                  </div>

                  <pre className="overflow-x-auto rounded-[2px] border border-rule bg-paper p-3.5 font-mono text-[11.5px] leading-relaxed text-forest">
                    <code>{CONFIG.apiSnippets[apiLang]}</code>
                  </pre>

                  {/* Rotas disponíveis */}
                  <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {REST_ENDPOINTS.map((ep) => (
                      <div
                        key={ep.path}
                        className="flex items-center justify-between gap-2 rounded-[2px] border border-rule bg-paper/70 px-2.5 py-1.5 font-mono text-[10px]"
                      >
                        <span className="truncate text-forest">
                          <span className="font-semibold text-emerald-deep">{ep.method}</span>{" "}
                          {ep.path}
                        </span>
                        <span className="shrink-0 font-sans text-[10px] text-ink-muted">
                          {ep.desc}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-rule pt-3 font-mono text-[10.5px]">
                  <div>
                    <span className="text-ink-subtle">Filtros:</span>{" "}
                    <span className="text-forest">uf, id_municipio, ano</span>
                  </div>
                  <div>
                    <span className="text-ink-subtle">Limiar:</span>{" "}
                    <span className="text-forest">limiar_km2 | taxa_pct</span>
                  </div>
                  <div className="text-right">
                    <span className="text-ink-subtle">Backend:</span>{" "}
                    <span className="text-emerald-deep">PostgreSQL · JSON</span>
                  </div>
                </div>
              </div>
            )}

            {/* Painel da Aba 4: Servidor MCP (HTTP Remoto + Local stdio) */}
            {activeTab === "mcp" && (
              <div role="tabpanel" className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-[2px] border border-rule bg-paper p-0.5">
                      {(
                        [
                          { id: "http", label: "HTTP Remoto (/mcp)" },
                          { id: "stdio", label: "Local (stdio)" },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setMcpTransport(mode.id)}
                          className={cn(
                            "rounded-[1px] px-2.5 py-1 font-mono text-[10px] transition-colors",
                            mcpTransport === mode.id
                              ? "bg-surface font-semibold text-forest"
                              : "text-ink-subtle hover:text-forest"
                          )}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                    <CopyButton text={CONFIG.mcpSnippets[mcpTransport]} />
                  </div>

                  <pre className="overflow-x-auto rounded-[2px] border border-rule bg-paper p-3.5 font-mono text-[11.5px] leading-relaxed text-forest">
                    <code>{CONFIG.mcpSnippets[mcpTransport]}</code>
                  </pre>
                </div>

                <div className="mt-3.5 border-t border-rule pt-3">
                  <div className="mb-2 flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="uppercase tracking-[0.1em] text-ink-subtle">
                      Destaques das 10 ferramentas MCP (inclui SQL read-only)
                    </span>
                    <span className="text-emerald-deep">v0.3.0 · JSON-RPC 2.0</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {MCP_TOOLS.map((tool) => (
                      <div
                        key={tool.name}
                        className="rounded-[2px] border border-rule bg-paper/70 p-2"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <code className="block truncate font-mono text-[10px] font-medium text-emerald-deep">
                            {tool.name}
                          </code>
                          {tool.badge && (
                            <span className="shrink-0 rounded-[2px] bg-emerald-tint px-1 font-mono text-[8.5px] font-semibold text-forest">
                              {tool.badge}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug text-ink-muted">
                          {tool.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Faixa discreta de continuação vertical */}
      <div className="w-full border-t border-rule bg-surface/70">
        <div className="mx-auto flex h-10 max-w-[1320px] items-center justify-between px-6 font-mono text-[10.5px] text-ink-subtle lg:px-10">
          <span>POSTGRESQL 16 · REST v1 · MCP STREAMABLE HTTP · BCB · INPE · IBGE</span>
          <button
            type="button"
            onClick={onNavigateNext}
            className="inline-flex items-center gap-1.5 text-forest transition-colors hover:text-emerald-deep"
          >
            <span>02 / FACT SHEET &amp; WIKI</span>
            <span>↓</span>
          </button>
        </div>
      </div>
    </section>
  )
}
