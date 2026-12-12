import { asset } from './assets.ts'
import { BEAT_MS, raceCall } from './sprint.ts'
import type { Feedback } from './sprint.ts'
import type { Settings } from './storage.ts'
import offsets from './voice.json' with { type: 'json' }

const samples: Record<string, number[]> = offsets
const lines = {
  start: 'Ready', go: 'Go!', half: 'Halfway there!', opening: 'One hundred meters down.',
  hundred: 'One hundred meters to go!', final: 'Ten meters to go!', saved: 'Ghost saved!',
  pb: 'New personal best!', win: 'You beat your ghost!', lose: 'Your ghost wins this time.',
  tie: 'Photo finish!', test: 'Voice coach on!', end: 'Finish!',
}

type Phrase = keyof typeof lines

export function gapClips(gap: number): string[] {
  const value = Math.abs(gap)
  const suffix = gap < 0 ? '-behind' : '-ahead'
  if (value < .35) return ['even']
  if (value < .8) return ['half' + suffix]
  const n = Math.round(value)
  if (n <= 100 || n % 100 === 0) return [n + suffix]
  return ['prefix' + Math.floor(n / 100), n % 100 + suffix]
}

type Channel = 'music' | 'effects' | 'voice'

const melody = [0, 7, 12, 14, 15, 14, 12, 7, 10, 12, 15, 19, 17, 15, 12, 10]
const roots = [0, -4, 3, -2]

export class AudioDirector {
  private previousSession?: string
  private ctx?: AudioContext
  private mix?: Record<Channel, GainNode>
  private pack?: Promise<ArrayBuffer | null>
  private voiceId = 0
  private voices: AudioBufferSourceNode[] = []
  private voiceUntil = 0
  private fallback?: SpeechSynthesisUtterance
  private nextBeat = 0
  private playing = false
  private settings: Settings
  private course = 0

  constructor(settings: Settings) {
    this.settings = settings
  }

  preload() {
    this.pack ??= fetch(asset('voice.pack')).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
  }

