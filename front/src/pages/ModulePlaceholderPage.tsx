import { ArrowLeft, Construction } from "lucide-react"
import { NavLink } from "react-router-dom"

type ModulePlaceholderProps = {
  eyebrow: string
  title: string
  description: string
  plannedFeatures: string[]
}

export function ModulePlaceholderPage({
  eyebrow,
  title,
  description,
  plannedFeatures,
}: ModulePlaceholderProps) {
  return (
    <section className="mx-auto max-w-4xl px-6 py-20">
      <NavLink
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-deep transition-colors hover:text-forest"
      >
        <ArrowLeft className="size-3.5" />
        Voltar para a página inicial
      </NavLink>

      <div className="mt-6 rounded-2xl border border-border bg-surface p-8 shadow-2xs sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal/35 bg-teal-soft px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-teal-deep">
          <Construction className="size-3.5" />
          {eyebrow}
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-forest">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-6 text-ink-muted sm:text-base">
          {description}
        </p>

        <div className="mt-8 rounded-xl border border-border bg-canvas p-6">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-forest">
            Escopo previsto para integração neste módulo
          </p>
          <ul className="mt-3 space-y-2 text-sm text-ink-muted">
            {plannedFeatures.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-deep" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
