function matchVibexPrefix(): string | null {
  if (typeof window === "undefined") return null
  const m = window.location.pathname.match(/^\/(?:app-preview|p)\/app-[0-9a-f]{32}(?=\/|$)/)
  return m ? m[0] : null
}

export function getPocketBaseUrl(): string {
  const prefix = matchVibexPrefix()
  return prefix ? `${prefix}/__pb` : "/__pb"
}

export function getBasename(): string {
  return matchVibexPrefix() ?? "/"
}
