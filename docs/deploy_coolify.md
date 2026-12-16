# Guia de Deploy em Produção — Coolify + CI/CD Contínuo

Este guia descreve como publicar toda a stack do **PICD** no **Coolify** (PostgreSQL 16 + API REST v1 + Agente IA + Servidor MCP remoto + Frontend React/Nginx) a partir do repositório `https://github.com/arickjurdan/fork_rural_credit.git` com entrega contínua a cada push.

> **Nota sobre a branch de produção (temporário):** após a mudança de repositório, a branch **`feat/interface`** está sendo tratada temporariamente como branch principal (`main`). A seção [6. Como reverter para `main` depois](#6-como-reverter-para-main-depois) lista os pontos exatos para trocar quando consolidar a `main`.

---

## 1. Arquitetura publicada (`docker-compose.yml`)

O arquivo [`docker-compose.yml`](../docker-compose.yml) na raiz do repositório sobe os **3 serviços** na mesma rede privada do Coolify:

| Serviço | Imagem / Dockerfile | Porta interna | Papel |
| :--- | :--- | :---: | :--- |
| **`postgres`** | `docker/postgres/Dockerfile` (`postgres:16-alpine`) | `5432` | Schemas `core` (3NF) e `marts` (SQL) + role somente leitura `picd_ro` + volume persistente `postgres_data` |
| **`api`** | `Dockerfile.api` (`python:3.12-slim`) | `8000` | Starlette/Uvicorn: `/v1/*`, `/api/agent/plan`, `/mcp` (Streamable HTTP) e `/v1/wiki/*` |
| **`web`** | `front/Dockerfile` (`node:22-alpine` → `nginx:1.27-alpine`) | `80` | SPA React 19 + proxy reverso transparente de `/api/*`, `/v1/*`, `/mcp` e `/health` para `api:8000` |

Com o proxy reverso no `web`, **um único domínio** (ex.: `https://picd.seudominio.com`) serve tudo na mesma origem sem problemas de CORS:
- Painel interativo: `https://picd.seudominio.com/`
- API REST v1: `https://picd.seudominio.com/v1/exposicao`
- Healthcheck: `https://picd.seudominio.com/api/health`
- Servidor MCP remoto (JSON-RPC 2.0): `https://picd.seudominio.com/mcp`

*(Opcionalmente, você também pode vincular um segundo subdomínio `https://api.seudominio.com` diretamente ao serviço `api:8000`.)*

---

## 2. Configuração inicial no Coolify (passo a passo)

1. No painel do Coolify, vá em **Projects → + New Resource → Public/Private Repository (GitHub App)** e selecione:
   - **Repositório:** `arickjurdan/fork_rural_credit`
   - **Branch:** `feat/interface` *(temporariamente como `main`)*
   - **Build Pack:** `Docker Compose`
   - **Docker Compose Location:** `/docker-compose.yml`

2. Em **Services → `web` → Domains**, informe o domínio da plataforma (ex.: `https://picd.seudominio.com`) apontando para a porta **`80`**.
   - Deixe `postgres` **sem domínio público** (apenas rede interna privada).

3. Em **Environment Variables**, cadastre:

   ```env
   POSTGRES_DB=picd
   POSTGRES_USER=picd
   POSTGRES_PASSWORD=<GERE_UMA_SENHA_FORTE>
   POSTGRES_RO_USER=picd_ro
   POSTGRES_RO_PASSWORD=<GERE_UMA_SENHA_RO_FORTE>

   DATABASE_BACKEND=auto
   DATABASE_SCHEMA=marts
   CORS_ORIGINS=*
   API_WORKERS=2

   # Agente IA (OpenCode / DeepSeek / OpenAI-compatível)
   AI_API_BASE_URL=https://opencode.ai/zen/v1
   AI_API_KEY=<SUA_CHAVE_API>
   AI_MODEL=deepseek-v4.1-flash

   # Opcional: exigir Bearer token nas chamadas POST /mcp
   MCP_AUTH_TOKEN=
   ```

4. Clique em **Deploy**.
   - No 1º boot (antes da carga dos ~4,68M registros no PostgreSQL), `DATABASE_BACKEND=auto` detecta automaticamente que o Postgres ainda está vazio e serve a API REST v1 via `data/marts/*.parquet` embutidos na imagem — a plataforma já sobe 100% funcional desde o primeiro minuto.

---

## 3. Carga histórica inicial do PostgreSQL (`2013–2023`)

Como `data/raw/` e `data/interim/` (~1 GB) não ficam no Git, a carga inicial (e qualquer carga completa futura) é feita da sua máquina local via túnel SSH em ~30 segundos usando `COPY`:

```bash
# 1. Descubra o IP interno ou nome do container Postgres na VPS (via SSH na VPS):
#    docker ps --format "{{.Names}}" | grep postgres
#    docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' <container_postgres>

# 2. Terminal 1 — abra túnel SSH seguro para a porta 5432 interna:
ssh -L 5433:<IP_INTERNO_POSTGRES>:5432 <usuario>@<ip-vps>

# 3. Terminal 2 — execute o script de carga e validação:
./scripts/seed_postgres_coolify.sh \
  --database-url "postgresql://picd:<POSTGRES_PASSWORD>@localhost:5433/picd" \
  --scope all \
  --api-url "https://picd.seudominio.com"
```

> Dica: use `--scope amazonia_legal` se quiser reduzir o uso de disco no Postgres de ~1,0 GB para ~400 MB.

Após o script concluir:
1. Reinicie apenas o serviço **`api`** no Coolify (ou altere `DATABASE_BACKEND=postgres` e dê redeploy).
2. Verifique `GET https://picd.seudominio.com/api/health` — o campo `database.backend` passará a exibir `"postgres"` com `populated: true`.
3. O volume `postgres_data` é persistente: **nenhum deploy futuro via Git apaga os dados do banco**.

---

## 4. Conectando clientes MCP ao servidor publicado

Qualquer cliente MCP compatível com **Streamable HTTP** (Antigravity, Claude Desktop, Cursor, VS Code) pode conectar diretamente:

```json
{
  "mcpServers": {
    "picd-postgres-remoto": {
      "url": "https://picd.seudominio.com/mcp",
      "transport": "streamable-http"
    }
  }
}
```

- As consultas SQL em `consultar_sql_postgres` usam automaticamente `DATABASE_RO_URL` (role `picd_ro` com `default_transaction_read_only = on`), além de validação lexical, `SET TRANSACTION READ ONLY`, timeout de 8s e limite rígido de 200 linhas.

---

## 5. Fluxo de desenvolvimento contínuo (Push → CI → Produção)

O workflow [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) roda automaticamente a cada push ou Pull Request em `feat/interface`:
1. **`backend-qa`**: executa toda a suíte `pytest tests/`, valida `python -m src.wiki --lint` e faz smoke-test do MCP.
2. **`frontend-qa`**: executa `npm run typecheck` e `npm run build` no Vite.
3. **`compose-validate`**: valida a sintaxe do `docker-compose.yml`.
4. **`deploy-coolify`**: se tudo passar, dispara o deploy no Coolify.

### Escolha UM dos dois modos de disparo automático (recomendado: Modo A)

- **Modo A — Deploy somente após CI verde (recomendado):**
  1. No Coolify, desative **Auto Deploy** no recurso e copie a **Deploy Webhook URL** (aba *Webhooks*).
  2. No GitHub (`Settings → Secrets and variables → Actions`), crie os secrets:
     - `COOLIFY_WEBHOOK_URL`: URL do webhook de deploy do Coolify.
     - `COOLIFY_API_TOKEN`: token de API gerado no Coolify (*Keys & Tokens → API tokens*), se o Coolify exigir autenticação no webhook.
  3. Fluxo diário: desenvolva features em branches (`feat/nova-feature`), abra PR para `feat/interface` (CI valida tudo) e faça merge — o Coolify atualiza produção automaticamente somente com builds verdes.

- **Modo B — Auto Deploy nativo do Coolify (mais simples):**
  1. Deixe **Auto Deploy** ativado no Coolify (via GitHub App) na branch `feat/interface`.
  2. Não precisa criar `COOLIFY_WEBHOOK_URL` no GitHub (o job `deploy-coolify` encerra com aviso informativo sem falhar).

---

## 6. Como reverter para `main` depois

Quando o repositório for reorganizado e `main` (ou `master`) voltar a ser a branch principal de produção:

1. Faça merge de `feat/interface` em `main` e defina `main` como *Default branch* no GitHub.
2. Atualize apenas estes 3 pontos no código:
   - `front/src/config.ts` (`GIT_BRANCH` default → `"main"`)
   - `front/Dockerfile` e `docker-compose.yml` (`VITE_GIT_BRANCH` default → `"main"`)
   - `.github/workflows/ci-cd.yml` (remover `feat/interface` dos gatilhos, mantendo `main`)
3. No painel do Coolify, altere a **Branch** do recurso de `feat/interface` para `main`.

---

## 7. Teste local da stack Docker antes de subir

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
```

- Frontend + Proxy: `http://localhost:8080`
- Healthcheck API: `http://localhost:8080/api/health`
- MCP remoto: `http://localhost:8080/mcp`
