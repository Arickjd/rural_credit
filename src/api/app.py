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

As rotas ``/v1/...`` também ficam acessíveis sob ``/api/v1/...`` para integração
direta com o proxy ``/api`` do frontend Vite em desenvolvimento.

Uso local:
    uvicorn src.api.app:app --reload --port 8000
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from collections.abc import AsyncIterator

from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from src.api.agent import generate_agent_plan, load_ai_config, plan_local_fallback
from src.api.data_routes import build_data_routes
from src.db import get_repository, reset_repository


@asynccontextmanager
async def lifespan(_: Starlette) -> AsyncIterator[None]:
    try:
        yield
    finally:
        reset_repository()


async def health(_: Request) -> JSONResponse:
    cfg = load_ai_config()
    try:
        db_health = get_repository().health().to_dict()
    except Exception as exc:
        db_health = {"backend": "unconfigured", "status": "error", "ready": False, "details": {"error": str(exc)}}

    return JSONResponse(
        {
            "ok": True,
            "aiConfigured": cfg.configured,
            "model": cfg.model if cfg.configured else "local-parser",
            "providerHost": cfg.host if cfg.configured else "local",
            "database": db_health,
        }
    )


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
    Route("/api/health", health, methods=["GET"]),
    Route("/api/agent/plan", agent_plan, methods=["POST"]),
    *build_data_routes("/v1"),
    *build_data_routes("/api/v1"),
]

middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )
]

app = Starlette(debug=False, routes=routes, middleware=middleware, lifespan=lifespan)
