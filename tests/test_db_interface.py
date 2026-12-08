"""Testes da camada de acesso a dados (``src.db``) e da API REST v1 (``src.api.data_service``).

Executável tanto via ``python3 -m unittest discover -s tests -v`` (zero dependências
externas) quanto via ``pytest -v``.
"""

from __future__ import annotations

import unittest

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
from src.db import (
    DatabaseConfigurationError,
    DatabaseSettings,
    EstbanFilter,
    ExposicaoFilter,
    InstituicaoFilter,
    JsonMartRepository,
    MunicipioFilter,
    PostgresRepository,
    ProdesFilter,
    QueryValidationError,
    create_repository,
    evaluate_exposure_flag,
    normalize_postgres_url,
    validate_schema_name,
)


class TestDomainRulesAndConfig(unittest.TestCase):
    def test_evaluate_exposure_flag_thresholds(self) -> None:
        self.assertIsNone(evaluate_exposure_flag(None, 20.0, limiar_km2=10.0))
        self.assertFalse(evaluate_exposure_flag(0.0, 20.0, limiar_km2=0.0))
        self.assertTrue(evaluate_exposure_flag(0.1, 20.0, limiar_km2=0.0))
        self.assertFalse(evaluate_exposure_flag(9.99, 20.0, limiar_km2=10.0))
        self.assertTrue(evaluate_exposure_flag(10.0, 20.0, limiar_km2=10.0))
        self.assertTrue(evaluate_exposure_flag(None, 35.0, limiar_km2=10.0, taxa_pct=30.0))
        self.assertFalse(evaluate_exposure_flag(100.0, 25.0, limiar_km2=10.0, taxa_pct=30.0))

    def test_filter_validation_errors(self) -> None:
        with self.assertRaises(QueryValidationError):
            MunicipioFilter(uf="XX")
        with self.assertRaises(QueryValidationError):
            ExposicaoFilter(ano_inicio=2023, ano_fim=2020)
        with self.assertRaises(QueryValidationError):
            ExposicaoFilter(id_municipio="123")
        with self.assertRaises(QueryValidationError):
            ExposicaoFilter(agrupar_por=("coluna_inexistente",))
        with self.assertRaises(QueryValidationError):
            InstituicaoFilter(cnpj="1234")

    def test_postgres_url_and_schema_validation(self) -> None:
        self.assertEqual(
            normalize_postgres_url("postgres://u:p@localhost:5432/picd"),
            "postgresql+psycopg://u:p@localhost:5432/picd",
        )
        self.assertEqual(
            normalize_postgres_url("postgresql://u:p@localhost:5432/picd"),
            "postgresql+psycopg://u:p@localhost:5432/picd",
        )
        self.assertEqual(validate_schema_name("marts"), "marts")
        with self.assertRaises(DatabaseConfigurationError):
            validate_schema_name("marts; DROP TABLE users")


