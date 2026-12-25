import {
  CircleDashedIcon,
  HourglassIcon,
  OctagonPauseIcon,
  PlayIcon,
  TriangleAlertIcon,
  WrenchIcon,
  type LucideIcon,
} from 'lucide-react'
import type { MachineState } from '@/model/state'

interface StateLook {
  icon: LucideIcon
  /** Fill of a ribbon segment. */
  segment: string
  /** Fill and outline of a machine. A running machine stays plain. */
  body: string
  /** Text and icons on top of the body, in SVG. */
  ink: string
  /** Quieter text on top of the body. Filled bodies keep full contrast. */
  quietInk: string
  /** The same, for HTML badges. */
  badge: string
}

export const stateLook: Record<MachineState, StateLook> = {
  running: {
    icon: PlayIcon,
    segment: 'fill-running',
    body: 'fill-card stroke-muted-foreground',
    ink: 'fill-foreground text-foreground',
    quietInk: 'fill-muted-foreground text-muted-foreground',
    badge: 'bg-running text-on-running border-running',
  },
  starved: {
    icon: HourglassIcon,
    segment: 'fill-waiting',
    body: 'fill-waiting stroke-foreground',
    ink: 'fill-on-waiting text-on-waiting',
    quietInk: 'fill-on-waiting text-on-waiting',
    badge: 'bg-waiting text-on-waiting border-waiting',
  },
  blocked: {
    icon: OctagonPauseIcon,
    segment: 'fill-waiting',
    body: 'fill-waiting stroke-foreground',
    ink: 'fill-on-waiting text-on-waiting',
    quietInk: 'fill-on-waiting text-on-waiting',
    badge: 'bg-waiting text-on-waiting border-waiting',
  },
  down: {
    icon: TriangleAlertIcon,
    segment: 'fill-down',
    body: 'fill-down stroke-foreground',
    ink: 'fill-on-down text-on-down',
    quietInk: 'fill-on-down text-on-down',
    badge: 'bg-down text-on-down border-down',
  },
  setup: {
    icon: WrenchIcon,
    segment: 'fill-setup',
    body: 'fill-setup stroke-foreground',
    ink: 'fill-on-setup text-on-setup',
    quietInk: 'fill-on-setup text-on-setup',
    badge: 'bg-setup text-on-setup border-setup',
  },
  idle: {
    icon: CircleDashedIcon,
    segment: 'fill-transparent',
    body: 'fill-transparent stroke-muted-foreground',
    ink: 'fill-foreground text-foreground',
    quietInk: 'fill-muted-foreground text-muted-foreground',
    badge: 'border-dashed border-muted-foreground text-foreground',
  },
}
