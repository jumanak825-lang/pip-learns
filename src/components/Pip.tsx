// Pip: a small seed-shaped student with a sprout on top. Large Pips render in 3D (Pip3D, three.js,
// loaded lazily); small ones, reduced motion and machines without WebGL use the SVG Pip below.
import { Component, lazy, Suspense, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { cn } from '@/lib/utils'

export type Mood = 'idle' | 'thinking' | 'happy' | 'confused' | 'sad' | 'sleepy'

const Pip3D = lazy(() => import('./Pip3D'))

let webgl: boolean | null = null
export function can3d(): boolean {
  if (webgl !== null) return webgl
  try {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return (webgl = false)
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') ?? c.getContext('webgl')
    webgl = Boolean(gl)
    ;(gl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webgl = false
  }
  return webgl
}

class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    webgl = false
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function Pip(props: { mood?: Mood; size?: number; className?: string; flat?: boolean }) {
  const size = props.size ?? 160
  const flat = <Pip2D {...props} />
  if (props.flat || size < 100 || !can3d()) return flat
  return (
    <Fallback fallback={flat}>
      <Suspense fallback={flat}>
        <Pip3D mood={props.mood} size={size} className={props.className} />
      </Suspense>
    </Fallback>
  )
}

export function Pip2D({ mood = 'idle', size = 160, className }: { mood?: Mood; size?: number; className?: string }) {
  const bob =
    mood === 'happy'
      ? { y: [0, -10, 0], rotate: [0, -3, 3, 0] }
      : mood === 'thinking'
        ? { rotate: [-2, 2, -2] }
        : mood === 'sleepy'
          ? { y: [0, 2, 0] }
          : { y: [0, -3, 0] }
  const dur = mood === 'happy' ? 0.7 : mood === 'thinking' ? 1.6 : 2.6

  return (
    <motion.div
      className={cn('relative inline-block select-none', className)}
      style={{ width: size, height: size }}
      animate={bob}
      transition={{ duration: dur, repeat: Infinity, ease: 'easeInOut' }}
      aria-label={`Pip looks ${mood}`}
      role="img"
    >
      <svg viewBox="0 0 160 160" width={size} height={size} overflow="visible">
        {/* shadow */}
        <ellipse cx="80" cy="150" rx="40" ry="5" fill="currentColor" className="text-ink/10" />
        {/* sprout */}
        <motion.g
          style={{ originX: '80px', originY: '40px' }}
          animate={{ rotate: mood === 'sad' ? 25 : mood === 'happy' ? [-8, 8, -8] : [-4, 4, -4] }}
          transition={{ duration: mood === 'happy' ? 0.5 : 2.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path d="M80 42 C80 30 80 24 82 16" stroke="var(--good)" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M82 18 C92 6 108 8 110 14 C100 24 90 24 82 18 Z" fill="var(--good)" />
          <path d="M80 26 C70 16 58 18 56 24 C64 32 74 30 80 26 Z" fill="var(--good)" opacity="0.8" />
        </motion.g>
        {/* raised hand when confused */}
        <AnimatePresence>
          {mood === 'confused' && (
            <motion.g
              initial={{ rotate: 40, opacity: 0 }}
              animate={{ rotate: [0, -8, 0], opacity: 1 }}
              exit={{ rotate: 40, opacity: 0 }}
              transition={{ duration: 0.6, repeat: Infinity, repeatType: 'mirror' }}
              style={{ originX: '128px', originY: '96px' }}
            >
              <path d="M124 98 C134 82 140 64 142 50" stroke="#1d1b16" strokeWidth="5" strokeLinecap="round" fill="none" />
              <circle cx="142" cy="46" r="8" fill="var(--pip)" stroke="#1d1b16" strokeWidth="3" />
            </motion.g>
          )}
        </AnimatePresence>
        {/* body */}
        <path
          d="M80 38 C114 38 136 66 136 98 C136 128 112 146 80 146 C48 146 24 128 24 98 C24 66 46 38 80 38 Z"
          fill="var(--pip)"
          stroke="#1d1b16"
          strokeWidth="3.5"
        />
        <path d="M40 112 C46 132 64 140 80 140" stroke="var(--pip-2)" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.7" />
        {/* cheeks */}
        <ellipse cx="50" cy="108" rx="8" ry="5" fill="var(--accent)" opacity={mood === 'happy' ? 0.5 : 0.25} />
        <ellipse cx="110" cy="108" rx="8" ry="5" fill="var(--accent)" opacity={mood === 'happy' ? 0.5 : 0.25} />
        <Eyes mood={mood} />
        <Mouth mood={mood} />
      </svg>
      <AnimatePresence>
        {mood === 'thinking' && (
          <motion.div
            className="absolute -top-1 right-0 flex gap-1"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="size-2 rounded-full bg-ink-2"
                animate={{ opacity: [0.2, 1, 0.2] }}
                transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
              />
            ))}
          </motion.div>
        )}
        {mood === 'sleepy' && (
          <motion.span
            className="absolute -top-2 right-2 font-display text-xl italic text-ink-3"
            animate={{ opacity: [0, 1, 0], y: [4, -6, -12] }}
            transition={{ duration: 2.4, repeat: Infinity }}
          >
            z
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

function Eyes({ mood }: { mood: Mood }) {
  if (mood === 'happy') {
    return (
      <g stroke="#1d1b16" strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M54 92 Q62 82 70 92" />
        <path d="M90 92 Q98 82 106 92" />
      </g>
    )
  }
  if (mood === 'sleepy') {
    return (
      <g stroke="#1d1b16" strokeWidth="4" strokeLinecap="round">
        <path d="M54 92 H70" />
        <path d="M90 92 H106" />
      </g>
    )
  }
  const look = mood === 'thinking' ? { cx: 3, cy: -4 } : mood === 'sad' ? { cx: 0, cy: 3 } : { cx: 0, cy: 0 }
  return (
    <g>
      {[62, 98].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="90" rx="10" ry="12" fill="#fff" stroke="#1d1b16" strokeWidth="3" />
          <motion.circle
            cx={x + look.cx}
            cy={90 + look.cy}
            r="5"
            fill="#1d1b16"
            animate={{ scaleY: [1, 1, 0.1, 1] }}
            transition={{ duration: 4, repeat: Infinity, times: [0, 0.92, 0.96, 1] }}
            style={{ originX: `${x}px`, originY: '90px' }}
          />
          <circle cx={x + look.cx + 2} cy={87 + look.cy} r="1.6" fill="#fff" />
        </g>
      ))}
      {mood === 'sad' && (
        <g stroke="#1d1b16" strokeWidth="3" strokeLinecap="round">
          <path d="M52 74 L68 78" />
          <path d="M108 74 L92 78" />
        </g>
      )}
      {mood === 'confused' && <path d="M88 74 Q98 68 108 74" stroke="#1d1b16" strokeWidth="3" strokeLinecap="round" fill="none" />}
    </g>
  )
}

function Mouth({ mood }: { mood: Mood }) {
  const d =
    mood === 'happy'
      ? 'M68 110 Q80 126 92 110 Z'
      : mood === 'sad'
        ? 'M70 118 Q80 108 90 118'
        : mood === 'confused'
          ? 'M70 114 Q76 110 82 114 Q88 118 92 112'
          : mood === 'thinking'
            ? 'M74 114 H88'
            : 'M70 111 Q80 120 90 111'
  return (
    <path
      d={d}
      stroke="#1d1b16"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={mood === 'happy' ? 'var(--accent)' : 'none'}
    />
  )
}
