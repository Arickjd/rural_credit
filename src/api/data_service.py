"""Camada de serviço e parsing de parâmetros da API REST v1 de dados do PICD.

Desacopla a tradução de query params e tratamento de erros da camada de
transporte HTTP (Starlette), permitindo reuso e testes diretos sem servidor.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from src.db import (
    DatabaseConfigurationError,
    DatabaseConnectionError,
    DatabaseDependencyError,
    EstbanFilter,
    ExposicaoFilter,
    InstituicaoFilter,
    MunicipioFilter,
    ProdesFilter,
    QueryValidationError,
    RuralCreditRepository,
    get_repository,
)


def _parse_int(params: Mapping[str, str], key: str, default: int | None = None) -> int | None:
    raw = params.get(key)
    if raw is None or not str(raw).strip():
        return default
    try:
        return int(str(raw).strip())
    except ValueError as exc:
        raise QueryValidationError(f"Parâmetro '{key}' deve ser um número inteiro (recebido: '{raw}').") from exc


def _parse_float(params: Mapping[str, str], key: str, default: float | None = None) -> float | None:
    raw = params.get(key)
    if raw is None or not str(raw).strip():
        return default
    try:
        return float(str(raw).strip().replace(",", "."))
    except ValueError as exc:
        raise QueryValidationError(f"Parâmetro '{key}' deve ser numérico (recebido: '{raw}').") from exc


def _parse_bool(params: Mapping[str, str], key: str, default: bool | None = None) -> bool | None:
    raw = params.get(key)
    if raw is None or not str(raw).strip():
        return default
    low = str(raw).strip().lower()
    if low in {"1", "true", "sim", "yes", "s"}:
        return True
    if low in {"0", "false", "nao", "não", "no", "n"}:
        return False
    raise QueryValidationError(
        f"Parâmetro '{key}' deve ser booleano (true/false ou 1/0; recebido: '{raw}')."
    )


def _parse_csv(params: Mapping[str, str], key: str) -> tuple[str, ...]:
    raw = params.get(key)
    if raw is None or not str(raw).strip():
        return ()
    return tuple(part.strip() for part in str(raw).split(",") if part.strip())


def _error_response(exc: Exception) -> tuple[int, dict[str, Any]]:
    if isinstance(exc, QueryValidationError):
        return 400, {"error": str(exc), "code": "validation_error"}
    if isinstance(exc, (DatabaseConfigurationError, DatabaseDependencyError)):
        return 503, {"error": str(exc), "code": "database_unavailable"}
    if isinstance(exc, DatabaseConnectionError):
        return 503, {"error": str(exc), "code": "database_connection_error"}
    return 500, {"error": f"Erro interno na consulta: {exc}", "code": "internal_error"}


def _resolve_repo(repo: RuralCreditRepository | None) -> RuralCreditRepository:
    return repo if repo is not None else get_repository()


# ---------------------------------------------------------------------------
# Handlers independentes de framework HTTP
# ---------------------------------------------------------------------------


def handle_v1_health(repo: RuralCreditRepository | None = None) -> tuple[int, dict[str, Any]]:
    try:
        health = _resolve_repo(repo).health()
        status = 200 if health.ready else 503
        return status, {"apiVersion": "v1", **health.to_dict()}
    except Exception as exc:
        return _error_response(exc)


def handle_list_municipios(
    params: Mapping[str, str],
    repo: RuralCreditRepository | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        filtros = MunicipioFilter(
            uf=params.get("uf"),
            amazonia_legal=_parse_bool(params, "amazonia_legal", default=True),
            busca=params.get("busca") or params.get("q"),
            limit=_parse_int(params, "limit", default=100) or 100,
            offset=_parse_int(params, "offset", default=0) or 0,
        )
        page = _resolve_repo(repo).list_municipios(filtros)
        return 200, page.to_dict()
    except Exception as exc:
        return _error_response(exc)


def handle_get_municipio(
    id_municipio: str,
    params: Mapping[str, str] | None = None,
    repo: RuralCreditRepository | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        r = _resolve_repo(repo)
        mun = r.get_municipio(id_municipio)
        if mun is None:
            return 404, {
                "error": f"Município não encontrado para código IBGE '{id_municipio}'.",
                "code": "not_found",
            }
        payload: dict[str, Any] = {"municipio": mun.to_dict(), "backend": r.backend_name}
        if params and _parse_bool(params, "incluir_serie", default=False):
            exp = r.query_exposicao(
                ExposicaoFilter(
                    ano_inicio=2013,
                    ano_fim=2023,
                    id_municipio=mun.id_municipio,
                    limiar_km2=_parse_float(params, "limiar_km2", default=10.0) or 10.0,
                    order_by="ano",
                    order_desc=False,
                    limit=50,
                )
            )
            payload["serie"] = [item.to_dict() for item in exp.registros]
        return 200, payload
    except Exception as exc:
        return _error_response(exc)


def handle_query_prodes(
    params: Mapping[str, str],
    repo: RuralCreditRepository | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        ano = _parse_int(params, "ano")
        ano_inicio = _parse_int(params, "ano_inicio", default=ano)
        ano_fim = _parse_int(params, "ano_fim", default=ano)
        filtros = ProdesFilter(
            ano_inicio=ano_inicio,
            ano_fim=ano_fim,
            uf=params.get("uf"),
            id_municipio=params.get("id_municipio"),
            bioma=params.get("bioma"),
            min_incremento_km2=_parse_float(params, "min_incremento_km2"),
            order_by=params.get("order_by", "incremento_km2"),
            order_desc=bool(_parse_bool(params, "order_desc", default=True)),
            limit=_parse_int(params, "limit", default=100) or 100,
            offset=_parse_int(params, "offset", default=0) or 0,
        )
        page = _resolve_repo(repo).query_prodes(filtros)
        return 200, page.to_dict()
    except Exception as exc:
        return _error_response(exc)


def handle_query_prodes_anual(
    params: Mapping[str, str],
    repo: RuralCreditRepository | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        ano_inicio = _parse_int(params, "ano_inicio")
        ano_fim = _parse_int(params, "ano_fim")
        r = _resolve_repo(repo)
        rows = r.query_prodes_anual(ano_inicio=ano_inicio, ano_fim=ano_fim)
        return 200, {
            "total": len(rows),
            "meta": {"backend": r.backend_name},
            "registros": [row.to_dict() for row in rows],
        }
    except Exception as exc:
        return _error_response(exc)


def handle_query_estban(
    params: Mapping[str, str],
    repo: RuralCreditRepository | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        ano = _parse_int(params, "ano")
        ano_inicio = _parse_int(params, "ano_inicio", default=ano)
        ano_fim = _parse_int(params, "ano_fim", default=ano)
        filtros = EstbanFilter(
            ano_inicio=ano_inicio,
            ano_fim=ano_fim,
            uf=params.get("uf"),
            id_municipio=params.get("id_municipio"),
            apenas_com_saldo=bool(_parse_bool(params, "apenas_com_saldo", default=False)),
            order_by=params.get("order_by", "credito_rural_brl"),
            order_desc=bool(_parse_bool(params, "order_desc", default=True)),
            limit=_parse_int(params, "limit", default=100) or 100,
            offset=_parse_int(params, "offset", default=0) or 0,
        )
        page = _resolve_repo(repo).query_estban(filtros)
        return 200, page.to_dict()
    except Exception as exc:
        return _error_response(exc)


def handle_query_exposicao(
    params: Mapping[str, str],
    repo: RuralCreditRepository | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        ano = _parse_int(params, "ano")
        ano_inicio = _parse_int(params, "ano_inicio", default=ano if ano is not None else 2023)
        ano_fim = _parse_int(params, "ano_fim", default=ano if ano is not None else 2023)
        limiar_val = _parse_float(params, "limiar_km2", default=10.0)
        agrupar_por = _parse_csv(params, "agrupar_por")

        filtros = ExposicaoFilter(
            ano_inicio=ano_inicio,
            ano_fim=ano_fim,
            uf=params.get("uf"),
            id_municipio=params.get("id_municipio"),
            limiar_km2=10.0 if limiar_val is None else limiar_val,
            taxa_pct=_parse_float(params, "taxa_pct"),
            tipo_instituicao=params.get("tipo_instituicao", "todos").strip().lower(),  # type: ignore[arg-type]
            apenas_expostos=bool(_parse_bool(params, "apenas_expostos", default=False)),
            apenas_com_saldo=bool(_parse_bool(params, "apenas_com_saldo", default=False)),
            agrupar_por=agrupar_por,
            order_by=params.get("order_by", "credito_rural_brl"),
            order_desc=bool(_parse_bool(params, "order_desc", default=True)),
            limit=_parse_int(params, "limit", default=100) or 100,
            offset=_parse_int(params, "offset", default=0) or 0,
        )
        r = _resolve_repo(repo)
        if filtros.agrupar_por:
            page = r.query_exposicao_agregada(filtros)
        else:
            page = r.query_exposicao(filtros)
        return 200, page.to_dict()
    except Exception as exc:
        return _error_response(exc)


def handle_query_sensibilidade(
    params: Mapping[str, str],
    repo: RuralCreditRepository | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        ano = _parse_int(params, "ano", default=2023)
        assert ano is not None
        tipo = params.get("tipo_instituicao", "todos").strip().lower()
        raw_limiares = _parse_csv(params, "limiares_km2")
        if raw_limiares:
            try:
                limiares = tuple(float(v.replace(",", ".")) for v in raw_limiares)
            except ValueError as exc:
                raise QueryValidationError(
                    "Parâmetro 'limiares_km2' deve conter números separados por vírgula (ex.: 0,10,50)."
                ) from exc
        else:
            limiares = (0.0, 10.0, 50.0)

        r = _resolve_repo(repo)
        resumo = r.query_sensibilidade(
            ano=ano,
            uf=params.get("uf"),
            tipo_instituicao=tipo,  # type: ignore[arg-type]
            limiares_km2=limiares,
        )
        return 200, {"meta": {"backend": r.backend_name}, **resumo.to_dict()}
    except Exception as exc:
        return _error_response(exc)


def handle_query_instituicoes(
    params: Mapping[str, str],
    repo: RuralCreditRepository | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        ano = _parse_int(params, "ano")
        ano_inicio = _parse_int(params, "ano_inicio", default=ano)
        ano_fim = _parse_int(params, "ano_fim", default=ano)
        filtros = InstituicaoFilter(
            ano_inicio=ano_inicio,
            ano_fim=ano_fim,
            tipo_instituicao=params.get("tipo_instituicao", "todos").strip().lower(),  # type: ignore[arg-type]
            cnpj=params.get("cnpj"),
            limit=_parse_int(params, "limit", default=100) or 100,
            offset=_parse_int(params, "offset", default=0) or 0,
        )
        page = _resolve_repo(repo).query_instituicoes(filtros)
        return 200, page.to_dict()
    except Exception as exc:
        return _error_response(exc)
