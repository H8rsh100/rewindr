import type { Trace, TraceStep } from '../data/types.ts'

export const PX_PER_SEC = 92
export const MIN_STEP_PX = 26

export interface StepBox {
  index: number
  x0: number
  x1: number
}

export interface Layout {
  boxes: StepBox[]
  totalMs: number
  totalPx: number
  startsMs: number[]
}

export function totalDuration(trace: Trace): number {
  return trace.steps.reduce((sum, step) => sum + Math.max(step.durationMs, 40), 0)
}

export function buildLayout(trace: Trace): Layout {
  const boxes: StepBox[] = []
  const startsMs: number[] = []
  let x = 0
  let t = 0

  trace.steps.forEach((step, index) => {
    const dur = Math.max(step.durationMs, 40)
    startsMs.push(t)
    const width = Math.max((dur / 1000) * PX_PER_SEC, MIN_STEP_PX)
    boxes.push({ index, x0: x, x1: x + width })
    x += width
    t += dur
  })

  return { boxes, totalMs: t, totalPx: x, startsMs }
}

export function timeToX(layout: Layout, trace: Trace, ms: number): number {
  const clamped = Math.max(0, Math.min(ms, layout.totalMs))
  let i = layout.boxes.length - 1
  for (let k = 0; k < layout.startsMs.length; k += 1) {
    const start = layout.startsMs[k] ?? 0
    const next = layout.startsMs[k + 1] ?? layout.totalMs
    if (clamped < next) {
      i = k
      break
    }
    if (start >= clamped) {
      i = k
      break
    }
  }
  const box = layout.boxes[i] ?? { x0: 0, x1: 0, index: 0 }
  const start = layout.startsMs[i] ?? 0
  const dur = Math.max((trace.steps[i]?.durationMs ?? 1), 40)
  const frac = Math.max(0, Math.min(1, (clamped - start) / dur))
  return box.x0 + (box.x1 - box.x0) * frac
}

export function xToMs(layout: Layout, trace: Trace, x: number): number {
  const target = Math.max(0, Math.min(x, layout.totalPx))
  for (const box of layout.boxes) {
    if (target <= box.x1 || box.index === layout.boxes.length - 1) {
      const start = layout.startsMs[box.index] ?? 0
      const dur = Math.max((trace.steps[box.index]?.durationMs ?? 1), 40)
      const frac = box.x1 === box.x0 ? 0 : (target - box.x0) / (box.x1 - box.x0)
      return start + Math.max(0, Math.min(1, frac)) * dur
    }
  }
  return layout.totalMs
}

export function stepAtMs(layout: Layout, ms: number): number {
  let index = 0
  for (const box of layout.boxes) {
    if (ms >= (layout.startsMs[box.index] ?? 0)) index = box.index
  }
  return index
}

function seeded(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

export function hashString(value: string): number {
  let h = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

export interface Point {
  x: number
  y: number
}

/** Waveform in local coordinates. y is negative above the baseline. */
export function waveform(step: TraceStep, width: number, amp: number): Point[] {
  const rand = seeded(hashString(step.id + step.type))
  const jitter = () => (rand() - 0.5) * 1.7
  const w = width
  const A = Math.max(4, amp)
  const pts: Point[] = [{ x: 0, y: 0 }]

  if (step.type === 'thought') {
    const n = Math.max(4, Math.round(w / 6))
    for (let i = 1; i <= n; i += 1) {
      const x = (w * i) / n
      const wobble = Math.sin((x / w) * Math.PI * 5.5) * A * 0.2
      pts.push({ x, y: wobble - A * 0.1 + jitter() })
    }
  } else if (step.type === 'tool_call') {
    pts.push({ x: w * 0.1, y: -A * 0.06 + jitter() })
    pts.push({ x: w * 0.22, y: -A * 0.42 + jitter() })
    pts.push({ x: w * 0.3, y: -A * 0.9 + jitter() })
    pts.push({ x: w * 0.37, y: -A * 0.62 + jitter() })
    pts.push({ x: w * 0.44, y: -A + jitter() })
    pts.push({ x: w * 0.52, y: -A * 0.3 + jitter() })
    pts.push({ x: w * 0.6, y: -A * 0.46 + jitter() })
    pts.push({ x: w * 0.72, y: -A * 0.1 + jitter() })
    pts.push({ x: w * 0.86, y: -A * 0.16 + jitter() })
    pts.push({ x: w, y: -A * 0.02 })
  } else if (step.type === 'tool_result') {
    pts.push({ x: w * 0.08, y: -A * 0.05 })
    pts.push({ x: w * 0.18, y: -A * 0.34 })
    pts.push({ x: w * 0.3, y: -A * 0.3 + jitter() })
    pts.push({ x: w * 0.44, y: -A * 0.33 + jitter() })
    pts.push({ x: w * 0.56, y: -A * 0.27 + jitter() })
    pts.push({ x: w * 0.66, y: -A * 0.33 })
    pts.push({ x: w * 0.78, y: -A * 0.12 })
    pts.push({ x: w * 0.9, y: -A * 0.05 })
    pts.push({ x: w, y: 0 })
  } else if (step.type === 'error') {
    pts.push({ x: w * 0.16, y: A * 0.14 + jitter() })
    pts.push({ x: w * 0.3, y: -A * 0.08 + jitter() })
    pts.push({ x: w * 0.42, y: A * 0.34 + jitter() })
    pts.push({ x: w * 0.52, y: A * 0.78 + jitter() })
    pts.push({ x: w * 0.62, y: A * 0.22 + jitter() })
    pts.push({ x: w * 0.74, y: A * 0.12 + jitter() })
    pts.push({ x: w * 0.88, y: A * 0.03 })
    pts.push({ x: w, y: 0 })
  } else {
    const n = Math.max(6, Math.round(w / 5))
    for (let i = 1; i <= n; i += 1) {
      const t = i / n
      const swell = Math.sin(Math.PI * t) * A * 0.42
      const texture = Math.sin(t * Math.PI * 9) * A * 0.035
      pts.push({ x: w * t, y: -swell + texture + jitter() })
    }
  }

  return pts
}

export function traceInk(
  trace: Trace,
  layout: Layout,
  tokenMax: number,
  maxAmp: number,
): { points: Point[]; perStep: Point[][] } {
  const perStep: Point[][] = []
  const points: Point[] = []

  trace.steps.forEach((step, index) => {
    const box = layout.boxes[index]
    if (!box) return
    const weight = tokenMax === 0 ? 0 : Math.min(1, Math.pow(step.tokens / tokenMax, 0.62))
    const amp = step.type === 'thought' ? maxAmp * 0.22 : maxAmp * (0.24 + weight * 0.76)
    const local = waveform(step, box.x1 - box.x0, amp).map((p) => ({ x: box.x0 + p.x, y: p.y }))
    perStep.push(local)
    local.forEach((p) => points.push(p))
  })

  return { points, perStep }
}

export function sampleY(points: Point[], x: number): number {
  if (points.length === 0) return 0
  let prev = points[0]!
  for (const point of points) {
    if (point.x >= x) {
      const span = point.x - prev.x
      if (span <= 0) return point.y
      const t = (x - prev.x) / span
      return prev.y + (point.y - prev.y) * t
    }
    prev = point
  }
  return prev.y
}

export function formatSeconds(ms: number): string {
  return (ms / 1000).toFixed(1) + 's'
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
}
