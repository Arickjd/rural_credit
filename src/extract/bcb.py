"""Coleta de microdados mensais da ESTBAN (Estatística Bancária por Agência) do BCB.

Os arquivos CSV brutos extraídos são armazenados em ``data/raw/estban_agencia/``
(pasta ignorada pelo Git via ``data/raw/`` no ``.gitignore``).

Uso:
    python -m src.extract.bcb                                # baixa 2013–2023 (todos os meses)
    python -m src.extract.bcb --inicio 2023 --fim 2023       # testa apenas 2023
    python -m src.extract.bcb --inicio 2013 --fim 2023 --meses 12
    python -m src.extract.bcb --force                        # sobrescreve arquivos em cache
"""

from __future__ import annotations
import argparse
import io
import time
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
import httpx

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "data" / "raw" / "estban_agencia"

BASE_URL = "https://www.bcb.gov.br/content/estatisticas/estatistica_bancaria_estban"
EXTENSOES_PADRAO = [".CSV.ZIP", ".ZIP", ".csv.zip", ".zip", ".CSV", ".csv"]
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    )
}


@dataclass
class ResumoColeta:
    baixados: list[str] = field(default_factory=list)
    em_cache: list[str] = field(default_factory=list)
    nao_encontrados: list[str] = field(default_factory=list)


def _exibir_caminho(path: Path) -> str:
    try:
        return str(path.resolve().relative_to(PROJECT_ROOT))
    except ValueError:
        return str(path)


def gerar_candidatos(
    ano_mes: str,
    extensoes: list[str] | None = None,
) -> list[tuple[str, str]]:
    """Retorna lista de (extensao, url) candidatas para ESTBAN por agência."""
    prefixo = f"{BASE_URL}/agencia/{ano_mes}_ESTBAN_AG"
    exts = extensoes or EXTENSOES_PADRAO
    return [(ext, f"{prefixo}{ext}") for ext in exts]


def _extrair_bytes_csv(conteudo: bytes, eh_zip: bool) -> bytes | None:
    """Valida e extrai bytes do CSV (rejeita páginas HTML retornadas com HTTP 200)."""
    if eh_zip:
        buf = io.BytesIO(conteudo)
        if not zipfile.is_zipfile(buf):
            return None
        try:
            with zipfile.ZipFile(buf) as zf:
                csvs = [n for n in zf.namelist() if n.lower().endswith(".csv")]
                if not csvs:
                    return None
                return zf.read(csvs[0])
        except zipfile.BadZipFile:
            return None

    inicio = conteudo[:256].lstrip().lower()
    if inicio.startswith((b"<!doctype", b"<html", b"<head")):
        return None
    return conteudo


def _get_com_retry(
    client: httpx.Client,
    url: str,
    tentativas: int = 3,
    backoff: float = 1.5,
) -> httpx.Response | None:
    """Executa GET com retry exponencial para erros transitórios (rede / 429 / 5xx)."""
    for tentativa in range(1, tentativas + 1):
        try:
            resp = client.get(url)
            if resp.status_code in {429, 500, 502, 503, 504} and tentativa < tentativas:
                time.sleep(backoff * tentativa)
                continue
            return resp
        except httpx.HTTPError as exc:
            if tentativa == tentativas:
                print(f"[ERRO REDE] {url} -> {exc}")
                return None
            time.sleep(backoff * tentativa)
    return None


