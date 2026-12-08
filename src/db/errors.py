"""Exceções padronizadas da camada de acesso a dados (``src.db``)."""

from __future__ import annotations


class DatabaseError(Exception):
    """Erro base para qualquer falha na camada de dados do PICD."""


class DatabaseConfigurationError(DatabaseError):
    """Configuração ausente ou inválida (ex.: ``DATABASE_URL`` não definida)."""


class DatabaseDependencyError(DatabaseError):
    """Driver ou biblioteca opcional necessária para o backend escolhido não instalada."""


class DatabaseConnectionError(DatabaseError):
    """Falha de conexão ou execução de consulta no banco de dados."""


class QueryValidationError(DatabaseError):
    """Parâmetro de filtro, ordenação ou agrupamento inválido."""


class RecordNotFoundError(DatabaseError):
    """Registro solicitado não foi encontrado."""
