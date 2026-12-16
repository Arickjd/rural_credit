"""Configuração da camada de dados e detecção do backend ativo."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from src.db.errors import DatabaseConfigurationError

PROJECT_ROOT = Path(__file__).resolve().parents[2]

BackendKind = Literal["auto", "postgres", "parquet", "json"]
VALID_BACKENDS: frozenset[str] = frozenset({"auto", "postgres", "parquet", "json"})
SCHEMA_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def _load_dotenv_if_available() -> None:
    try:
        from dotenv import load_dotenv
    except ImportError:
        return
    load_dotenv(PROJECT_ROOT / ".env")


def normalize_postgres_url(url: str) -> str:
    """Normaliza URLs PostgreSQL para o dialeto SQLAlchemy + psycopg v3."""
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg://" + cleaned[len("postgres://") :]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg://" + cleaned[len("postgresql://") :]
    return cleaned


def validate_schema_name(schema: str) -> str:
    cleaned = schema.strip()
    if not cleaned or not SCHEMA_NAME_RE.match(cleaned):
        raise DatabaseConfigurationError(
            f"Nome de schema PostgreSQL inválido: '{schema}'. "
            "Use apenas letras, números e sublinhado, iniciando por letra ou '_'."
        )
    return cleaned


@dataclass(frozen=True)
class DatabaseSettings:
    backend: BackendKind = "auto"
    database_url: str | None = None
    database_ro_url: str | None = None
    database_schema: str = "marts"
    pool_size: int = 5
    max_overflow: int = 10
    pool_timeout: int = 30
    echo_sql: bool = False
    marts_dir: Path = PROJECT_ROOT / "data" / "marts"
    public_data_dir: Path = PROJECT_ROOT / "front" / "public" / "data"
    geo_dir: Path = PROJECT_ROOT / "front" / "public" / "geo"

    def __post_init__(self) -> None:
        if self.backend not in VALID_BACKENDS:
            raise DatabaseConfigurationError(
                f"DATABASE_BACKEND inválido: '{self.backend}'. Opções: {sorted(VALID_BACKENDS)}"
            )
        object.__setattr__(self, "database_schema", validate_schema_name(self.database_schema))
        if self.database_url is not None:
            cleaned = self.database_url.strip() or None
            object.__setattr__(
                self,
                "database_url",
                normalize_postgres_url(cleaned) if cleaned else None,
            )
        if self.database_ro_url is not None:
            cleaned_ro = self.database_ro_url.strip() or None
            object.__setattr__(
                self,
                "database_ro_url",
                normalize_postgres_url(cleaned_ro) if cleaned_ro else None,
            )
        if self.pool_size < 1:
            raise DatabaseConfigurationError("DATABASE_POOL_SIZE deve ser >= 1.")
        if self.max_overflow < 0:
            raise DatabaseConfigurationError("DATABASE_MAX_OVERFLOW deve ser >= 0.")

    @classmethod
    def from_env(cls) -> DatabaseSettings:
        _load_dotenv_if_available()

        raw_backend = os.getenv("DATABASE_BACKEND", "auto").strip().lower()
        if raw_backend not in VALID_BACKENDS:
            raise DatabaseConfigurationError(
                f"DATABASE_BACKEND inválido: '{raw_backend}'. Opções: {sorted(VALID_BACKENDS)}"
            )

        raw_url = os.getenv("DATABASE_URL")
        raw_ro_url = os.getenv("DATABASE_RO_URL")
        schema = os.getenv("DATABASE_SCHEMA", "marts")
        pool_size = int(os.getenv("DATABASE_POOL_SIZE", "5"))
        max_overflow = int(os.getenv("DATABASE_MAX_OVERFLOW", "10"))
        pool_timeout = int(os.getenv("DATABASE_POOL_TIMEOUT", "30"))
        echo_sql = os.getenv("DATABASE_ECHO", "false").strip().lower() in {"1", "true", "yes"}

        marts_dir = Path(os.getenv("PICD_MARTS_DIR", str(PROJECT_ROOT / "data" / "marts")))
        public_data_dir = Path(
            os.getenv("PICD_PUBLIC_DATA_DIR", str(PROJECT_ROOT / "front" / "public" / "data"))
        )
        geo_dir = Path(os.getenv("PICD_GEO_DIR", str(PROJECT_ROOT / "front" / "public" / "geo")))

        return cls(
            backend=raw_backend,  # type: ignore[arg-type]
            database_url=raw_url,
            database_ro_url=raw_ro_url,
            database_schema=schema,
            pool_size=pool_size,
            max_overflow=max_overflow,
            pool_timeout=pool_timeout,
            echo_sql=echo_sql,
            marts_dir=marts_dir,
            public_data_dir=public_data_dir,
            geo_dir=geo_dir,
        )