def baixar_mes(
    client: httpx.Client,
    ano_mes: str,
    pasta_saida: Path = DEFAULT_OUTPUT_DIR,
    force: bool = False,
    extensao_preferida: str | None = None,
) -> tuple[str, str | None]:
    """Baixa o CSV bruto da ESTBAN por agência para um mês (YYYYMM).

    Retorna ``(status, extensao_usada)``, onde ``status`` é ``"cache"``, ``"ok"``
    ou ``"miss"``.
    """
    pasta_saida.mkdir(parents=True, exist_ok=True)
    destino_csv = pasta_saida / f"{ano_mes}_ESTBAN_AG.csv"

    if destino_csv.exists() and destino_csv.stat().st_size > 0 and not force:
        print(f"[CACHE] {ano_mes} já existe em {_exibir_caminho(destino_csv)}")
        return "cache", extensao_preferida

    extensoes = list(EXTENSOES_PADRAO)
    if extensao_preferida in extensoes:
        extensoes.remove(extensao_preferida)
        extensoes.insert(0, extensao_preferida)

    for ext, url in gerar_candidatos(ano_mes, extensoes):
        resp = _get_com_retry(client, url)
        if resp is None or resp.status_code != 200:
            continue

        csv_bytes = _extrair_bytes_csv(resp.content, eh_zip=ext.lower().endswith(".zip"))
        if not csv_bytes:
            continue

        # Escrita atômica para evitar arquivos corrompidos em caso de interrupção
        tmp_path = destino_csv.with_suffix(".csv.tmp")
        tmp_path.write_bytes(csv_bytes)
        tmp_path.replace(destino_csv)

        tamanho_mb = len(csv_bytes) / (1024 * 1024)
        print(f"[OK]    {ano_mes} ({tamanho_mb:.1f} MB) <- {url}")
        return "ok", ext

    print(f"[MISS]  {ano_mes} não encontrado no portal do BCB")
    return "miss", extensao_preferida


def coletar_periodo(
    ano_inicio: int = 2013,
    ano_fim: int = 2023,
    meses: list[int] | None = None,
    pasta_saida: Path = DEFAULT_OUTPUT_DIR,
    force: bool = False,
    pausa_segundos: float = 0.3,
) -> ResumoColeta:
    """Coleta todos os meses no intervalo [ano_inicio, ano_fim] para ESTBAN por agência."""
    meses_alvo = meses or list(range(1, 13))
    resumo = ResumoColeta()
    ext_preferida: str | None = None
    t0 = time.perf_counter()

    pasta_saida.mkdir(parents=True, exist_ok=True)
    print(f"Salvando arquivos brutos em: {_exibir_caminho(pasta_saida)}")

    with httpx.Client(headers=HEADERS, timeout=60.0, follow_redirects=True) as client:
        for ano in range(ano_inicio, ano_fim + 1):
            for mes in meses_alvo:
                ano_mes = f"{ano}{mes:02d}"
                status, ext_preferida = baixar_mes(
                    client,
                    ano_mes,
                    pasta_saida=pasta_saida,
                    force=force,
                    extensao_preferida=ext_preferida,
                )
                if status == "ok":
                    resumo.baixados.append(ano_mes)
                    time.sleep(pausa_segundos)
                elif status == "cache":
                    resumo.em_cache.append(ano_mes)
                else:
                    resumo.nao_encontrados.append(ano_mes)
                    time.sleep(pausa_segundos)

    duracao = time.perf_counter() - t0
    print(
        f"\nResumo ({duracao:.1f}s): "
        f"{len(resumo.baixados)} baixados | "
        f"{len(resumo.em_cache)} em cache | "
        f"{len(resumo.nao_encontrados)} não encontrados"
    )
    if resumo.nao_encontrados:
        print(f"Não encontrados: {', '.join(resumo.nao_encontrados)}")

    return resumo


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Coleta arquivos mensais brutos da ESTBAN por agência (BCB)."
    )
    parser.add_argument("--inicio", type=int, default=2013, help="Ano inicial (padrão: 2013).")
    parser.add_argument("--fim", type=int, default=2023, help="Ano final (padrão: 2023).")
    parser.add_argument(
        "--meses",
        type=int,
        nargs="+",
        choices=range(1, 13),
        metavar="MES",
        help="Meses específicos (1..12). Omitir para baixar todos os 12 meses.",
    )
    parser.add_argument(
        "--saida",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help=f"Pasta de destino dos CSVs brutos (padrão: {DEFAULT_OUTPUT_DIR.relative_to(PROJECT_ROOT)}).",
    )
    parser.add_argument(
        "-f",
        "--force",
        action="store_true",
        help="Força o re-download mesmo se o arquivo já existir localmente.",
    )
    parser.add_argument(
        "--pausa",
        type=float,
        default=0.3,
        help="Pausa em segundos entre requisições (padrão: 0.3).",
    )
    args = parser.parse_args()

    coletar_periodo(
        ano_inicio=args.inicio,
        ano_fim=args.fim,
        meses=args.meses,
        pasta_saida=args.saida,
        force=args.force,
        pausa_segundos=args.pausa,
    )


if __name__ == "__main__":
    main()
