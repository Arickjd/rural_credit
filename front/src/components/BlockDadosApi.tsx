import { useState } from "react"
import { ArrowDownToLine, ArrowRight, ArrowUpRight } from "lucide-react"

import { CopyButton } from "@/components/CopyButton"
import { CONFIG, isConfiguredUrl } from "@/config"
import { cn } from "@/lib/utils"

interface BlockDadosApiProps {
  onOpenPlatform: () => void
  onNavigateNext: () => void
}

type AccessTab = "preview" | "api" | "mcp"
type ApiLang = "curl" | "python"
type RowFilter = "all" | "exposed" | "non_exposed"

const PIPELINE_STEPS = [
  { step: "01", label: "Coleta", detail: "SICOR, MDCR, PRODES, IBGE" },
  { step: "02", label: "Padronização", detail: "Chaves IBGE 7d · Multi-bioma" },
  { step: "03", label: "Deflação", detail: "IPCA (R$ constantes)" },
  { step: "04", label: "Reconciliação", detail: "Testes de soma · .parquet" },
]

const MCP_TOOLS = [
  { name: "query_exposicao_municipal", desc: "Consulta crédito exposto por UF, ano e limiar" },
  { name: "comparar_limiares", desc: "Sensibilidade absoluta (km²) vs. relativa (% área)" },
  { name: "consultar_wiki", desc: "Recupera notas regulatórias (CMN) e definições" },
]

function formatBrlCompact(value: number): string {
  if (value >= 1_000_000_000) {
    return `R$ ${(value / 1_000_000_000).toFixed(2).replace(".", ",")} bi`
  }
  return `R$ ${(value / 1_000_000).toFixed(1).replace(".", ",")} mi`
}

