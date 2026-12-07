import { useEffect } from "react"
import { ArrowDownToLine, FileText, X } from "lucide-react"

import { CONFIG, isConfiguredUrl } from "@/config"

interface GuideModalProps {
  open: boolean
  onClose: () => void
}

const GUIDE_SECTIONS = [
  {
    index: "01",
    title: "Recorte espacial e temporal",
    detail:
      "Cobre os 772 municípios da Amazônia Legal monitorados pelo PRODES entre 2013 e 2023 (9 UFs, somando áreas nos biomas Amazônia, Cerrado e Pantanal).",
  },
  {
    index: "02",
    title: "Definição de exposição e sensibilidade",
    detail:
      "Alterna em tempo real entre limiar absoluto (ex.: ≥ 10 km²/ano), limiar relativo (% da área municipal) e janelas móveis, preservando rastreabilidade.",
  },
  {
    index: "03",
    title: "Desagregações do crédito rural",
    detail:
      "Permite decompor valores reais (deflacionados pelo IPCA) e número de contratos por finalidade, porte do produtor (Pronaf, Pronamp, Demais) e tipo de instituição financeira.",
  },
  {
    index: "04",
    title: "Limites de interpretação",
    detail:
      "A leitura municipal mede exposição territorial do crédito — não estabelece causalidade nem identifica imóveis ou produtores infratores individualmente.",
  },
]

export function GuideModal({ open, onClose }: GuideModalProps) {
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

  if (!open) return null

  const hasPdf = isConfiguredUrl(CONFIG.links.guiaPdf)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-forest/30 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl border border-rule-strong bg-surface rounded-[3px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do modal */}
        <div className="flex items-center justify-between border-b border-rule px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileText className="size-4 text-emerald-deep" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-subtle">
                Documentação Operacional · PDF
              </p>
              <h2 id="guide-modal-title" className="font-display text-base font-bold text-forest">
                Guia de Utilização da Plataforma
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar guia"
            className="rounded-[2px] border border-rule p-1.5 text-ink-muted transition-colors hover:border-forest hover:text-forest focus-visible:outline-2 focus-visible:outline-emerald"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Conteúdo estruturado */}
        <div className="divide-y divide-rule px-6 py-2">
          {GUIDE_SECTIONS.map((item) => (
            <div key={item.index} className="grid grid-cols-[32px_1fr] gap-3 py-3.5">
              <span className="font-mono text-xs font-medium text-emerald-deep">{item.index} /</span>
              <div>
                <h3 className="text-sm font-semibold text-forest">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Rodapé do modal com link de download */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-paper px-6 py-3.5">
          <span className="font-mono text-[10.5px] text-ink-subtle">
            {hasPdf ? "Arquivo PDF pronto para download" : `Placeholder ativo: ${CONFIG.links.guiaPdf}`}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[2px] border border-rule-strong bg-surface px-3 py-1.5 text-xs font-medium text-forest transition-colors hover:border-forest"
            >
              Fechar
            </button>

            {hasPdf ? (
              <a
                href={CONFIG.links.guiaPdf}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-forest-soft"
              >
                <ArrowDownToLine className="size-3.5 text-emerald" />
                <span>Baixar PDF</span>
              </a>
            ) : (
              <a
                href={CONFIG.links.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-forest bg-forest px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-forest-soft"
              >
                <span>Ver documentação no GitHub ↗</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
