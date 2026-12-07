"""Extrator da API OData v2 do Banco Central (SICOR / MDCR) para a Camada Raw.

Salva partições fiéis à resposta original em Parquet sob ``data/raw/mdcr/``
(pasta já ignorada pelo Git via ``data/raw/`` no ``.gitignore``), com
checkpointing por partição, paginação ordenada, retries com backoff exponencial
e manifesto de auditoria (``data/raw/mdcr/_manifest.jsonl``).

Uso:
    # Listar endpoints configurados e status local
    python -m src.extract.mdcr --list

    # Simular URLs/partições sem chamar a API
    python -m src.extract.mdcr --dry-run --years 2023 --ufs PA

    # Teste rápido real (até 100 linhas em 1 ano/UF — grava *.sample.parquet)
    python -m src.extract.mdcr --endpoints contratos_municipio --years 2023 --ufs PA --limit 100

    # Extração completa do perfil principal (2013–2023, 9 UFs da Amazônia Legal)
    python -m src.extract.mdcr --profile core --years 2013-2023

    # Incluir granularidade municipal por produto (custeio + investimento)
    python -m src.extract.mdcr --profile all --years 2013-2023
"""

from __future__ import annotations

import argparse
import json
import random
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
from urllib.parse import quote

import httpx
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "data" / "raw" / "mdcr"

BASE_URL = "https://olinda.bcb.gov.br/olinda/servico/SICOR/versao/v2/odata"

# 9 Unidades da Federação que integram a Amazônia Legal (IBGE / LC 124/2007)
AMAZONIA_LEGAL_UFS: tuple[str, ...] = (
    "AC",
    "AM",
    "AP",
    "MA",
    "MT",
    "PA",
    "RO",
    "RR",
    "TO",
)

RETRYABLE_STATUS = {429, 500, 502, 503, 504}
HEADERS = {
    "Accept": "application/json",
    "User-Agent": "rural-credit-pipeline/0.1 (Python httpx; OData v2)",
}

UfFilterMode = Literal["nomeUF", "cdEstado", "none"]


@dataclass(frozen=True)
class EndpointSpec:
    """Especificação de um EntitySet da API MDCR v2 (validada via $metadata)."""

    alias: str
    entity_set: str
    profile: Literal["core", "produtos"]
    uf_filter_mode: UfFilterMode
    order_by: str
    description: str
    join_keys: str


ENDPOINTS: dict[str, EndpointSpec] = {
    "contratos_municipio": EndpointSpec(
        alias="contratos_municipio",
        entity_set="CusteioInvestimentoComercialIndustrialSemFiltros",
        profile="core",
        uf_filter_mode="nomeUF",
        order_by="MesEmissao,codMunicIbge",
        description="Fato municipal mensal com todas as 4 finalidades, programa, fonte e atividade.",
        join_keys="codMunicIbge (IBGE 7d), cdMunicipio (CADMU), nomeUF, AnoEmissao, MesEmissao",
    ),
    "segmento_if_uf": EndpointSpec(
        alias="segmento_if_uf",
        entity_set="SegmentoIFRegiaoUF",
        profile="core",
        uf_filter_mode="nomeUF",
        order_by="MesEmissao,Cnpj",
        description="Crédito por instituição financeira (bancos + cooperativas), segmento e UF.",
        join_keys="nomeUF, Cnpj (8d), Segmento, cdPrograma, cdFonteRecurso, AnoEmissao, MesEmissao",
    ),
    "programa_subprograma_uf": EndpointSpec(
        alias="programa_subprograma_uf",
        entity_set="ProgramaSubprogramaRegiaoUF",
        profile="core",
        uf_filter_mode="nomeUF",
        order_by="MesEmissao,cdPrograma",
        description="De-para oficial cdPrograma/nomePrograma e cdSubPrograma/nomeSubPrograma (porte) por UF.",
        join_keys="nomeUF, cdPrograma, cdSubPrograma, cdFonteRecurso, AnoEmissao, MesEmissao",
    ),
    "fonte_recursos_if": EndpointSpec(
        alias="fonte_recursos_if",
        entity_set="FonteRecursosIF",
        profile="core",
        uf_filter_mode="none",
        order_by="MesEmissao,Cnpj",
        description="Nomes das fontes de recursos (controladas vs. livres/LCA) por IF (escopo Brasil).",
        join_keys="Cnpj (8d), nomeFonteRecurso, cdPrograma, cdSubPrograma, AnoEmissao, MesEmissao",
    ),
    "faixa_uf": EndpointSpec(
        alias="faixa_uf",
        entity_set="FaixaUF",
        profile="core",
        uf_filter_mode="nomeUF",
        order_by="MesEmissao,idx",
        description="Distribuição por faixa de valor de contrato (proxy de porte) e UF.",
        join_keys="nomeUF, idx, faixa, cdPrograma, cdFonteRecurso, AnoEmissao, MesEmissao",
    ),
    "custeio_municipio_produto": EndpointSpec(
        alias="custeio_municipio_produto",
        entity_set="CusteioMunicipioProduto",
        profile="produtos",
        uf_filter_mode="cdEstado",
        order_by="MesEmissao,codIbge",
        description="Custeio municipal por produto (bovinos, soja, milho etc.) com codIbge e codCadMu.",
        join_keys="codIbge (IBGE 7d), codCadMu (CADMU), cdProduto, cdPrograma, AnoEmissao, MesEmissao",
    ),
    "investimento_municipio_produto": EndpointSpec(
        alias="investimento_municipio_produto",
        entity_set="InvestMunicipioProduto",
        profile="produtos",
        uf_filter_mode="cdEstado",
        order_by="MesEmissao,cdMunicipio",
        description="Investimento municipal por produto (pastagem, máquinas etc.) — chave CADMU (cdMunicipio).",
        join_keys="cdMunicipio (CADMU -> cruza com contratos_municipio.codMunicIbge), cdProduto, AnoEmissao",
    ),
}


