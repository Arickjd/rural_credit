"""Testes dos novos endpoints analíticos MDCR/Pareto e do Servidor MCP (JSON-RPC 2.0)."""

from __future__ import annotations

import json
import unittest

from src.api.data_service import (
    handle_analytics_comparacao,
    handle_analytics_finalidade,
    handle_analytics_fontes_biomas,
    handle_analytics_instituicoes_mdcr,
    handle_analytics_pareto,
    handle_analytics_porte,
    handle_analytics_resumo,
)
from src.db.errors import QueryValidationError
from src.db.postgres_mcp import describe_postgres_schema, validate_readonly_sql
from src.mcp_server import MCP_TOOLS, handle_jsonrpc_message


class TestMdcrAnalyticsApiV1(unittest.TestCase):
    def test_resumo_e_secoes(self) -> None:
        s_all, b_all = handle_analytics_resumo({})
        self.assertEqual(s_all, 200)
        self.assertEqual(b_all["meta"]["municipiosAtivosMDCR"], 769)
        self.assertAlmostEqual(b_all["meta"]["mdcrVolumeProdes1423Bi"], 384.51, delta=0.1)

        s_sec, b_sec = handle_analytics_resumo({"secao": "pareto"})
        self.assertEqual(s_sec, 200)
        self.assertEqual(b_sec["secao"], "pareto")

        s_err, b_err = handle_analytics_resumo({"secao": "invalida"})
        self.assertEqual(s_err, 400)
        self.assertEqual(b_err["code"], "validation_error")

    def test_pareto_endpoint(self) -> None:
        status, body = handle_analytics_pareto({"top_n": "10"})
        self.assertEqual(status, 200)
        self.assertEqual(len(body["topCreditoExposto"]), 10)
        self.assertEqual(len(body["topDesmatamento"]), 10)
        marcos = {m["k"]: m for m in body["marcos"]}
        self.assertAlmostEqual(marcos[50]["credExpPct"], 51.4, delta=0.5)
        self.assertAlmostEqual(marcos[100]["desmPct"], 63.3, delta=0.5)

    def test_comparacao_finalidade_porte_instituicoes_fontes(self) -> None:
        s1, b1 = handle_analytics_comparacao()
        self.assertEqual(s1, 200)
        self.assertEqual(len(b1["sensibilidade"]), 7)
        self.assertEqual(len(b1["evolucaoAnual"]), 10)

        s2, b2 = handle_analytics_finalidade()
        self.assertEqual(s2, 200)
        self.assertEqual(len(b2["finalidades"]), 4)
        self.assertEqual(len(b2["atividades"]), 2)
        self.assertEqual(len(b2["topProdutosInvestimento"]), 10)

        s3, b3 = handle_analytics_porte()
        self.assertEqual(s3, 200)
        self.assertEqual(len(b3["gruposPorte"]), 5)
        self.assertEqual(len(b3["faixasValor9Ufs"]), 5)

        s4, b4 = handle_analytics_instituicoes_mdcr()
        self.assertEqual(s4, 200)
        self.assertEqual(len(b4["mdcrGruposIf9Ufs"]), 3)
        self.assertEqual(len(b4["mdcrGruposIfAnual9Ufs"]), 11)

        s5, b5 = handle_analytics_fontes_biomas()
        self.assertEqual(s5, 200)
        self.assertEqual(len(b5["fontesAnual"]), 10)
        self.assertGreaterEqual(len(b5["biomas"]), 2)


