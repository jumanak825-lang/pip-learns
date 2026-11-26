// Route the AI Logic Live API through Pip's relay (relay/server.mjs).
// The web SDK opens its Live WebSocket with only the API key, and browsers cannot add headers, so
// with App Check enforced the server refuses it. For the duration of one connect() call, this
// points the SDK's WebSocket at the relay and sends the user's own tokens as the first frame; the
// relay puts them in real headers. Everything else (setup, audio, function calls) is the official SDK.
import { getLimitedUseToken } from 'firebase/app-check'
import { fb } from '../firebase'
import { rcString } from '../config/remote'

export function liveRelayUrl(): string {
  return rcString('live_relay_url') || ((import.meta.env.VITE_LIVE_RELAY_URL as string | undefined) ?? '')
}

export async function connectViaRelay<T>(connect: () => Promise<T>): Promise<T> {
  const relay = liveRelayUrl()
  if (!relay) throw new Error('No Live relay configured')
  const { app, appCheck, auth } = fb()
  if (!appCheck) throw new Error('App Check is not set up')
  // Limited-use token: a fresh one per Live session (replay protection).
  const [ac, id] = await Promise.all([getLimitedUseToken(appCheck), auth.currentUser?.getIdToken() ?? Promise.resolve('')])
  const hello = JSON.stringify({ pipRelay: { appCheck: ac.token, auth: id, appId: app.options.appId, key: app.options.apiKey } })

  const Native = window.WebSocket
  class RelaySocket extends Native {
    constructor(url: string | URL, protocols?: string | string[]) {
      const live = String(url).includes('BidiGenerateContent')
      super(live ? relay : url, protocols)
      // Registered before the SDK's own listener, so the hello goes out before the setup message.
      if (live) this.addEventListener('open', () => Native.prototype.send.call(this, hello), { once: true })
    }
  }
  window.WebSocket = RelaySocket as typeof WebSocket
  try {
    return await connect()
  } finally {
    window.WebSocket = Native
  }
}
