export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms)
  })
}

export function createTimeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal !== "undefined" && typeof (AbortSignal as any).timeout === "function") {
    return (AbortSignal as any).timeout(ms) as AbortSignal
  }
  const ctrl = new AbortController()
  const timer = globalThis.setTimeout(() => ctrl.abort(), ms)
  ctrl.signal.addEventListener(
    "abort",
    () => {
      globalThis.clearTimeout(timer)
    },
    { once: true },
  )
  return ctrl.signal
}
