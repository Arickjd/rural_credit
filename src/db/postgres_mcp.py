"""Ferramentas MCP seguras (somente leitura) para o banco PostgreSQL do PICD.

Fornece:
1. ``describe_postgres_schema`` — introspecção estruturada dos schemas ``core``
   (11 dimensões, 8 fatos, auditoria) e ``marts`` (visões materializadas SQL),
   funcionando tanto offline (via catálogo DDL oficial em ``sql/04_*`` e
   ``sql/05_*``) quanto enriquecida ao vivo via ``information_schema`` e
   ``pg_stat_user_tables`` quando ``DATABASE_URL`` estiver configurada.
2. ``execute_readonly_sql`` — execução segura de consultas ``SELECT`` / ``WITH``
   contra o PostgreSQL com defesa em profundidade:
   - Validação lexical estrita (bloqueia DDL, DML, múltiplos comandos ``;``,
     funções de sistema/arquivo e tabelas de credenciais);
   - Transação ``READ ONLY`` no próprio PostgreSQL + ``statement_timeout``;
   - Limite máximo de linhas (``LIMIT <= 200``) e serialização JSON segura.
"""

from __future__ import annotations

import decimal
import os
import re
import time
from datetime import date, datetime
from pathlib import Path
from typing import Any
from uuid import UUID

from src.db.config import DatabaseSettings, PROJECT_ROOT
from src.db.errors import DatabaseConfigurationError, QueryValidationError

SCHEMA_CORE_SQL = PROJECT_ROOT / "sql" / "04_schema_core_postgres.sql"
SCHEMA_MARTS_SQL = PROJECT_ROOT / "sql" / "05_marts_views_postgres.sql"

DEFAULT_MAX_ROWS = 100
HARD_MAX_ROWS = 200
DEFAULT_TIMEOUT_MS = 8000
MAX_TIMEOUT_MS = 15000

# Palavras-chave proibidas fora de literais de string (bloqueia DDL, DML, DCL e funções perigosas)
FORBIDDEN_SQL_KEYWORDS: frozenset[str] = frozenset(
    {
        "INSERT",
        "UPDATE",
        "DELETE",
        "MERGE",
        "DROP",
        "ALTER",
        "TRUNCATE",
        "CREATE",
        "REPLACE",
        "GRANT",
        "REVOKE",
        "COPY",
        "CALL",
        "DO",
        "EXECUTE",
        "PREPARE",
        "DEALLOCATE",
        "SET",
        "RESET",
        "VACUUM",
        "ANALYZE",
        "CLUSTER",
        "REINDEX",
        "LOCK",
        "LISTEN",
        "NOTIFY",
        "UNLISTEN",
        "LOAD",
        "CHECKPOINT",
        "DISCARD",
        "SECURITY",
        "IMPORT",
        "INTO",
        "PG_READ_FILE",
        "PG_READ_BINARY_FILE",
        "PG_LS_DIR",
        "PG_STAT_FILE",
        "PG_TERMINATE_BACKEND",
        "PG_CANCEL_BACKEND",
        "PG_RELOAD_CONF",
        "LO_IMPORT",
        "LO_EXPORT",
        "DBLINK",
        "DBLINK_EXEC",
        "PG_AUTHID",
        "PG_SHADOW",
        "PG_ROLES",
        "PG_USER",
    }
)

_WORD_RE = re.compile(r"\b[A-Za-z_][A-Za-z0-9_]*\b")
_CREATE_TABLE_RE = re.compile(
    r"CREATE\s+(TABLE|MATERIALIZED\s+VIEW|OR\s+REPLACE\s+VIEW)\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)",
    re.IGNORECASE,
)


def _strip_sql_comments_and_literals(sql: str) -> tuple[str, str]:
    """Remove comentários SQL e retorna (sql_sem_comentarios, sql_sem_literais_para_inspecao)."""
    out_clean: list[str] = []
    out_masked: list[str] = []
    i = 0
    n = len(sql)
    in_single = False
    in_double = False

    while i < n:
        ch = sql[i]
        nxt = sql[i + 1] if i + 1 < n else ""

        if not in_single and not in_double:
            # Comentário de linha --
            if ch == "-" and nxt == "-":
                i += 2
                while i < n and sql[i] != "\n":
                    i += 1
                out_clean.append(" ")
                out_masked.append(" ")
                continue
            # Comentário de bloco /* ... */
            if ch == "/" and nxt == "*":
                i += 2
                while i + 1 < n and not (sql[i] == "*" and sql[i + 1] == "/"):
                    i += 1
                i += 2
                out_clean.append(" ")
                out_masked.append(" ")
                continue
            # Dollar-quoting ($$ ou $tag$) — proibido em consultas MCP ad-hoc
            if ch == "$":
                raise QueryValidationError("Dollar-quoting ('$'/'$$') não é permitido em consultas MCP.")

        if ch == "'" and not in_double:
            if in_single and nxt == "'":
                out_clean.append("''")
                out_masked.append("  ")
                i += 2
                continue
            in_single = not in_single
            out_clean.append(ch)
            out_masked.append("'")
            i += 1
            continue

        if ch == '"' and not in_single:
            in_double = not in_double
            out_clean.append(ch)
            out_masked.append(ch)
            i += 1
            continue

        out_clean.append(ch)
        out_masked.append(" " if in_single else ch)
        i += 1

    if in_single or in_double:
        raise QueryValidationError("String ou identificador SQL não fechado na consulta.")

    return "".join(out_clean).strip(), "".join(out_masked).strip()


