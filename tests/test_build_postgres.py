"""Testes unitários da modelagem PostgreSQL (`sql/04_*`, `sql/05_*`) e `src/db/build_postgres.py`."""

from __future__ import annotations

import unittest
from pathlib import Path

from src.db.build_postgres import (
    SCHEMA_CORE_SQL,
    SCHEMA_MARTS_SQL,
    UF_CATALOG,
    _classificar_instituicao,
    _classificar_porte_programa,
    _classificar_regime_fonte,
    _clean_libpq_url,
)


class TestPostgresModelingAndBuilder(unittest.TestCase):
    def test_sql_files_define_core_and_marts_contract(self) -> None:
        core_sql = SCHEMA_CORE_SQL.read_text(encoding="utf-8")
        marts_sql = SCHEMA_MARTS_SQL.read_text(encoding="utf-8")

        for dim in (
            "core.dim_uf",
            "core.dim_municipio",
            "core.dim_bioma",
            "core.dim_tempo",
            "core.dim_instituicao",
            "core.dim_atividade",
            "core.dim_programa",
            "core.dim_subprograma",
            "core.dim_fonte_recurso",
            "core.dim_produto",
            "core.dim_faixa_valor",
        ):
            self.assertIn(dim, core_sql, f"Dimensão ausente em {SCHEMA_CORE_SQL.name}: {dim}")

        for fact in (
            "core.fato_prodes_bioma",
            "core.fato_estban_agencia",
            "core.fato_mdcr_contratos_municipio",
            "core.fato_mdcr_produto_municipio",
            "core.fato_mdcr_faixa_uf",
            "core.fato_mdcr_fonte_if",
            "core.fato_mdcr_programa_uf",
            "core.fato_mdcr_segmento_if_uf",
            "core.etl_carga_log",
        ):
            self.assertIn(fact, core_sql, f"Fato ausente em {SCHEMA_CORE_SQL.name}: {fact}")

        self.assertIn("PARTITION BY RANGE (ano)", core_sql)

        for mv in (
            "marts.dim_municipio",
            "marts.fato_prodes_municipal",
            "marts.fato_prodes_anual",
            "marts.fato_estban_municipal",
            "marts.fato_estban_instituicao",
            "marts.fato_mdcr_municipal",
            "marts.vw_exposicao_municipal",
            "marts.refresh_all",
        ):
            self.assertIn(mv, marts_sql, f"Objeto mart ausente em {SCHEMA_MARTS_SQL.name}: {mv}")

    def test_uf_catalog_complete(self) -> None:
        self.assertEqual(len(UF_CATALOG), 27)
        amz_ufs = {uf for uf, meta in UF_CATALOG.items() if meta[3]}
        self.assertEqual(amz_ufs, {"AC", "AM", "AP", "MA", "MT", "PA", "RO", "RR", "TO"})

    def test_domain_classifications(self) -> None:
        self.assertEqual(_classificar_porte_programa("0001"), "Pronaf (Familiar / Pequeno)")
        self.assertEqual(_classificar_porte_programa("0050"), "Pronamp (Médio Produtor)")
        self.assertEqual(_classificar_porte_programa("0222"), "Linhas Verdes (ABC / Renovagro)")
        self.assertEqual(_classificar_porte_programa("0999"), "Sem Programa (Empresarial / Grande)")

        self.assertEqual(
            _classificar_regime_fonte("LETRA DE CRÉDITO DO AGRONEGÓCIO (LCA) - NÃO CONTROLADA"),
            "Não Controlada — LCA (Livre)",
        )
        self.assertEqual(
            _classificar_regime_fonte("FUNDO CONSTITUCIONAL DO NORTE (FNO)"),
            "Controlada / Equalizada (MCR / FCFs)",
        )

        curto, tipo, grupo = _classificar_instituicao("00000000", "BCO DO BRASIL S.A.", "101", "1")
        self.assertEqual((curto, tipo, grupo), ("Banco do Brasil", "publico", "Bancos Públicos"))

        _, tipo_coop, grupo_coop = _classificar_instituicao("99999999", "COOP CREDITO X", "109", "5")
        self.assertEqual((tipo_coop, grupo_coop), ("cooperativa", "Cooperativas e Bancos Coop."))

    def test_libpq_url_normalization(self) -> None:
        self.assertEqual(
            _clean_libpq_url("postgresql+psycopg://picd:pw@host:5432/picd"),
            "postgresql://picd:pw@host:5432/picd",
        )
        self.assertEqual(
            _clean_libpq_url("postgres://picd:pw@host:5432/picd"),
            "postgresql://picd:pw@host:5432/picd",
        )


if __name__ == "__main__":
    unittest.main()
