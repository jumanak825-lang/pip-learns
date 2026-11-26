// Runs only on Pip's own pages. Hands saved clips to the app with window.postMessage and clears
// the ones the app says it took. Clips are plain text; the app never renders them as HTML.
const ORIGIN = location.origin

async function offer() {
  const { pipClips = [] } = await chrome.storage.local.get('pipClips')
  window.postMessage({ type: 'pip-ext-clips', clips: pipClips }, ORIGIN)
}

window.addEventListener('message', async (ev) => {
  if (ev.source !== window || ev.origin !== ORIGIN) return
  const msg = ev.data
  if (!msg || typeof msg !== 'object') return
  if (msg.type === 'pip-ext-hello') return offer()
  if (msg.type === 'pip-ext-taken' && Array.isArray(msg.ids)) {
    const { pipClips = [] } = await chrome.storage.local.get('pipClips')
    await chrome.storage.local.set({ pipClips: pipClips.filter((c) => !msg.ids.includes(c.id)) })
  }
})

chrome.storage.onChanged.addListener((changes) => {
  if (changes.pipClips) offer()
})

offer()
