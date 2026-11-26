// Semantic version compare for the Remote Config `minimum_version` check.

/** -1 if a < b, 0 if equal, 1 if a > b. Missing parts count as 0; non-numbers count as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.trim().replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0)
  const pb = b.trim().replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return d < 0 ? -1 : 1
  }
  return 0
}

export function isOutdated(current: string, minimum: string): boolean {
  return !!minimum.trim() && compareVersions(current, minimum) < 0
}
