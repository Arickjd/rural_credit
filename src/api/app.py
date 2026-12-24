"""Backend HTTP (Starlette/Uvicorn) da Plataforma Interativa PICD.

Expõe:
- ``GET  /api/health``               -> status do servidor, provedor IA e backend de dados
- ``POST /api/agent/plan``           -> traduz linguagem natural em ações validadas do dashboard
- ``GET  /v1/health``                -> saúde da camada de acesso a dados (``src.db``)
- ``GET  /v1/municipios``            -> catálogo territorial IBGE / Amazônia Legal
- ``GET  /v1/municipios/{codigo}``   -> detalhe e série temporal opcional de um município
- ``GET  /v1/prodes``                -> desmatamento municipal (PRODES/INPE)
- ``GET  /v1/prodes/anual``          -> série anual consolidada PRODES
- ``GET  /v1/estban``                -> saldos municipais de crédito rural (ESTBAN/BCB)
- ``GET  /v1/exposicao``             -> exposição do crédito rural ao desmatamento (com ``agrupar_por``)
- ``GET  /v1/sensibilidade``         -> matriz de sensibilidade sob múltiplos limiares PRODES
- ``GET  /v1/instituicoes``          -> ranking e exposição por banco (públicos vs. privados)
- ``GET/POST /mcp`` (e ``/api/mcp``) -> servidor MCP remoto (JSON-RPC 2.0 sobre HTTP) com acesso
                                        somente leitura ao PostgreSQL (``core.*`` / ``marts.*``),
                                        análises MDCR × ESTBAN × PRODES e LLM-Wiki

As rotas ``/v1/...`` também ficam acessíveis sob ``/api/v1/...`` para integração
direta com o proxy ``/api`` do frontend Vite em desenvolvimento.

Uso local:
    uvicorn src.api.app:app --reload --port 8000
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from collections.abc import AsyncIterator
import os
import secrets

from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from src.api.agent import generate_agent_plan, load_ai_config, plan_local_fallback
from src.api.data_routes import build_data_routes
from src.db import get_repository, reset_repository
from src.mcp_server import (
    MCP_TOOLS,
    PROTOCOL_VERSION as MCP_PROTOCOL_VERSION,
    SERVER_NAME as MCP_SERVER_NAME,
    SERVER_VERSION as MCP_SERVER_VERSION,
    handle_jsonrpc_message,
)
from src.wiki import get_wiki_store, reset_wiki_store


@asynccontextmanager
async def lifespan(_: Starlette) -> AsyncIterator[None]:
    try:
        yield
    finally:
        reset_repository()
        reset_wiki_store()


async def health(_: Request) -> JSONResponse:
    cfg = load_ai_config()
    try:
        db_health = get_repository().health().to_dict()
    except Exception as exc:
        db_health = {"backend": "unconfigured", "status": "error", "ready": False, "details": {"error": str(exc)}}

    try:
        wiki_idx = get_wiki_store().get_index_payload()
        wiki_info = {
            "ready": wiki_idx["totalPages"] > 0,
            "totalPages": wiki_idx["totalPages"],
            "totalGraphEdges": wiki_idx["totalGraphEdges"],
        }
    except Exception as exc:
        wiki_info = {"ready": False, "error": str(exc)}

    return JSONResponse(
        {
            "ok": True,
            "aiConfigured": cfg.configured,
            "model": cfg.model if cfg.configured else "local-parser",
            "providerHost": cfg.host if cfg.configured else "local",
            "database": db_health,
            "wiki": wiki_info,
        }
    )


async def wiki_index(_: Request) -> JSONResponse:
    return JSONResponse(get_wiki_store().get_index_payload())


async def wiki_search(request: Request) -> JSONResponse:
    query = request.query_params.get("q", "").strip()
    if not query:
        return JSONResponse({"error": "Parâmetro de query 'q' obrigatório."}, status_code=400)
    try:
        top_k = max(1, min(int(request.query_params.get("top_k", "4")), 10))
    except ValueError:
        return JSONResponse({"error": "Parâmetro 'top_k' deve ser inteiro."}, status_code=400)
    hits = get_wiki_store().search(query, top_k=top_k, expand_links=True)
    return JSONResponse({"query": query, "totalResultados": len(hits), "resultados": [h.to_dict() for h in hits]})


async def wiki_page(request: Request) -> JSONResponse:
    slug = str(request.path_params.get("slug", "")).strip()
    page = get_wiki_store().get_page(slug)
    if page is None:
        return JSONResponse({"error": f"Página da wiki não encontrada: '{slug}'."}, status_code=404)
    return JSONResponse(page.to_full_dict())


async def wiki_lint(_: Request) -> JSONResponse:
    report = get_wiki_store().lint()
    return JSONResponse(report.to_dict(), status_code=200 if report.ok else 422)


def _build_wiki_routes(prefix: str) -> list[Route]:
    base = prefix.rstrip("/")
    return [
        Route(f"{base}/wiki/index", wiki_index, methods=["GET"]),
        Route(f"{base}/wiki/search", wiki_search, methods=["GET"]),
        Route(f"{base}/wiki/page/{{slug:str}}", wiki_page, methods=["GET"]),
        Route(f"{base}/wiki/lint", wiki_lint, methods=["GET"]),
    ]


def _parse_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "*").strip()
    if not raw or raw == "*":
        return ["*"]
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def _check_mcp_auth(request: Request) -> JSONResponse | None:
    expected = os.getenv("MCP_AUTH_TOKEN", "").strip()
    if not expected:
        return None
    auth_header = request.headers.get("authorization", "").strip()
    token = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""
    if not token or not secrets.compare_digest(token, expected):
        return JSONResponse(
            {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32001, "message": "Não autorizado. Informe Authorization: Bearer <MCP_AUTH_TOKEN>."},
            },
            status_code=401,
        )
    return None


async def mcp_info(_: Request) -> JSONResponse:
    """Metadados de descoberta do endpoint MCP remoto (JSON-RPC 2.0 sobre HTTP)."""
    return JSONResponse(
        {
            "server": MCP_SERVER_NAME,
            "version": MCP_SERVER_VERSION,
            "protocolVersion": MCP_PROTOCOL_VERSION,
            "transport": "streamable-http",
            "authRequired": bool(os.getenv("MCP_AUTH_TOKEN", "").strip()),
            "toolsCount": len(MCP_TOOLS),
            "tools": [t["name"] for t in MCP_TOOLS],
        }
    )


async def mcp_delete(_: Request) -> Response:
    """Encerramento de sessão Streamable HTTP MCP (stateless)."""
    return Response(status_code=204)


async def mcp_rpc(request: Request) -> Response:
    """Endpoint MCP remoto (JSON-RPC 2.0) compatível com requisições unitárias e em lote."""
    auth_err = _check_mcp_auth(request)
    if auth_err is not None:
        return auth_err

    try:
        payload = await request.json()
    except Exception:
        return JSONResponse(
            {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": "JSON inválido no corpo da requisição MCP."},
            },
            status_code=400,
        )

    if isinstance(payload, list):
        responses = []
        for item in payload:
            if isinstance(item, dict):
                resp = handle_jsonrpc_message(item)
                if resp is not None:
                    responses.append(resp)
            else:
                responses.append(
                    {
                        "jsonrpc": "2.0",
                        "id": None,
                        "error": {"code": -32600, "message": "Item inválido no lote JSON-RPC."},
                    }
                )
        if not responses:
            return Response(status_code=202)
        return JSONResponse(responses)

    if not isinstance(payload, dict):
        return JSONResponse(
            {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32600, "message": "Requisição JSON-RPC deve ser um objeto ou lista."},
            },
            status_code=400,
        )

    resp = handle_jsonrpc_message(payload)
    if resp is None:
        return Response(status_code=202)
    return JSONResponse(resp)


async def agent_plan(request: Request) -> JSONResponse:
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"error": "JSON inválido no corpo da requisição."}, status_code=400)

    message = str(body.get("message", "")).strip()
    if not message:
        return JSONResponse({"error": "Campo 'message' obrigatório."}, status_code=400)

    state = body.get("state") if isinstance(body.get("state"), dict) else {}
    history = body.get("history") if isinstance(body.get("history"), list) else []
    session_id = body.get("sessionId") if isinstance(body.get("sessionId"), str) else None

    try:
        plan = await generate_agent_plan(
            message=message, state=state, history=history, session_id=session_id
        )
        return JSONResponse(plan.model_dump())
    except Exception as exc:
        # Fallback resiliente para nunca quebrar a demonstração se o gateway oscilar
        fallback = plan_local_fallback(message=message, state=state)
        data = fallback.model_dump()
        data["warning"] = f"Fallback local acionado ({type(exc).__name__}: {exc})"
        return JSONResponse(data)


routes = [
    Route("/health", health, methods=["GET"]),
    Route("/api/health", health, methods=["GET"]),
    Route("/api/agent/plan", agent_plan, methods=["POST"]),
    Route("/mcp", mcp_info, methods=["GET"]),
    Route("/mcp", mcp_rpc, methods=["POST"]),
    Route("/mcp", mcp_delete, methods=["DELETE"]),
    Route("/api/mcp", mcp_info, methods=["GET"]),
    Route("/api/mcp", mcp_rpc, methods=["POST"]),
    Route("/api/mcp", mcp_delete, methods=["DELETE"]),
    *build_data_routes("/v1"),
    *build_data_routes("/api/v1"),
    *_build_wiki_routes("/v1"),
    *_build_wiki_routes("/api/v1"),
]

middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=_parse_cors_origins(),
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Accept", "Authorization", "Mcp-Session-Id", "X-Requested-With"],
        expose_headers=["Mcp-Session-Id"],
    )
]

app = Starlette(debug=False, routes=routes, middleware=middleware, lifespan=lifespan)