def validate_readonly_sql(sql: str) -> str:
    """Valida que a consulta é uma única instrução SELECT/WITH estritamente somente leitura."""
    if not sql or not sql.strip():
        raise QueryValidationError("Consulta SQL vazia.")

    cleaned, masked = _strip_sql_comments_and_literals(sql)
    cleaned = cleaned.rstrip()
    masked = masked.rstrip()

    # Permite no máximo um ponto-e-vírgula opcional ao final
    if cleaned.endswith(";"):
        cleaned = cleaned[:-1].rstrip()
        masked = masked[:-1].rstrip()

    if not cleaned:
        raise QueryValidationError("Consulta SQL vazia após remoção de comentários.")

    if ";" in masked:
        raise QueryValidationError("Múltiplas instruções SQL separadas por ';' não são permitidas.")

    tokens = [tok.upper() for tok in _WORD_RE.findall(masked)]
    if not tokens:
        raise QueryValidationError("Consulta SQL inválida.")

    if tokens[0] not in {"SELECT", "WITH"}:
        raise QueryValidationError(
            f"Apenas consultas SELECT ou WITH (CTE) somente leitura são permitidas (recebido: '{tokens[0]}')."
        )

    blocked = sorted(set(tokens) & FORBIDDEN_SQL_KEYWORDS)
    if blocked:
        raise QueryValidationError(
            f"Operação ou símbolo proibido em consulta somente leitura: {', '.join(blocked)}."
        )

    return cleaned


def _parse_ddl_catalog() -> dict[str, list[dict[str, Any]]]:
    """Extrai catálogo estruturado de tabelas, colunas e visões dos arquivos SQL oficiais."""
    catalog: dict[str, list[dict[str, Any]]] = {"core": [], "marts": []}

    for path in (SCHEMA_CORE_SQL, SCHEMA_MARTS_SQL):
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8")
        # Ignora partições individuais `fato_estban_agencia_y20XX` para manter o catálogo limpo
        for m in _CREATE_TABLE_RE.finditer(text):
            raw_kind = re.sub(r"\s+", " ", m.group(1).upper())
            schema_name = m.group(2).lower()
            obj_name = m.group(3).lower()
            if "_y20" in obj_name or obj_name.endswith("_default"):
                continue

            kind = (
                "materialized_view"
                if "MATERIALIZED" in raw_kind
                else "view"
                if "VIEW" in raw_kind
                else "table"
            )

            columns: list[dict[str, str]] = []
            if kind == "table":
                # Extrai bloco entre parênteses do CREATE TABLE
                start_paren = text.find("(", m.end())
                if start_paren != -1:
                    depth = 0
                    end_paren = -1
                    for idx in range(start_paren, len(text)):
                        if text[idx] == "(":
                            depth += 1
                        elif text[idx] == ")":
                            depth -= 1
                            if depth == 0:
                                end_paren = idx
                                break
                    if end_paren != -1:
                        body = text[start_paren + 1 : end_paren]
                        for line in body.splitlines():
                            stripped = line.strip()
                            if (
                                not stripped
                                or stripped.startswith("--")
                                or stripped.upper().startswith(("PRIMARY KEY", "FOREIGN KEY", "UNIQUE", "CHECK", "CONSTRAINT", "REFERENCES", ")"))
                            ):
                                continue
                            col_match = re.match(r"^([a-z_][a-z0-9_]*)\s+([A-Z0-9_(),\s]+?)(?:,|$|\s+(?:NOT|PRIMARY|REFERENCES|DEFAULT|UNIQUE|CHECK))", stripped)
                            if col_match:
                                columns.append(
                                    {
                                        "name": col_match.group(1),
                                        "type": re.sub(r"\s+", " ", col_match.group(2).strip()),
                                    }
                                )

            entry: dict[str, Any] = {
                "schema": schema_name,
                "name": obj_name,
                "fullName": f"{schema_name}.{obj_name}",
                "kind": kind,
                "sourceSql": path.relative_to(PROJECT_ROOT).as_posix(),
            }
            if columns:
                entry["columns"] = columns
            catalog.setdefault(schema_name, []).append(entry)

    return catalog


