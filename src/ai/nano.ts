// Gemini Nano availability in Chrome (Prompt API global `LanguageModel`).
// Availability is read without side effects. The download only starts from a user click.

export type NanoStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported'

interface LanguageModelGlobal {
  availability(opts?: unknown): Promise<string>
  create(opts?: {
    monitor?: (m: EventTarget) => void
    expectedInputs?: unknown
    expectedOutputs?: unknown
  }): Promise<{ destroy(): void }>
}

function lm(): LanguageModelGlobal | null {
  const g = globalThis as unknown as { LanguageModel?: LanguageModelGlobal }
  return g.LanguageModel ?? null
}

const IO = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

let lastStatus: NanoStatus | null = null

/** Last known status, so "prefer on device" calls know whether they will really hit the cloud. */
export function nanoReady(): boolean {
  return lastStatus === 'available'
}

export async function nanoStatus(): Promise<NanoStatus> {
  lastStatus = await readStatus()
  return lastStatus
}

async function readStatus(): Promise<NanoStatus> {
  const api = lm()
  if (!api) return 'unsupported'
  try {
    const s = await Promise.race([
      api.availability(IO),
      new Promise<string>((r) => setTimeout(() => r('unavailable'), 4000)),
    ])
    if (s === 'available' || s === 'downloadable' || s === 'downloading' || s === 'unavailable') return s
    // older Chrome builds used "readily" / "after-download"
    if (s === 'readily') return 'available'
    if (s === 'after-download') return 'downloadable'
    return 'unavailable'
  } catch {
    return 'unavailable'
  }
}

/** Must be called from a click handler. Resolves when the model is ready. */
export async function downloadNano(onProgress: (fraction: number) => void): Promise<void> {
  const api = lm()
  if (!api) throw new Error('This browser has no on-device model.')
  const session = await api.create({
    ...IO,
    monitor(m) {
      m.addEventListener('downloadprogress', (e) => {
        const loaded = (e as unknown as { loaded: number }).loaded
        onProgress(Math.max(0, Math.min(1, loaded)))
      })
    },
  })
  session.destroy()
  lastStatus = 'available'
  onProgress(1)
}
