# Fact Sheet Executivo Automatizado — PICD (LaTeX)

Construção automatizada e reprodutível do **Fact Sheet Executivo** da **Plataforma Interativa de Crédito Rural e Desmatamento (PICD)**, desenvolvido em **LaTeX** com atualização contínua alimentada diretamente pelo pipeline de dados do projeto.

> **Estado atual:** estrutura de engenharia, automação de dados/gráficos e **layout editorial A4 (2 páginas)** prontos e operacionais. Os blocos de texto contêm **slots estruturados (`SLOT 1A`–`2F`)** com orçamento de palavras para que o conteúdo editorial final seja decidido e redigido sem quebrar a diagramação.

---

## 1. Arquitetura de Atualização Automática

Nenhum número, data de referência, tabela ou gráfico fica *hardcoded* no LaTeX. Sempre que o pipeline principal (`src/extract/` -> `src/transform/`) atualizar a camada analítica, o Fact Sheet se recompõe automaticamente:

```mermaid
flowchart LR
    subgraph Pipeline["Pipeline de Dados PICD (src/)"]
        D1["data/marts/*.parquet"]
        D2["front/public/data/*.json<br/>(MDCR · ESTBAN · PRODES)"]
    end

    subgraph Sync["Camada de Sincronização (fact_sheet/scripts/)"]
        S1["sync_data.py (stdlib)<br/>Valida + SHA-256"]
        S2["generate_charts.py<br/>Matplotlib Vetorial"]
    end

    subgraph Generated["Artefatos Gerados"]
        G1["data/generated/<br/>snapshot.json · metrics.tex<br/>tables/*.tex"]
        G2["charts/generated/<br/>fig_donut_finalidade.pdf<br/>fig_pareto_concentracao.pdf"]
    end

    subgraph LaTeX["Diagramação & Entrega"]
        L1["main.tex + picd-factsheet.sty<br/>sections/page1.tex · page2.tex"]
        L2["output/fact_sheet_picd.pdf<br/>(Validação rígida: ≤ 2 págs.)"]
        L3["front/public/docs/fact_sheet_picd.pdf<br/>(--publish para o site)"]
    end

    D1 --> D2
    D2 --> S1 & S2
    S1 --> G1
    S2 --> G2
    G1 & G2 --> L1
    L1 --> L2 --> L3
```

### Garantias de Engenharia em Produção
1. **Rastreabilidade por hash (`SHA-256`):** `sync_data.py` calcula a assinatura combinada das fontes JSON e grava `dataHashShort` no rodapé do PDF e em `data/generated/snapshot.json`.
2. **Checagem de frescor (`--check`):** o CI ou o pipeline pode rodar `python fact_sheet/scripts/sync_data.py --check` para detectar imediatamente quando os dados do projeto mudaram e o PDF precisa ser regerado.
3. **Trava rígida de 2 páginas (`MAX_PAGES = 2`):** após a compilação LaTeX, `build.py` inspeciona o PDF com `pdfinfo` e falha o build caso um novo ciclo de dados faça o documento vazar para 3 páginas.
4. **Compilação resiliente:** o estilo `styles/picd-factsheet.sty` funciona em **`pdflatex`**, **`xelatex`**, **`lualatex`** e **`tectonic`**, com fallbacks seguros de fontes, macros e figuras (`\fsFigureClean`).

---

## 2. Estrutura de Diretórios

