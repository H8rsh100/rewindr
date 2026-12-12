let ctx: AudioContext | null = null
let master: GainNode | null = null
let whirr: { gain: GainNode; stop: () => void } | null = null

function engine(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) {
    ctx = new Ctor()
    master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function noiseBuffer(context: AudioContext, seconds = 0.4): AudioBuffer {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * seconds), context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
  return buffer
}

export const sound = {
  click(): void {
    const c = engine()
    if (!c || !master) return
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(1480, c.currentTime)
    osc.frequency.exponentialRampToValueAtTime(820, c.currentTime + 0.03)
    gain.gain.setValueAtTime(0.05, c.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.06)
    osc.connect(gain).connect(master)
    osc.start()
    osc.stop(c.currentTime + 0.07)
  },

  scratch(intensity = 0.5): void {
    const c = engine()
    if (!c || !master) return
    const src = c.createBufferSource()
    src.buffer = noiseBuffer(c, 0.12)
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 2200 + Math.random() * 1600
    filter.Q.value = 1.2
    const gain = c.createGain()
    gain.gain.setValueAtTime(0.012 + intensity * 0.035, c.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.11)
    src.connect(filter).connect(gain).connect(master)
    src.start()
  },

  thud(): void {
    const c = engine()
    if (!c || !master) return
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(120, c.currentTime)
    osc.frequency.exponentialRampToValueAtTime(38, c.currentTime + 0.22)
    gain.gain.setValueAtTime(0.3, c.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.3)
    osc.connect(gain).connect(master)
    osc.start()
    osc.stop(c.currentTime + 0.32)

    const src = c.createBufferSource()
    src.buffer = noiseBuffer(c, 0.14)
    const nGain = c.createGain()
    nGain.gain.setValueAtTime(0.12, c.currentTime)
    nGain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.14)
    src.connect(nGain).connect(master)
    src.start()
  },

  clunk(): void {
    const c = engine()
    if (!c || !master) return
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(74, c.currentTime)
    osc.frequency.exponentialRampToValueAtTime(30, c.currentTime + 0.16)
    gain.gain.setValueAtTime(0.26, c.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.2)
    osc.connect(gain).connect(master)
    osc.start()
    osc.stop(c.currentTime + 0.22)
  },

  whirrOn(): void {
    const c = engine()
    if (!c || !master || whirr) return
    const osc = c.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = 58
    const filter = c.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 340
    const gain = c.createGain()
    gain.gain.setValueAtTime(0.0001, c.currentTime)
    gain.gain.linearRampToValueAtTime(0.018, c.currentTime + 0.2)
    osc.connect(filter).connect(gain).connect(master)
    osc.start()

    const src = c.createBufferSource()
    src.buffer = noiseBuffer(c, 1)
    src.loop = true
    const nGain = c.createGain()
    nGain.gain.value = 0.008
    src.connect(nGain).connect(master)
    src.start()

    whirr = {
      gain,
      stop: () => {
        gain.gain.cancelScheduledValues(c.currentTime)
        gain.gain.setValueAtTime(gain.gain.value, c.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.12)
        osc.stop(c.currentTime + 0.16)
        src.stop(c.currentTime + 0.16)
      },
    }
  },

  whirrOff(): void {
    whirr?.stop()
    whirr = null
  },
}
