# --- Stage 1: Build do Frontend (React 19 + TypeScript + Vite 6) --------------
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . ./

ARG VITE_API_ORIGIN=""
ARG VITE_API_BASE_URL=""
ARG VITE_MCP_HTTP_URL=""
ARG VITE_PUBLIC_APP_URL=""
ARG VITE_GITHUB_URL="https://github.com/arickjurdan/fork_rural_credit"
ARG VITE_GIT_BRANCH="feat/interface"

ENV VITE_API_ORIGIN=${VITE_API_ORIGIN} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_MCP_HTTP_URL=${VITE_MCP_HTTP_URL} \
    VITE_PUBLIC_APP_URL=${VITE_PUBLIC_APP_URL} \
    VITE_GITHUB_URL=${VITE_GITHUB_URL} \
    VITE_GIT_BRANCH=${VITE_GIT_BRANCH}

RUN npm run build

# --- Stage 2: Nginx (SPA + Proxy Reverso /api, /v1 e /mcp) --------------------
FROM nginx:1.27-alpine

ENV API_UPSTREAM=api:8000 \
    NGINX_ENVSUBST_FILTER=^API_UPSTREAM$

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1/nginx-health || exit 1
