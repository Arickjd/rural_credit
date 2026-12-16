#!/usr/bin/env bash
# ==============================================================================
# Carga inicial (ou reset completo) do PostgreSQL publicado no Coolify.
#
# Como `data/raw/` e `data/interim/` (~1 GB) não ficam no Git, execute este
# script a partir da sua máquina local após abrir um túnel SSH para a VPS (ou
# apontando para a URL pública temporária do PostgreSQL):
#
#   # Terminal 1 (túnel SSH até o container Postgres na VPS):
#   ssh -L 5433:<host-ou-ip-interno-postgres>:5432 <usuario>@<ip-vps>
#
#   # Terminal 2 (carga completa ~30s via COPY):
#   ./scripts/seed_postgres_coolify.sh \
#     --database-url "postgresql://picd:<SENHA>@localhost:5433/picd" \
#     --scope all \
#     --api-url "https://seu-dominio.com"
# ==============================================================================

set -euo pipefail

DATABASE_URL_ARG="${DATABASE_URL:-}"
SCOPE="all"
API_URL=""
PYTHON_BIN="${PYTHON_BIN:-python3}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --database-url)
      DATABASE_URL_ARG="$2"
      shift 2
      ;;
    --scope)
      SCOPE="$2"
      shift 2
      ;;
    --api-url)
      API_URL="${2%/}"
      shift 2
      ;;
    --python)
      PYTHON_BIN="$2"
      shift 2
      ;;
    -h|--help)
      sed -n '2,18p' "$0"
      exit 0
      ;;
    *)
      echo "Argumento desconhecido: $1" >&2
      exit 1
      ;;
  esac
done

if [[ -z "$DATABASE_URL_ARG" ]]; then
  echo "Erro: informe --database-url \"postgresql://picd:<SENHA>@localhost:5433/picd\" (ou defina DATABASE_URL)." >&2
  exit 1
fi

echo "[1/3] Carregando schemas core + marts via COPY (scope=${SCOPE})..."
"$PYTHON_BIN" -m src.db.build_postgres \
  --reset \
  --scope "$SCOPE" \
  --database-url "$DATABASE_URL_ARG"

if [[ -n "$API_URL" ]]; then
  echo ""
  echo "[2/3] Verificando API publicada em ${API_URL}/api/health ..."
  curl -fsS "${API_URL}/api/health"
  echo ""
  echo "[3/3] Verificando MCP remoto em ${API_URL}/mcp ..."
  curl -fsS "${API_URL}/mcp"
  echo ""
  echo ""
  echo "Lembrete: se a API iniciou antes desta carga com DATABASE_BACKEND=auto,"
  echo "reinicie apenas o serviço 'api' no Coolify para alternar de Parquet para PostgreSQL."
else
  echo ""
  echo "[OK] Banco populado com sucesso! Reinicie o serviço 'api' no Coolify caso ele tenha iniciado antes da carga."
fi
