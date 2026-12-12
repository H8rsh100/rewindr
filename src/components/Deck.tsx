import { formatClock } from '../lib/engine.ts'

interface Props {
  posMs: number
  totalMs: number
  playing: boolean
  rewinding: boolean
  speed: number
  soundOn: boolean
  onPlay: () => void
  onRewind: () => void
  onStepBack: () => void
  onStepForward: () => void
  onCycleSpeed: () => void
  onToggleSound: () => void
}

function IconRewind() {
  return (
    <svg width="17" height="15" viewBox="0 0 17 15" aria-hidden="true">
      <path d="M8 1.5 1.5 7.5 8 13.5V1.5Z" fill="currentColor" />
      <path d="M16 1.5 9.5 7.5 16 13.5V1.5Z" fill="currentColor" />
    </svg>
  )
}

function IconPlay() {
  return (
    <svg width="15" height="16" viewBox="0 0 15 16" aria-hidden="true">
      <path d="M2 1.2 14 8 2 14.8V1.2Z" fill="currentColor" />
    </svg>
  )
}

function IconPause() {
  return (
    <svg width="14" height="15" viewBox="0 0 14 15" aria-hidden="true">
      <rect x="1" y="1" width="4" height="13" fill="currentColor" />
      <rect x="9" y="1" width="4" height="13" fill="currentColor" />
    </svg>
  )
}

function IconStep({ dir }: { dir: 1 | -1 }) {
  return (
    <svg width="17" height="15" viewBox="0 0 17 15" aria-hidden="true" style={{ transform: dir === -1 ? 'scaleX(-1)' : undefined }}>
      <path d="M1 1.5 8.5 7.5 1 13.5V1.5Z" fill="currentColor" />
      <rect x="12" y="1.5" width="3" height="12" fill="currentColor" />
    </svg>
  )
}

function Reel({ fill, rotation }: { fill: number; rotation: number }) {
  const radius = 16 + Math.max(0, Math.min(1, fill)) * 25
  return (
    <div className="reel">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="49" fill="#b7b4aa" stroke="#6f6c63" strokeWidth="1" />
        <circle cx="50" cy="50" r="43" fill="#22261f" />
        <circle cx="50" cy="50" r={radius} fill="#3b4036" stroke="#1a1d18" strokeWidth="1" />
        <circle cx="50" cy="50" r={radius - 4} fill="none" stroke="#4c5246" strokeWidth="0.7" />
        <g className="reel__spin" style={{ transform: `rotate(${rotation}deg)` }}>
          <circle cx="50" cy="50" r="14" fill="#cbc8be" stroke="#75726a" strokeWidth="1.2" />
          <path d="M50 38v24M38 50h24M41.5 41.5l17 17M58.5 41.5l-17 17" stroke="#8c897f" strokeWidth="3" />
          <circle cx="50" cy="50" r="4.5" fill="#1d201b" />
        </g>
        <circle cx="50" cy="50" r="3" fill="#e3e0d6" />
      </svg>
    </div>
  )
}

export function Deck(props: Props) {
  const progress = props.totalMs === 0 ? 0 : props.posMs / props.totalMs
  const rotation = (props.posMs / 1000) * 190
  const counter = String(Math.round(props.posMs / 1000)).padStart(5, '0')
  const speedIndex = [0.5, 1, 2].indexOf(props.speed)

  return (
    <footer className="deck panel">
      <span className="screw bl" aria-hidden="true" />
      <span className="screw br" aria-hidden="true" />

      <div className="deck__section">
        <div className="reels">
          <Reel fill={0.9 - progress * 0.62} rotation={rotation} />
          <div className="reels__tape" aria-hidden="true" />
          <Reel fill={0.28 + progress * 0.62} rotation={rotation * 1.04} />
        </div>
        <div className="counter">
          <div className="counter__digits" aria-hidden="true">
            {counter.split('').map((digit, i) => (
              <span className="counter__digit" key={i}>
                {digit}
              </span>
            ))}
          </div>
          <span className="counter__label">TAPE COUNTER</span>
          <span className="mono" style={{ fontSize: 8, letterSpacing: '0.08em', color: '#4f534b' }}>
            {formatClock(props.posMs)} / {formatClock(props.totalMs)}
          </span>
        </div>
      </div>

      <div className="transport" role="group" aria-label="Transport">
        <button
          type="button"
          className={'key' + (props.rewinding ? ' key--active' : '')}
          onClick={props.onRewind}
          aria-label="Rewind"
          title="Rewind (hold R)"
        >
          <IconRewind />
          <span className="key__cap">REW</span>
        </button>
        <button type="button" className="key" onClick={props.onStepBack} aria-label="Previous step" title="Previous step (left arrow)">
          <IconStep dir={-1} />
          <span className="key__cap">STEP</span>
        </button>
        <button
          type="button"
          className={'key key--wide key--tall' + (props.playing ? ' key--rec' : '')}
          onClick={props.onPlay}
          aria-label={props.playing ? 'Pause' : 'Play'}
          title="Play or pause (space)"
        >
          {props.playing ? <IconPause /> : <IconPlay />}
          <span className="key__cap">{props.playing ? 'PAUSE' : 'PLAY'}</span>
        </button>
        <button type="button" className="key" onClick={props.onStepForward} aria-label="Next step" title="Next step (right arrow)">
          <IconStep dir={1} />
          <span className="key__cap">STEP</span>
        </button>
      </div>

      <div className="deck__section deck__section--right">
        <div className="knob-wrap">
          <button
            type="button"
            className="knob"
            style={{ transform: `rotate(${(speedIndex - 1) * 42}deg)` }}
            onClick={props.onCycleSpeed}
            aria-label={'Playback speed ' + props.speed + ' times. Click to change.'}
            title="Speed knob"
          >
            <span className="knob__ticks" aria-hidden="true" />
          </button>
          <div className="knob__scale" aria-hidden="true">
            <span style={{ fontWeight: props.speed === 0.5 ? 700 : 400 }}>0.5</span>
            <span style={{ fontWeight: props.speed === 1 ? 700 : 400 }}>1</span>
            <span style={{ fontWeight: props.speed === 2 ? 700 : 400 }}>2</span>
          </div>
          <span className="counter__label">SPEED {props.speed}x</span>
        </div>

        <button
          type="button"
          className="soundtoggle"
          aria-pressed={props.soundOn}
          onClick={props.onToggleSound}
          aria-label={'Machine sound ' + (props.soundOn ? 'on' : 'off')}
        >
          <span className="soundtoggle__dot" aria-hidden="true" />
          <span className="soundtoggle__label">SOUND</span>
        </button>

        <div className="deck__readout" aria-hidden="true">
          <span>
            MODE <b>{props.playing ? (props.rewinding ? 'REWIND' : 'RECORD') : 'PAUSED'}</b>
          </span>
          <span>
            INK <b>{String(Math.round(progress * 100)).padStart(3, '0')}%</b>
          </span>
        </div>
      </div>
    </footer>
  )
}
