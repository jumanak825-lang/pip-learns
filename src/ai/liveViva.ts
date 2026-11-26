// The Professor's live viva: Gemini Live API through Firebase AI Logic (getLiveGenerativeModel +
// startAudioConversation), connected through Pip's relay so App Check stays enforced.
// Real-time speech in and out; the Professor reports each verdict with function calls.
import { getLiveGenerativeModel, ResponseModality, startAudioConversation, type FunctionCall, type FunctionResponse } from 'firebase/ai'
import { fb, track } from '../firebase'
import { rcString } from '../config/remote'
import { recordCall } from '../lib/telemetry'
import { connectViaRelay } from '../lib/liveRelay'
import { liveVivaSystem, liveVivaTools } from './prompts'
import type { Verdict } from './viva'

export interface LiveAnswer {
  question: string
  verdict: Verdict
  feedback: string
}

export interface LiveVivaHandle {
  stop: () => Promise<void>
}

const VERDICTS: Verdict[] = ['solid', 'partly', 'missing']

export async function startLiveViva(opts: {
  topic: string
  lesson: string
  onAnswer: (a: LiveAnswer) => void
  onEnd: (passed: boolean) => void
  onClose: (reason: string) => void
}): Promise<LiveVivaHandle> {
  const t0 = performance.now()
  const model = getLiveGenerativeModel(fb().ai, {
    model: rcString('cloud_model_live'),
    generationConfig: {
      responseModalities: [ResponseModality.AUDIO],
      // Transcripts of both voices (shown to the relay's debug log; the Live API returns them as text).
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: rcString('live_voice') || 'Charon' } } },
    },
    systemInstruction: liveVivaSystem(opts.topic, opts.lesson),
    tools: liveVivaTools,
  })
  let session
  try {
    session = await connectViaRelay(() => model.connect())
  } catch (e) {
    recordCall({ stage: 'viva', source: 'IN_CLOUD', ms: Math.round(performance.now() - t0), ok: false })
    track('pip_call_error', { stage: 'viva', source: 'IN_CLOUD', live: true })
    throw e
  }
  recordCall({ stage: 'viva', source: 'IN_CLOUD', ms: Math.round(performance.now() - t0), ok: true })
  track('pip_call', { source: 'IN_CLOUD', stage: 'viva', live: true })

  const handle = (calls: FunctionCall[]): FunctionResponse => {
    for (const c of calls) {
      const args = (c.args ?? {}) as Record<string, unknown>
      if (c.name === 'recordAnswer') {
        const v = String(args.verdict) as Verdict
        opts.onAnswer({
          question: String(args.question ?? ''),
          verdict: VERDICTS.includes(v) ? v : 'partly',
          feedback: String(args.feedback ?? ''),
        })
      } else if (c.name === 'endViva') {
        opts.onEnd(Boolean(args.passed))
      }
    }
    const first = calls[0]!
    return { id: first.id, name: first.name, response: { ok: true } }
  }

  const controller = await startAudioConversation(session, { functionCallingHandler: async (calls) => handle(calls) })
  // The Professor speaks first.
  await session.sendTextRealtime('The student is ready. Please greet them and ask the first question.')

  let stopped = false
  const stop = async () => {
    if (stopped) return
    stopped = true
    await controller.stop().catch(() => undefined)
    if (!session.isClosed) await session.close().catch(() => undefined)
  }
  // Notice when the server ends the session (time limit, network) so the UI can wrap up.
  const poll = setInterval(() => {
    if (session.isClosed) {
      clearInterval(poll)
      if (!stopped) opts.onClose('The live connection ended.')
    }
  }, 1000)
  return {
    stop: async () => {
      clearInterval(poll)
      await stop()
    },
  }
}
