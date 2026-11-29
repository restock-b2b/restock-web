/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The API's origin when it is not served from the same origin as this app. */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
