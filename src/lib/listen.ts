// Speech recognition (Chrome's Web Speech API) for spoken answers. Interim text while speaking,
// final text when done. Returns null when the browser has no speech recognition.
import { useEffect, useRef, useState } from 'react'

interface SpeechRec {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

type Ctor = new () => SpeechRec

export function speechRecognitionCtor(): Ctor | null {
  const g = globalThis as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
  return g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null
}

export function useListen() {
  const [listening, setListening] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<SpeechRec | null>(null)
  const finalText = useRef('')

  useEffect(() => () => rec.current?.stop(), [])

  function start() {
    const Rec = speechRecognitionCtor()
    if (!Rec) {
      setError('unsupported')
      return
    }
    finalText.current = ''
    setText('')
    setError(null)
    const r = new Rec()
    r.continuous = true
    r.interimResults = true
    r.lang = 'en-US'
    r.onresult = (e) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!
        if (res.isFinal) finalText.current += ' ' + res[0]!.transcript
        else interim += res[0]!.transcript
      }
      setText((finalText.current + ' ' + interim).trim())
    }
    r.onerror = (e) => setError(e.error)
    r.onend = () => setListening(false)
    rec.current = r
    r.start()
    setListening(true)
  }

  function stop() {
    rec.current?.stop()
    setListening(false)
  }

  return { listening, text, setText, error, start, stop, supported: !!speechRecognitionCtor() }
}
