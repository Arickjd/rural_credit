"""Servidor MCP (Model Context Protocol — JSON-RPC 2.0 sobre stdio) do PICD.

Expõe diretamente a camada de dados (``src.db``), as análises integradas
MDCR × ESTBAN × PRODES (Pareto, sensibilidade, finalidade, produtos, porte,
cooperativas, fontes livres/LCA e biomas) e a base documental do projeto para
qualquer cliente MCP (Antigravity, Claude Desktop, Cursor, VS Code etc.).

Execução (stdio):
    python -m src.mcp_server

Teste rápido via linha de comando:
    python -m src.mcp_server --list-tools
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

from src.api.data_service import (
    handle_analytics_comparacao,
    handle_analytics_finalidade,
    handle_analytics_fontes_biomas,
    handle_analytics_instituicoes_mdcr,
    handle_analytics_pareto,
    handle_analytics_porte,
    handle_query_exposicao,
)
from src.db import get_repository
from src.db.postgres_mcp import describe_postgres_schema, execute_readonly_sql
from src.wiki import get_wiki_store

PROJECT_ROOT = Path(__file__).resolve().parents[1]
SERVER_NAME = "picd-amazonia-legal"
SERVER_VERSION = "0.3.0"
PROTOCOL_VERSION = "2024-11-05"

WIKI_DOCS: list[tuple[str, str, Path]] = [
    ("picd://manual", "Manual de Utilização e Metodologia (PRODES e ESTBAN)", PROJECT_ROOT / "MANUAL.md"),
    ("picd://dicionario-dados", "Dicionário Técnico das Bases Parquet", PROJECT_ROOT / "docs" / "dicionario_dados.md"),
    ("picd://referencias", "Guia Cronológico da Literatura e Normas CMN", PROJECT_ROOT / "references" / "README.md"),
    ("picd://postgres/modelagem", "Modelagem Relacional PostgreSQL (core + marts)", PROJECT_ROOT / "docs" / "modelagem_postgres.md"),
    ("picd://postgres/schema-core", "DDL PostgreSQL — Schema Relacional core (11 dims + 8 fatos)", PROJECT_ROOT / "sql" / "04_schema_core_postgres.sql"),
    ("picd://postgres/schema-marts", "DDL PostgreSQL — Materialized Views Analíticas marts", PROJECT_ROOT / "sql" / "05_marts_views_postgres.sql"),
]


def _norm(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text.lower())
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def _search_wiki(query: str, top_k: int = 4) -> dict[str, Any]:
    k = max(1, min(top_k, 10))
    wiki_hits = get_wiki_store().search(query, top_k=k, expand_links=True)
    if wiki_hits:
        return {
            "query": query,
            "engine": "llm-wiki",
            "totalResultados": len(wiki_hits),
            "trechos": [
                {
                    "slug": h.slug,
                    "fonte": h.path,
                    "secao": h.title,
                    "tipo": h.page_type,
                    "matchedVia": h.matched_via,
                    "score": round(h.score, 2),
                    "outlinks": h.outlinks,
                    "backlinks": h.backlinks,
                    "sources": h.sources,
                    "conteudo": h.excerpt,
                }
                for h in wiki_hits
            ],
        }

    # Fallback para documentos técnicos brutos quando não houver match na wiki compilada
    tokens = [t for t in re.findall(r"[a-z0-9]+", _norm(query)) if len(t) > 2]
    scored: list[tuple[int, str, str, str]] = []

    for uri, title, path in WIKI_DOCS:
        if not path.exists():
            continue
        raw = path.read_text(encoding="utf-8")
        secao = title
        buf: list[str] = []

        def flush_section(sec_name: str, lines: list[str]) -> None:
            body = "\n".join(lines).strip()
            if len(body) < 30:
                return
            norm_body = _norm(sec_name + " " + body)
            score = sum(norm_body.count(tok) for tok in tokens) if tokens else 1
            if score > 0:
                scored.append((score, path.relative_to(PROJECT_ROOT).as_posix(), sec_name, body[:900]))

        for line in raw.splitlines():
            if re.match(r"^#{1,3}\s+", line):
                flush_section(secao, buf)
                buf = []
                secao = re.sub(r"^#{1,3}\s+", "", line).strip()
            else:
                buf.append(line)
        flush_section(secao, buf)

    scored.sort(key=lambda item: item[0], reverse=True)
    return {
        "query": query,
        "engine": "raw-docs-fallback",
        "totalResultados": len(scored),
        "trechos": [
            {"fonte": src, "secao": sec, "score": sc, "conteudo": txt}
            for sc, src, sec, txt in scored[:k]
        ],
    }


# ---------------------------------------------------------------------------
# Definição oficial das ferramentas MCP (tools/list)
# ---------------------------------------------------------------------------

MCP_TOOLS: list[dict[str, Any]] = [
    {
        "name": "query_exposicao_municipal",
        "description": (
            "Consulta a exposição territorial municipal do crédito rural (ESTBAN/BCB × PRODES/INPE) "
            "na Amazônia Legal (2013–2023), com filtros por UF, intervalo de anos, limiar de desmatamento "
            "(km² ou % da área), tipo de banco (todos/publico/privado) e agrupamento dinâmico."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "ano_inicio": {"type": "integer", "description": "Ano inicial (2013–2023)", "default": 2023},
                "ano_fim": {"type": "integer", "description": "Ano final (2013–2023)", "default": 2023},
                "uf": {"type": "string", "description": "Sigla da UF (ex.: PA, MT, AM, MA, RO)"},
                "id_municipio": {"type": "string", "description": "Código IBGE de 7 dígitos"},
                "limiar_km2": {"type": "number", "description": "Limiar de incremento PRODES em km²/ano (0, 10, 50...)", "default": 10},
                "taxa_pct": {"type": "number", "description": "Critério relativo opcional: % da área desmatada"},
                "tipo_instituicao": {"type": "string", "enum": ["todos", "publico", "privado"], "default": "todos"},
                "apenas_expostos": {"type": "boolean", "default": False},
                "agrupar_por": {"type": "string", "description": "Dimensões separadas por vírgula: ano, uf, exposto_flag"},
                "limit": {"type": "integer", "default": 20},
            },
        },
    },
    {
        "name": "comparar_limiares_estban_mdcr",
        "description": (
            "Retorna a matriz completa de sensibilidade com 7 critérios de desmatamento recente "
            "(>0, >=1, >=10, >=25, >=50 km², >=0,25% área municipal e janela móvel 3 anos >=10 km²), "
            "comparando MDCR (fluxo no empreendimento, 769 mun.) vs. ESTBAN (estoque na agência, 427 mun.) "
            "e a referência da CPI/PUC-Rio (36% no CAR), além da série anual 2014–2023."
        ),
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "consultar_curva_pareto",
        "description": (
            "Retorna a Curva de Pareto de concentração espacial entre os 772 municípios da Amazônia Legal "
            "(2014–2023), marcos Top 10 / 25 / 50 / 100 / 200 e o ranking dos municípios líderes tanto "
            "em crédito MDCR exposto (>= 10 km²) quanto em desmatamento PRODES (km²)."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "top_n": {
                    "type": "integer",
                    "description": "Quantidade de municípios no ranking (1 a 15)",
                    "default": 15,
                }
            },
        },
    },
    {
        "name": "analisar_finalidade_produtos",
        "description": (
            "Retorna a variação da exposição do crédito rural (MDCR 2014–2023) por Finalidade "
            "(Custeio, Investimento, Comercialização, Industrialização), por Atividade (Agrícola vs. Pecuária) "
            "e o ranking dos principais produtos financiados em Custeio (Top 8) e Investimento (Top 10)."
        ),
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "analisar_porte_produtor",
        "description": (
            "Retorna a exposição municipal por porte/enquadramento de programa (Pronaf Familiar, "
            "Pronamp Médio, Linhas Verdes ABC/Renovagro, Empresarial Sem Programa e Outros Empresariais) "
            "e a distribuição de contratos vs. volume por faixa de valor nas 9 UFs."
        ),
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "analisar_instituicoes_cooperativas",
        "description": (
            "Combina a exposição municipal por banco na ESTBAN (bancos públicos vs. privados) com "
            "a estrutura de mercado do MDCR nas 9 UFs (2013–2023), revelando a participação e evolução "
            "das Cooperativas e Bancos Cooperativos (ausentes no balancete por agência da ESTBAN)."
        ),
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "analisar_fontes_lca_biomas",
        "description": (
            "Retorna a reconciliação auditada (100% do volume) de Fontes Controladas/Equalizadas vs. "
            "Não Controladas/Livres e LCA (relevante para a brecha regulatória da Res. CMN 5.193/2024) "
            "ao longo de 2014–2023, e a assimetria entre Bioma Amazônia e Bioma Cerrado na Amazônia Legal."
        ),
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "consultar_wiki",
        "description": (
            "Pesquisa na base compilada LLM-Wiki do PICD (conceitos, entidades, literatura e sínteses) "
            "para responder dúvidas metodológicas, regulatórias e de limitações."
        ),
        "inputSchema": {
            "type": "object",
            "required": ["query"],
            "properties": {
                "query": {"type": "string", "description": "Termos de busca (ex.: 'CMN 5.193 LCA', 'falacia ecologica', 'ciclo PRODES')"},
                "top_k": {"type": "integer", "default": 4},
            },
        },
    },
    {
        "name": "descrever_schema_postgres",
        "description": (
            "Inspeciona o catálogo relacional PostgreSQL do PICD: schema `core` (11 dimensões normalizadas, "
            "8 tabelas fato granulares de PRODES, ESTBAN e MDCR, além de `etl_carga_log`) e schema `marts` "
            "(6 Materialized Views + `vw_exposicao_municipal`). Enriquecido com contagens vivas quando conectado."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "schema": {
                    "type": "string",
                    "enum": ["core", "marts"],
                    "description": "Filtrar por schema específico (`core` ou `marts`).",
                },
                "table": {
                    "type": "string",
                    "description": "Nome da tabela ou visão para detalhar (ex.: `fato_mdcr_produto_municipio`).",
                },
            },
        },
    },
    {
        "name": "consultar_sql_postgres",
        "description": (
            "Executa uma consulta SQL estritamente somente leitura (`SELECT` ou `WITH`) contra o banco "
            "PostgreSQL publicado (`core.*` e `marts.*`), com proteção de transação READ ONLY, timeout de 8s "
            "e limite máximo de 200 linhas. Chame `descrever_schema_postgres` antes para conhecer colunas e chaves."
        ),
        "inputSchema": {
            "type": "object",
            "required": ["sql"],
            "properties": {
                "sql": {
                    "type": "string",
                    "description": "Consulta SQL SELECT/WITH somente leitura (sem DDL/DML e sem múltiplos comandos).",
                },
                "limit": {
                    "type": "integer",
                    "description": "Máximo de linhas retornadas (1 a 200; padrão 100).",
                    "default": 100,
                },
            },
        },
    },
]


def call_tool(name: str, arguments: dict[str, Any] | None = None) -> dict[str, Any]:
    """Executa uma ferramenta MCP e retorna o dicionário estruturado de resposta."""
    args = arguments or {}

    if name == "query_exposicao_municipal":
        str_params = {
            k: ("true" if v is True else "false" if v is False else str(v))
            for k, v in args.items()
            if v is not None
        }
        status, payload = handle_query_exposicao(str_params, get_repository())
        if status >= 400:
            raise ValueError(payload.get("error", "Erro ao consultar exposição municipal."))
        return payload

    if name == "comparar_limiares_estban_mdcr":
        status, payload = handle_analytics_comparacao()
        if status >= 400:
            raise ValueError(payload.get("error", "Erro ao consultar comparação MDCR × ESTBAN."))
        return payload

    if name == "consultar_curva_pareto":
        top_n = args.get("top_n", 15)
        status, payload = handle_analytics_pareto({"top_n": str(top_n)})
        if status >= 400:
            raise ValueError(payload.get("error", "Erro ao consultar curva de Pareto."))
        return payload

    if name == "analisar_finalidade_produtos":
        status, payload = handle_analytics_finalidade()
        if status >= 400:
            raise ValueError(payload.get("error", "Erro ao consultar finalidades e produtos."))
        return payload

    if name == "analisar_porte_produtor":
        status, payload = handle_analytics_porte()
        if status >= 400:
            raise ValueError(payload.get("error", "Erro ao consultar porte do produtor."))
        return payload

    if name == "analisar_instituicoes_cooperativas":
        status, payload = handle_analytics_instituicoes_mdcr()
        if status >= 400:
            raise ValueError(payload.get("error", "Erro ao consultar instituições e cooperativas."))
        return payload

    if name == "analisar_fontes_lca_biomas":
        status, payload = handle_analytics_fontes_biomas()
        if status >= 400:
            raise ValueError(payload.get("error", "Erro ao consultar fontes LCA e biomas."))
        return payload

    if name == "consultar_wiki":
        query = str(args.get("query", "")).strip()
        if not query:
            raise ValueError("O parâmetro 'query' é obrigatório para consultar_wiki.")
        return _search_wiki(query, top_k=int(args.get("top_k", 4)))

    if name == "descrever_schema_postgres":
        schema = str(args["schema"]).strip() if args.get("schema") else None
        table = str(args["table"]).strip() if args.get("table") else None
        return describe_postgres_schema(schema=schema, table=table)

    if name == "consultar_sql_postgres":
        sql = str(args.get("sql", "")).strip()
        if not sql:
            raise ValueError("O parâmetro 'sql' é obrigatório para consultar_sql_postgres.")
        limit = int(args.get("limit", 100))
        return execute_readonly_sql(sql, limit=limit)

    raise KeyError(f"Ferramenta MCP desconhecida: '{name}'")


def list_resources() -> list[dict[str, Any]]:
    resources = [
        {
            "uri": uri,
            "name": title,
            "mimeType": "text/sql" if path.suffix == ".sql" else "text/markdown",
            "description": f"Artefato auditado do repositório ({path.name})",
        }
        for uri, title, path in WIKI_DOCS
        if path.exists()
    ]
    wiki = get_wiki_store()
    index_path = wiki.wiki_dir / "index.md"
    if index_path.exists():
        resources.append(
            {
                "uri": "picd://wiki/index",
                "name": "LLM Wiki — Índice Mestre",
                "mimeType": "text/markdown",
                "description": "Mapa de navegação da LLM Wiki (wiki/index.md)",
            }
        )
    for p in wiki.list_pages():
        resources.append(
            {
                "uri": f"picd://wiki/{p['slug']}",
                "name": f"LLM Wiki [{p['type']}] — {p['title']}",
                "mimeType": "text/markdown",
                "description": f"Página compilada da LLM Wiki ({p['path']})",
            }
        )
    return resources


def read_resource(uri: str) -> dict[str, Any]:
    for doc_uri, _title, path in WIKI_DOCS:
        if doc_uri == uri and path.exists():
            return {
                "contents": [
                    {
                        "uri": doc_uri,
                        "mimeType": "text/sql" if path.suffix == ".sql" else "text/markdown",
                        "text": path.read_text(encoding="utf-8"),
                    }
                ]
            }

    if uri.startswith("picd://wiki/"):
        slug = uri.removeprefix("picd://wiki/").strip()
        wiki = get_wiki_store()
        if slug == "index" and (wiki.wiki_dir / "index.md").exists():
            return {
                "contents": [
                    {
                        "uri": uri,
                        "mimeType": "text/markdown",
                        "text": (wiki.wiki_dir / "index.md").read_text(encoding="utf-8"),
                    }
                ]
            }
        page = wiki.get_page(slug)
        if page is not None:
            return {
                "contents": [
                    {
                        "uri": uri,
                        "mimeType": "text/markdown",
                        "text": page.body,
                    }
                ]
            }

    raise KeyError(f"Recurso MCP não encontrado: '{uri}'")


def handle_jsonrpc_message(msg: dict[str, Any]) -> dict[str, Any] | None:
    """Processa uma mensagem JSON-RPC 2.0 do protocolo MCP (retorna None para notificações)."""
    method = msg.get("method")
    req_id = msg.get("id")
    params = msg.get("params") or {}

    # Notificações (sem id) não exigem resposta
    if req_id is None:
        return None

    try:
        if method == "initialize":
            result = {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {
                    "tools": {"listChanged": False},
                    "resources": {"subscribe": False, "listChanged": False},
                },
                "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
            }
        elif method == "ping":
            result = {}
        elif method == "tools/list":
            result = {"tools": MCP_TOOLS}
        elif method == "tools/call":
            tool_name = str(params.get("name", ""))
            tool_args = params.get("arguments") if isinstance(params.get("arguments"), dict) else {}
            try:
                data = call_tool(tool_name, tool_args)
                result = {
                    "content": [
                        {"type": "text", "text": json.dumps(data, ensure_ascii=False, indent=2)}
                    ],
                    "isError": False,
                }
            except Exception as exc:
                result = {
                    "content": [{"type": "text", "text": f"Erro ao executar '{tool_name}': {exc}"}],
                    "isError": True,
                }
        elif method == "resources/list":
            result = {"resources": list_resources()}
        elif method == "resources/read":
            uri = str(params.get("uri", ""))
            result = read_resource(uri)
        else:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {"code": -32601, "message": f"Método não suportado: {method}"},
            }

        return {"jsonrpc": "2.0", "id": req_id, "result": result}
    except KeyError as exc:
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32602, "message": str(exc)},
        }
    except Exception as exc:
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32603, "message": f"Erro interno MCP: {exc}"},
        }


def run_stdio_server() -> None:
    """Loop principal MCP sobre stdin/stdout (1 mensagem JSON-RPC por linha)."""
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            err = {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": "JSON inválido recebido no stdio."},
            }
            sys.stdout.write(json.dumps(err, ensure_ascii=False) + "\n")
            sys.stdout.flush()
            continue

        resp = handle_jsonrpc_message(msg)
        if resp is not None:
            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()


def main() -> None:
    parser = argparse.ArgumentParser(description="Servidor MCP (stdio) da plataforma PICD.")
    parser.add_argument(
        "--list-tools",
        action="store_true",
        help="Lista todas as ferramentas MCP disponíveis e sai.",
    )
    args = parser.parse_args()

    if args.list_tools:
        for t in MCP_TOOLS:
            print(f"- {t['name']}: {t['description']}")
        return

    run_stdio_server()


if __name__ == "__main__":
    main()
