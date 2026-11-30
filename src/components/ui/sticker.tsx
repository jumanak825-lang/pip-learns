// Playful decorations: tilted sticker tags and hand-drawn arrows.
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'

const TONES = {
  green: 'bg-accent text-accent-ink',
  pink: 'bg-pink text-white',
  lime: 'bg-lime text-ink',
  paper: 'bg-paper text-ink border border-line',
} as const

export function Sticker({
  children,
  tone = 'green',
  tilt = -6,
  className,
  delay = 0,
}: {
  children: React.ReactNode
  tone?: keyof typeof TONES
  tilt?: number
  className?: string
  delay?: number
}) {
  return (
    <motion.span
      className={cn('sticker', TONES[tone], className)}
      initial={{ opacity: 0, scale: 0.6, rotate: tilt * 2 }}
      animate={{ opacity: 1, scale: 1, rotate: tilt, y: [0, -4, 0] }}
      transition={{
        opacity: { delay, duration: 0.3 },
        scale: { delay, type: 'spring', stiffness: 380, damping: 14 },
        rotate: { delay, type: 'spring', stiffness: 300, damping: 12 },
        y: { delay: delay + 0.4, duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
      }}
      whileHover={{ rotate: -tilt, scale: 1.08 }}
    >
      {children}
    </motion.span>
  )
}

const PATHS = {
  curl: 'M4 40 C 24 6, 64 4, 92 22 M80 12 L 93 23 L 78 30',
  down: 'M10 6 C 40 10, 62 30, 70 62 M58 52 L 70 64 L 78 48',
  left: 'M92 10 C 60 4, 26 18, 8 44 M8 28 L 7 45 L 22 44',
  loop: 'M6 30 C 20 4, 50 4, 44 24 C 38 40, 20 30, 34 16 C 50 2, 76 14, 92 30 M80 22 L 93 31 L 80 38',
} as const

export function Scribble({ kind = 'curl', className, delay = 0.3 }: { kind?: keyof typeof PATHS; className?: string; delay?: number }) {
  return (
    <svg viewBox="0 0 100 70" className={cn('pointer-events-none', className)} fill="none" aria-hidden>
      <motion.path
        d={PATHS[kind]}
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay, duration: 0.9, ease: 'easeInOut' }}
      />
    </svg>
  )
}