class TestMcpServerProtocol(unittest.TestCase):
    def test_initialize_and_list_tools(self) -> None:
        init_resp = handle_jsonrpc_message({"jsonrpc": "2.0", "id": 1, "method": "initialize"})
        assert init_resp is not None
        self.assertEqual(init_resp["result"]["serverInfo"]["name"], "picd-amazonia-legal")

        list_resp = handle_jsonrpc_message({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
        assert list_resp is not None
        tools = list_resp["result"]["tools"]
        self.assertEqual(len(tools), len(MCP_TOOLS))
        self.assertEqual(len(tools), 10)

    def test_all_mcp_tools_execute_cleanly(self) -> None:
        calls = [
            ("query_exposicao_municipal", {"ano_inicio": 2023, "ano_fim": 2023, "uf": "PA", "limiar_km2": 10, "limit": 5}),
            ("comparar_limiares_estban_mdcr", {}),
            ("consultar_curva_pareto", {"top_n": 5}),
            ("analisar_finalidade_produtos", {}),
            ("analisar_porte_produtor", {}),
            ("analisar_instituicoes_cooperativas", {}),
            ("analisar_fontes_lca_biomas", {}),
            ("consultar_wiki", {"query": "CMN 5.193 LCA cooperativas"}),
            ("descrever_schema_postgres", {"schema": "core"}),
        ]
        for idx, (tool_name, args) in enumerate(calls, start=10):
            resp = handle_jsonrpc_message(
                {
                    "jsonrpc": "2.0",
                    "id": idx,
                    "method": "tools/call",
                    "params": {"name": tool_name, "arguments": args},
                }
            )
            assert resp is not None
            self.assertFalse(resp["result"]["isError"], f"Tool {tool_name} falhou: {resp}")
            parsed = json.loads(resp["result"]["content"][0]["text"])
            self.assertIsInstance(parsed, dict)

    def test_resources_list_and_read(self) -> None:
        r_list = handle_jsonrpc_message({"jsonrpc": "2.0", "id": 30, "method": "resources/list"})
        assert r_list is not None
        uris = [r["uri"] for r in r_list["result"]["resources"]]
        self.assertIn("picd://manual", uris)
        self.assertIn("picd://postgres/schema-core", uris)
        self.assertIn("picd://postgres/schema-marts", uris)

        r_read = handle_jsonrpc_message(
            {"jsonrpc": "2.0", "id": 31, "method": "resources/read", "params": {"uri": "picd://manual"}}
        )
        assert r_read is not None
        text = r_read["result"]["contents"][0]["text"]
        self.assertIn("PRODES", text)

        r_sql = handle_jsonrpc_message(
            {
                "jsonrpc": "2.0",
                "id": 32,
                "method": "resources/read",
                "params": {"uri": "picd://postgres/schema-core"},
            }
        )
        assert r_sql is not None
        self.assertIn("core.fato_estban_agencia", r_sql["result"]["contents"][0]["text"])

    def test_postgres_mcp_schema_and_readonly_guardrails(self) -> None:
        desc = describe_postgres_schema(schema="core", table="fato_mdcr_produto_municipio")
        self.assertEqual(desc["totalObjects"], 1)
        obj = desc["objects"][0]
        self.assertEqual(obj["fullName"], "core.fato_mdcr_produto_municipio")
        col_names = [c["name"] for c in obj["columns"]]
        self.assertIn("finalidade", col_names)
        self.assertIn("vl_operacao", col_names)

        # Consultas válidas (SELECT / WITH + comentário + ponto-e-vírgula final)
        ok_q = validate_readonly_sql(
            "-- top UFs\nWITH base AS (SELECT sigla_uf, vl_total FROM core.fato_mdcr_programa_uf) "
            "SELECT sigla_uf, SUM(vl_total) FROM base GROUP BY 1;"
        )
        self.assertTrue(ok_q.startswith("WITH base"))

        # Bloqueios obrigatórios de segurança
        forbidden_queries = [
            "DELETE FROM core.dim_uf",
            "DROP TABLE core.fato_prodes_bioma",
            "UPDATE core.dim_municipio SET nome = 'x'",
            "INSERT INTO core.dim_uf VALUES ('XX', NULL, NULL, 'X', FALSE)",
            "SELECT 1; DROP TABLE core.dim_uf",
            "SELECT * FROM pg_authid",
            "SELECT pg_read_file('/etc/passwd')",
            "COPY core.dim_uf TO STDOUT",
            "SELECT $$hello$$",
        ]
        for bad_sql in forbidden_queries:
            with self.assertRaises(QueryValidationError, msg=f"Deveria bloquear: {bad_sql}"):
                validate_readonly_sql(bad_sql)

        # Ferramenta MCP bloqueia escrita retornando isError=True
        err_resp = handle_jsonrpc_message(
            {
                "jsonrpc": "2.0",
                "id": 40,
                "method": "tools/call",
                "params": {
                    "name": "consultar_sql_postgres",
                    "arguments": {"sql": "DROP TABLE core.dim_uf"},
                },
            }
        )
        assert err_resp is not None
        self.assertTrue(err_resp["result"]["isError"])

    def test_remote_http_mcp_endpoint(self) -> None:
        from starlette.testclient import TestClient
        from src.api.app import app

        client = TestClient(app)
        info = client.get("/mcp")
        self.assertEqual(info.status_code, 200)
        body = info.json()
        self.assertEqual(body["transport"], "streamable-http")
        self.assertEqual(body["toolsCount"], 10)
        self.assertIn("consultar_sql_postgres", body["tools"])

        rpc = client.post(
            "/mcp",
            json={"jsonrpc": "2.0", "id": 99, "method": "tools/list"},
        )
        self.assertEqual(rpc.status_code, 200)
        self.assertEqual(len(rpc.json()["result"]["tools"]), 10)


if __name__ == "__main__":
    unittest.main()
