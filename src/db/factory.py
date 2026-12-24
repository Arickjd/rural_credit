"""Fábrica e gerenciamento do singleton de repositório da camada ``src.db``."""

from __future__ import annotations

import importlib.util
from pathlib import Path

from src.db.config import DatabaseSettings
from src.db.errors import DatabaseConfigurationError
from src.db.json_mart import JsonMartRepository
from src.db.parquet import ParquetRepository
from src.db.postgres import PostgresRepository
from src.db.repository import RuralCreditRepository

_DEFAULT_REPO: RuralCreditRepository | None = None


def _parquet_available(marts_dir: Path) -> bool:
    if importlib.util.find_spec("pandas") is None or importlib.util.find_spec("pyarrow") is None:
        return False
    required = (
        marts_dir / "prodes_amazonia_legal_municipal.parquet",
        marts_dir / "prodes_amazonia_legal_anual.parquet",
        marts_dir / "estban_amazonia_legal_municipal.parquet",
        marts_dir / "estban_amazonia_legal_instituicoes.parquet",
    )
    return all(p.exists() for p in required)


def create_repository(settings: DatabaseSettings | None = None) -> RuralCreditRepository:
    """Instancia o adaptador adequado conforme ``DatabaseSettings``.

    Ordem de resolução quando ``backend == "auto"``:
    1. ``postgres`` — se ``DATABASE_URL`` estiver configurada;
    2. ``parquet`` — se ``pandas``/``pyarrow`` e os arquivos ``data/marts/*.parquet`` existirem;
    3. ``json`` — fallback leve sobre ``front/public/data/*.json`` (zero dependências).
    """
    cfg = settings or DatabaseSettings.from_env()

    if cfg.backend == "postgres":
        return PostgresRepository.from_settings(cfg)

    if cfg.backend == "parquet":
        return ParquetRepository(marts_dir=cfg.marts_dir)

    if cfg.backend == "json":
        return JsonMartRepository(
            public_data_dir=cfg.public_data_dir,
            geo_dir=cfg.geo_dir,
        )

    # Modo "auto": prioriza PostgreSQL quando conectado e populado; caso contrário
    # degrada automaticamente para Parquet/JSON (ex.: primeiro deploy antes do COPY inicial).
    if cfg.database_url:
        pg_repo = PostgresRepository.from_settings(cfg)
        pg_health = pg_repo.health()
        if pg_health.ready and pg_health.details.get("populated"):
            return pg_repo
        pg_repo.close()
    if _parquet_available(cfg.marts_dir):
        return ParquetRepository(marts_dir=cfg.marts_dir)
    if (cfg.public_data_dir / "prodes_amazonia_legal.json").exists():
        return JsonMartRepository(
            public_data_dir=cfg.public_data_dir,
            geo_dir=cfg.geo_dir,
        )
    if cfg.database_url:
        return PostgresRepository.from_settings(cfg)

    raise DatabaseConfigurationError(
        "Nenhuma fonte de dados disponível. Configure DATABASE_URL (PostgreSQL), "
        "gere os marts em data/marts/ ou verifique front/public/data/."
    )


def get_repository() -> RuralCreditRepository:
    """Retorna a instância compartilhada do repositório ativo."""
    global _DEFAULT_REPO
    if _DEFAULT_REPO is None:
        _DEFAULT_REPO = create_repository()
    return _DEFAULT_REPO


def set_repository(repo: RuralCreditRepository | None) -> None:
    """Injeta um repositório customizado (útil em testes ou scripts)."""
    global _DEFAULT_REPO
    if _DEFAULT_REPO is not None and _DEFAULT_REPO is not repo:
        _DEFAULT_REPO.close()
    _DEFAULT_REPO = repo


def reset_repository() -> None:
    """Fecha e limpa o singleton atual para forçar reinicialização."""
    set_repository(None)
