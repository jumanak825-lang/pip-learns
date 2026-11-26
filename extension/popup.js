const PIP_URL = 'https://pip-hackathon.web.app/'
const list = document.getElementById('list')

async function render() {
  const { pipClips = [] } = await chrome.storage.local.get('pipClips')
  list.replaceChildren()
  if (pipClips.length === 0) {
    const li = document.createElement('li')
    li.className = 'empty'
    li.textContent = 'No clips yet.'
    list.append(li)
    return
  }
  for (const c of [...pipClips].reverse()) {
    const li = document.createElement('li')
    li.textContent = c.text.length > 160 ? c.text.slice(0, 160) + '...' : c.text
    const small = document.createElement('small')
    small.textContent = c.title || c.url
    li.append(small)
    list.append(li)
  }
}

document.getElementById('clear').addEventListener('click', async () => {
  await chrome.storage.local.set({ pipClips: [] })
  render()
})

document.getElementById('open').addEventListener('click', async () => {
  await chrome.tabs.create({ url: PIP_URL })
  window.close()
})

render()
