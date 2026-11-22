// Pure helper: read the wait a 429 / RESOURCE_EXHAUSTED error asks for. Unit tested.

/** For a per-minute rate-limit error, the wait the server asked for (ms); otherwise null. */
export function rateLimitDelay(e: unknown): number | null {
  const m = String((e as Error)?.message ?? e)
  if (!/429|resource_exhausted|quota exceeded|exceeded your current quota/i.test(m)) return null
  // A daily quota will not recover in seconds; fail fast so the user sees a clear message.
  if (/per ?day/i.test(m)) return null
  const secs = /retry in ([\d.]+)\s*s/i.exec(m)?.[1] ?? /"retryDelay":\s*"([\d.]+)s"/.exec(m)?.[1]
  const ms = secs ? Math.ceil(Number(secs) * 1000) : 20_000
  return Math.min(Math.max(ms, 1000), 65_000) + 500
}
