// Position is in metres, speed in metres per second, and all clocks in milliseconds.
export type Foot = 'left' | 'right'
export type Stride = [time: number, distance: number, speed: number]
export type Run = {
  id: string
  ghostId?: string
  date: number
  distance: number
  ms: number
  strides: Stride[]
  boosts: number
  boostStarts: number[]
  streak: number
}
export type Feedback = 'start' | 'perfect' | 'boost' | 'fast' | 'slow' | 'switch'
export const CHARGE = 6
export const BOOST_MS = 2000
export const COUNT_MS = 2700
export const BEAT_MS = 225
const DRAG = 3.5
const BRAKE = 7.5
const FREE_STRIDE = 0.435
const REST = { distance: 0, speed: 0 }

// A footfall sets a new velocity. Lose a little speed in flight, then brake
// harder if the next step never comes. Solve continuously between footfalls.
function glide([time, x, v]: Stride, ms: number) {
  const stop = v <= FREE_STRIDE * DRAG ? v / DRAG : (v + BRAKE * FREE_STRIDE) / (DRAG + BRAKE)
  const t = Math.min(stop, Math.max(0, ms - time) / 1000)
  const brakeTime = Math.max(0, t - FREE_STRIDE)
  return {
    distance: x + v * t - (DRAG * t * t + BRAKE * brakeTime * brakeTime) / 2,
    speed: t === stop ? 0 : Math.max(0, v - DRAG * t - BRAKE * brakeTime),
  }
}

export function replay(run: Run, ms: number) {
  if (ms >= run.ms) return { distance: run.distance, speed: 0 }
  let lo = 0
  let hi = run.strides.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (run.strides[mid][0] <= ms) lo = mid + 1
    else hi = mid
  }
  return lo === 0 ? REST : glide(run.strides[lo - 1], ms)
}

// Compute a crossing at the instant it happens, even between two display frames.
function crossing(stride: Stride, finish: number) {
  let start = stride[0]
  let end = start + 2000
  if (glide(stride, end).distance < finish) return Infinity
  for (let i = 0; i < 24; i++) {
    const mid = (start + end) / 2
    if (glide(stride, mid).distance < finish) start = mid
    else end = mid
  }
  return end
}

// replay() clamps to the finish at run.ms, so verify saved positions and the
// crossing from the underlying strides before a recording can become a ghost.
export function completeTrajectory({ strides, distance, ms }: Run) {
  if (!Array.isArray(strides) || !strides.length) return false
  let previous: Stride | undefined
  for (const stride of strides) {
    if (!Array.isArray(stride) || stride.length !== 3 || !stride.every(Number.isFinite)) return false
    const [t, x, v] = stride
    if (t < 0 || t >= ms || x < 0 || x >= distance || v < 0 || v > 13) return false
    if (previous && (t <= previous[0] || x < previous[1])) return false
    const expected = previous ? glide(previous, t).distance : 0
    if (Math.abs(expected - x) > .00001) return false
    previous = stride
  }
  return previous !== undefined && Math.abs(crossing(previous, distance) - ms) < .001
}

export class Sprint {
  readonly distance: number
  readonly strides: Stride[] = []
  lastFoot: Foot | null = null
  charge = 0
  streak = 0
  bestStreak = 0
  readonly boostStarts: number[] = []
  get boosts() { return this.boostStarts.length }
  boostEnd = 0
  finish = Infinity
  feedback: Feedback = 'start'
  feedbackAt = -Infinity
  constructor(distance: number) {
    this.distance = distance
  }

  get lastTime() {
    return this.strides.at(-1)?.[0] ?? -Infinity
  }

  sample(ms: number) {
    if (ms >= this.finish) return { distance: this.distance, speed: 0 }
    const last = this.strides.at(-1)
    return !last || ms < last[0] ? REST : glide(last, ms)
  }

  step(foot: Foot, ms: number): Feedback | null {
    const dt = ms - this.lastTime
    if (ms < 0 || ms >= this.finish || dt < 64) return null
    this.feedbackAt = ms
    if (foot === this.lastFoot) return this.feedback = 'switch'
    const { distance, speed } = this.sample(ms)
    const good = dt >= 165 && dt <= 325
    const starting = !this.lastFoot || dt > 1100
    this.lastFoot = foot
    this.streak = good ? this.streak + 1 : 0
    this.bestStreak = Math.max(this.bestStreak, this.streak)
    this.feedback = starting ? 'start' : good ? 'perfect' : dt < 165 ? 'fast' : 'slow'

    if (ms >= this.boostEnd) {
      this.charge = Math.max(0, this.charge + (good ? 1 : -1))
      if (this.charge >= CHARGE) {
        this.boostEnd = ms + BOOST_MS
        this.charge = 0
        this.boostStarts.push(ms)
        this.feedback = 'boost'
      }
    }
    const boosted = ms < this.boostEnd
    const rhythm = Math.max(0, 1 - Math.abs(dt - BEAT_MS) / 180)
    const ceiling = 8.1 + rhythm * 2.3 + (boosted ? 2.4 : 0)
    const impulse = 1.26 + Math.max(0, ceiling - speed) * 0.28
    const v = Math.min(ceiling, speed + impulse)
    const stride: Stride = [ms, distance, v]
    this.strides.push(stride)
    this.finish = crossing(stride, this.distance)
    return this.feedback
  }

  result(ms: number): Run {
    if (!Number.isFinite(this.finish) || ms < this.finish) throw new Error('Run is still in progress')
    const date = Date.now()
    return {
      id: date.toString(36) + '-' + Math.random().toString(36).slice(2, 10),
      date,
      distance: this.distance,
      ms: this.finish,
      strides: this.strides.slice(),
      boosts: this.boosts,
      boostStarts: this.boostStarts.slice(),
      streak: this.bestStreak,
    }
  }
}

export function formatTime(ms: number) {
  const ticks = Math.round(ms / 10)
  const pad = (x: number) => String(x).padStart(2, '0')
  return pad(Math.floor(ticks / 6000)) + ':' + pad(Math.floor(ticks / 100) % 60) + '.' + pad(ticks % 100)
}

// Subtract the times as shown on the two clocks, to hundredths of a second.
export function finishMargin(ms: number, ghostMs: number) {
  return (Math.round(ghostMs / 10) - Math.round(ms / 10)) / 100
}

export function formatGap(gap: number) {
  if (Math.abs(gap) < 0.1) return 'Even'
  return Math.abs(gap).toFixed(1) + ' m ' + (gap > 0 ? 'ahead' : 'behind')
}

export function raceCall(gap: number) {
  const value = Math.abs(gap)
  if (value < 0.35) return 'Neck and neck'
  const n = value < 0.8 ? 'Half a meter' : Math.round(value) === 1 ? 'One meter' : Math.round(value) + ' meters'
  return n + (gap > 0 ? ' ahead' : ' behind')
}
