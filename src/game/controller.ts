import { COUNT_MS, Sprint, finishMargin, replay } from './sprint.ts'
import type { Run, Foot } from './sprint.ts'
import type { Track } from './raceArt.ts'
import type { AudioDirector } from './audio.ts'

export type Status = 'active' | 'paused' | 'finishing' | 'result'

type RaceOptions = {
  track: Track
  ghost: Run | null
  best: Run | null
  sound: AudioDirector
  course: number
  reduced: boolean
  onFrame: (state: Snapshot) => void
  onFinish: (run: Run) => void
}

export function snapshot(sprint: Sprint, ms: number, status: Status, ghost: Run | null) {
  const player = sprint.sample(ms)
  const rival = ghost && replay(ghost, ms)
  return {
    status,
    ms: Math.min(ms, sprint.finish),
    player,
    rival,
    gap: rival ? player.distance - rival.distance : 0,
    lastFoot: sprint.lastFoot,
    lastStep: sprint.lastTime,
    boost: ms > 0 ? Math.max(0, sprint.boostEnd - ms) : 0,
    charge: sprint.charge,
    feedback: sprint.feedback,
    feedbackAt: sprint.feedbackAt,
    streak: sprint.streak,
  }
}
export type Snapshot = ReturnType<typeof snapshot>

export function finishMessage(run: Run, ghost: Run | null, best: Run | null) {
  if (!best || !ghost) return 'saved'
  if (finishMargin(run.ms, best.ms) > 0) return 'pb'
  const diff = finishMargin(run.ms, ghost.ms)
  return diff > 0 ? 'win' : diff < 0 ? 'lose' : 'tie'
}

// One continuous race clock drives player physics, replay, music, speech and HUD.
// An input between display frames is timed at the key/pointer event, not the next frame.
export class RaceController {
  readonly sprint: Sprint
  private options: RaceOptions
  private origin: number
  private activeSince = performance.now()
  private status: Status = 'active'
  private frozen = 0
  private animation = 0
  private lastCount = 4
  private lastUi = -Infinity
  private nextCall = 1700
  private lastCall = -Infinity
  private lastLead = 0
  private soloMark = 0
  private lastNow = -COUNT_MS
  private stopped = false

  constructor(options: RaceOptions) {
    this.options = options
    this.sprint = new Sprint(options.track.course.distance)
    this.origin = this.activeSince + COUNT_MS
    options.sound.music(true, 0, options.course)
    this.frame()
  }

  private clock() {
    return this.status === 'paused' ? this.frozen : Math.max(this.lastNow, performance.now() - this.origin)
  }

  get done() {
    return this.status === 'result'
  }

  private announce(frame: Snapshot) {
    const { sound, ghost } = this.options
    const { ms, gap, player } = frame
    const count = ms < 0 ? Math.ceil(-ms / (COUNT_MS / 3)) : 0
    if (count !== this.lastCount) {
      this.lastCount = count
      sound.count(count)
      if (count === 3) sound.say('start')
      if (count === 0) sound.say('go')
    }
    if (ms < 0) return
    sound.tick(ms)
    if (ghost) {
      const leader = Math.abs(gap) > .85 ? Math.sign(gap) : 0
      const overtake = leader !== 0 && leader === -this.lastLead
      const remaining = this.sprint.distance - player.distance
      const enoughTime = remaining > (Math.abs(gap) > 100 ? 30 : 19)
      if (enoughTime && (ms >= this.nextCall || (overtake && ms - this.lastCall >= 1900))) {
        sound.gap(gap)
        this.lastCall = ms
        this.nextCall = ms + (this.sprint.distance === 100 ? 2750 : 3350)
        this.lastLead = leader
      }
    } else {
      const d = this.sprint.distance
      const marks = d === 400
        ? [[100, 'opening'], [200, 'half'], [300, 'hundred'], [390, 'final']] as const
        : [[d / 2, 'half'], [d - 10, 'final']] as const
      const cue = marks[this.soloMark]
      if (cue && player.distance >= cue[0]) {
        sound.say(cue[1])
        this.soloMark++
      }
    }
  }

  private paint(ms: number, force = false) {
    const { track, reduced, onFrame, ghost } = this.options
    const view = snapshot(this.sprint, ms, this.status, ghost)
    const finished = ms >= this.sprint.finish
    const end = finished ? (ms - this.sprint.finish) / 1000 : undefined
    const speedAtFinish = finished ? this.sprint.sample(this.sprint.finish - .001).speed : 0
    const player = end === undefined ? view.player : {
      distance: this.sprint.distance + speedAtFinish * Math.min(.65, end) * (1 - Math.min(.65, end) * .64),
      speed: speedAtFinish * Math.max(0, 1 - end * 1.45),
    }
    track.draw({
      player, ghost: view.rival, time: ms, reduced,
      boosted: view.boost > 0 && !finished,
      finishTime: end,
    })
    if (force || ms - this.lastUi >= 1000 / 45) {
      onFrame(view)
      this.lastUi = ms
    }
  }

  private frame = () => {
    if (this.stopped || this.status === 'paused' || this.status === 'result') return
    const ms = this.lastNow = this.clock()
    const { ghost, best, sound, onFinish } = this.options
    let changed = false
    if (this.status === 'active') {
      if (ms >= this.sprint.finish) {
        this.status = 'finishing'
        const run = this.sprint.result(ms)
        const message = finishMessage(run, ghost, best)
        sound.finish(message !== 'lose', message)
        onFinish(run)
        changed = true
      } else {
        this.announce(snapshot(this.sprint, ms, this.status, ghost))
      }
    }
    if (ms >= this.sprint.finish + 850) {
      this.status = 'result'
      changed = true
    }
    this.paint(ms, changed)
    if (this.status !== 'result') this.animation = requestAnimationFrame(this.frame)
  }

  step(foot: Foot, timestamp: number) {
    if (this.stopped || this.status !== 'active') return
    // Input can wait in the browser queue while a frame is rendering. Older
    // engines report epoch milliseconds instead of a DOMHighResTimeStamp.
    const time = timestamp >= 1e12 ? timestamp - performance.timeOrigin : timestamp
    if (!Number.isFinite(time) || time < this.activeSince) return
    const feedback = this.sprint.step(foot, Math.min(time, performance.now()) - this.origin)
    if (!feedback) return
    this.options.sound.step(feedback, this.sprint.streak)
    this.lastUi = -Infinity
  }

  pause() {
    if (this.status !== 'active') return
    this.frozen = this.clock()
    cancelAnimationFrame(this.animation)
    if (this.frozen >= this.sprint.finish) {
      // A hidden tab may never paint the frame that would save this finish.
      this.frame()
      return
    }
    this.status = 'paused'
    this.options.sound.music(false)
    this.paint(this.frozen, true)
  }

  togglePause() {
    if (this.status !== 'paused') return this.pause()
    this.activeSince = performance.now()
    this.origin = this.activeSince - this.frozen
    this.status = 'active'
    this.lastUi = -Infinity
    this.options.sound.unlock()
    this.options.sound.music(true, this.frozen, this.options.course)
    this.frame()
  }

  resize() {
    this.options.track.resize()
    this.paint(this.status === 'result' ? this.lastNow : this.clock(), true)
  }

  dispose() {
    this.stopped = true
    cancelAnimationFrame(this.animation)
    this.options.sound.music(false)
  }
}
