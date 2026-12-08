"""Modelos de domínio, filtros e resultados paginados da camada de dados.

Todos os contratos são imutáveis (``frozen=True``) e serializáveis para JSON via
``.to_dict()``, sem acoplamento a nenhum SGBD ou framework HTTP específico.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Generic, Literal, TypeVar

from src.db.errors import QueryValidationError

T = TypeVar("T")

VALID_UFS: frozenset[str] = frozenset(
    {
        "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
        "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
        "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    }
)

AMAZONIA_LEGAL_UFS: frozenset[str] = frozenset(
    {"AC", "AM", "AP", "MA", "MT", "PA", "RO", "RR", "TO"}
)

BankTypeFilter = Literal["todos", "publico", "privado"]
VALID_BANK_TYPES: frozenset[str] = frozenset({"todos", "publico", "privado"})
VALID_GROUP_BY: frozenset[str] = frozenset({"ano", "uf", "bioma", "exposto_flag"})

MIN_YEAR = 2013
MAX_YEAR = 2023
MAX_PAGE_LIMIT = 5000


def normalize_uf(uf: str | None) -> str | None:
    if uf is None:
        return None
    cleaned = uf.strip().upper()
    if not cleaned:
        return None
    if cleaned not in VALID_UFS:
        raise QueryValidationError(f"UF inválida: '{uf}'. Use uma sigla oficial (ex.: PA, MT, AM).")
    return cleaned


def normalize_municipio_id(id_municipio: str | None) -> str | None:
    if id_municipio is None:
        return None
    cleaned = id_municipio.strip()
    if not cleaned:
        return None
    if not cleaned.isdigit() or len(cleaned) != 7:
        raise QueryValidationError(
            f"Código IBGE inválido: '{id_municipio}'. Informe exatamente 7 dígitos."
        )
    return cleaned


def validate_year_range(ano_inicio: int | None, ano_fim: int | None) -> None:
    for label, val in (("ano_inicio", ano_inicio), ("ano_fim", ano_fim)):
        if val is not None and not (1900 <= val <= 2100):
            raise QueryValidationError(f"{label} fora de faixa válida: {val}.")
    if ano_inicio is not None and ano_fim is not None and ano_inicio > ano_fim:
        raise QueryValidationError(
            f"ano_inicio ({ano_inicio}) não pode ser maior que ano_fim ({ano_fim})."
        )


def validate_pagination(limit: int, offset: int) -> None:
    if limit < 1 or limit > MAX_PAGE_LIMIT:
        raise QueryValidationError(f"limit deve estar entre 1 e {MAX_PAGE_LIMIT} (recebido: {limit}).")
    if offset < 0:
        raise QueryValidationError(f"offset deve ser >= 0 (recebido: {offset}).")


# ---------------------------------------------------------------------------
# Filtros de consulta
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class MunicipioFilter:
    uf: str | None = None
    amazonia_legal: bool | None = True
    busca: str | None = None
    limit: int = 100
    offset: int = 0

    def __post_init__(self) -> None:
        object.__setattr__(self, "uf", normalize_uf(self.uf))
        if self.busca is not None:
            object.__setattr__(self, "busca", self.busca.strip() or None)
        validate_pagination(self.limit, self.offset)


@dataclass(frozen=True)
class ProdesFilter:
    ano_inicio: int | None = None
    ano_fim: int | None = None
    uf: str | None = None
    id_municipio: str | None = None
    bioma: str | None = None
    min_incremento_km2: float | None = None
    order_by: str = "incremento_km2"
    order_desc: bool = True
    limit: int = 100
    offset: int = 0

    ALLOWED_ORDER_BY: frozenset[str] = field(
        default=frozenset(
            {"ano", "uf", "municipio", "incremento_km2", "desmatado_km2", "pct_desmatado", "area_total_km2"}
        ),
        init=False,
        repr=False,
        compare=False,
    )

    def __post_init__(self) -> None:
        object.__setattr__(self, "uf", normalize_uf(self.uf))
        object.__setattr__(self, "id_municipio", normalize_municipio_id(self.id_municipio))
        validate_year_range(self.ano_inicio, self.ano_fim)
        if self.min_incremento_km2 is not None and self.min_incremento_km2 < 0:
            raise QueryValidationError("min_incremento_km2 deve ser >= 0.")
        if self.order_by not in self.ALLOWED_ORDER_BY:
            raise QueryValidationError(
                f"order_by inválido para PRODES: '{self.order_by}'. "
                f"Opções: {sorted(self.ALLOWED_ORDER_BY)}"
            )
        validate_pagination(self.limit, self.offset)


@dataclass(frozen=True)
class EstbanFilter:
    ano_inicio: int | None = None
    ano_fim: int | None = None
    uf: str | None = None
    id_municipio: str | None = None
    apenas_com_saldo: bool = False
    order_by: str = "credito_rural_brl"
    order_desc: bool = True
    limit: int = 100
    offset: int = 0

    ALLOWED_ORDER_BY: frozenset[str] = field(
        default=frozenset(
            {
                "ano",
                "uf",
                "municipio",
                "credito_rural_brl",
                "credito_publico_brl",
                "credito_privado_brl",
                "pct_rural_no_total",
                "n_agencias",
            }
        ),
        init=False,
        repr=False,
        compare=False,
    )

    def __post_init__(self) -> None:
        object.__setattr__(self, "uf", normalize_uf(self.uf))
        object.__setattr__(self, "id_municipio", normalize_municipio_id(self.id_municipio))
        validate_year_range(self.ano_inicio, self.ano_fim)
        if self.order_by not in self.ALLOWED_ORDER_BY:
            raise QueryValidationError(
                f"order_by inválido para ESTBAN: '{self.order_by}'. "
                f"Opções: {sorted(self.ALLOWED_ORDER_BY)}"
            )
        validate_pagination(self.limit, self.offset)


@dataclass(frozen=True)
class ExposicaoFilter:
    ano_inicio: int | None = 2023
    ano_fim: int | None = 2023
    uf: str | None = None
    id_municipio: str | None = None
    limiar_km2: float = 10.0
    taxa_pct: float | None = None
    tipo_instituicao: BankTypeFilter = "todos"
    apenas_expostos: bool = False
    apenas_com_saldo: bool = False
    agrupar_por: tuple[str, ...] = ()
    order_by: str = "credito_rural_brl"
    order_desc: bool = True
    limit: int = 100
    offset: int = 0

    ALLOWED_ORDER_BY: frozenset[str] = field(
        default=frozenset(
            {
                "ano",
                "uf",
                "municipio",
                "credito_rural_brl",
                "incremento_km2",
                "desmatado_km2",
                "pct_desmatado",
                "n_agencias",
            }
        ),
        init=False,
        repr=False,
        compare=False,
    )

    def __post_init__(self) -> None:
        object.__setattr__(self, "uf", normalize_uf(self.uf))
        object.__setattr__(self, "id_municipio", normalize_municipio_id(self.id_municipio))
        validate_year_range(self.ano_inicio, self.ano_fim)
        if self.limiar_km2 < 0:
            raise QueryValidationError("limiar_km2 deve ser >= 0.")
        if self.taxa_pct is not None and not (0.0 <= self.taxa_pct <= 100.0):
            raise QueryValidationError("taxa_pct deve estar entre 0 e 100.")
        if self.tipo_instituicao not in VALID_BANK_TYPES:
            raise QueryValidationError(
                f"tipo_instituicao inválido: '{self.tipo_instituicao}'. "
                f"Opções: {sorted(VALID_BANK_TYPES)}"
            )
        normalized_groups = tuple(g.strip().lower() for g in self.agrupar_por if g.strip())
        invalid_groups = [g for g in normalized_groups if g not in VALID_GROUP_BY]
        if invalid_groups:
            raise QueryValidationError(
                f"Dimensão(ões) de agrupar_por inválida(s): {invalid_groups}. "
                f"Opções: {sorted(VALID_GROUP_BY)}"
            )
        object.__setattr__(self, "agrupar_por", normalized_groups)
        if self.order_by not in self.ALLOWED_ORDER_BY:
            raise QueryValidationError(
                f"order_by inválido para exposição: '{self.order_by}'. "
                f"Opções: {sorted(self.ALLOWED_ORDER_BY)}"
            )
        validate_pagination(self.limit, self.offset)


@dataclass(frozen=True)
class InstituicaoFilter:
    ano_inicio: int | None = None
    ano_fim: int | None = None
    tipo_instituicao: BankTypeFilter = "todos"
    cnpj: str | None = None
    limit: int = 100
    offset: int = 0

    def __post_init__(self) -> None:
        validate_year_range(self.ano_inicio, self.ano_fim)
        if self.tipo_instituicao not in VALID_BANK_TYPES:
            raise QueryValidationError(
                f"tipo_instituicao inválido: '{self.tipo_instituicao}'. "
                f"Opções: {sorted(VALID_BANK_TYPES)}"
            )
        if self.cnpj is not None:
            digits = "".join(ch for ch in self.cnpj if ch.isdigit())
            if not digits or len(digits) != 8:
                raise QueryValidationError(
                    f"Raiz CNPJ inválida: '{self.cnpj}'. Informe exatamente 8 dígitos."
                )
            object.__setattr__(self, "cnpj", digits)
        validate_pagination(self.limit, self.offset)


# ---------------------------------------------------------------------------
# Entidades de domínio (registros retornados)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class BackendHealth:
    backend: str
    status: Literal["ok", "degraded", "error"]
    ready: bool
    details: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class MunicipioRecord:
    id_municipio: str
    nome: str
    sigla_uf: str
    amazonia_legal: bool
    area_total_km2: float | None = None
    bioma_predominante: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ProdesRecord:
    ano: int
    id_municipio: str
    municipio: str
    uf: str
    area_total_km2: float
    desmatado_km2: float
    incremento_km2: float | None
    pct_desmatado: float
    vegetacao_natural_km2: float | None = None
    bioma_predominante: str | None = None
    incremento_amazonia_km2: float | None = None
    incremento_cerrado_km2: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ProdesAnnualRecord:
    ano: int
    municipios_monitorados: int
    area_total_km2: float | None
    desmatado_km2: float
    incremento_km2: float | None
    pct_desmatado: float
    incremento_amazonia_km2: float | None = None
    incremento_cerrado_km2: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class EstbanRecord:
    ano: int
    id_municipio: str
    municipio: str
    uf: str
    n_agencias: int
    tem_agencia_rural: bool
    credito_rural_brl: float
    credito_publico_brl: float
    credito_privado_brl: float
    credito_total_brl: float | None = None
    pct_rural_no_total: float | None = None
    principal_instituicao: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ExposicaoRecord:
    ano: int
    id_municipio: str
    municipio: str
    uf: str
    credito_rural_brl: float
    credito_publico_brl: float
    credito_privado_brl: float
    n_agencias: int
    incremento_km2: float | None
    desmatado_km2: float
    pct_desmatado: float
    area_total_km2: float
    limiar_km2: float
    taxa_pct: float | None
    exposto_flag: bool | None
    bioma_predominante: str | None = None
    principal_instituicao: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ExposicaoGroupRecord:
    dimensoes: dict[str, Any]
    n_registros: int
    n_municipios_com_saldo: int
    n_municipios_expostos: int
    credito_rural_brl: float
    credito_exposto_brl: float | None
    pct_credito_exposto: float | None
    incremento_km2: float | None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class SensibilidadeLimiar:
    criterio: str
    limiar_km2: float
    credito_rural_brl: float
    credito_exposto_brl: float | None
    pct_credito_exposto: float | None
    municipios_expostos: int
    municipios_com_saldo: int

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class SensibilidadeResumo:
    ano: int
    uf: str | None
    tipo_instituicao: BankTypeFilter
    limiares: list[SensibilidadeLimiar]

    def to_dict(self) -> dict[str, Any]:
        return {
            "ano": self.ano,
            "uf": self.uf,
            "tipo_instituicao": self.tipo_instituicao,
            "limiares": [item.to_dict() for item in self.limiares],
        }


@dataclass(frozen=True)
class InstituicaoRecord:
    ano: int
    cnpj: str
    nome: str
    tipo_instituicao: Literal["publico", "privado"]
    n_agencias: int
    n_municipios_rural: int
    credito_rural_brl: float
    pct_exp_gt0: float | None = None
    pct_exp_ge10: float | None = None
    pct_exp_ge50: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class PageResult(Generic[T]):
    total: int
    limit: int
    offset: int
    registros: list[T]
    meta: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "total": self.total,
            "limit": self.limit,
            "offset": self.offset,
            "count": len(self.registros),
            "meta": self.meta,
            "registros": [
                r.to_dict() if hasattr(r, "to_dict") else r for r in self.registros
            ],
        }


# ---------------------------------------------------------------------------
# Regra compartilhada de classificação de exposição
# ---------------------------------------------------------------------------


def evaluate_exposure_flag(
    incremento_km2: float | None,
    pct_desmatado: float | None,
    limiar_km2: float,
    taxa_pct: float | None = None,
) -> bool | None:
    """Classifica se um registro municipal está exposto ao desmatamento recente.

    Convenção auditada (alinhada ao ``MANUAL.md``):
    - Quando ``taxa_pct`` é informado, avalia ``pct_desmatado >= taxa_pct``.
    - Caso contrário, avalia ``incremento_km2``:
      - ``limiar_km2 == 0`` -> comparação estrita ``incremento_km2 > 0``
      - ``limiar_km2 > 0``  -> comparação inclusiva ``incremento_km2 >= limiar_km2``
    - Retorna ``None`` quando o indicador de referência não existe (ex.: incremento em 2013).
    """
    if taxa_pct is not None:
        if pct_desmatado is None:
            return None
        return pct_desmatado >= taxa_pct

    if incremento_km2 is None:
        return None
    if limiar_km2 == 0.0:
        return incremento_km2 > 0.0
    return incremento_km2 >= limiar_km2


def select_credit_by_bank_type(
    credito_rural_brl: float,
    credito_publico_brl: float,
    credito_privado_brl: float,
    tipo_instituicao: BankTypeFilter,
) -> float:
    if tipo_instituicao == "publico":
        return credito_publico_brl
    if tipo_instituicao == "privado":
        return credito_privado_brl
    return credito_rural_brl
