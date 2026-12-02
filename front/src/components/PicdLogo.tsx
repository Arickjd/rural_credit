export function PicdLogo() {
  return (
    <div className="flex items-center gap-3 select-none">
      <svg
        width="38"
        height="38"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="#122517" />
        <path d="M16 46L30 16H36.5L22.5 46H16Z" fill="#FFFFFF" />
        <path d="M35 46L48 26V46H35Z" fill="#3AB4A0" />
        <circle cx="45" cy="18" r="3.5" fill="#3AB4A0" />
      </svg>
      <div className="flex flex-col leading-none">
        <span className="font-display text-lg font-extrabold tracking-tight text-forest">
          PICD
        </span>
        <span className="mt-1 text-[11px] font-medium tracking-wide text-ink-muted">
          Crédito Rural &amp; Desmatamento
        </span>
      </div>
    </div>
  )
}
