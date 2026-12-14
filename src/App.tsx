import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { parseTrace } from './data/parse.ts'
import { importOpencode, looksLikeOpencode } from './lib/opencode.ts'
import { SAMPLES, sampleById } from './data/samples.ts'
import { FAILURE_LABEL, STEP_TYPE_LABEL, type Trace } from './data/types.ts'
import { buildLayout, stepAtMs } from './lib/engine.ts'
import { sound } from './lib/sound.ts'
import { Deck } from './components/Deck.tsx'
import { Inspector } from './components/Inspector.tsx'
import { PaperCanvas } from './components/PaperCanvas.tsx'
import { Receipt } from './components/Receipt.tsx'
import { TopDeck } from './components/TopDeck.tsx'

const SPEEDS = [0.5, 1, 2]

export function App() {
  const [sampleId, setSampleId] = useState('loop')
  const [custom, setCustom] = useState<Trace | null>(null)
  const [posMs, setPosMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [speed, setSpeed] = useState(1)
  const [soundOn, setSoundOn] = useState(false)
  const [powered, setPowered] = useState(false)
  const [receiptAt, setReceiptAt] = useState<number | null>(null)
  const [toast, setToast] = useState<{ message: string; bad: boolean } | null>(null)
  const [shake, setShake] = useState(false)
  const [scrubbing, setScrubbing] = useState(false)

  const trace = custom ?? sampleById(sampleId)
  const layout = useMemo(() => buildLayout(trace), [trace])
  const totalMs = layout.totalMs
  const posRef = useRef(0)
  const lastFailure = useRef(-1)
  const toastTimer = useRef<number | undefined>(undefined)

  const seek = useCallback(
    (ms: number) => {
      const clamped = Math.max(0, Math.min(ms, layout.totalMs))
      posRef.current = clamped
      setPosMs(clamped)
    },
    [layout.totalMs],
  )

  const flash = useCallback((message: string, bad = false) => {
    setToast({ message, bad })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 4200)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setPowered(true), 1150)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (powered && !playing && posRef.current === 0) setPlaying(true)
  }, [powered, playing])

  useEffect(() => {
    seek(0)
    setDirection(1)
    setPlaying(true)
    lastFailure.current = -1
  }, [trace, seek])

  // transport clock
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const started = performance.now()
    let scratchTick = 0

    const tick = (now: number) => {
      const dt = Math.min(70, now - last)
      last = now
      const boost = direction === -1 ? (now - started > 420 ? 7 : 3) : 1
      const next = posRef.current + dt * speed * boost * direction

      if (next <= 0) {
        seek(0)
        setPlaying(false)
        setDirection(1)
        if (soundOn) sound.clunk()
        return
      }
      if (next >= totalMs) {
        seek(totalMs)
        setPlaying(false)
        if (soundOn) sound.clunk()
        return
      }

      seek(next)
      scratchTick += 1
      if (soundOn && scratchTick % 7 === 0) sound.scratch(0.4)
      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, direction, totalMs, seek, soundOn])

  useEffect(() => {
    if (soundOn && playing) sound.whirrOn()
    else sound.whirrOff()
    return () => sound.whirrOff()
  }, [soundOn, playing])

  const currentIndex = stepAtMs(layout, posMs)

  // the break: one short jolt
  useEffect(() => {
    const step = trace.steps[currentIndex]
    if (!step || step.status !== 'failed') return
    if (lastFailure.current === currentIndex) return
    lastFailure.current = currentIndex
    setShake(false)
    const raf = requestAnimationFrame(() => setShake(true))
    if (soundOn) sound.thud()
    const timer = window.setTimeout(() => setShake(false), 340)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
    }
  }, [currentIndex, trace, soundOn])

  const play = useCallback(() => {
    if (playing && direction === 1) {
      setPlaying(false)
      if (soundOn) sound.click()
      return
    }
    if (posRef.current >= totalMs) seek(0)
    setDirection(1)
    setPlaying(true)
    if (soundOn) sound.click()
  }, [playing, direction, totalMs, seek, soundOn])

  const rewind = useCallback(() => {
    if (posRef.current <= 0) return
    setDirection(-1)
    setPlaying(true)
    if (soundOn) sound.click()
  }, [soundOn])

  const stepBack = useCallback(() => {
    setPlaying(false)
    const start = layout.startsMs[currentIndex] ?? 0
    const target = posRef.current - start > 120 ? start : (layout.startsMs[currentIndex - 1] ?? 0)
    seek(target)
    setDirection(1)
    if (soundOn) sound.click()
  }, [layout, currentIndex, seek, soundOn])

  const stepForward = useCallback(() => {
    setPlaying(false)
    seek(layout.startsMs[currentIndex + 1] ?? totalMs)
    setDirection(1)
    if (soundOn) sound.click()
  }, [layout, currentIndex, seek, totalMs, soundOn])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (receiptAt !== null) return

      if (event.code === 'Space') {
        event.preventDefault()
        play()
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        stepForward()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        stepBack()
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault()
        if (!event.repeat) rewind()
      } else if (event.key === 'Escape') {
        setPlaying(false)
      }
    }

    const onKeyUp = (event: KeyboardEvent) => {
      if ((event.key === 'r' || event.key === 'R') && direction === -1) {
        setPlaying(false)
        setDirection(1)
      }
    }

    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [play, stepBack, stepForward, rewind, direction, receiptAt])

  const onFile = async (file: File) => {
    const text = await file.text()
    let raw: unknown
    try {
      raw = JSON.parse(text)
    } catch {
      flash('File is not valid JSON.', true)
      return
    }

    const result = parseTrace(raw)
    if (result.ok) {
      setCustom(result.trace)
      setSampleId('custom')
      flash('Loaded ' + result.trace.name)
      return
    }

    if (looksLikeOpencode(raw)) {
      const trace = importOpencode(raw)
      setCustom(trace)
      setSampleId('custom')
      const loops = trace.steps.filter((step) => step.failure === 'loop').length
      flash(
        'Imported ' + trace.steps.length + ' steps' + (loops > 0 ? ', loop found' : '') + '. Secrets masked.',
      )
      return
    }

    flash(result.errors[0] ?? 'Trace rejected', true)
  }

  const selectSample = (id: string) => {
    setCustom(null)
    setSampleId(id)
    if (soundOn) sound.click()
  }

  const activeStep = trace.steps[currentIndex]

  return (
    <div className={'machine' + (shake ? ' shake' : '')}>
      <TopDeck
        samples={SAMPLES}
        activeId={custom ? 'custom' : sampleId}
        live={playing && direction === 1}
        onSelect={selectSample}
        onFile={onFile}
      />

      <div className="workspace">
        <section className="paper-module" aria-label="Chart paper">
          <div className="paper-module__header">
            <p className="paper-module__title">
              {trace.name}
              <span>FR-01</span>
            </p>
            <div className="paper-module__meta">
              <span>
                STEPS <b>{String(trace.steps.length).padStart(2, '0')}</b>
              </span>
              <span>
                TOKENS <b>{trace.steps.reduce((sum, step) => sum + step.tokens, 0).toLocaleString('en-US')}</b>
              </span>
              <span>
                {'ALLOWED '}
                <b>{trace.allowedTools.length}</b>
              </span>
            </div>
          </div>

          <PaperCanvas
            trace={trace}
            posMs={posMs}
            playing={playing}
            powered={powered}
            onSeek={(ms) => {
              setPlaying(false)
              seek(ms)
            }}
            onScrub={(active) => setScrubbing(active)}
          />

          <div className="slot" aria-hidden="true" />
        </section>

        <Inspector trace={trace} index={currentIndex} onMakeTest={() => setReceiptAt(currentIndex)} />
      </div>

      <Deck
        posMs={posMs}
        totalMs={totalMs}
        playing={playing}
        rewinding={direction === -1}
        speed={speed}
        soundOn={soundOn}
        onPlay={play}
        onRewind={rewind}
        onStepBack={stepBack}
        onStepForward={stepForward}
        onCycleSpeed={() => {
          const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1
          setSpeed(next)
          if (soundOn) sound.click()
        }}
        onToggleSound={() => {
          setSoundOn((on) => !on)
          if (!soundOn) sound.click()
        }}
      />

      <ol className="sr-only" aria-label={'Steps in ' + trace.name}>
        {trace.steps.map((step, index) => (
          <li key={step.id}>
            {index + 1}. {STEP_TYPE_LABEL[step.type]}: {step.label}
            {step.tool ? ', tool ' + step.tool : ''}. Duration {step.durationMs} milliseconds, {step.tokens} tokens.
            {step.status === 'failed' && step.failure ? ' Failed: ' + FAILURE_LABEL[step.failure] + '.' : ''}
            {step.note ? ' ' + step.note : ''}
          </li>
        ))}
      </ol>

      <p className="sr-only" aria-live="polite">
        {activeStep
          ? 'Step ' + (currentIndex + 1) + ' of ' + trace.steps.length + ': ' + activeStep.label
          : 'Trace loaded'}
        {scrubbing ? ' Scrubbing.' : ''}
      </p>

      {receiptAt !== null ? (
        <Receipt
          trace={trace}
          stepIndex={receiptAt}
          onClose={() => setReceiptAt(null)}
          onToast={(message) => flash(message)}
        />
      ) : null}

      {!powered ? (
        <div
          className="power"
          role="button"
          tabIndex={0}
          aria-label="Skip power on sequence"
          onClick={() => setPowered(true)}
          onKeyDown={() => setPowered(true)}
        >
          <div className="power__inner">
            <span className="power__lamp" />
            <span className="power__text">Rewindr FR-01 / warming paper</span>
          </div>
        </div>
      ) : null}

      {toast ? <div className={'toast' + (toast.bad ? ' toast--bad' : '')}>{toast.message}</div> : null}
    </div>
  )
}
