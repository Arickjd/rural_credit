"""Testes das adaptações de produção (Coolify, CORS, DATABASE_RO_URL e MCP HTTP)."""

from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from starlette.testclient import TestClient

from src.api.app import _parse_cors_origins, app
from src.db.config import DatabaseSettings
from src.db.factory import create_repository


class TestProductionDeployConfig(unittest.TestCase):
    def test_database_ro_url_normalized(self) -> None:
        settings = DatabaseSettings(
            backend="auto",
            database_url="postgres://picd:pw@postgres:5432/picd",
            database_ro_url="postgresql://picd_ro:ro@postgres:5432/picd",
        )
        self.assertEqual(
            settings.database_url,
            "postgresql+psycopg://picd:pw@postgres:5432/picd",
        )
        self.assertEqual(
            settings.database_ro_url,
            "postgresql+psycopg://picd_ro:ro@postgres:5432/picd",
        )

    def test_cors_origins_parsing(self) -> None:
        with patch.dict(os.environ, {"CORS_ORIGINS": "*"}):
            self.assertEqual(_parse_cors_origins(), ["*"])
        with patch.dict(
            os.environ,
            {"CORS_ORIGINS": "https://picd.org, https://api.picd.org "},
        ):
            self.assertEqual(_parse_cors_origins(), ["https://picd.org", "https://api.picd.org"])

    def test_auto_backend_degrades_gracefully_when_postgres_unreachable(self) -> None:
        # Simula 1º boot antes de o PostgreSQL estar acessível/populado
        settings = DatabaseSettings(
            backend="auto",
            database_url="postgresql://picd:pw@127.0.0.1:1/picd",
        )
        repo = create_repository(settings)
        self.assertIn(repo.backend_name, {"parquet", "json"})

    def test_http_health_and_mcp_endpoints(self) -> None:
        client = TestClient(app)

        r_health = client.get("/health")
        self.assertEqual(r_health.status_code, 200)
        self.assertTrue(r_health.json()["ok"])

        r_api_health = client.get("/api/health")
        self.assertEqual(r_api_health.status_code, 200)
        self.assertTrue(r_api_health.json()["ok"])

        r_mcp_info = client.get("/mcp")
        self.assertEqual(r_mcp_info.status_code, 200)
        self.assertEqual(r_mcp_info.json()["transport"], "streamable-http")
        self.assertEqual(r_mcp_info.json()["toolsCount"], 10)

        r_mcp_del = client.delete("/mcp")
        self.assertEqual(r_mcp_del.status_code, 204)

        with patch.dict(os.environ, {"MCP_AUTH_TOKEN": "segredo-teste"}):
            r_unauth = client.post(
                "/mcp",
                json={"jsonrpc": "2.0", "id": 1, "method": "ping"},
            )
            self.assertEqual(r_unauth.status_code, 401)

            r_auth = client.post(
                "/mcp",
                headers={"Authorization": "Bearer segredo-teste"},
                json={"jsonrpc": "2.0", "id": 1, "method": "ping"},
            )
            self.assertEqual(r_auth.status_code, 200)
            self.assertEqual(r_auth.json()["result"], {})


if __name__ == "__main__":
    unittest.main()