def build_odata_url(entity_set: str, params: dict[str, str]) -> str:
    """Monta URL OData v2 compatível com Apache Olingo (BCB Olinda).

    A API Olinda rejeita espaços codificados como '+' (padrão de ``httpx(params=...)``)
    e exige ``%20`` com aspas simples literais nos filtros de string.
    """
    safe_chars = "'(),/"
    qs = "&".join(f"{k}={quote(v, safe=safe_chars)}" for k, v in params.items())
    return f"{BASE_URL}/{entity_set}?{qs}"


def parse_years(raw_years: list[str]) -> list[int]:
    """Interpreta anos individuais ('2023') ou intervalos ('2013-2023')."""
    years: set[int] = set()
    for token in raw_years:
        if "-" in token:
            start_s, end_s = token.split("-", 1)
            start, end = int(start_s), int(end_s)
            if start > end:
                raise ValueError(f"Intervalo de anos inválido: {token}")
            years.update(range(start, end + 1))
        else:
            years.add(int(token))
    return sorted(years)


def _get_json_with_retry(
    client: httpx.Client,
    url: str,
    max_retries: int = 4,
    base_backoff: float = 2.0,
) -> dict:
    """Executa GET JSON com backoff exponencial e jitter para erros transitórios."""
    last_exc: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            resp = client.get(url)
            if resp.status_code == 200:
                return resp.json()

            if resp.status_code in RETRYABLE_STATUS and attempt < max_retries:
                retry_after = resp.headers.get("Retry-After")
                wait_s = (
                    float(retry_after)
                    if retry_after and retry_after.isdigit()
                    else base_backoff * (2 ** (attempt - 1)) + random.uniform(0.1, 0.8)
                )
                print(
                    f"  [RETRY {attempt}/{max_retries}] HTTP {resp.status_code} — aguardando {wait_s:.1f}s..."
                )
                time.sleep(wait_s)
                continue

            raise RuntimeError(
                f"HTTP {resp.status_code} em {url}\nResposta: {resp.text[:300]}"
            )
        except (httpx.TimeoutException, httpx.NetworkError, httpx.RemoteProtocolError) as exc:
            last_exc = exc
            if attempt == max_retries:
                break
            wait_s = base_backoff * (2 ** (attempt - 1)) + random.uniform(0.1, 0.8)
            print(
                f"  [RETRY {attempt}/{max_retries}] {type(exc).__name__} — aguardando {wait_s:.1f}s..."
            )
            time.sleep(wait_s)

    raise RuntimeError(f"Falha após {max_retries} tentativas em {url}: {last_exc}")


