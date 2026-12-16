/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_ORIGIN?: string
  readonly VITE_API_BASE_URL?: string
  readonly VITE_MCP_HTTP_URL?: string
  readonly VITE_PUBLIC_APP_URL?: string
  readonly VITE_GITHUB_URL?: string
  readonly VITE_GIT_BRANCH?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const __BUILD_DATE__: string
