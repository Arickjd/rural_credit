import { useEffect, useRef, useState } from "react"
import { ArrowUp, Check, Circle, Loader2, MousePointer2, Square, Zap } from "lucide-react"

import {
  SUGGESTED_PROMPTS,
  type AgentBackendHealth,
  type AgentChatMessage,
} from "@/lib/mapAgent"

interface MapAgentChatProps {
  messages: AgentChatMessage[]
  isRunning: boolean
  animatedCursor: boolean
  onToggleAnimatedCursor: () => void
  backendHealth: AgentBackendHealth
  onSubmitPrompt: (prompt: string) => void
  onCancelRun: () => void
}

export function MapAgentChat({
  messages,
  isRunning,
  animatedCursor,
  onToggleAnimatedCursor,
  backendHealth,
  onSubmitPrompt,
  onCancelRun,
}: MapAgentChatProps) {
  const [draft, setDraft] = useState("")
  const scrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, isRunning])

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = draft.trim()
    if (!clean || isRunning) return
    setDraft("")
    onSubmitPrompt(clean)
  }

  return (
    <div className="flex h-full flex-col bg-surface">
      {/* Faixa de status e modo do cursor */}
      <div className="flex items-center justify-between gap-2 border-b border-rule bg-paper/60 px-3 py-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[9.5px] text-ink-muted">
          <span
            className={
              backendHealth.aiConfigured
                ? "size-1.5 shrink-0 rounded-full bg-emerald"
                : "size-1.5 shrink-0 rounded-full bg-[#EAB308]"
            }
          />
          <span className="truncate">
            {backendHealth.aiConfigured
              ? backendHealth.model
              : backendHealth.reachable
                ? "API sem chave (local)"
                : "Motor local"}
          </span>
        </span>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onToggleAnimatedCursor}
            title={
              animatedCursor
                ? "Cursor guiado ativado (clique para modo instantâneo)"
                : "Modo instantâneo (clique para ativar cursor guiado)"
            }
            className={
              animatedCursor
                ? "inline-flex items-center gap-1 rounded-[2px] border border-forest bg-forest px-1.5 py-0.5 font-mono text-[9.5px] text-white"
                : "inline-flex items-center gap-1 rounded-[2px] border border-rule bg-surface px-1.5 py-0.5 font-mono text-[9.5px] text-ink-muted hover:border-forest hover:text-forest"
            }
          >
            {animatedCursor ? (
              <>
                <MousePointer2 className="size-2.5 text-emerald" />
                <span>Cursor</span>
              </>
            ) : (
              <>
                <Zap className="size-2.5 text-emerald-deep" />
                <span>Direto</span>
              </>
            )}
          </button>

          {isRunning && (
            <button
              type="button"
              onClick={onCancelRun}
              title="Interromper execução do agente"
              className="inline-flex items-center gap-1 rounded-[2px] border border-[#C24628] bg-[#FDF6F3] px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#C24628] hover:bg-[#C24628] hover:text-white"
            >
              <Square className="size-2 fill-current" />
              <span>Parar</span>
            </button>
          )}
        </div>
      </div>

      {/* Histórico do chat */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="space-y-3">
            <div className="space-y-1.5 rounded-[2px] border border-rule bg-paper/70 p-3">
              <p className="font-display text-xs font-semibold text-forest">
                Agente Operador do Painel
              </p>
              <p className="text-[11px] leading-relaxed text-ink-muted">
                Descreva a visualização desejada. O agente navega pelos controles e pelo mapa,
                executa os filtros e apresenta os dados auditados.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-subtle">
                Comandos sugeridos
              </span>
              <div className="flex flex-col gap-1.5">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isRunning}
                    onClick={() => onSubmitPrompt(prompt)}
                    className="rounded-[2px] border border-rule bg-surface px-2.5 py-2 text-left text-[11px] leading-snug text-forest transition-colors hover:border-forest hover:bg-paper disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={
                msg.role === "user"
                  ? "ml-4 rounded-[2px] border border-forest bg-forest px-2.5 py-2 text-[11.5px] leading-snug text-white"
                  : "space-y-2 rounded-[2px] border border-rule bg-paper/50 p-2.5 text-[11.5px] leading-relaxed text-forest"
              }
            >
              {msg.role === "user" ? (
                <p>{msg.content}</p>
              ) : (
                <>
                  {/* Checklist ao vivo das ações executadas no dashboard */}
                  {msg.steps && msg.steps.length > 0 && (
                    <ul className="space-y-1 border-b border-rule pb-2">
                      {msg.steps.map((item, idx) => (
                        <li
                          key={`${msg.id}-step-${idx}`}
                          className="flex items-center gap-1.5 font-mono text-[10px]"
                        >
                          {item.status === "done" ? (
                            <Check className="size-3 shrink-0 text-emerald-deep" />
                          ) : item.status === "running" ? (
                            <Loader2 className="size-3 shrink-0 animate-spin text-emerald-deep" />
                          ) : (
                            <Circle className="size-2.5 shrink-0 text-rule-strong" />
                          )}
                          <span
                            className={
                              item.status === "running"
                                ? "font-semibold text-forest"
                                : item.status === "done"
                                  ? "text-ink-muted"
                                  : "text-ink-subtle"
                            }
                          >
                            {item.step.label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {msg.content && <p className="text-[11px] leading-relaxed">{msg.content}</p>}

                  {/* Leitura auditada capturada do estado final da tela */}
                  {msg.readout && (
                    <div className="rounded-[2px] border border-rule-strong bg-surface px-2.5 py-2">
                      <span className="block font-mono text-[9px] uppercase tracking-[0.08em] text-ink-subtle">
                        {msg.readout.title}
                      </span>
                      <span className="mt-0.5 block font-mono text-sm font-bold text-forest tabular-nums">
                        {msg.readout.primaryValue}
                      </span>
                      <span className="mt-0.5 block font-mono text-[9.5px] text-ink-muted">
                        {msg.readout.secondaryNote}
                      </span>
                    </div>
                  )}

                  {msg.warning && (
                    <p className="font-mono text-[9.5px] text-[#C24628]">{msg.warning}</p>
                  )}

                  {/* Sugestões de continuação */}
                  {msg.followUps && msg.followUps.length > 0 && !isRunning && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {msg.followUps.map((fu) => (
                        <button
                          key={fu}
                          type="button"
                          onClick={() => onSubmitPrompt(fu)}
                          className="rounded-[2px] border border-rule bg-surface px-2 py-1 text-left font-mono text-[9.5px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
                        >
                          {fu}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ))
        )}
      </div>

      {/* Campo de solicitação */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-1.5 border-t border-rule bg-surface p-2.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={isRunning}
          placeholder="Ex.: Exposição ≥50 km² no Pará em 2022..."
          aria-label="Solicitar visualização ao agente de IA"
          className="min-w-0 flex-1 rounded-[2px] border border-rule-strong bg-paper px-2.5 py-1.5 text-[11.5px] text-forest placeholder:text-ink-subtle focus:border-forest focus:bg-surface focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isRunning || !draft.trim()}
          aria-label="Enviar solicitação"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-[2px] border border-forest bg-forest text-white transition-colors hover:bg-forest-soft disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-emerald"
        >
          {isRunning ? (
            <Loader2 className="size-3.5 animate-spin text-emerald" />
          ) : (
            <ArrowUp className="size-3.5 text-emerald" />
          )}
        </button>
      </form>
    </div>
  )
}
