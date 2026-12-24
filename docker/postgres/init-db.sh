#!/bin/sh
set -eu

echo "[picd-postgres] Aplicando schema core (04_schema_core_postgres.sql)..."
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -f /opt/picd/sql/04_schema_core_postgres.sql

echo "[picd-postgres] Aplicando camada analítica marts (05_marts_views_postgres.sql)..."
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -f /opt/picd/sql/05_marts_views_postgres.sql

echo "[picd-postgres] Inicializando Materialized Views (marts.refresh_all)..."
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -c "SELECT marts.refresh_all(FALSE);"

if [ -n "${POSTGRES_RO_USER:-}" ] && [ -n "${POSTGRES_RO_PASSWORD:-}" ]; then
  echo "[picd-postgres] Configurando role somente leitura '${POSTGRES_RO_USER}' para MCP/SQL..."
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    --set=ro_user="$POSTGRES_RO_USER" \
    --set=ro_pass="$POSTGRES_RO_PASSWORD" \
    --set=db_name="$POSTGRES_DB" <<'EOSQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'ro_user', :'ro_pass')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'ro_user')
\gexec

SELECT format('ALTER ROLE %I SET default_transaction_read_only = on', :'ro_user') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', :'db_name', :'ro_user') \gexec
SELECT format('GRANT USAGE ON SCHEMA core, marts TO %I', :'ro_user') \gexec
SELECT format('GRANT SELECT ON ALL TABLES IN SCHEMA core, marts TO %I', :'ro_user') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT SELECT ON TABLES TO %I', :'ro_user') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES IN SCHEMA marts GRANT SELECT ON TABLES TO %I', :'ro_user') \gexec
EOSQL
fi

echo "[picd-postgres] Inicialização concluída."