export function BlockDadosApi({ onOpenPlatform, onNavigateNext }: BlockDadosApiProps) {
  const [activeTab, setActiveTab] = useState<AccessTab>("preview")
  const [apiLang, setApiLang] = useState<ApiLang>("curl")
  const [rowFilter, setRowFilter] = useState<RowFilter>("all")

  const filteredRows = CONFIG.previewRows.filter((row) => {
    if (rowFilter === "exposed") return row.exposto_flag
    if (rowFilter === "non_exposed") return !row.exposto_flag
    return true
  })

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
              01 / DADOS
            </span>
            <span className="h-3 w-px bg-rule-strong" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-subtle">
              Base Estruturada · Pipeline · API REST · MCP
            </span>
          </div>
          <span className="hidden font-mono text-[10.5px] text-ink-subtle md:inline">
            SCHEMA: municipio × ano × finalidade × porte × instituicao
          </span>
        </div>

        {/* Grid assimétrico 5/12 esquerda + 7/12 direita */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Coluna Esquerda: Descrição do banco, pipeline e downloads */}
          <div className="flex flex-col justify-between lg:col-span-5">
            <div>
              <h2 className="font-display text-2xl font-bold leading-tight text-forest sm:text-3xl">
                Base analítica aberta, pipeline auditável e acesso programático
              </h2>
              <p className="mt-4 text-sm leading-[1.65] text-ink-muted">
                Os dados brutos de crédito rural (<span className="font-mono text-xs text-forest">BCB/SICOR</span> e{" "}
                <span className="font-mono text-xs text-forest">BCB/MDCR</span>), desmatamento anual (
                <span className="font-mono text-xs text-forest">INPE/PRODES</span>) e séries auxiliares (
                <span className="font-mono text-xs text-forest">IBGE</span>) passam por pipeline automatizado de
                coleta, padronização territorial, deflação pelo IPCA e reconciliação em{" "}
                <span className="font-mono text-xs text-forest">.parquet</span>.
              </p>

              {/* Esquema enxuto do pipeline em 4 estágios (1px hairline) */}
              <div className="mt-6 grid grid-cols-2 gap-px border border-rule bg-rule">
                {PIPELINE_STEPS.map((item) => (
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

            {/* Ações diretas: Repositório e Download das bases */}
            <div className="mt-7 flex flex-wrap items-center gap-2.5 border-t border-rule pt-5">
              <a
                href={CONFIG.links.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[3px] border border-forest bg-forest px-4 py-2.5 text-xs font-medium text-white transition-colors duration-150 ease-editorial hover:bg-forest-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
              >
                <span>Abrir Repositório do Projeto</span>
                <ArrowUpRight className="size-3.5 text-emerald" />
              </a>

              {hasBasesLink ? (
                <a
                  href={CONFIG.links.basesDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-[3px] border border-rule-strong bg-surface px-4 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald-deep" />
                  <span>Baixar Bases (.parquet / .csv)</span>
                </a>
              ) : (
                <a
                  href={`${CONFIG.links.githubUrl}/blob/dev/docs/dicionario_dados.md`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Placeholder de download direto: ${CONFIG.links.basesDownloadUrl}`}
                  className="inline-flex items-center gap-2 rounded-[3px] border border-rule-strong bg-surface px-4 py-2.5 text-xs font-medium text-forest transition-colors duration-150 ease-editorial hover:border-forest hover:bg-paper-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald"
                >
                  <ArrowDownToLine className="size-3.5 text-emerald-deep" />
                  <span>Baixar Bases (.parquet / .csv)</span>
                </a>
              )}
            </div>
          </div>

          {/* Coluna Direita: Ferramentas de acesso (3 abas limpas) */}
          <div className="flex flex-col border border-rule bg-surface rounded-[3px] lg:col-span-7">
            {/* Barra de abas */}
            <div
              role="tablist"
              aria-label="Ferramentas de acesso aos dados"
              className="flex items-center justify-between border-b border-rule px-2"
            >
              <div className="flex items-center">
                {[
                  { id: "preview" as const, label: "Visualização Rápida" },
                  { id: "api" as const, label: "API REST" },
                  { id: "mcp" as const, label: "Servidor MCP" },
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
                {activeTab === "preview" && "SQL PREVIEW · 2023"}
                {activeTab === "api" && "JSON · REST v1"}
                {activeTab === "mcp" && "MODEL CONTEXT PROTOCOL"}
              </span>
            </div>

            {/* Painel da Aba 1: Visualização Rápida do Banco */}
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
                    limiar ref.: ≥ 10 km²/ano
                  </span>
                </div>

                {/* Tabela estilo planilha / resultado SQL */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-mono text-[11.5px] tabular-nums">
                    <thead>
                      <tr className="border-b border-rule bg-paper text-[10px] uppercase tracking-[0.06em] text-ink-subtle">
                        <th className="px-3.5 py-2.5 font-medium">id_municipio</th>
                        <th className="px-3.5 py-2.5 font-medium">municipio</th>
                        <th className="px-2.5 py-2.5 font-medium">uf</th>
                        <th className="px-2.5 py-2.5 text-right font-medium">ano_prodes</th>
                        <th className="px-3.5 py-2.5 text-right font-medium">valor_real_brl</th>
                        <th className="px-3.5 py-2.5 text-right font-medium">desm_km2</th>
                        <th className="px-3.5 py-2.5 text-center font-medium">exposto_flag</th>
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
                            {formatBrlCompact(row.valor_real_brl)}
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
                    Exibindo {filteredRows.length} de 8.492 registros (772 mun. × 11 anos · amostra
                    de esquema)
                  </span>
                  <button
                    type="button"
                    onClick={onOpenPlatform}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-emerald-deep transition-colors hover:text-forest"
                  >
                    <span>Abrir explorador completo</span>
                    <ArrowRight className="size-3" />
                  </button>
                </div>
              </div>
            )}

            {/* Painel da Aba 2: API REST */}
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

                  <pre className="overflow-x-auto rounded-[2px] border border-rule bg-paper p-4 font-mono text-[12px] leading-relaxed text-forest">
                    <code>{CONFIG.apiSnippets[apiLang]}</code>
                  </pre>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-rule pt-3 font-mono text-[10.5px]">
                  <div>
                    <span className="text-ink-subtle">Filtros:</span>{" "}
                    <span className="text-forest">uf, id_municipio, ano</span>
                  </div>
                  <div>
                    <span className="text-ink-subtle">Limiar:</span>{" "}
                    <span className="text-forest">limiar_km2 | taxa_pct</span>
                  </div>
                  <div className="text-right">
                    <span className="text-ink-subtle">Formato:</span>{" "}
                    <span className="text-emerald-deep">JSON / Parquet</span>
                  </div>
                </div>
              </div>
            )}

            {/* Painel da Aba 3: Servidor MCP */}
            {activeTab === "mcp" && (
              <div role="tabpanel" className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-xs text-ink-muted">
                      Conecte agentes ou LLMs diretamente à base auditada e à Wiki do projeto:
                    </p>
                    <CopyButton text={CONFIG.mcpSnippet} />
                  </div>

                  <pre className="overflow-x-auto rounded-[2px] border border-rule bg-paper p-4 font-mono text-[12px] leading-relaxed text-forest">
                    <code>{CONFIG.mcpSnippet}</code>
                  </pre>
                </div>

                <div className="mt-4 border-t border-rule pt-3">
                  <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                    Ferramentas expostas pelo servidor
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {MCP_TOOLS.map((tool) => (
                      <div key={tool.name} className="border border-rule bg-paper/70 p-2 rounded-[2px]">
                        <code className="block truncate font-mono text-[10.5px] font-medium text-emerald-deep">
                          {tool.name}
                        </code>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-ink-muted">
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
          <span>COBERTURA AUDITADA · BCB · INPE · IBGE</span>
          <button
            type="button"
            onClick={onNavigateNext}
            className="inline-flex items-center gap-1.5 text-forest transition-colors hover:text-emerald-deep"
          >
            <span>02 / CONHECIMENTO &amp; FACT SHEET</span>
            <span>↓</span>
          </button>
        </div>
      </div>
    </section>
  )
}
