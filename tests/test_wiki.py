"""Testes da LLM Wiki (padrão Karpathy), integração com o Agente, API REST e MCP."""

from __future__ import annotations

import json
import unittest

from starlette.testclient import TestClient

from src.api.agent import plan_local_fallback
from src.api.app import app
from src.mcp_server import handle_jsonrpc_message
from src.wiki import WikiStore, get_wiki_store


class TestLlmWikiStore(unittest.TestCase):
    def test_lint_passes_with_zero_issues(self) -> None:
        store = WikiStore()
        report = store.lint()
        self.assertTrue(report.ok, f"Lint da LLM Wiki falhou: {report.to_dict()}")
        self.assertEqual(report.total_pages, 20)
        self.assertGreater(report.total_links, 80)
        self.assertEqual(report.broken_links, [])
        self.assertEqual(report.orphan_pages, [])
        self.assertEqual(report.missing_from_index, [])
        self.assertEqual(report.missing_frontmatter, [])
        self.assertEqual(report.missing_sources, [])

    def test_graph_backlinks_and_search_precision(self) -> None:
        store = get_wiki_store()
        page = store.get_page("ponto-cego-lca-recursos-livres")
        assert page is not None
        self.assertIn("regulacao-cmn-mcr", page.outlinks)
        self.assertGreater(len(page.backlinks), 0)

        hits_lca = store.search("o que muda na CMN 5.193 sobre LCA e recursos livres?", top_k=3)
        self.assertEqual(hits_lca[0].slug, "ponto-cego-lca-recursos-livres")

        hits_ruggiero = store.search("o que diz Ruggiero 2026 sobre fronteiras C1 C5 Borlaug Jevons?", top_k=3)
        slugs_r = [h.slug for h in hits_ruggiero]
        self.assertIn("ruggiero-pereda-pfaff-2026", slugs_r[:2])

        hits_cpi = store.search("falacia ecologica diferenca exposicao municipal vs CPI 36% CAR", top_k=3)
        slugs_c = [h.slug for h in hits_cpi]
        self.assertTrue(
            any(s in slugs_c[:2] for s in ("exposicao-municipal-vs-car", "confronto-plataforma-vs-cpi"))
        )

        ctx, used = store.retrieve_context("por que OLS da vies segundo Assuncao 2020?", max_pages=3)
        self.assertIn("Assunção", ctx)
        self.assertGreaterEqual(len(used), 1)


class TestWikiAgentAndHttpIntegration(unittest.TestCase):
    def test_agent_local_fallback_answers_conceptual_questions_from_wiki(self) -> None:
        plan = plan_local_fallback("O que diz Ruggiero (2026) sobre fronteiras C1 a C5?", {})
        self.assertEqual(plan.steps, [])
        self.assertEqual(plan.model, "local-wiki")
        self.assertGreaterEqual(len(plan.wikiSources), 1)
        self.assertIn("LLM Wiki", plan.reply)

        plan_tab = plan_local_fallback("Abrir Curva de Pareto", {})
        self.assertEqual(len(plan_tab.steps), 1)
        self.assertEqual(plan_tab.steps[0].action, "open_analytics")
        self.assertIn("prodes-amazonia-legal", plan_tab.wikiSources)

    def test_wiki_http_routes_and_health(self) -> None:
        with TestClient(app) as client:
            h = client.get("/api/health")
            self.assertEqual(h.status_code, 200)
            self.assertTrue(h.json()["wiki"]["ready"])
            self.assertEqual(h.json()["wiki"]["totalPages"], 20)

            idx = client.get("/v1/wiki/index")
            self.assertEqual(idx.status_code, 200)
            self.assertEqual(idx.json()["totalPages"], 20)

            srch = client.get("/v1/wiki/search", params={"q": "falacia ecologica CAR", "top_k": 3})
            self.assertEqual(srch.status_code, 200)
            self.assertGreaterEqual(srch.json()["totalResultados"], 1)

            pg = client.get("/v1/wiki/page/ponto-cego-lca-recursos-livres")
            self.assertEqual(pg.status_code, 200)
            self.assertIn("51,1%", pg.json()["content"])

            nf = client.get("/v1/wiki/page/pagina-inexistente")
            self.assertEqual(nf.status_code, 404)

            lt = client.get("/v1/wiki/lint")
            self.assertEqual(lt.status_code, 200)
            self.assertTrue(lt.json()["ok"])

    def test_mcp_uses_llm_wiki_and_exposes_wiki_resources(self) -> None:
        resp = handle_jsonrpc_message(
            {
                "jsonrpc": "2.0",
                "id": 101,
                "method": "tools/call",
                "params": {"name": "consultar_wiki", "arguments": {"query": "CMN 5.193 LCA"}},
            }
        )
        assert resp is not None
        self.assertFalse(resp["result"]["isError"])
        payload = json.loads(resp["result"]["content"][0]["text"])
        self.assertEqual(payload["engine"], "llm-wiki")
        self.assertGreaterEqual(payload["totalResultados"], 1)

        r_list = handle_jsonrpc_message({"jsonrpc": "2.0", "id": 102, "method": "resources/list"})
        assert r_list is not None
        uris = [r["uri"] for r in r_list["result"]["resources"]]
        self.assertIn("picd://wiki/index", uris)
        self.assertIn("picd://wiki/ponto-cego-lca-recursos-livres", uris)

        r_read = handle_jsonrpc_message(
            {
                "jsonrpc": "2.0",
                "id": 103,
                "method": "resources/read",
                "params": {"uri": "picd://wiki/ponto-cego-lca-recursos-livres"},
            }
        )
        assert r_read is not None
        self.assertIn("51,1%", r_read["result"]["contents"][0]["text"])


if __name__ == "__main__":
    unittest.main()