```text
fact_sheet/
├── README.md                          # Este guia de arquitetura, layout e operação
├── Makefile                           # Atalhos padronizados (sync, charts, pdf, preview, publish)
├── latexmkrc                          # Configura saída de auxiliares isolada em build/
├── main.tex                           # Documento raiz A4 (carrega estilo + metrics.tex + páginas)
├── styles/
│   └── picd-factsheet.sty             # Identidade editorial PICD (paleta, tipografia, grid e macros)
├── sections/
│   ├── page1.tex                      # Layout Página 1 (grade suíça minimalista de 3 colunas)
│   └── page2.tex                      # Layout Página 2 (aprofundamento, CPI e limitações)
├── scripts/
│   ├── config.py                      # Caminhos, paleta oficial PICD (#122517/#1E7A6B/#3AB4A0) e limites
│   ├── sync_data.py                   # Stdlib pura: JSONs -> snapshot.json, metrics.tex e tables/*.tex
│   ├── generate_charts.py             # Gráficos vetoriais (.pdf + .png) calibrados para o grid A4
│   └── build.py                       # Orquestrador end-to-end (dados -> gráficos -> LaTeX -> pdfinfo -> publish)
├── data/
│   ├── README.md
│   └── generated/                     # Gerado automaticamente (não editar manualmente)
│       ├── snapshot.json
│       ├── metrics.tex
│       └── tables/
│           ├── sensibilidade.tex
│           ├── finalidade.tex
│           └── porte.tex
├── charts/
│   ├── README.md
│   └── generated/                     # Gráficos vetoriais gerados automaticamente
│       ├── fig_donut_finalidade.pdf   (+ .png)
│       ├── fig_pareto_concentracao.pdf (+ .png)
│       └── fig_evolucao_sensibilidade.pdf (+ .png)
├── images/                            # Ativos estáticos (logos institucionais, QR Code da plataforma)
├── automation/
│   └── update-fact-sheet.yml.example  # Template de workflow GitHub Actions pronto para ativação
├── build/                             # Arquivos temporários do LaTeX (.aux, .log — ignorado no Git)
└── output/                            # PDF final compilado (fact_sheet_picd.pdf) e prévias PNG
```

---

## 3. Layout Editorial & Mapa de Slots (Identidade PICD)

O layout adota a estética **editorial suíça minimalista** (canvas branco puro, sem caixas pesadas, hierarquia tipográfica limpa, filetes finos e faixa âncora inferior *full-bleed*), traduzida 1:1 para os tokens de `front/src/index.css`:

- **Verde Floresta (`#122517`):** filete superior (`2.8pt`), títulos, grandes indicadores e faixa inferior *full-bleed*.
- **Esmeralda Profundo (`#1E7A6B`) & Esmeralda (`#3AB4A0`):** subtítulos, rótulos dos KPIs, termos-guia de listas, seta de tendência e escala principal dos gráficos.
- **Tinta Muted (`#526357`) & Réguas (`#E2E6E1`):** texto corrido e divisórias discretas (`0.55pt`).

### Wireframe da Página 1

```text
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Fact Sheet PICD  2013–2023                              Dados Abertos · PICD
Crédito Rural e Desmatamento na Amazônia Legal         BCB · INPE · PRODES
                                                       Atualizado em DD/mmm/AAAA

Panorama Executivo [SLOT 1A · 65–85 palavras]          Avanço das Fontes Livres
Texto síntese respondendo à pergunta central,          ↑ +39,4 p.p.  Recursos Não
recorte territorial e distinção fluxo vs. estoque.                   Controlados
                                                       [SLOT 1B · 22–30 palavras]

─────────────────   Universo de Crédito                Estoque ESTBAN (2023)
57,5%               [SLOT 1D · 75–95 palavras]         R$ 101,24 bi
Exposição MDCR      Texto sobre MDCR vs. ESTBAN.       [SLOT 1G · 22–30 palavras]
─────────────────
R$ 384,51 bi        Motor de Sensibilidade             Composição por Finalidade
Volume MDCR         [SLOT 1E · 50–65 palavras]            ╭────╮  54,6%
─────────────────   Efeito dos limiares de corte.         │ ○  │  38,4%
47,3%                                                     ╰────╯  (Donut PDF)
Top 50 desmate      Confronto CPI (36%)                  ● Custeio   ● Invest.
─────────────────   [SLOT 1F · 55–70 palavras]           ● Comerc.   ● Industr.
2.074.576           Ponte municipal vs. CAR.
Contratos (AL)                                         Recursos Livres (2023)
─────────────────                                      51,1%
                                                       [SLOT 1I · 22–30 palavras]
Escopo & Premissas  [SLOT 1C]
• Recorte – ...
• Leitura – ...
████████████████████████ PICD · Amazônia Legal · Sync HASH █████████ 01 / 02 █
```

### Wireframe da Página 2 (Aprofundamento, CPI & Limitações)

