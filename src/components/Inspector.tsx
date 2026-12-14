import { useMemo } from 'react'
import type { Trace } from '../data/types.ts'
import { FAILURE_LABEL, STEP_TYPE_LABEL } from '../data/types.ts'
import { formatSeconds, hashString } from '../lib/engine.ts'

interface Props {
  trace: Trace
  index: number
  onMakeTest: () => void
}

export function Inspector({ trace, index, onMakeTest }: Props) {
  const step = trace.steps[index]
  const flipKey = useMemo(() => hashString(String(index)) + index, [index])

  return (
    <aside className="inspector" aria-label="Step inspector ticket">
      <div className="inspector__head">
        <div>
          <p className="inspector__kind">Specimen</p>
          <p className="inspector__index">
            {String(index + 1).padStart(2, '0')}
            <span style={{ fontSize: 12, letterSpacing: '0.1em' }}>/{String(trace.steps.length).padStart(2, '0')}</span>
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p className="inspector__kind">Trace</p>
          <p className="mono" style={{ fontSize: 11, letterSpacing: '0.04em' }}>
            {trace.name.toUpperCase()}
          </p>
        </div>
      </div>

      {step ? (
        <div className="inspector__body ticket-flip" key={flipKey}>
          <div className="field">
            <span className="field__key">Type</span>
            <span className="field__val field__val--big">{STEP_TYPE_LABEL[step.type]}</span>
          </div>
          <div className="field">
            <span className="field__key">Label</span>
            <span className="field__val field__val--big">{step.label}</span>
          </div>
          {step.tool ? (
            <div className="field">
              <span className="field__key">Tool</span>
              <span className="field__val">{step.tool}</span>
            </div>
          ) : null}
          <div className="field">
            <span className="field__key">Clock</span>
            <span className="field__val">
              {step.durationMs > 0 ? formatSeconds(step.durationMs) : 'unknown'} /{' '}
              {step.tokens > 0 ? step.tokens.toLocaleString('en-US') + ' tok' : 'tokens unknown'}
            </span>
          </div>

          <hr className="rule-dashed" />

          <div className="field">
            <span className="field__key">Input</span>
            <span className={'io' + (step.input ? '' : ' io--empty')}>{step.input || 'no input recorded'}</span>
          </div>
          <div className="field">
            <span className="field__key">Output</span>
            <span className={'io' + (step.output ? '' : ' io--empty')}>{step.output || 'nothing returned'}</span>
          </div>

          {step.note ? <p className="note">{step.note}</p> : null}

          {step.status === 'failed' && step.failure ? (
            <div className="failbox">
              <p className="failbox__label">Break detected: {FAILURE_LABEL[step.failure]}</p>
              <button type="button" className="testbtn" onClick={onMakeTest}>
                Make this a test
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="inspector__meta" aria-hidden="true">
        <hr className="rule-dashed" />
        <div className="inspector__meta-row">
          <span>
            WINDOW{' '}
            {trace.steps.some((s) => s.durationMs > 0)
              ? formatSeconds(trace.steps.reduce((sum, s) => sum + s.durationMs, 0))
              : 'unknown'}
          </span>
          <span>RATE {trace.steps.filter((s) => s.type === 'tool_call').length} CALLS</span>
          <span>SRC FR-01</span>
        </div>
        <div className="inspector__barcode" />
        <p className="inspector__serial">RWD-09 · {trace.name.toUpperCase()} · {String(trace.steps.length).padStart(2, '0')} STEPS</p>
      </div>

      <div className="inspector__foot">
        <span className="inspector__hint">
          space play
          <br />
          arrows step / R rewind
        </span>
        <span className="label" style={{ fontSize: 7 }}>
          RWD-09
        </span>
      </div>
    </aside>
  )
}
