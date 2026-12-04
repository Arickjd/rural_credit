"""Orquestrador de extração de queries SQL (BigQuery / Base dos Dados).

Uso:
    python -m src.extract.run                 # roda todas as queries pendentes
    python -m src.extract.run prodes          # roda apenas 'prodes'
    python -m src.extract.run prodes --force  # força reexecução mesmo se o parquet existir
    python -m src.extract.run --list          # lista queries cadastradas e status local
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import time

from src.extract.basedados import PROJECT_ROOT, run_query


@dataclass(frozen=True)
class QuerySpec:
    sql: str
    output: str
    params: dict[str, object] = field(default_factory=dict)


# Cadastre novas consultas aqui: nome -> QuerySpec(sql, output, params)
QUERIES: dict[str, QuerySpec] = {
    "municipios": QuerySpec(
        sql="sql/01_mun_amazonia_legal.sql",
        output="data/raw/municipios.parquet",
    ),
    "prodes": QuerySpec(
        sql="sql/02_mun_desmatamento.sql",
        output="data/raw/prodes_desmatamento.parquet",
        params={"ano_inicio": 2013, "ano_fim": 2023},
    ),
}


def list_queries() -> None:
    print("Queries cadastradas:")
    for name, spec in QUERIES.items():
        status = "OK" if (PROJECT_ROOT / spec.output).exists() else "PENDENTE"
        params_str = f" ({spec.params})" if spec.params else ""
        print(f"  - {name:<15} [{status:<8}] {spec.sql} -> {spec.output}{params_str}")


def execute_queries(selected: list[str], force: bool = False) -> None:
    targets = selected or list(QUERIES.keys())

    invalid = [name for name in targets if name not in QUERIES]
    if invalid:
        valid = ", ".join(QUERIES.keys())
        raise SystemExit(f"Query(s) desconhecida(s): {', '.join(invalid)}. Opções: {valid}")

    for name in targets:
        spec = QUERIES[name]
        out_path = PROJECT_ROOT / spec.output

        if out_path.exists() and not force:
            print(f"[skip] {name}: já existe em {spec.output} (use --force para reexecutar)")
            continue

        params_str = f" com {spec.params}" if spec.params else ""
        print(f"[run]  {name}: executando {spec.sql}{params_str}...")
        t0 = time.perf_counter()
        df = run_query(spec.sql, output_rel_path=spec.output, params=spec.params or None)
        elapsed = time.perf_counter() - t0
        print(f"[done] {name}: {len(df):,} linhas salvas em {spec.output} ({elapsed:.1f}s)")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Executa extrações SQL cadastradas e salva em data/raw/*.parquet."
    )
    parser.add_argument(
        "queries",
        nargs="*",
        help="Nomes das queries a executar (omitir para rodar todas as pendentes).",
    )
    parser.add_argument(
        "-f",
        "--force",
        action="store_true",
        help="Reexecuta e sobrescreve o arquivo .parquet mesmo se ele já existir.",
    )
    parser.add_argument(
        "-l",
        "--list",
        action="store_true",
        help="Lista as queries cadastradas e se o .parquet já existe localmente.",
    )
    args = parser.parse_args()

    if args.list:
        list_queries()
        return

    execute_queries(args.queries, force=args.force)


if __name__ == "__main__":
    main()
