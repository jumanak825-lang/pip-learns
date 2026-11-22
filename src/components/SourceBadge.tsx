import { Cloud, Cpu, CircleHelp } from 'lucide-react'
import type { Source } from '@/lib/telemetry'
import { cn } from '@/lib/utils'

export function SourceBadge({ source, className }: { source: Source; className?: string }) {
  const device = source === 'ON_DEVICE'
  const cloud = source === 'IN_CLOUD'
  const Icon = device ? Cpu : cloud ? Cloud : CircleHelp
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium',
        device && 'border-device/30 bg-good-soft text-device',
        cloud && 'border-cloud/30 bg-cloud/10 text-cloud',
        !device && !cloud && 'border-line text-ink-3',
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {device ? 'On-device' : cloud ? 'Cloud' : 'Unknown'}
    </span>
  )
}
