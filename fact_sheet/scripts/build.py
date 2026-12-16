"""Orquestrador end-to-end de atualização automática do Fact Sheet Executivo (LaTeX).

Fluxo automatizado pensado para rodar no final do pipeline de dados (local, cron ou CI):
  1. `sync_data.py`       -> lê `front/public/data/*.json`, gera `snapshot.json`,
                             `metrics.tex` e `tables/*.tex`
  2. `generate_charts.py` -> gera gráficos vetoriais em `charts/generated/*.pdf`
  3. Compilação LaTeX     -> detecta motor instalado (`latexmk`, `xelatex`, `lualatex`,
                             `pdflatex` ou `tectonic`) e compila `main.tex` em 2 passagens
  4. Auditoria de páginas -> valida com `pdfinfo` que o PDF final tem <= 2 páginas A4
  5. Publicação opcional  -> `--publish` copia para `front/public/docs/fact_sheet_picd.pdf`
                             e grava `fact_sheet_meta.json`

Uso:
    python fact_sheet/scripts/build.py
    python fact_sheet/scripts/build.py --publish --preview
    python fact_sheet/scripts/build.py --skip-latex
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

from config import (
    BUILD_DIR,
    FACT_SHEET_DIR,
    FRONT_DOCS_DIR,
    MAIN_TEX,
    MAX_PAGES,
    OUTPUT_DIR,
    OUTPUT_PDF,
    PUBLISHED_META_JSON,
    PUBLISHED_PDF,
    SNAPSHOT_JSON,
)
from sync_data import sync_all


def detect_latex_engine(preferred: str = "auto") -> str | None:
    """Identifica o compilador LaTeX disponível no PATH."""
    if preferred != "auto":
        return preferred if shutil.which(preferred) else None

    for candidate in ("latexmk", "xelatex", "lualatex", "pdflatex", "tectonic"):
        if shutil.which(candidate):
            return candidate
    return None


def compile_latex(engine: str) -> Path:
    """Compila main.tex mantendo auxiliares em build/ e entrega PDF em output/."""
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    built_pdf = BUILD_DIR / "fact_sheet_picd.pdf"

    if engine == "latexmk":
        cmd = [
            "latexmk",
            "-pdf",
            "-interaction=nonstopmode",
            "-halt-on-error",
            f"-outdir={BUILD_DIR}",
            "-jobname=fact_sheet_picd",
            MAIN_TEX.name,
        ]
        subprocess.run(cmd, cwd=FACT_SHEET_DIR, check=True)
    elif engine == "tectonic":
        cmd = [
            "tectonic",
            "-X",
            "compile",
            MAIN_TEX.name,
            "--outdir",
            str(BUILD_DIR),
        ]
        subprocess.run(cmd, cwd=FACT_SHEET_DIR, check=True)
        tectonic_out = BUILD_DIR / "main.pdf"
        if tectonic_out.exists():
            shutil.move(str(tectonic_out), str(built_pdf))
    else:
        # 2 passagens obrigatórias para posicionamento TikZ (remember picture) e refs
        cmd = [
            engine,
            "-interaction=nonstopmode",
            "-halt-on-error",
            f"-output-directory={BUILD_DIR}",
            "-jobname=fact_sheet_picd",
            MAIN_TEX.name,
        ]
        for _ in range(2):
            subprocess.run(cmd, cwd=FACT_SHEET_DIR, check=True)

    if not built_pdf.exists():
        raise FileNotFoundError(f"Compilação concluída, mas PDF esperado não foi encontrado: {built_pdf}")

    shutil.copy2(built_pdf, OUTPUT_PDF)
    return OUTPUT_PDF


def check_page_count(pdf_path: Path, max_pages: int = MAX_PAGES) -> int | None:
    """Valida via pdfinfo que o Fact Sheet não excedeu o limite editorial de 2 páginas."""
    if not shutil.which("pdfinfo"):
        print("[WARN] `pdfinfo` não encontrado; validação automática de páginas ignorada.")
        return None

    res = subprocess.run(
        ["pdfinfo", str(pdf_path)],
        check=True,
        capture_output=True,
        text=True,
    )
    match = re.search(r"^Pages:\s+(\d+)", res.stdout, flags=re.MULTILINE)
    if not match:
        return None

    pages = int(match.group(1))
    if pages > max_pages:
        raise RuntimeError(
            f"Limite editorial violado: o PDF compilou com {pages} páginas (máximo permitido: {max_pages})."
        )
    return pages


def render_previews(pdf_path: Path) -> list[Path]:
    """Renderiza prévia PNG de cada página em output/preview-*.png usando pdftoppm."""
    if not shutil.which("pdftoppm"):
        print("[WARN] `pdftoppm` não encontrado; prévia PNG ignorada.")
        return []

    prefix = OUTPUT_DIR / "preview"
    subprocess.run(
        ["pdftoppm", "-png", "-r", "180", str(pdf_path), str(prefix)],
        check=True,
    )
    return sorted(OUTPUT_DIR.glob("preview-*.png"))


def publish_to_frontend(pdf_path: Path, snapshot: dict) -> None:
    """Copia o PDF compilado e metadados de auditoria para front/public/docs/."""
    FRONT_DOCS_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(pdf_path, PUBLISHED_PDF)
    meta = {
        "file": "docs/fact_sheet_picd.pdf",
        "generatedAtUtc": snapshot["generatedAtUtc"],
        "buildDatePt": snapshot["buildDatePt"],
        "dataHashShort": snapshot["dataHashShort"],
        "period": snapshot["period"],
    }
    PUBLISHED_META_JSON.write_text(
        json.dumps(meta, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"[OK] Publicado no frontend -> {PUBLISHED_PDF.relative_to(FACT_SHEET_DIR.parent)}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Pipeline automático de build do Fact Sheet PICD (LaTeX).")
    parser.add_argument("--skip-charts", action="store_true", help="Não regenera gráficos Matplotlib.")
    parser.add_argument("--skip-latex", action="store_true", help="Não executa compilação LaTeX.")
    parser.add_argument(
        "--require-latex",
        action="store_true",
        help="Falha com código != 0 caso nenhum compilador LaTeX esteja instalado.",
    )
    parser.add_argument(
        "--engine",
        default="auto",
        choices=["auto", "latexmk", "xelatex", "lualatex", "pdflatex", "tectonic"],
        help="Motor LaTeX preferido (padrão: auto).",
    )
    parser.add_argument("--preview", action="store_true", help="Gera PNGs de prévia em output/.")
    parser.add_argument(
        "--publish",
        action="store_true",
        help="Publica PDF final e metadados em front/public/docs/.",
    )
    args = parser.parse_args()

    # 1. Sincronização de dados -> snapshot.json, metrics.tex e tables/*.tex
    snapshot = sync_all()
    print(
        f"[1/4] Dados sincronizados (hash {snapshot['dataHashShort']} · "
        f"atualizado em {snapshot['buildDatePt']})."
    )

    # 2. Gráficos vetoriais
    if args.skip_charts:
        print("[2/4] Geração de gráficos ignorada (--skip-charts).")
    else:
        try:
            from generate_charts import generate_all_charts

            pdfs = generate_all_charts()
            print(f"[2/4] {len(pdfs)} gráficos vetoriais prontos em charts/generated/.")
        except ImportError as exc:
            print(
                f"[WARN] Matplotlib indisponível neste interpretador ({exc}). "
                "Execute com o ambiente virtual do projeto (com matplotlib instalado) "
                "ou use --skip-charts.",
                file=sys.stderr,
            )
            if args.require_latex:
                raise

    # 3. Compilação LaTeX
    if args.skip_latex:
        print("[3/4] Compilação LaTeX ignorada (--skip-latex).")
        return

    engine = detect_latex_engine(args.engine)
    if not engine:
        msg = (
            "[3/4] Nenhum compilador LaTeX (latexmk/xelatex/lualatex/pdflatex/tectonic) "
            "encontrado no PATH.\n"
            "      Dados (.tex) e gráficos (.pdf) foram atualizados normalmente.\n"
            "      Para compilar localmente no Linux (Arch):\n"
            "        sudo pacman -S texlive-basic texlive-latexrecommended "
            "texlive-latexextra texlive-fontsrecommended texlive-langportuguese texlive-binextra\n"
            "      Ou alternativa leve sem TeX Live completo:\n"
            "        sudo pacman -S tectonic"
        )
        print(msg)
        if args.require_latex:
            raise SystemExit(2)
        return

    print(f"[3/4] Compilando main.tex com `{engine}`...")
    pdf_path = compile_latex(engine)

    # 4. Validação editorial (<= 2 páginas), prévia e publicação
    pages = check_page_count(pdf_path, MAX_PAGES)
    pages_str = f"{pages} págs." if pages is not None else "páginas não verificadas"
    print(f"[4/4] PDF compilado com sucesso -> {pdf_path.relative_to(FACT_SHEET_DIR.parent)} ({pages_str}).")

    if args.preview:
        previews = render_previews(pdf_path)
        if previews:
            print(f"[OK] Prévias geradas: {', '.join(p.name for p in previews)}")

    if args.publish:
        publish_to_frontend(pdf_path, snapshot)


if __name__ == "__main__":
    main()
