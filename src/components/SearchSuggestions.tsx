// Google Search suggestions returned with grounded answers. Google's terms require showing them
// when Grounding with Google Search is used. The HTML goes in a shadow root, as the Firebase docs
// recommend, so its styles stay isolated from the app.
import { useEffect, useRef } from 'react'

export function SearchSuggestions({ html, className }: { html: string; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = host.current
    if (!el) return
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' })
    root.innerHTML = html
  }, [html])
  return <div ref={host} className={className} aria-label="Related Google searches" />
}
