// Account: anonymous by default (judges need no login). "Save progress" links the guest account
// to Google, keeping the same uid and all saved work.
import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { LogOut, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { fb, isConfigured, signOutToGuest, upgradeToGoogle } from '@/firebase'
import { useApp } from '@/state'

export function AccountButton() {
  const { d } = useApp()
  const [user, setUser] = useState<User | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isConfigured) return
    return onAuthStateChanged(fb().auth, (u) => {
      setUser(u)
      if (u) d({ type: 'uid', uid: u.uid })
    })
  }, [d])

  if (!user) return null

  if (user.isAnonymous) {
    return (
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            const r = await upgradeToGoogle()
            toast.success(
              r.switched
                ? 'Signed in. This Google account already had Pip progress, so we opened that.'
                : 'Saved. Your progress now follows your Google account.',
            )
          } catch (e) {
            const code = (e as { code?: string }).code
            console.warn('[pip] Google sign-in failed', code ?? String(e))
            if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request')
              toast.error(
                code === 'auth/popup-blocked'
                  ? 'Allow pop-ups for this site, then try again.'
                  : code === 'auth/operation-not-allowed'
                    ? 'Google sign-in is not switched on for this app yet.'
                    : 'Could not sign in with Google.',
              )
          } finally {
            setBusy(false)
          }
        }}
        className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-sm whitespace-nowrap text-ink-2 hover:bg-paper-2 hover:text-ink sm:inline-flex"
      >
        <UserRound className="size-4" /> {busy ? 'Signing in…' : 'Save progress'}
      </button>
    )
  }

  return <SignedIn user={user} onSignedOut={() => d({ type: 'reset-topic' })} />
}

function SignedIn({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  const name = user.displayName ?? user.email ?? 'Signed in'
  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Account"
        className="inline-flex items-center gap-2 rounded-full border border-line bg-paper py-1 pr-3 pl-1 text-sm text-ink-2 hover:text-ink"
      >
        {user.photoURL ? (
          <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="size-6 rounded-full" />
        ) : (
          <span className="grid size-6 place-items-center rounded-full bg-pip text-xs text-ink">{name.charAt(0).toUpperCase()}</span>
        )}
        <span className="hidden max-w-28 truncate sm:inline">{user.displayName?.split(' ')[0] ?? 'You'}</span>
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-line bg-paper p-4 text-sm shadow-[var(--shadow-lift)]">
          <p className="font-medium">{user.displayName ?? 'Signed in'}</p>
          {user.email && <p className="truncate text-ink-3">{user.email}</p>}
          <p className="mt-2 text-xs text-ink-3">Your lessons, scores and classes are saved to this account.</p>
          <button
            onClick={async () => {
              try {
                await signOutToGuest()
                setOpen(false)
                toast.success('Signed out. You are a guest again.')
                onSignedOut()
              } catch {
                toast.error('Could not sign out.')
              }
            }}
            className="mt-3 inline-flex items-center gap-1.5 text-ink-2 hover:text-ink"
          >
            <LogOut className="size-3.5" /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}