  // iPhone silent mode can mute the default session even while Web Audio runs.
  private setPlayback(active: boolean) {
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
      if (!session) return
      if (active && session.type !== 'playback') {
        const previous = session.type
        session.type = 'playback'
        this.previousSession = previous
      } else if (!active && this.previousSession !== undefined) {
        if (session.type === 'playback') session.type = this.previousSession
        this.previousSession = undefined
      }
    } catch {
      // Session selection is optional. Keep the normal Web Audio path.
    }
  }

  setVisible(visible: boolean) {
    this.setPlayback(visible && !!this.ctx && this.audioEnabled)
  }

  private get audioEnabled() {
    const { muted, effects, music, voice } = this.settings
    return !muted && (effects || music || voice)
  }

  unlock() {
    if (!this.audioEnabled || typeof AudioContext === 'undefined') return
    this.setPlayback(!document.hidden)
    if (!this.ctx) {
      try {
        const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' })
        const music = ctx.createGain()
        const effects = ctx.createGain()
        const voice = ctx.createGain()
        const limiter = ctx.createDynamicsCompressor()
        limiter.threshold.value = -8
        limiter.ratio.value = 8
        limiter.connect(ctx.destination)
        this.mix = { music, effects, voice }
        for (const gain of Object.values(this.mix)) gain.connect(limiter)
        this.configure(this.settings)
      } catch {
        this.ctx = undefined
        this.setPlayback(false)
      }
    }
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
    this.preload()
  }

  configure(settings: Settings) {
    this.settings = settings
    if (!this.audioEnabled) this.setPlayback(false)
    if (!settings.voice || settings.muted) this.silenceCoach()
    if (!this.ctx || !this.mix) return
    const now = this.ctx.currentTime
    for (const key of ['effects', 'voice', 'music'] as const) {
      const volume = settings.muted || !settings[key] || (key === 'music' && !this.playing) ? 0 : 1
      const gain = this.mix[key].gain
      gain.cancelScheduledValues(now)
      gain.setTargetAtTime(volume, now, .012)
    }
  }

  private tone(hz: number, length: number, volume: number, wave: OscillatorType = 'sine',
    delay = 0, slide = 1, channel: Channel = 'effects') {
    const ctx = this.ctx
    if (!ctx || !this.mix || this.settings.muted || !this.settings[channel]) return
    const start = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = wave
    osc.frequency.setValueAtTime(hz, start)
    if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(hz * slide, start + length)
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(volume, start + .004)
    env.gain.exponentialRampToValueAtTime(.0001, start + length)
    osc.connect(env)
    env.connect(this.mix[channel])
    osc.start(start)
    osc.stop(start + length + .02)
  }

  click(big = false) {
    this.unlock()
    this.tone(big ? 523 : 660, .095, .075, 'square')
    this.tone(big ? 784 : 880, .13, .065, 'square', .055)
    if (big) this.tone(1047, .2, .07, 'triangle', .106)
  }

  count(n: number) {
    if (n > 0) this.tone(659, .14, .12, 'square')
    else {
      this.tone(1047, .33, .09, 'square')
      this.tone(1568, .34, .15, 'triangle', .04)
    }
  }

  step(feedback: Feedback, streak: number) {
    if (feedback === 'switch') {
      this.tone(175, .07, .09, 'triangle', 0, .67)
      return
    }
    this.tone(156, .115, .18, 'sine', 0, .32)
    if (feedback === 'boost') {
      this.tone(197, .46, .085, 'sawtooth', 0, 5)
      for (let n = 0; n < 4; n++) this.tone(440 * 2 ** (n / 3), .26, .08, 'square', n * .045)
    } else if (feedback === 'perfect') {
      this.tone(550 * 2 ** ((streak % 6) / 10), .065, .049, 'triangle', 0, .8)
    }
  }

  music(on: boolean, ms = 0, course = 0) {
    this.playing = on
    this.nextBeat = Math.ceil(Math.max(0, ms) / BEAT_MS)
    this.course = course
    this.configure(this.settings)
    if (!on) this.silenceCoach()
  }

  // The backing track follows race time. Its eighth notes mark a clean stride.
  tick(ms: number) {
    if (!this.playing || !this.ctx || ms < 0 || this.settings.muted || !this.settings.music) return
    this.nextBeat = Math.max(this.nextBeat, Math.floor(ms / BEAT_MS))
    while (this.nextBeat * BEAT_MS < ms + 80) {
      const i = this.nextBeat++
      const delay = Math.max(0, (i * BEAT_MS - ms) / 1000)
      const root = [110, 123.47, 98][this.course]
      const bass = root * 2 ** (roots[Math.floor(i / 8) % 4] / 12)
      const note = melody[(i + this.course * 4) % melody.length]
      const lead = root * 2 ** (1 + note / 12)
      if (i % 2 === 0) {
        this.tone(120, .24, .17, 'sine', delay, .32, 'music')
        this.tone(bass, .43, .105, 'triangle', delay, 1, 'music')
      } else {
        this.tone(bass * 2, .125, .046, 'triangle', delay, 1, 'music')
      }
      if (i % 4 === 2) this.tone(260, .125, .03, 'square', delay, .45, 'music')
      this.tone(lead, .275, .026, 'square', delay, 1, 'music')
      this.tone(lead * 2, .185, .016, 'triangle', delay + .056, 1, 'music')
    }
  }

  finish(win: boolean, phrase: Phrase) {
    // Stop the beat immediately but let the last distance cue finish.
    this.playing = false
    this.configure(this.settings)
    const chord = win ? [523, 659, 784, 1047, 1318] : [523, 440, 392, 523]
    chord.forEach((hz, i) => this.tone(hz, .36, .08, 'square', .065 * i))
    void this.speak([phrase], lines[phrase], true)
  }

  say(phrase: Phrase) {
    void this.speak([phrase], lines[phrase])
  }

  gap(meters: number) {
    void this.speak(gapClips(meters), raceCall(meters))
  }

  silenceCoach() {
    ++this.voiceId
    if (this.fallback) {
      window.speechSynthesis?.cancel()
      this.fallback = undefined
    }
    for (const source of this.voices) source.stop()
    this.voices = []
    this.voiceUntil = 0
  }

  private async speak(clips: string[], text: string, atFinish = false) {
    if (this.settings.muted || !this.settings.voice) return
    if (atFinish) ++this.voiceId
    else this.silenceCoach()
    const id = this.voiceId
    // The gun and music run independently of downloading and decoding speech.
    const expires = performance.now() + (atFinish ? 2000 : clips[0] === 'go' ? 250 : 650)
    const stale = () => id !== this.voiceId || performance.now() > expires
    const ctx = this.ctx
    const mix = this.mix
    try {
      const pack = await this.pack
      if (stale()) return
      if (!ctx || !mix || !pack) throw new Error('No local voice')
      const buffers = await Promise.all(clips.map(key => {
        const [offset, length] = samples[key]
        return ctx.decodeAudioData(pack.slice(offset, offset + length))
      }))
      if (stale()) return
      let next = atFinish ? Math.max(ctx.currentTime + .23, this.voiceUntil + .06) : ctx.currentTime
      for (const clip of buffers) {
        const src = ctx.createBufferSource()
        src.buffer = clip
        src.connect(mix.voice)
        this.voices.push(src)
        src.start(next)
        next += clip.duration
      }
      this.voiceUntil = next
      if (this.playing && this.settings.music) {
        const gain = mix.music.gain
        gain.cancelScheduledValues(ctx.currentTime)
        gain.setTargetAtTime(.25, ctx.currentTime, .03)
        gain.setTargetAtTime(1, next, .13)
      }
    } catch {
      if (stale() || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return
      const voice = this.fallback = new SpeechSynthesisUtterance(text)
      voice.rate = 1.14
      voice.lang = 'en-US'
      window.speechSynthesis.speak(voice)
    }
  }
}
