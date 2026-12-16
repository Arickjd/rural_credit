FROM postgres:16-alpine

# Embute os schemas SQL oficiais diretamente na imagem para evitar problemas com
# bind mounts relativos em deploys Docker Compose no Coolify.
COPY sql/04_schema_core_postgres.sql /opt/picd/sql/04_schema_core_postgres.sql
COPY sql/05_marts_views_postgres.sql /opt/picd/sql/05_marts_views_postgres.sql
COPY docker/postgres/init-db.sh /docker-entrypoint-initdb.d/01-init-picd.sh

RUN chmod +x /docker-entrypoint-initdb.d/01-init-picd.sh