def resolve_bcb_cd_estado_map(
    client: httpx.Client,
    reference_year: int = 2023,
    max_retries: int = 4,
) -> dict[str, str]:
    """Obtém dinamicamente o de-para nomeUF -> cdEstado interno do BCB via RegiaoUF.

    Nota: no MDCR, ``cdEstado`` é o código interno do BCB (ex.: TO='28', ES='8'),
    diferente do código IBGE de 2 dígitos.
    """
    url = build_odata_url(
        "RegiaoUF",
        {
            "$filter": f"AnoEmissao eq '{reference_year}' and MesEmissao eq '01'",
            "$select": "cdEstado,nomeUF",
            "$top": "5000",
            "$format": "json",
        },
    )
    data = _get_json_with_retry(client, url, max_retries=max_retries)
    mapping: dict[str, str] = {}
    for row in data.get("value", []):
        uf = str(row.get("nomeUF", "")).strip().upper()
        cd = str(row.get("cdEstado", "")).strip()
        if uf and cd:
            mapping[uf] = cd
    return mapping


def _append_manifest(manifest_path: Path, entry: dict[str, object]) -> None:
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    with manifest_path.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(entry, ensure_ascii=False) + "\n")


def _write_parquet_atomic(records: list[dict], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df = pd.DataFrame(records)
    # Normaliza colunas mistas object/None sem alterar nomes ou valores originais
    tmp_path = out_path.with_suffix(".parquet.tmp")
    df.to_parquet(tmp_path, index=False, compression="snappy")
    tmp_path.replace(out_path)


def fetch_partition(
    client: httpx.Client,
    spec: EndpointSpec,
    odata_filter: str,
    page_size: int = 100_000,
    limit: int | None = None,
    max_retries: int = 4,
    pause_seconds: float = 0.25,
) -> tuple[list[dict], int]:
    """Extrai todos os registros de um filtro OData com proteção contra truncamento.

    Comportamento validado na API Olinda/BCB (SICOR v2):
    - ``$top`` + ``$orderby`` funcionam normalmente;
    - ``$skip`` retorna HTTP 500 ("Erro desconhecido") no backend Olinda.

    Portanto, cada partição é requisitada com ``$top`` alto (padrão 100.000) sem
    ``$skip``. Caso alguma partição anual atinja o teto de ``$top`` (sem ``limit``),
    a função subdivide automaticamente a consulta pelos 12 meses (``MesEmissao``
    ``'01'..'12'``), garantindo 100% de completude sem depender de ``$skip``.
    """
    batch_top = min(page_size, limit) if limit is not None else page_size
    params = {
        "$filter": odata_filter,
        "$orderby": spec.order_by,
        "$top": str(batch_top),
        "$format": "json",
    }
    url = build_odata_url(spec.entity_set, params)
    payload = _get_json_with_retry(client, url, max_retries=max_retries)
    rows = payload.get("value", [])

    # Se atingiu o teto de $top sem --limit e ainda não está filtrado por mês,
    # subdivide automaticamente nos 12 meses para evitar truncamento silencioso.
    if limit is None and len(rows) >= batch_top and "MesEmissao" not in odata_filter:
        print(
            f"  [SPLIT]   Partição atingiu teto de {batch_top:,} linhas — "
            "subdividindo automaticamente por MesEmissao ('01'..'12')..."
        )
        all_rows: list[dict] = []
        pages = 0
        for month in range(1, 13):
            mes_str = f"{month:02d}"
            month_filter = f"{odata_filter} and MesEmissao eq '{mes_str}'"
            month_params = {
                "$filter": month_filter,
                "$orderby": spec.order_by,
                "$top": str(batch_top),
                "$format": "json",
            }
            month_url = build_odata_url(spec.entity_set, month_params)
            month_payload = _get_json_with_retry(client, month_url, max_retries=max_retries)
            month_rows = month_payload.get("value", [])
            pages += 1

            if len(month_rows) >= batch_top:
                raise RuntimeError(
                    f"Subpartição mensal {month_filter} atingiu $top={batch_top}. "
                    "Aumente --page-size para evitar truncamento."
                )

            all_rows.extend(month_rows)
            if pause_seconds > 0:
                time.sleep(pause_seconds)

        return all_rows, pages

    return rows, 1


def _build_partitions(
    spec: EndpointSpec,
    years: list[int],
    ufs: list[str] | None,
    cd_estado_map: dict[str, str],
) -> list[tuple[str, str]]:
    """Retorna lista de (partition_id, odata_filter) para o endpoint."""
    partitions: list[tuple[str, str]] = []

    if spec.uf_filter_mode == "none" or not ufs:
        for year in years:
            partitions.append((f"{year}_BR", f"AnoEmissao eq '{year}'"))
        return partitions

    for year in years:
        for uf in ufs:
            if spec.uf_filter_mode == "nomeUF":
                filt = f"AnoEmissao eq '{year}' and nomeUF eq '{uf}'"
            else:
                cd_estado = cd_estado_map.get(uf)
                if not cd_estado:
                    raise ValueError(
                        f"Código BCB 'cdEstado' não encontrado para UF '{uf}'."
                    )
                filt = f"AnoEmissao eq '{year}' and cdEstado eq '{cd_estado}'"
            partitions.append((f"{year}_{uf}", filt))

    return partitions


def list_endpoints(output_dir: Path) -> None:
    print("Endpoints MDCR v2 configurados:")
    for spec in ENDPOINTS.values():
        ep_dir = output_dir / spec.alias
        existing = (
            len([p for p in ep_dir.glob("*.parquet") if not p.name.endswith(".sample.parquet")])
            if ep_dir.exists()
            else 0
        )
        print(
            f"  - {spec.alias:<30} [perfil={spec.profile:<8}] [arquivos={existing:>3}]\n"
            f"      EntitySet : {spec.entity_set}\n"
            f"      Descrição : {spec.description}\n"
            f"      Chaves    : {spec.join_keys}"
        )


def run_extraction(
    endpoint_aliases: list[str],
    years: list[int],
    ufs: list[str] | None,
    output_dir: Path = DEFAULT_OUTPUT_DIR,
    page_size: int = 100_000,
    limit: int | None = None,
    timeout: float = 90.0,
    max_retries: int = 4,
    pause_seconds: float = 0.25,
    force: bool = False,
    dry_run: bool = False,
) -> None:
    specs = [ENDPOINTS[a] for a in endpoint_aliases]
    manifest_path = output_dir / "_manifest.jsonl"

    needs_cd_estado = any(s.uf_filter_mode == "cdEstado" for s in specs) and bool(ufs)
    cd_estado_map: dict[str, str] = {}

    with httpx.Client(timeout=timeout, headers=HEADERS, follow_redirects=True) as client:
        if needs_cd_estado:
            if dry_run:
                cd_estado_map = {uf: f"<cdEstado:{uf}>" for uf in (ufs or [])}
            else:
                print("[INFO] Consultando de-para nomeUF -> cdEstado (BCB) via RegiaoUF...")
                cd_estado_map = resolve_bcb_cd_estado_map(
                    client, reference_year=years[-1], max_retries=max_retries
                )

        total_saved = 0
        total_skipped = 0
        total_rows = 0

        for spec in specs:
            partitions = _build_partitions(spec, years, ufs, cd_estado_map)
            ep_dir = output_dir / spec.alias
            print(f"\n=== {spec.alias} ({spec.entity_set}) — {len(partitions)} partição(ões) ===")

            for part_id, odata_filter in partitions:
                suffix = ".sample.parquet" if limit is not None else ".parquet"
                out_file = ep_dir / f"{spec.alias}_{part_id}{suffix}"

                sample_url = build_odata_url(
                    spec.entity_set,
                    {
                        "$filter": odata_filter,
                        "$orderby": spec.order_by,
                        "$top": str(min(page_size, limit) if limit else page_size),
                        "$format": "json",
                    },
                )

                if dry_run:
                    print(f"  [DRY-RUN] {part_id:<8} -> {out_file.relative_to(PROJECT_ROOT)}")
                    print(f"            URL: {sample_url}")
                    continue

                if out_file.exists() and out_file.stat().st_size > 0 and not force and limit is None:
                    print(f"  [CACHE]   {part_id:<8} já existe ({out_file.name})")
                    total_skipped += 1
                    continue

                t0 = time.perf_counter()
                rows, pages = fetch_partition(
                    client=client,
                    spec=spec,
                    odata_filter=odata_filter,
                    page_size=page_size,
                    limit=limit,
                    max_retries=max_retries,
                    pause_seconds=pause_seconds,
                )
                elapsed = time.perf_counter() - t0

                _write_parquet_atomic(rows, out_file)
                size_kb = out_file.stat().st_size / 1024
                print(
                    f"  [OK]      {part_id:<8} {len(rows):>7,} linhas | {pages} pág. | "
                    f"{size_kb:6.1f} KB | {elapsed:5.1f}s"
                )

                _append_manifest(
                    manifest_path,
                    {
                        "timestamp_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                        "endpoint": spec.alias,
                        "entity_set": spec.entity_set,
                        "partition": part_id,
                        "odata_filter": odata_filter,
                        "order_by": spec.order_by,
                        "rows": len(rows),
                        "pages": pages,
                        "limit": limit,
                        "elapsed_s": round(elapsed, 2),
                        "output_file": str(out_file.relative_to(PROJECT_ROOT)),
                    },
                )
                total_saved += 1
                total_rows += len(rows)

    if not dry_run:
        print(
            f"\nResumo: {total_saved} partição(ões) gravadas ({total_rows:,} linhas), "
            f"{total_skipped} em cache. Manifesto: {manifest_path.relative_to(PROJECT_ROOT)}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extrai dados brutos da API BCB MDCR v2 (OData) para data/raw/mdcr/."
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="Lista os endpoints configurados, perfis e contagem local de arquivos.",
    )
    parser.add_argument(
        "--profile",
        choices=["core", "produtos", "all"],
        default="core",
        help="Conjunto de endpoints: core (5 principais), produtos (2 municipais por produto), all (todos).",
    )
    parser.add_argument(
        "--endpoints",
        nargs="+",
        choices=list(ENDPOINTS.keys()),
        help="Lista explícita de aliases de endpoints (sobrescreve --profile).",
    )
    parser.add_argument(
        "--years",
        nargs="+",
        default=["2013-2023"],
        help="Anos ou intervalos a extrair (ex.: 2023 ou 2013-2023).",
    )
    parser.add_argument(
        "--ufs",
        nargs="+",
        default=list(AMAZONIA_LEGAL_UFS),
        help="Siglas de UF para endpoints regionais (padrão: 9 UFs da Amazônia Legal).",
    )
    parser.add_argument(
        "--all-brazil",
        action="store_true",
        help="Remove filtro por UF e extrai o Brasil inteiro (apenas particionado por ano).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help=f"Diretório base de saída (padrão: {DEFAULT_OUTPUT_DIR.relative_to(PROJECT_ROOT)}).",
    )
    parser.add_argument(
        "--page-size",
        type=int,
        default=100_000,
        help="Limite máximo por requisição OData ($top). Padrão: 100000 (subdivide por mês se atingido).",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Modo teste: limita linhas por partição e grava como *.sample.parquet (não suja cache).",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=90.0,
        help="Timeout HTTP por página em segundos (padrão: 90s).",
    )
    parser.add_argument(
        "--retries",
        type=int,
        default=4,
        help="Tentativas máximas por página em erros transitórios (padrão: 4).",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Rebaixa e sobrescreve partições já salvas em cache.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Exibe partições e URLs OData que seriam consultadas sem fazer requisições.",
    )
    args = parser.parse_args()

    if args.list:
        list_endpoints(args.output_dir)
        return

    if args.endpoints:
        selected = args.endpoints
    elif args.profile == "all":
        selected = list(ENDPOINTS.keys())
    else:
        selected = [a for a, s in ENDPOINTS.items() if s.profile == args.profile]

    years = parse_years(args.years)
    ufs = None if args.all_brazil else [u.strip().upper() for u in args.ufs]

    run_extraction(
        endpoint_aliases=selected,
        years=years,
        ufs=ufs,
        output_dir=args.output_dir,
        page_size=args.page_size,
        limit=args.limit,
        timeout=args.timeout,
        max_retries=args.retries,
        force=args.force,
        dry_run=args.dry_run,
    )


if __name__ == "__main__":
    main()
