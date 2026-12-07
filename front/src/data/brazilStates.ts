export type AmazoniaLegalStatus = "total" | "parcial" | "fora"

export interface BrazilStateMeta {
  code: string
  uf: string
  name: string
  region: "Norte" | "Nordeste" | "Centro-Oeste" | "Sudeste" | "Sul"
  amazoniaLegal: AmazoniaLegalStatus
  /** Deslocamento [dx, dy] em pixels no viewBox 900x740 para siglas em estados compactos */
  labelOffset?: [number, number]
  /** Exibe linha guia do centroide até a sigla externa (litoral NE / SE / DF) */
  callout?: boolean
}

export const BRAZIL_STATES: BrazilStateMeta[] = [
  { code: "11", uf: "RO", name: "Rondônia", region: "Norte", amazoniaLegal: "total" },
  { code: "12", uf: "AC", name: "Acre", region: "Norte", amazoniaLegal: "total" },
  { code: "13", uf: "AM", name: "Amazonas", region: "Norte", amazoniaLegal: "total" },
  { code: "14", uf: "RR", name: "Roraima", region: "Norte", amazoniaLegal: "total" },
  { code: "15", uf: "PA", name: "Pará", region: "Norte", amazoniaLegal: "total" },
  { code: "16", uf: "AP", name: "Amapá", region: "Norte", amazoniaLegal: "total" },
  { code: "17", uf: "TO", name: "Tocantins", region: "Norte", amazoniaLegal: "total" },
  { code: "21", uf: "MA", name: "Maranhão", region: "Nordeste", amazoniaLegal: "parcial" },
  { code: "22", uf: "PI", name: "Piauí", region: "Nordeste", amazoniaLegal: "fora", labelOffset: [4, 8] },
  { code: "23", uf: "CE", name: "Ceará", region: "Nordeste", amazoniaLegal: "fora" },
  { code: "24", uf: "RN", name: "Rio Grande do Norte", region: "Nordeste", amazoniaLegal: "fora", labelOffset: [26, -10], callout: true },
  { code: "25", uf: "PB", name: "Paraíba", region: "Nordeste", amazoniaLegal: "fora", labelOffset: [34, 2], callout: true },
  { code: "26", uf: "PE", name: "Pernambuco", region: "Nordeste", amazoniaLegal: "fora", labelOffset: [38, 12], callout: true },
  { code: "27", uf: "AL", name: "Alagoas", region: "Nordeste", amazoniaLegal: "fora", labelOffset: [32, 16], callout: true },
  { code: "28", uf: "SE", name: "Sergipe", region: "Nordeste", amazoniaLegal: "fora", labelOffset: [26, 20], callout: true },
  { code: "29", uf: "BA", name: "Bahia", region: "Nordeste", amazoniaLegal: "fora" },
  { code: "31", uf: "MG", name: "Minas Gerais", region: "Sudeste", amazoniaLegal: "fora", labelOffset: [4, 6] },
  { code: "32", uf: "ES", name: "Espírito Santo", region: "Sudeste", amazoniaLegal: "fora", labelOffset: [26, 6], callout: true },
  { code: "33", uf: "RJ", name: "Rio de Janeiro", region: "Sudeste", amazoniaLegal: "fora", labelOffset: [26, 16], callout: true },
  { code: "35", uf: "SP", name: "São Paulo", region: "Sudeste", amazoniaLegal: "fora" },
  { code: "41", uf: "PR", name: "Paraná", region: "Sul", amazoniaLegal: "fora" },
  { code: "42", uf: "SC", name: "Santa Catarina", region: "Sul", amazoniaLegal: "fora", labelOffset: [10, 4] },
  { code: "43", uf: "RS", name: "Rio Grande do Sul", region: "Sul", amazoniaLegal: "fora" },
  { code: "50", uf: "MS", name: "Mato Grosso do Sul", region: "Centro-Oeste", amazoniaLegal: "fora" },
  { code: "51", uf: "MT", name: "Mato Grosso", region: "Centro-Oeste", amazoniaLegal: "total" },
  { code: "52", uf: "GO", name: "Goiás", region: "Centro-Oeste", amazoniaLegal: "fora", labelOffset: [-6, 8] },
  { code: "53", uf: "DF", name: "Distrito Federal", region: "Centro-Oeste", amazoniaLegal: "fora", labelOffset: [26, -18], callout: true },
]

export const STATE_BY_CODE: Record<string, BrazilStateMeta> = Object.fromEntries(
  BRAZIL_STATES.map((state) => [state.code, state])
)

export const BRAZIL_STATES_SORTED = [...BRAZIL_STATES].sort((a, b) =>
  a.name.localeCompare(b.name, "pt-BR")
)