class TestJsonMartRepositoryLive(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.repo = JsonMartRepository()

    def test_health_and_factory_auto(self) -> None:
        h = self.repo.health()
        self.assertTrue(h.ready)
        self.assertEqual(h.backend, "json")
        self.assertEqual(h.details["municipiosAmazoniaLegal"], 772)

        auto_repo = create_repository(DatabaseSettings(backend="auto", database_url=None))
        self.assertIn(auto_repo.backend_name, {"parquet", "json"})

    def test_list_and_get_municipios(self) -> None:
        amz = self.repo.list_municipios(MunicipioFilter(amazonia_legal=True, limit=1000))
        self.assertEqual(amz.total, 773)  # inclui Boa Esperança do Norte no diretório IBGE

        altamira = self.repo.get_municipio("1500602")
        self.assertIsNotNone(altamira)
        assert altamira is not None
        self.assertEqual(altamira.nome, "Altamira")
        self.assertEqual(altamira.sigla_uf, "PA")
        self.assertTrue(altamira.amazonia_legal)

        search = self.repo.list_municipios(MunicipioFilter(uf="PA", busca="altamira"))
        self.assertEqual(search.total, 1)
        self.assertEqual(search.registros[0].id_municipio, "1500602")

    def test_prodes_anual_and_municipal(self) -> None:
        anual = self.repo.query_prodes_anual(2013, 2023)
        self.assertEqual(len(anual), 11)
        self.assertIsNone(anual[0].incremento_km2)  # 2013 é ano-base
        self.assertAlmostEqual(anual[-1].incremento_km2 or 0.0, 13261.4, delta=1.0)

        top_2023 = self.repo.query_prodes(
            ProdesFilter(ano_inicio=2023, ano_fim=2023, order_by="incremento_km2", limit=5)
        )
        self.assertEqual(top_2023.total, 772)
        self.assertGreater(top_2023.registros[0].incremento_km2 or 0.0, 300.0)

    def test_estban_and_instituicoes(self) -> None:
        est = self.repo.query_estban(
            EstbanFilter(ano_inicio=2023, ano_fim=2023, apenas_com_saldo=True, limit=500)
        )
        self.assertEqual(est.total, 347)
        total_bi = sum(r.credito_rural_brl for r in est.registros) / 1e9
        self.assertAlmostEqual(total_bi, 101.2, delta=0.5)

        bancos = self.repo.query_instituicoes(InstituicaoFilter(ano_inicio=2023, ano_fim=2023))
        self.assertGreaterEqual(bancos.total, 6)
        self.assertEqual(bancos.registros[0].nome, "Banco do Brasil")

    def test_exposicao_sensibilidade_and_agregacao(self) -> None:
        exp = self.repo.query_exposicao(
            ExposicaoFilter(ano_inicio=2023, ano_fim=2023, limiar_km2=10.0, limit=10)
        )
        self.assertEqual(exp.total, 772)
        self.assertAlmostEqual(exp.meta["pct_credito_exposto"], 47.3, delta=0.5)

        sens = self.repo.query_sensibilidade(ano=2023, limiares_km2=(0.0, 10.0, 50.0))
        self.assertEqual(len(sens.limiares), 3)
        pcts = [item.pct_credito_exposto for item in sens.limiares]
        self.assertTrue(pcts[0] > pcts[1] > pcts[2])

        by_uf = self.repo.query_exposicao_agregada(
            ExposicaoFilter(ano_inicio=2023, ano_fim=2023, agrupar_por=("uf",), limiar_km2=10.0)
        )
        self.assertEqual(by_uf.total, 9)
        self.assertEqual(by_uf.registros[0].dimensoes["uf"], "MT")


class TestPostgresSqlGeneration(unittest.TestCase):
    def test_postgres_requires_url(self) -> None:
        with self.assertRaises(DatabaseConfigurationError):
            PostgresRepository.from_settings(DatabaseSettings(backend="postgres", database_url=None))

    def test_build_exposicao_sql_parameterized(self) -> None:
        pg = PostgresRepository(
            database_url="postgresql://picd:secret@localhost:5432/picd",
            schema="marts",
        )
        self.assertEqual(pg.normalized_url, "postgresql+psycopg://picd:secret@localhost:5432/picd")

        filtros = ExposicaoFilter(
            ano_inicio=2014,
            ano_fim=2023,
            uf="PA",
            limiar_km2=10.0,
            tipo_instituicao="publico",
            apenas_expostos=True,
            limit=25,
            offset=50,
        )
        data_sql, summary_sql, params = pg.build_exposicao_sql(filtros)
        self.assertIn("FROM marts.vw_exposicao_municipal", data_sql)
        self.assertIn("credito_publico_brl", data_sql)
        self.assertIn("sigla_uf = :uf", data_sql)
        self.assertIn("LIMIT :limit OFFSET :offset", data_sql)
        self.assertIn("COUNT(*)::bigint AS total", summary_sql)
        self.assertEqual(params["uf"], "PA")
        self.assertEqual(params["limiar_km2"], 10.0)
        self.assertEqual(params["limit"], 25)
        self.assertEqual(params["offset"], 50)


class TestApiV1Handlers(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.repo = JsonMartRepository()

    def test_health_handler(self) -> None:
        status, body = handle_v1_health(self.repo)
        self.assertEqual(status, 200)
        self.assertEqual(body["apiVersion"], "v1")
        self.assertTrue(body["ready"])

    def test_municipios_handlers(self) -> None:
        status, body = handle_list_municipios({"uf": "PA", "busca": "xingu"}, self.repo)
        self.assertEqual(status, 200)
        self.assertGreaterEqual(body["total"], 1)

        status, body = handle_get_municipio("1500602", {"incluir_serie": "true"}, self.repo)
        self.assertEqual(status, 200)
        self.assertEqual(body["municipio"]["nome"], "Altamira")
        self.assertEqual(len(body["serie"]), 11)

        status_404, body_404 = handle_get_municipio("9999999", {}, self.repo)
        self.assertEqual(status_404, 404)
        self.assertEqual(body_404["code"], "not_found")

    def test_exposicao_and_sensibilidade_handlers(self) -> None:
        status, body = handle_query_exposicao(
            {
                "ano_inicio": "2020",
                "ano_fim": "2023",
                "uf": "PA",
                "limiar_km2": "10",
                "agrupar_por": "ano",
            },
            self.repo,
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["total"], 4)

        status, sens = handle_query_sensibilidade(
            {"ano": "2023", "uf": "PA", "limiares_km2": "0,10,50"},
            self.repo,
        )
        self.assertEqual(status, 200)
        self.assertEqual(sens["uf"], "PA")
        self.assertEqual(len(sens["limiares"]), 3)

    def test_prodes_estban_instituicoes_handlers(self) -> None:
        s1, b1 = handle_query_prodes({"ano": "2023", "uf": "PA", "limit": "5"}, self.repo)
        self.assertEqual(s1, 200)
        self.assertEqual(b1["count"], 5)

        s2, b2 = handle_query_prodes_anual({"ano_inicio": "2020", "ano_fim": "2023"}, self.repo)
        self.assertEqual(s2, 200)
        self.assertEqual(b2["total"], 4)

        s3, b3 = handle_query_estban({"ano": "2023", "apenas_com_saldo": "true", "limit": "10"}, self.repo)
        self.assertEqual(s3, 200)
        self.assertEqual(b3["total"], 347)

        s4, b4 = handle_query_instituicoes({"ano": "2023", "tipo_instituicao": "publico"}, self.repo)
        self.assertEqual(s4, 200)
        self.assertGreaterEqual(b4["total"], 3)

    def test_validation_error_returns_400(self) -> None:
        status, body = handle_query_exposicao({"uf": "INVALIDA"}, self.repo)
        self.assertEqual(status, 400)
        self.assertEqual(body["code"], "validation_error")


if __name__ == "__main__":
    unittest.main()