```text
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Aprofundamento Analítico & Limitações  02 / 02         PICD · Amazônia Legal
─────────────────────────────────────────────────────────────────────────────
Concentração Espacial (Curva de Pareto)   │ Matriz de Sensibilidade (7 cortes)
[fig_pareto_concentracao.pdf · SLOT 2A]   │ Tabela booktabs automática
                                          │ (MDCR vs. ESTBAN + destaque ≥10km²)
─────────────────────────────────────────────────────────────────────────────
Por Finalidade (MDCR)  │ Por Porte / Programa   │ Instituições & Fontes
[tables/finalidade.tex]│ [tables/porte.tex]     │ [SLOT 2D · 55–70 palavras]
[SLOT 2B · 25–35 pal.] │ [SLOT 2C · 25–35 pal.] │ ESTBAN + Cooperativas + LCA
─────────────────────────────────────────────────────────────────────────────
Confronto com a Referência da CPI (36%)         │ Limitações & Cuidados [2F]
Tabela 5 dimensões (Universo, Escala, Período,  │ • Causalidade – ...
Limiar, Métrica) + [SLOT 2E · 1 frase-síntese]  │ • Falácia ecológica – ...
                                                │ • ASV & inflação – ...
                                                │ • Estoque vs. fluxo – ...
████████████████████████ PICD · Amazônia Legal · Sync HASH █████████ 02 / 02 █
```

---

## 4. Como Executar e Integrar ao Pipeline Automático

### 4.1. Sincronizar dados e gerar gráficos (sem exigir TeX Live)

```bash
# No ambiente virtual do projeto (com matplotlib instalado)
python fact_sheet/scripts/build.py --skip-latex

# Ou apenas atualizar macros e tabelas LaTeX (Python stdlib puro)
python3 fact_sheet/scripts/sync_data.py
```

### 4.2. Compilar o PDF completo (com validação de 2 páginas e publicação)

```bash
# Compilação completa (sincroniza dados + gera gráficos + compila LaTeX + valida <= 2 págs.)
python fact_sheet/scripts/build.py --preview

# Compilar e publicar automaticamente em front/public/docs/fact_sheet_picd.pdf
python fact_sheet/scripts/build.py --publish --require-latex

# Via Makefile
make -C fact_sheet preview
```

### 4.3. Instalar compilador LaTeX localmente (Linux)

```bash
# Arch Linux (TeX Live enxuto + pacotes editoriais e português):
sudo pacman -S texlive-basic texlive-latexrecommended texlive-latexextra \
  texlive-fontsrecommended texlive-langportuguese texlive-binextra

# Debian / Ubuntu:
sudo apt-get install -y latexmk texlive-latex-base texlive-latex-recommended \
  texlive-latex-extra texlive-fonts-recommended texlive-lang-portuguese poppler-utils

# Alternativa ultraleve (baixa pacotes sob demanda na 1ª compilação):
sudo pacman -S tectonic
```

### 4.4. Conectar ao Pipeline Automático (Cron ou GitHub Actions)

1. **Encadeamento direto no pipeline Python:** após rodar `src.transform.prodes`, `src.transform.estban_marts` e `src.transform.mdcr_marts`, chamar `python fact_sheet/scripts/build.py --publish`.
2. **GitHub Actions:** copiar o template pronto em `fact_sheet/automation/update-fact-sheet.yml.example` para `.github/workflows/update-fact-sheet.yml` — ele monitora alterações em `front/public/data/*.json` e agenda reconstrução semanal com publicação automática em `front/public/docs/fact_sheet_picd.pdf`.
3. **Link automático no frontend:** após publicar o PDF em `front/public/docs/fact_sheet_picd.pdf`, apontar `CONFIG.links.factSheetPdf` em `front/src/config.ts` para `"/docs/fact_sheet_picd.pdf"` (ou para a URL pública correspondente).

---

## 5. Customização Editorial dos Slots

A diagramação separa a camada de dados (`data/generated/` e `charts/generated/`) da camada de redação (`sections/page1.tex` e `sections/page2.tex`). Para finalizar ou revisar o texto editorial mantendo o enquadramento rigoroso em 2 páginas:

1. Definir os **4 KPIs** da pilha lateral da Página 1 (`\fsKpiStackItem`) e o indicador de tendência do topo direito (`\fsTrendMetric`), sempre referenciando macros de `data/generated/metrics.tex`.
2. Selecionar o **gráfico de rosca** exibido na Coluna 3 da Página 1 (padrão atual: `fig_donut_finalidade.pdf`).
3. Substituir os textos provisórios dos blocos `SLOT 1A`–`1I` e `SLOT 2A`–`2F` respeitando o orçamento de palavras indicado e remover as marcações `\fsSlotTag`.
4. Adicionar opcionalmente logotipo institucional ou QR Code em `images/`.
