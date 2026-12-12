import { useEffect, useMemo, useRef, useState } from 'react'
import type { Trace } from '../data/types.ts'
import { downloadText, generatePytest } from '../lib/generateTest.ts'

interface Props {
  trace: Trace
  stepIndex: number
  onClose: () => void
  onToast: (message: string) => void
}

export function Receipt({ trace, stepIndex, onClose, onToast }: Props) {
  const code = useMemo(() => generatePytest(trace, stepIndex), [trace, stepIndex])
  const [copied, setCopied] = useState(false)
  const [pull, setPull] = useState(0)
  const dragRef = useRef<{ y: number; active: boolean }>({ y: 0, active: false })
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const filename = 'test_' + trace.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '.py'

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      onToast('Test copied to clipboard')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      onToast('Clipboard blocked, use download')
    }
  }

  const save = () => {
    downloadText(filename, code)
    onToast('Saved ' + filename)
  }

  const step = trace.steps[stepIndex]

  return (
    <div className="receipt-scrim" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        className="receipt"
        role="dialog"
        aria-modal="true"
        aria-label="Generated pytest receipt"
        style={{ transform: pull > 0 ? `translateY(${pull}px) rotate(${pull * 0.02}deg)` : undefined }}
      >
        <div className="receipt__head">
          <div>
            <p className="receipt__brand">REWINDR RECEIPT</p>
            <p className="receipt__meta" style={{ textAlign: 'left' }}>
              REGRESSION TEST / PYTEST
            </p>
          </div>
          <p className="receipt__meta">
            TRACE {trace.name.toUpperCase()}
            <br />
            STEP {String(stepIndex + 1).padStart(2, '0')} / {String(trace.steps.length).padStart(2, '0')}
          </p>
        </div>

        <p className="receipt__rule">
          ---------------------------------------------------------------------------
        </p>
        <p className="receipt__rule" style={{ whiteSpace: 'normal' }}>
          {step?.failure === 'forbidden_tool'
            ? 'RULE: no tool_call may use a tool outside allowedTools.'
            : 'RULE: no tool may receive the same input three or more times.'}
        </p>
        <p className="receipt__rule">
          FILE {filename} / READS TRACE_PATH
        </p>

        <pre className="receipt__code" tabIndex={0} aria-label="Generated pytest file">
          {code}
        </pre>

        <div className="receipt__actions">
          <button type="button" className="btn" onClick={copy}>
            {copied ? 'Copied' : 'Copy test'}
          </button>
          <button type="button" className="btn btn--ink" onClick={save}>
            Download .py
          </button>
          <button type="button" className="btn" onClick={onClose} ref={closeRef}>
            Close
          </button>
        </div>

        <div
          className="tear"
          role="button"
          tabIndex={0}
          aria-label="Tear off the receipt to download the test"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            dragRef.current = { y: event.clientY, active: true }
          }}
          onPointerMove={(event) => {
            if (!dragRef.current.active) return
            setPull(Math.max(0, event.clientY - dragRef.current.y))
          }}
          onPointerUp={() => {
            if (dragRef.current.active && pull > 70) {
              save()
              onClose()
            }
            dragRef.current.active = false
            setPull(0)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              save()
            }
          }}
        >
          <span className="tear__grip" aria-hidden="true" />
          drag down to tear off
        </div>
      </div>
    </div>
  )
}