def _clean_libpq_url(url: str) -> str:
    cleaned = url.strip()
    if cleaned.startswith("postgresql+psycopg://"):
        return "postgresql://" + cleaned[len("postgresql+psycopg://") :]
    if cleaned.startswith("postgresql+psycopg2://"):
        return "postgresql://" + cleaned[len("postgresql+psycopg2://") :]
    if cleaned.startswith("postgres://"):
        return "postgresql://" + cleaned[len("postgres://") :]
    return cleaned


def _json_safe(val: Any) -> Any:
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    if isinstance(val, decimal.Decimal):
        return float(val)
    if isinstance(val, (datetime, date)):
        return val.isoformat()
    if isinstance(val, UUID):
        return str(val)
    if isinstance(val, bytes):
        return val.decode("utf-8", errors="replace")
    return str(val)


def _open_postgres_connection(database_url: str) -> tuple[str, Any]:
    """Abre conexão PostgreSQL usando psycopg v3 (preferencial) ou SQLAlchemy."""
    libpq_url = _clean_libpq_url(database_url)
    try:
        import psycopg  # type: ignore[import-not-found]

        conn = psycopg.connect(libpq_url, autocommit=False)
        return "psycopg", conn
    except ImportError:
        pass

    try:
        from sqlalchemy import create_engine

        engine = create_engine(database_url, pool_pre_ping=True, future=True)
        return "sqlalchemy", engine
    except ImportError as exc:
        raise DatabaseConfigurationError(
            'Driver PostgreSQL ausente. Instale `pip install "psycopg[binary]"`.'
        ) from exc


def describe_postgres_schema(
    *,
    schema: str | None = None,
    table: str | None = None,
    settings: DatabaseSettings | None = None,
) -> dict[str, Any]:
    """Descreve schemas `core` e `marts`, enriquecendo com estatísticas vivas se conectado."""
    cfg = settings or DatabaseSettings.from_env()
    catalog = _parse_ddl_catalog()

    target_schemas = [schema.lower()] if schema else ["core", "marts"]
    objects: list[dict[str, Any]] = []
    for sch in target_schemas:
        for obj in catalog.get(sch, []):
            if table and obj["name"] != table.lower() and obj["fullName"] != table.lower():
                continue
            objects.append(dict(obj))

    live_connected = False
    live_error: str | None = None
    recent_loads: list[dict[str, Any]] = []

    target_url = cfg.database_ro_url or cfg.database_url
    if target_url:
        try:
            driver, handle = _open_postgres_connection(target_url)
            try:
                live_stats: dict[str, int] = {}
                live_cols: dict[str, list[dict[str, str]]] = {}

                q_stats = """
                    SELECT schemaname || '.' || relname AS full_name, n_live_tup
                    FROM pg_stat_user_tables
                    WHERE schemaname IN ('core', 'marts')
                """
                q_cols = """
                    SELECT table_schema || '.' || table_name AS full_name,
                           column_name, data_type, is_nullable
                    FROM information_schema.columns
                    WHERE table_schema IN ('core', 'marts')
                    ORDER BY table_schema, table_name, ordinal_position
                """
                q_logs = """
                    SELECT batch_id, tabela_destino, linhas_carregadas, volume_brl, carregado_em
                    FROM core.etl_carga_log
                    ORDER BY carregado_em DESC
                    LIMIT 10
                """

                if driver == "psycopg":
                    with handle.cursor() as cur:
                        cur.execute("SET TRANSACTION READ ONLY")
                        cur.execute(q_stats)
                        for full_name, n_rows in cur.fetchall():
                            live_stats[str(full_name)] = int(n_rows or 0)
                        cur.execute(q_cols)
                        for full_name, col_name, dtype, nullable in cur.fetchall():
                            live_cols.setdefault(str(full_name), []).append(
                                {"name": str(col_name), "type": str(dtype), "nullable": nullable == "YES"}
                            )
                        try:
                            cur.execute(q_logs)
                            for r in cur.fetchall():
                                recent_loads.append(
                                    {
                                        "batchId": str(r[0]),
                                        "table": str(r[1]),
                                        "rowsLoaded": int(r[2]),
                                        "volumeBrl": _json_safe(r[3]),
                                        "loadedAt": _json_safe(r[4]),
                                    }
                                )
                        except Exception:
                            pass
                    handle.rollback()
                else:
                    from sqlalchemy import text

                    with handle.connect() as conn:
                        conn.execute(text("SET TRANSACTION READ ONLY"))
                        for full_name, n_rows in conn.execute(text(q_stats)).fetchall():
                            live_stats[str(full_name)] = int(n_rows or 0)
                        for full_name, col_name, dtype, nullable in conn.execute(text(q_cols)).fetchall():
                            live_cols.setdefault(str(full_name), []).append(
                                {"name": str(col_name), "type": str(dtype), "nullable": nullable == "YES"}
                            )
                        try:
                            for r in conn.execute(text(q_logs)).fetchall():
                                recent_loads.append(
                                    {
                                        "batchId": str(r[0]),
                                        "table": str(r[1]),
                                        "rowsLoaded": int(r[2]),
                                        "volumeBrl": _json_safe(r[3]),
                                        "loadedAt": _json_safe(r[4]),
                                    }
                                )
                        except Exception:
                            pass
                        conn.rollback()

                for obj in objects:
                    fn = obj["fullName"]
                    if fn in live_stats:
                        obj["estimatedRows"] = live_stats[fn]
                    if fn in live_cols:
                        obj["columns"] = live_cols[fn]
                live_connected = True
            finally:
                if driver == "psycopg":
                    handle.close()
                else:
                    handle.dispose()
        except Exception as exc:
            live_error = str(exc)

    return {
        "databaseConfigured": bool(target_url),
        "usingReadOnlyRole": bool(cfg.database_ro_url),
        "liveConnected": live_connected,
        "liveError": live_error,
        "defaultSchema": cfg.database_schema,
        "totalObjects": len(objects),
        "objects": objects,
        "recentLoads": recent_loads,
        "usageHint": (
            "Use `consultar_sql_postgres` com consultas SELECT/WITH sobre `core.*` "
            "(dados granulares normalizados) ou `marts.*` (visões materializadas analíticas)."
        ),
    }


