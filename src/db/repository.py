"""Contrato abstrato (Repository Pattern) para acesso aos dados do PICD.

Qualquer backend de armazenamento — PostgreSQL/PostGIS, Parquet local ou JSON
estático — implementa esta interface, mantendo o restante da aplicação (API REST,
notebooks, agente IA e futuro servidor MCP) completamente desacoplado do banco.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from types import TracebackType
from typing import Self

from src.db.models import (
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
    SensibilidadeResumo,
)


class RuralCreditRepository(ABC):
    """Interface programática de leitura da base analítica do PICD."""

    @property
    @abstractmethod
    def backend_name(self) -> str:
        """Identificador curto do adaptador ativo (ex.: ``postgres``, ``parquet``, ``json``)."""

    @abstractmethod
    def health(self) -> BackendHealth:
        """Verifica disponibilidade e metadados operacionais do backend."""

    def close(self) -> None:
        """Libera conexões/recursos abertos (no-op por padrão para adaptadores em arquivo)."""

    def __enter__(self) -> Self:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        self.close()

    # --- Dimensão territorial -------------------------------------------------

    @abstractmethod
    def list_municipios(self, filtros: MunicipioFilter | None = None) -> PageResult[MunicipioRecord]:
        """Lista municípios com suporte a filtro por UF, Amazônia Legal e busca textual."""

    @abstractmethod
    def get_municipio(self, id_municipio: str) -> MunicipioRecord | None:
        """Retorna um município pelo código IBGE (7 dígitos) ou ``None``."""

    # --- Camada PRODES (Desmatamento) -----------------------------------------

    @abstractmethod
    def query_prodes(self, filtros: ProdesFilter | None = None) -> PageResult[ProdesRecord]:
        """Consulta a série municipal de desmatamento PRODES na Amazônia Legal."""

    @abstractmethod
    def query_prodes_anual(
        self,
        ano_inicio: int | None = None,
        ano_fim: int | None = None,
    ) -> list[ProdesAnnualRecord]:
        """Retorna a série anual consolidada de desmatamento na Amazônia Legal."""

    # --- Camada ESTBAN (Crédito Rural) ----------------------------------------

    @abstractmethod
    def query_estban(self, filtros: EstbanFilter | None = None) -> PageResult[EstbanRecord]:
        """Consulta os saldos municipais de crédito rural (ESTBAN/BCB, dez.)."""

    @abstractmethod
    def query_instituicoes(
        self,
        filtros: InstituicaoFilter | None = None,
    ) -> PageResult[InstituicaoRecord]:
        """Consulta o ranking e a exposição por instituição financeira e ano."""

    # --- Cruzamento analítico: Exposição & Sensibilidade ----------------------

    @abstractmethod
    def query_exposicao(
        self,
        filtros: ExposicaoFilter | None = None,
    ) -> PageResult[ExposicaoRecord]:
        """Consulta exposição municipal (crédito rural × desmatamento) sob limiar dinâmico."""

    @abstractmethod
    def query_exposicao_agregada(
        self,
        filtros: ExposicaoFilter,
    ) -> PageResult[ExposicaoGroupRecord]:
        """Agrega a exposição do crédito rural pelas dimensões especificadas em ``agrupar_por``."""

    @abstractmethod
    def query_sensibilidade(
        self,
        ano: int,
        uf: str | None = None,
        tipo_instituicao: BankTypeFilter = "todos",
        limiares_km2: tuple[float, ...] = (0.0, 10.0, 50.0),
    ) -> SensibilidadeResumo:
        """Calcula a matriz de sensibilidade do crédito exposto sob múltiplos limiares PRODES."""
