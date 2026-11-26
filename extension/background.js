// Right-click menu: "Add to Pip's lesson" saves the highlighted text as a clip.
// Clips wait in chrome.storage until the Pip tab takes them (see bridge.js).
const MAX_CLIPS = 20
const MAX_CHARS = 2000

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'pip-add', title: "Add to Pip's lesson", contexts: ['selection'] })
})

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'pip-add' || !info.selectionText) return
  const text = info.selectionText.trim().slice(0, MAX_CHARS)
  if (!text) return
  const { pipClips = [] } = await chrome.storage.local.get('pipClips')
  const clip = { id: crypto.randomUUID(), text, url: tab?.url ?? '', title: (tab?.title ?? '').slice(0, 120), at: Date.now() }
  const next = [...pipClips, clip].slice(-MAX_CLIPS)
  await chrome.storage.local.set({ pipClips: next })
})

chrome.storage.onChanged.addListener((changes) => {
  if (!changes.pipClips) return
  const n = (changes.pipClips.newValue ?? []).length
  chrome.action.setBadgeText({ text: n ? String(n) : '' })
  chrome.action.setBadgeBackgroundColor({ color: '#7d1d34' })
})
