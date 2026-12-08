"""Camada de acesso a dados (Repository Pattern) do PICD.

Exemplo de uso em Python:

    from src.db import ExposicaoFilter, get_repository

    repo = get_repository()
    resultado = repo.query_exposicao(
        ExposicaoFilter(ano_inicio=2023, ano_fim=2023, uf="PA", limiar_km2=10.0)
    )
    print(resultado.meta["pct_credito_exposto"], len(resultado.registros))
"""

from src.db.config import DatabaseSettings, normalize_postgres_url, validate_schema_name
from src.db.errors import (
    DatabaseConfigurationError,
    DatabaseConnectionError,
    DatabaseDependencyError,
    DatabaseError,
    QueryValidationError,
    RecordNotFoundError,
)
from src.db.factory import create_repository, get_repository, reset_repository, set_repository
from src.db.json_mart import JsonMartRepository
from src.db.models import (
    AMAZONIA_LEGAL_UFS,
    VALID_UFS,
    BackendHealth,
    BankTypeFilter,
    EstbanFilter,
    EstbanRecord,
    ExposicaoFilter,
    ExposicaoGroupRecord,
    ExposicaoRecord,
    InstituicaoFilter,
    InstituicaoRecord,
    MunicipioFilter,
    MunicipioRecord,
    PageResult,
    ProdesAnnualRecord,
    ProdesFilter,
    ProdesRecord,
    SensibilidadeLimiar,
    SensibilidadeResumo,
    evaluate_exposure_flag,
)
from src.db.parquet import ParquetRepository
from src.db.postgres import PostgresRepository
from src.db.repository import RuralCreditRepository

__all__ = [
    "AMAZONIA_LEGAL_UFS",
    "VALID_UFS",
    "BackendHealth",
    "BankTypeFilter",
    "DatabaseConfigurationError",
    "DatabaseConnectionError",
    "DatabaseDependencyError",
    "DatabaseError",
    "DatabaseSettings",
    "EstbanFilter",
    "EstbanRecord",
    "ExposicaoFilter",
    "ExposicaoGroupRecord",
    "ExposicaoRecord",
    "InstituicaoFilter",
    "InstituicaoRecord",
    "JsonMartRepository",
    "MunicipioFilter",
    "MunicipioRecord",
    "PageResult",
    "ParquetRepository",
    "PostgresRepository",
    "ProdesAnnualRecord",
    "ProdesFilter",
    "ProdesRecord",
    "QueryValidationError",
    "RecordNotFoundError",
    "RuralCreditRepository",
    "SensibilidadeLimiar",
    "SensibilidadeResumo",
    "create_repository",
    "evaluate_exposure_flag",
    "get_repository",
    "normalize_postgres_url",
    "reset_repository",
    "set_repository",
    "validate_schema_name",
]
