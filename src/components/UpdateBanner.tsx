// Remote Config `minimum_version`: if this copy of Pip is older (for example a cached offline copy),
// ask the user to reload so they get the fixed version.
import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { APP_VERSION, isConfigured, rcReady, track } from '@/firebase'
import { rcString } from '@/config/remote'
import { isOutdated } from '@/lib/version'

export function UpdateBanner() {
  const [outdated, setOutdated] = useState(false)
  useEffect(() => {
    if (!isConfigured) return
    void rcReady.then(() => {
      const min = rcString('minimum_version')
      if (isOutdated(APP_VERSION, min)) {
        setOutdated(true)
        track('update_prompt', { current: APP_VERSION, minimum: min })
      }
    })
  }, [])
  if (!outdated) return null
  return (
    <div className="flex items-center justify-center gap-3 bg-accent px-4 py-2 text-sm text-accent-ink">
      A newer version of Pip is ready.
      <button
        onClick={async () => {
          // Drop the cached app shell so the reload fetches the new build.
          const reg = await navigator.serviceWorker?.getRegistration()
          await reg?.update().catch(() => undefined)
          location.reload()
        }}
        className="inline-flex items-center gap-1 rounded-full bg-accent-ink/15 px-3 py-0.5 font-medium hover:bg-accent-ink/25"
      >
        <RefreshCw className="size-3.5" /> Reload
      </button>
    </div>
  )
}
