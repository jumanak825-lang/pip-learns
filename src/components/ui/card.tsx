import * as React from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-[var(--radius-card)] border border-line bg-paper shadow-[var(--shadow-card)]', className)}
      {...props}
    />
  )
}

export function Eyebrow({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('font-mono text-[11px] uppercase tracking-[0.14em] text-ink-3', className)} {...props} />
}

export function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn('rounded border border-line bg-paper-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-2', className)}
      {...props}
    />
  )
}
