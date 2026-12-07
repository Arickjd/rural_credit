import { useState } from "react"
import { Check, Copy } from "lucide-react"

import { cn } from "@/lib/utils"

interface CopyButtonProps {
  text: string
  className?: string
}

export function CopyButton({ text, className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Fallback para contextos sem navigator.clipboard
      const textarea = document.createElement("textarea")
      textarea.value = text
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand("copy")
      document.body.removeChild(textarea)
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 font-mono text-[10.5px] font-medium transition-colors duration-150 ease-editorial focus-visible:outline-2 focus-visible:outline-emerald",
        copied
          ? "border-emerald bg-emerald-tint text-emerald-deep"
          : "border-rule bg-surface text-ink-muted hover:border-forest hover:text-forest",
        className
      )}
    >
      {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      <span>{copied ? "Copiado" : "Copiar"}</span>
    </button>
  )
}
