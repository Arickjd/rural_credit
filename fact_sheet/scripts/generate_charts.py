"""Gerador automatizado de gráficos vetoriais (PDF + PNG preview) para o Fact Sheet PICD.

Lê diretamente `front/public/data/mdcr_analytics_amazonia_legal.json` e aplica a
identidade visual minimalista do PICD (fundo branco, paleta Floresta/Esmeralda,
tipografia limpa e dimensões exatas para os slots A4 do LaTeX).

Uso:
    python fact_sheet/scripts/generate_charts.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D

from config import (
    DONUT_SEQUENCE,
    GENERATED_CHARTS_DIR,
    MDCR_ANALYTICS_JSON,
    PALETTE,
)


def _configure_matplotlib() -> None:
    plt.rcParams.update(
        {
            "font.family": "sans-serif",
            "font.sans-serif": ["Inter", "DejaVu Sans", "Liberation Sans", "Arial"],
            "axes.edgecolor": PALETTE["rule_strong"],
            "axes.linewidth": 0.7,
            "axes.facecolor": PALETTE["surface"],
            "figure.facecolor": PALETTE["surface"],
            "text.color": PALETTE["forest"],
            "axes.labelcolor": PALETTE["ink_muted"],
            "xtick.color": PALETTE["ink_muted"],
            "ytick.color": PALETTE["ink_muted"],
            "pdf.fonttype": 42,  # TrueType embutido em PDF vetorial (texto editável/nítido)
            "ps.fonttype": 42,
        }
    )


def _fmt_pct_pt(val: float, decimals: int = 1) -> str:
    return f"{val:.{decimals}f}%".replace(".", ",")


def _save_dual(fig: plt.Figure, stem: str, out_dir: Path) -> tuple[Path, Path]:
    pdf_path = out_dir / f"{stem}.pdf"
    png_path = out_dir / f"{stem}.png"
    fig.savefig(pdf_path, bbox_inches="tight", pad_inches=0.04, facecolor=PALETTE["surface"])
    fig.savefig(png_path, dpi=240, bbox_inches="tight", pad_inches=0.04, facecolor=PALETTE["surface"])
    plt.close(fig)
    return pdf_path, png_path


def build_donut_finalidade(analytics: dict[str, Any], out_dir: Path) -> tuple[Path, Path]:
    """Gráfico de rosca minimalista (Página 1, Coluna 3) com linhas-guia externas."""
    rows = analytics["finalidadeAtividade"]["finalidades"]
    labels = [r["finalidade"] for r in rows]
    values = [float(r["partPct"]) for r in rows]
    colors = DONUT_SEQUENCE[: len(rows)]

    # Dimensão calibrada para Coluna 3 (~57mm de largura = 2.25in)
    fig, ax = plt.subplots(figsize=(3.15, 2.75))
    ax.set_aspect("equal")

    wedges, _ = ax.pie(
        values,
        colors=colors,
        startangle=135,
        counterclock=False,
        radius=0.82,
        wedgeprops={"width": 0.28, "edgecolor": PALETTE["surface"], "linewidth": 1.1},
    )

    # Linhas-guia limpas (elbow connectors) sem colisão vertical
    placed_left: list[float] = []
    placed_right: list[float] = []

    for wedge, val in zip(wedges, values):
        ang_deg = 0.5 * (wedge.theta1 + wedge.theta2)
        ang_rad = math.radians(ang_deg)
        x_edge = 0.82 * math.cos(ang_rad)
        y_edge = 0.82 * math.sin(ang_rad)
        x_knee = 0.98 * math.cos(ang_rad)
        y_knee = 0.98 * math.sin(ang_rad)

        side = 1 if math.cos(ang_rad) >= 0 else -1
        placed = placed_right if side > 0 else placed_left

        # Evita sobreposição vertical quando duas fatias pequenas ficam próximas
        y_text = y_knee
        min_gap = 0.24
        for prev_y in placed:
            if abs(y_text - prev_y) < min_gap:
                y_text = prev_y + (min_gap if y_text >= prev_y else -min_gap)
        placed.append(y_text)

        x_end = 1.24 * side
        ha = "right" if side > 0 else "left"

        ax.plot(
            [x_edge, x_knee, x_end],
            [y_edge, y_text, y_text],
            color=PALETTE["ink_subtle"],
            linewidth=0.65,
            solid_capstyle="round",
        )
        ax.text(
            x_end,
            y_text + 0.04,
            _fmt_pct_pt(val, 1),
            ha=ha,
            va="bottom",
            fontsize=7.6,
            fontweight="bold",
            color=PALETTE["forest"],
        )

    ax.set_xlim(-1.35, 1.35)
    ax.set_ylim(-1.12, 1.12)
    ax.axis("off")

    # Legenda em 2 colunas com marcadores circulares
    legend_handles = [
        Line2D(
            [0],
            [0],
            marker="o",
            color="none",
            markerfacecolor=c,
            markeredgecolor="none",
            markersize=6.2,
            label=lbl,
        )
        for lbl, c in zip(labels, colors)
    ]
    ax.legend(
        handles=legend_handles,
        loc="upper center",
        bbox_to_anchor=(0.5, 0.02),
        ncol=2,
        frameon=False,
        fontsize=7.2,
        handletextpad=0.35,
        columnspacing=1.0,
        labelcolor=PALETTE["ink_muted"],
    )

    return _save_dual(fig, "fig_donut_finalidade", out_dir)


def build_pareto_concentracao(analytics: dict[str, Any], out_dir: Path) -> tuple[Path, Path]:
    """Curva de Pareto (Página 2, Topo Esquerda): concentração espacial nos 772 municípios."""
    pareto = analytics["pareto"]
    curva = pareto["curva"]
    marcos = {m["k"]: m for m in pareto["marcos"]}

    xs = [float(pt["pctMuns"]) for pt in curva]
    y_desm = [float(pt["desmPct"]) for pt in curva]
    y_cred = [float(pt["credExpPct"]) for pt in curva]

    # Dimensão calibrada para 0.52\textwidth (~94mm = 3.7in)
    fig, ax = plt.subplots(figsize=(4.2, 2.35))

    # Linha de referência (distribuição uniforme)
    ax.plot(
        [0, 100],
        [0, 100],
        linestyle="--",
        linewidth=0.8,
        color=PALETTE["rule_strong"],
        label="Distribuição uniforme",
        zorder=1,
    )

    # Curvas principais (Floresta + Esmeralda)
    ax.plot(
        xs,
        y_desm,
        color=PALETTE["forest"],
        linewidth=1.85,
        label="Desmatamento acumulado (PRODES)",
        zorder=3,
    )
    ax.plot(
        xs,
        y_cred,
        color=PALETTE["emerald_deep"],
        linewidth=1.65,
        label="Crédito exposto ≥ 10 km² (MDCR)",
        zorder=3,
    )
    ax.fill_between(xs, y_desm, color=PALETTE["emerald_tint"], alpha=0.55, zorder=2)

    # Marcos destacados (Top 50 e Top 100)
    for k, offset in [(50, (8, -14)), (100, (8, -13))]:
        if k in marcos:
            m = marcos[k]
            ax.scatter(
                [m["pctMuns"]],
                [m["desmPct"]],
                color=PALETTE["forest"],
                s=22,
                zorder=5,
                edgecolor=PALETTE["surface"],
                linewidth=0.7,
            )
            ax.annotate(
                f"Top {k}\n({_fmt_pct_pt(m['desmPct'], 1)} desm.)",
                xy=(m["pctMuns"], m["desmPct"]),
                xytext=offset,
                textcoords="offset points",
                fontsize=6.5,
                fontweight="bold",
                color=PALETTE["forest"],
                arrowprops={"arrowstyle": "-", "color": PALETTE["ink_subtle"], "lw": 0.6},
            )

    ax.set_xlim(0, 100)
    ax.set_ylim(0, 104)
    ax.set_xlabel("% acumulado de municípios (ordenados por volume)", fontsize=7.0, labelpad=3)
    ax.set_ylabel("% acumulado", fontsize=7.0, labelpad=3)
    ax.tick_params(labelsize=6.6, length=2.5)
    ax.grid(axis="y", color=PALETTE["rule"], linewidth=0.55)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)

    ax.legend(
        loc="lower right",
        frameon=True,
        facecolor=PALETTE["surface"],
        edgecolor=PALETTE["rule"],
        framealpha=0.95,
        fontsize=6.3,
        handlelength=1.4,
    )

    return _save_dual(fig, "fig_pareto_concentracao", out_dir)


def build_evolucao_sensibilidade(analytics: dict[str, Any], out_dir: Path) -> tuple[Path, Path]:
    """Gráfico adicional pronto para uso: evolução anual do desmatamento e % exposto (2014–2023)."""
    series = analytics["evolucaoAnual"]
    anos = [int(r["ano"]) for r in series]
    desm = [float(r["desmKm2"]) / 1000.0 for r in series]  # em mil km²
    exp10 = [float(r["mdcrExpGe10Pct"]) for r in series]
    exp_rel = [float(r["mdcrExpPct025Pct"]) for r in series]

    fig, ax1 = plt.subplots(figsize=(4.4, 2.35))

    ax1.bar(
        anos,
        desm,
        width=0.56,
        color=PALETTE["emerald_pale"],
        edgecolor="none",
        label="Desmatamento PRODES (mil km²)",
        zorder=2,
    )
    ax1.set_ylabel("Desmatamento (mil km²)", fontsize=6.9, color=PALETTE["ink_muted"])
    ax1.set_ylim(0, max(desm) * 1.25)
    ax1.set_xticks(anos)
    ax1.set_xticklabels([str(a)[-2:] for a in anos], fontsize=6.6)
    ax1.tick_params(axis="y", labelsize=6.6, length=2.5)
    ax1.grid(axis="y", color=PALETTE["rule"], linewidth=0.5, zorder=1)
    ax1.spines["top"].set_visible(False)

    ax2 = ax1.twinx()
    ax2.plot(
        anos,
        exp10,
        color=PALETTE["forest"],
        marker="o",
        markersize=3.2,
        linewidth=1.7,
        label="MDCR exposto ≥ 10 km² (%)",
        zorder=4,
    )
    ax2.plot(
        anos,
        exp_rel,
        color=PALETTE["emerald_deep"],
        linestyle="--",
        marker="s",
        markersize=2.6,
        linewidth=1.35,
        label="MDCR exposto ≥ 0,25% área (%)",
        zorder=4,
    )
    ax2.set_ylabel("% do crédito MDCR exposto", fontsize=6.9, color=PALETTE["forest"])
    ax2.set_ylim(20, 80)
    ax2.tick_params(axis="y", labelsize=6.6, length=2.5, colors=PALETTE["forest"])
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_color(PALETTE["rule_strong"])

    h1, l1 = ax1.get_legend_handles_labels()
    h2, l2 = ax2.get_legend_handles_labels()
    ax1.legend(
        h1 + h2,
        l1 + l2,
        loc="upper left",
        frameon=True,
        facecolor=PALETTE["surface"],
        edgecolor=PALETTE["rule"],
        fontsize=5.9,
        ncol=1,
    )

    return _save_dual(fig, "fig_evolucao_sensibilidade", out_dir)


def generate_all_charts() -> list[Path]:
    """Gera todos os gráficos vetoriais do Fact Sheet em charts/generated/."""
    _configure_matplotlib()
    GENERATED_CHARTS_DIR.mkdir(parents=True, exist_ok=True)
    analytics = json.loads(MDCR_ANALYTICS_JSON.read_text(encoding="utf-8"))

    outputs: list[Path] = []
    for builder in (
        build_donut_finalidade,
        build_pareto_concentracao,
        build_evolucao_sensibilidade,
    ):
        pdf_path, _ = builder(analytics, GENERATED_CHARTS_DIR)
        outputs.append(pdf_path)
    return outputs


def main() -> None:
    pdfs = generate_all_charts()
    names = ", ".join(p.name for p in pdfs)
    print(f"[OK] {len(pdfs)} gráficos vetoriais gerados em {GENERATED_CHARTS_DIR.name}/: {names}")


if __name__ == "__main__":
    main()
