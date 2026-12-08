"""Rotas HTTP Starlette da API REST v1 de acesso à base analítica do PICD.

Endpoints expostos sob ``/v1/...`` (e espelhados sob ``/api/v1/...`` para o proxy
de desenvolvimento do Vite):

- ``GET /v1/health``
- ``GET /v1/municipios``
- ``GET /v1/municipios/{id_municipio}``
- ``GET /v1/prodes``
- ``GET /v1/prodes/anual``
- ``GET /v1/estban``
- ``GET /v1/exposicao``
- ``GET /v1/sensibilidade``
- ``GET /v1/instituicoes``
"""

from __future__ import annotations

from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from src.api.data_service import (
    handle_get_municipio,
    handle_list_municipios,
    handle_query_estban,
    handle_query_exposicao,
    handle_query_instituicoes,
    handle_query_prodes,
    handle_query_prodes_anual,
    handle_query_sensibilidade,
    handle_v1_health,
)


async def v1_health(_: Request) -> JSONResponse:
    status, payload = handle_v1_health()
    return JSONResponse(payload, status_code=status)


async def v1_list_municipios(request: Request) -> JSONResponse:
    status, payload = handle_list_municipios(request.query_params)
    return JSONResponse(payload, status_code=status)


async def v1_get_municipio(request: Request) -> JSONResponse:
    code = request.path_params["id_municipio"]
    status, payload = handle_get_municipio(code, request.query_params)
    return JSONResponse(payload, status_code=status)


async def v1_query_prodes(request: Request) -> JSONResponse:
    status, payload = handle_query_prodes(request.query_params)
    return JSONResponse(payload, status_code=status)


async def v1_query_prodes_anual(request: Request) -> JSONResponse:
    status, payload = handle_query_prodes_anual(request.query_params)
    return JSONResponse(payload, status_code=status)


async def v1_query_estban(request: Request) -> JSONResponse:
    status, payload = handle_query_estban(request.query_params)
    return JSONResponse(payload, status_code=status)


async def v1_query_exposicao(request: Request) -> JSONResponse:
    status, payload = handle_query_exposicao(request.query_params)
    return JSONResponse(payload, status_code=status)


async def v1_query_sensibilidade(request: Request) -> JSONResponse:
    status, payload = handle_query_sensibilidade(request.query_params)
    return JSONResponse(payload, status_code=status)


async def v1_query_instituicoes(request: Request) -> JSONResponse:
    status, payload = handle_query_instituicoes(request.query_params)
    return JSONResponse(payload, status_code=status)


def build_data_routes(prefix: str = "/v1") -> list[Route]:
    p = prefix.rstrip("/")
    return [
        Route(f"{p}/health", v1_health, methods=["GET"]),
        Route(f"{p}/municipios", v1_list_municipios, methods=["GET"]),
        Route(f"{p}/municipios/{{id_municipio}}", v1_get_municipio, methods=["GET"]),
        Route(f"{p}/prodes", v1_query_prodes, methods=["GET"]),
        Route(f"{p}/prodes/anual", v1_query_prodes_anual, methods=["GET"]),
        Route(f"{p}/estban", v1_query_estban, methods=["GET"]),
        Route(f"{p}/exposicao", v1_query_exposicao, methods=["GET"]),
        Route(f"{p}/sensibilidade", v1_query_sensibilidade, methods=["GET"]),
        Route(f"{p}/instituicoes", v1_query_instituicoes, methods=["GET"]),
    ]
