import { useEffect, useMemo, useRef } from 'react'
import type { Trace } from '../data/types.ts'
import {
  buildLayout,
  hashString,
  PX_PER_SEC,
  sampleY,
  stepAtMs,
  timeToX,
  traceInk,
  xToMs,
  type Point,
} from '../lib/engine.ts'

const PAPER = '#eef0e6'
const GRID = 'rgba(120, 138, 112, 0.20)'
const GRID_MAJOR = 'rgba(104, 124, 96, 0.38)'
const INK = '#141713'
const ACCENT = '#ff4f00'
const MONO = "500 9px 'Martian Mono', monospace"
const MONO_SM = "400 7.5px 'Martian Mono', monospace"

interface Props {
  trace: Trace
  posMs: number
  playing: boolean
  powered: boolean
  onSeek: (ms: number) => void
  onScrub: (active: boolean) => void
}

interface Hover {
  x: number
  y: number
  step: number
}

export function PaperCanvas({ trace, posMs, playing, powered, onSeek, onScrub }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const live = useRef({ trace, posMs, playing, powered, onSeek, onScrub })
  live.current = { trace, posMs, playing, powered, onSeek, onScrub }

  const layout = useMemo(() => buildLayout(trace), [trace])
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  const pen = useRef({ y: 0, vy: 0, init: false })
  const hover = useRef<Hover | null>(null)
  const drag = useRef({ active: false, moved: 0, lastX: 0, lastT: 0, vx: 0, inertia: false })

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let raf = 0
    let last = performance.now()
    let width = 0
    let height = 0

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    const draw = (now: number) => {
      const dt = Math.min(48, now - last)
      last = now
      const { trace: tr, posMs: pos, powered: on } = live.current
      const lay = layoutRef.current
      const penFrac = width < 560 ? 0.62 : 0.7
      const penX = Math.round(width * penFrac)
      const posX = timeToX(lay, tr, pos)
      const paperLeft = posX - penX
      const baseY = Math.round(height * 0.62)
      const maxAmp = Math.min(height * 0.34, 190)
      const tokenMax = Math.max(...tr.steps.map((s) => s.tokens), 1)

      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = PAPER
      ctx.fillRect(0, 0, width, height)

      // paper grid, scrolls under the pen
      ctx.lineWidth = 1
      const minorPx = PX_PER_SEC / 5
      const firstMinor = -(((paperLeft % minorPx) + minorPx) % minorPx)
      for (let px = firstMinor; px < width; px += minorPx) {
        ctx.strokeStyle = GRID
        ctx.beginPath()
        ctx.moveTo(Math.round(px) + 0.5, 0)
        ctx.lineTo(Math.round(px) + 0.5, height)
        ctx.stroke()
      }

      const firstSec = Math.max(0, Math.floor(paperLeft / PX_PER_SEC) - 1)
      const lastSec = Math.ceil((paperLeft + width) / PX_PER_SEC) + 1
      for (let sec = firstSec; sec <= lastSec; sec += 1) {
        const px = timeToX(lay, tr, sec * 1000) - paperLeft
        if (px < -4 || px > width + 4) continue
        ctx.strokeStyle = GRID_MAJOR
        ctx.beginPath()
        ctx.moveTo(Math.round(px) + 0.5, 0)
        ctx.lineTo(Math.round(px) + 0.5, height)
        ctx.stroke()
        ctx.fillStyle = 'rgba(74, 84, 70, 0.75)'
        ctx.font = MONO_SM
        ctx.textAlign = 'left'
        ctx.fillText(String(sec).padStart(2, '0') + 's', px + 4, height - 7)
        ctx.strokeStyle = 'rgba(104, 124, 96, 0.5)'
        ctx.beginPath()
        ctx.moveTo(Math.round(px) + 0.5, 0)
        ctx.lineTo(Math.round(px) + 0.5, 8)
        ctx.stroke()
      }
      for (let y = baseY % 22; y < height; y += 22) {
        const major = Math.round((y - (baseY % 22)) / 22) % 5 === 0
        ctx.strokeStyle = major ? 'rgba(120, 138, 112, 0.24)' : 'rgba(120, 138, 112, 0.13)'
        ctx.beginPath()
        ctx.moveTo(0, Math.round(y) + 0.5)
        ctx.lineTo(width, Math.round(y) + 0.5)
        ctx.stroke()
      }

      const { perStep } = traceInk(tr, lay, tokenMax, maxAmp)

      // step ruler along the top
      lay.boxes.forEach((box) => {
        const x = box.x0 - paperLeft
        if (x < -40 || x > width + 40) return
        ctx.strokeStyle = 'rgba(20, 23, 19, 0.35)'
        ctx.beginPath()
        ctx.moveTo(Math.round(x) + 0.5, 0)
        ctx.lineTo(Math.round(x) + 0.5, 5)
        ctx.stroke()
        if (box.x1 - box.x0 > 42) {
          ctx.fillStyle = 'rgba(20, 23, 19, 0.45)'
          ctx.font = MONO_SM
          ctx.textAlign = 'left'
          ctx.fillText(String(box.index + 1).padStart(2, '0'), x + 4, 14)
        }
      })

      // torn paper at a failure
      tr.steps.forEach((step, index) => {
        if (step.status !== 'failed') return
        const box = lay.boxes[index]
        if (!box) return
        const rand = ((): (() => number) => {
          let s = hashString(step.id + 'rip') % 2147483647
          return () => {
            s = (s * 16807) % 2147483647
            return (s - 1) / 2147483646
          }
        })()
        const tearX = box.x0 + (box.x1 - box.x0) * 0.55
        const left = tearX - paperLeft
        if (left < -70 || left > width + 70) return

        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, Math.max(0, penX), height)
        ctx.clip()

        // a narrow slit of orange showing through the torn sheet
        const leftEdge: Point[] = []
        const rightEdge: Point[] = []
        let y = 0
        while (y <= height) {
          leftEdge.push({ x: left - 3 + rand() * 4, y })
          rightEdge.push({ x: left + 3 + rand() * 4, y })
          y += 7 + rand() * 8
        }
        ctx.beginPath()
        leftEdge.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
        for (let i = rightEdge.length - 1; i >= 0; i -= 1) {
          const p = rightEdge[i]!
          ctx.lineTo(p.x, p.y)
        }
        ctx.closePath()
        ctx.fillStyle = '#f08a55'
        ctx.fill()
        ctx.strokeStyle = ACCENT
        ctx.lineWidth = 1
        ctx.stroke()

        // torn fibres either side of the slit
        ctx.strokeStyle = 'rgba(255, 79, 0, 0.55)'
        ctx.lineWidth = 1
        for (let i = 0; i < 14; i += 1) {
          const sy = (i / 14) * height + rand() * 12
          const dir = i % 2 === 0 ? -1 : 1
          ctx.beginPath()
          ctx.moveTo(left + dir * 2, sy)
          ctx.lineTo(left + dir * (5 + rand() * 9), sy + (rand() - 0.5) * 6)
          ctx.stroke()
        }
        ctx.restore()
      })

      // loop ghosts: identical calls that came before, also clipped at the pen
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, penX + 0.5, height)
      ctx.clip()
      tr.steps.forEach((step, index) => {
        if (step.type !== 'tool_call' || !step.tool) return
        const previous = tr.steps.findIndex(
          (s, i) => i < index && s.type === 'tool_call' && s.tool === step.tool && s.input === step.input,
        )
        if (previous < 0) return
        const prevLocal = perStep[previous]
        const box = lay.boxes[index]
        const prevBox = lay.boxes[previous]
        if (!prevLocal || !box || !prevBox) return
        const tally = tr.steps
          .slice(0, index + 1)
          .filter((s) => s.type === 'tool_call' && s.tool === step.tool && s.input === step.input).length
        ctx.save()
        ctx.strokeStyle = 'rgba(20, 23, 19, 0.22)'
        ctx.lineWidth = 1
        ctx.beginPath()
        prevLocal.forEach((p, i) => {
          const x = box.x0 + (p.x - prevBox.x0) + 7
          const y = baseY + p.y - 9
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        })
        ctx.stroke()
        const gx = box.x0 - paperLeft + 2
        const gy = baseY - (maxAmp * 0.72 + 46)
        ctx.strokeStyle = 'rgba(20, 23, 19, 0.5)'
        ctx.setLineDash([2, 3])
        ctx.strokeRect(gx, gy - 9, 26, 13)
        ctx.setLineDash([])
        ctx.fillStyle = 'rgba(20, 23, 19, 0.7)'
        ctx.font = MONO_SM
        ctx.textAlign = 'center'
        ctx.fillText('x' + tally, gx + 13, gy + 0.5)
        ctx.restore()
      })
      ctx.restore()

      // ink, clipped at the pen
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, penX + 0.5, height)
      ctx.clip()

      const drawPath = (pts: Point[], stroke: string, widthPx: number) => {
        if (pts.length < 2) return
        ctx.beginPath()
        pts.forEach((p, i) => {
          const x = p.x - paperLeft
          const y = baseY + p.y
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        })
        ctx.strokeStyle = stroke
        ctx.lineWidth = widthPx
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        ctx.stroke()
      }

      perStep.forEach((pts, index) => {
        const step = tr.steps[index]
        if (!step) return
        const failed = step.status === 'failed'
        drawPath(pts, failed ? ACCENT : INK, failed ? 2.4 : 1.7)
        if (failed) {
          const rand = ((): (() => number) => {
            let s = hashString(step.id + 'jag') % 2147483647
            return () => {
              s = (s * 16807) % 2147483647
              return (s - 1) / 2147483646
            }
          })()
          ctx.save()
          ctx.strokeStyle = ACCENT
          ctx.lineWidth = 1.2
          for (let k = 0; k < 4; k += 1) {
            const start = pts[Math.floor(rand() * pts.length)]
            if (!start) continue
            ctx.beginPath()
            const sx = start.x - paperLeft
            const sy = baseY + start.y
            ctx.moveTo(sx, sy)
            for (let seg = 0; seg < 4; seg += 1) {
              ctx.lineTo(sx + (rand() - 0.2) * 16 * (seg + 1), sy + (rand() - 0.5) * 34)
            }
            ctx.stroke()
          }
          ctx.restore()
        }
      })
      ctx.restore()

      // stamps
      tr.steps.forEach((step, index) => {
        if (step.status !== 'failed' || !step.failure) return
        const box = lay.boxes[index]
        if (!box) return
        const cx = box.x0 - paperLeft + (box.x1 - box.x0) / 2
        if (cx < -80 || cx > width + 80) return
        const label = step.failure === 'loop' ? 'LOOP' : 'HIJACKED'
        const cy = baseY - maxAmp - 18
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(-0.08)
        ctx.font = "700 15px 'Martian Mono', monospace"
        const textW = ctx.measureText(label).width
        ctx.strokeStyle = ACCENT
        ctx.lineWidth = 2
        ctx.strokeRect(-textW / 2 - 9, -15, textW + 18, 24)
        ctx.lineWidth = 0.8
        ctx.strokeRect(-textW / 2 - 12, -18, textW + 24, 30)
        ctx.fillStyle = ACCENT
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, 0, -2)
        ctx.restore()
      })

      // pen
      const activeIndex = stepAtMs(lay, pos)
      const activePts = perStep[activeIndex]
      const penTarget = activePts ? baseY + sampleY(activePts, posX) : baseY
      if (!pen.current.init) {
        pen.current.y = on ? height + 30 : -40
        pen.current.init = true
      }
      const springK = 0.26
      const damping = 0.62
      const force = (penTarget - pen.current.y) * springK
      pen.current.vy = (pen.current.vy + force) * damping
      pen.current.y += pen.current.vy * Math.min(1.6, dt / 16)

      ctx.save()
      ctx.strokeStyle = 'rgba(20, 23, 19, 0.2)'
      ctx.setLineDash([3, 5])
      ctx.beginPath()
      ctx.moveTo(penX + 0.5, 0)
      ctx.lineTo(penX + 0.5, height)
      ctx.stroke()
      ctx.setLineDash([])

      // pen arm
      const px = penX + 0.5
      const py = pen.current.y
      ctx.strokeStyle = '#3b403a'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(px - 3, py - 26)
      ctx.lineTo(px, py)
      ctx.lineTo(px + 3, py - 26)
      ctx.stroke()
      ctx.fillStyle = INK
      ctx.fillRect(px - 5, py - 30, 10, 6)
      ctx.fillStyle = ACCENT
      ctx.fillRect(px - 1.5, py - 3, 3, 3)
      ctx.restore()

      // hover crosshair
      const h = hover.current
      if (h && !drag.current.active) {
        ctx.save()
        ctx.strokeStyle = 'rgba(20, 23, 19, 0.55)'
        ctx.setLineDash([2, 3])
        ctx.beginPath()
        ctx.moveTo(Math.round(h.x) + 0.5, 0)
        ctx.lineTo(Math.round(h.x) + 0.5, height)
        ctx.stroke()
        ctx.setLineDash([])
        const step = tr.steps[h.step]
        if (step) {
          const text = String(h.step + 1).padStart(2, '0') + '  ' + step.type.replace('_', ' ')
          ctx.font = MONO
          const tw = ctx.measureText(text).width
          const bx = Math.min(width - tw - 16, Math.max(4, h.x + 10))
          const by = Math.max(8, Math.min(height - 30, h.y - 34))
          ctx.fillStyle = INK
          ctx.fillRect(bx, by, tw + 12, 21)
          ctx.fillStyle = PAPER
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillText(text, bx + 6, by + 11)
        }
        ctx.restore()
      }

      raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)

    const toMs = (clientX: number) => {
      const rect = canvas.getBoundingClientRect()
      const penX = Math.round(rect.width * (rect.width < 560 ? 0.62 : 0.7))
      const { trace: tr, posMs: pos } = live.current
      const lay = layoutRef.current
      const posX = timeToX(lay, tr, pos)
      const paperX = clientX - rect.left - penX + posX
      return xToMs(lay, tr, paperX)
    }

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId)
      drag.current = { active: true, moved: 0, lastX: e.clientX, lastT: performance.now(), vx: 0, inertia: false }
      live.current.onScrub(true)
      live.current.onSeek(toMs(e.clientX))
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left + canvas.offsetLeft
      const y = e.clientY - rect.top
      const penX = Math.round(rect.width * (rect.width < 560 ? 0.62 : 0.7))
      const { trace: tr, posMs: pos } = live.current
      const lay = layoutRef.current
      const paperX = e.clientX - rect.left - penX + timeToX(lay, tr, pos)
      hover.current = { x, y, step: stepAtMs(lay, xToMs(lay, tr, paperX)) }

      if (!drag.current.active) return
      const now = performance.now()
      const dt = Math.max(1, now - drag.current.lastT)
      drag.current.vx = (e.clientX - drag.current.lastX) / dt
      drag.current.lastX = e.clientX
      drag.current.lastT = now
      drag.current.moved += Math.abs(drag.current.vx) * dt
      live.current.onSeek(toMs(e.clientX))
    }

    const onPointerUp = () => {
      if (!drag.current.active) return
      drag.current.active = false
      live.current.onScrub(false)
      const vx = drag.current.vx
      if (Math.abs(vx) > 0.12) {
        let vel = vx * 220
        const glide = () => {
          if (Math.abs(vel) < 0.4) return
          const { trace: tr, posMs: pos } = live.current
          const lay = layoutRef.current
          const rect = canvas.getBoundingClientRect()
          const penX = Math.round(rect.width * (rect.width < 560 ? 0.62 : 0.7))
          const paperX = -penX + timeToX(lay, tr, pos) + vel
          live.current.onSeek(xToMs(lay, tr, paperX))
          vel *= 0.9
          requestAnimationFrame(glide)
        }
        requestAnimationFrame(glide)
      }
    }

    const onLeave = () => {
      hover.current = null
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const { posMs: pos } = live.current
      const lay = layoutRef.current
      const dir = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      live.current.onSeek(Math.max(0, Math.min(lay.totalMs, pos + dir * 3)))
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [])

  return (
    <div className="paper-window" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={'Seismograph of ' + trace.name + ', ' + trace.steps.length + ' steps. Drag to scrub.'}
      />
      <div className="roller roller--left" aria-hidden="true" />
      <div className="roller roller--right" aria-hidden="true" />
      <div className="paper-window__strip" aria-hidden="true" />
    </div>
  )
}