def execute_readonly_sql(
    sql: str,
    *,
    limit: int = DEFAULT_MAX_ROWS,
    timeout_ms: int = DEFAULT_TIMEOUT_MS,
    settings: DatabaseSettings | None = None,
) -> dict[str, Any]:
    """Executa uma consulta SELECT/WITH somente leitura contra o PostgreSQL com guardrails."""
    validated_sql = validate_readonly_sql(sql)
    safe_limit = max(1, min(int(limit), HARD_MAX_ROWS))
    safe_timeout = max(1000, min(int(timeout_ms), MAX_TIMEOUT_MS))

    cfg = settings or DatabaseSettings.from_env()
    target_url = cfg.database_ro_url or cfg.database_url
    if not target_url:
        raise DatabaseConfigurationError(
            "DATABASE_URL não configurada no ambiente. Configure DATABASE_URL apontando para o "
            "PostgreSQL publicado (ou local) para executar consultas SQL ao vivo via MCP."
        )

    wrapped_sql = f"SELECT * FROM ({validated_sql}) AS _picd_mcp_q LIMIT {safe_limit + 1}"
    t0 = time.perf_counter()

    driver, handle = _open_postgres_connection(target_url)
    try:
        if driver == "psycopg":
            with handle.cursor() as cur:
                cur.execute("SET TRANSACTION READ ONLY")
                cur.execute(f"SET LOCAL statement_timeout = '{safe_timeout}ms'")
                cur.execute(wrapped_sql)
                col_names = [desc.name for desc in (cur.description or [])]
                fetched = cur.fetchall()
            handle.rollback()
        else:
            from sqlalchemy import text

            with handle.connect() as conn:
                conn.execute(text("SET TRANSACTION READ ONLY"))
                conn.execute(text(f"SET LOCAL statement_timeout = '{safe_timeout}ms'"))
                res = conn.execute(text(wrapped_sql))
                col_names = list(res.keys())
                fetched = res.fetchall()
                conn.rollback()
    finally:
        if driver == "psycopg":
            handle.close()
        else:
            handle.dispose()

    truncated = len(fetched) > safe_limit
    rows_raw = fetched[:safe_limit]
    rows = [
        {col: _json_safe(val) for col, val in zip(col_names, row)}
        for row in rows_raw
    ]

    return {
        "readOnly": True,
        "driver": driver,
        "columns": col_names,
        "rowCount": len(rows),
        "limitApplied": safe_limit,
        "truncated": truncated,
        "elapsedMs": int((time.perf_counter() - t0) * 1000),
        "rows": rows,
    }
