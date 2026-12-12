import { useRef } from 'react'
import type { SampleTrace } from '../data/types.ts'

interface Props {
  samples: SampleTrace[]
  activeId: string
  live: boolean
  onSelect: (id: string) => void
  onFile: (file: File) => void
}

export function TopDeck({ samples, activeId, live, onSelect, onFile }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null)

  return (
    <header className="topdeck panel">
      <span className="screw tl" aria-hidden="true" />
      <span className="screw tr" aria-hidden="true" />
      <div className="wordmark">
        <h1 className="wordmark__text">REWINDR</h1>
        <p className="wordmark__serial">
          FLIGHT RECORDER
          <br />
          FR-01 / SAMPLE DECK
        </p>
      </div>

      <div className={'lamp' + (live ? ' lamp--live' : '')}>
        <span className="lamp__bulb" aria-hidden="true" />
        <span className="lamp__label">{live ? 'REC' : 'STBY'}</span>
      </div>

      <div className="cassettes" role="group" aria-label="Sample cassettes">
        {samples.map((sample, index) => {
          const active = sample.sampleId === activeId
          return (
            <button
              key={sample.sampleId}
              type="button"
              className={'cassette' + (active ? '' : ' cassette--empty')}
              aria-pressed={active}
              onClick={() => onSelect(sample.sampleId)}
              title={sample.blurb}
            >
              <span className="cassette__stamp">SAMPLE</span>
              <span className="cassette__top">
                <span className="cassette__name">{sample.name}</span>
                <span className="cassette__id">{'0' + (index + 1)}</span>
              </span>
              <span className="cassette__window" aria-hidden="true">
                <span className="cassette__leader" />
                <span className="cassette__hub" />
                <span className="cassette__hub" />
                <span className="cassette__leader" />
              </span>
            </button>
          )
        })}

        <button type="button" className="btn" onClick={() => inputRef.current?.click()}>
          Load trace
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Load a trace json file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onFile(file)
            event.target.value = ''
          }}
        />
      </div>
    </header>
  )
}
