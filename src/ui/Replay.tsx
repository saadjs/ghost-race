import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { asset } from '../game/assets.ts'
import type { AudioDirector } from '../game/audio.ts'
import type { Course } from '../game/courses.ts'
import { Track } from '../game/raceArt.ts'
import { BOOST_MS, formatTime, replay } from '../game/sprint.ts'
import type { Run } from '../game/sprint.ts'
import { Icon } from './Icon.tsx'
import { Mute } from './Panels.tsx'
import { Progress, Readout } from './RaceHud.tsx'

type Review = {
  run: Run
  ghost: Run | null
  course: Course
  sound: AudioDirector
  reduced: boolean
  muted: boolean
  toggleMute: () => void
  onClose: () => void
}

function graph(run: Run, ghost: Run | null) {
  const data = Array.from({ length: 241 }, (_, i) => {
    const ms = i / 240 * run.ms
    const player = replay(run, ms)
    return ghost ? player.distance - replay(ghost, ms).distance : player.speed
  })
  const high = Math.max(1, ...data.map(Math.abs))
  const base = ghost ? 16 : 31
  return data.map((v, i) => i + ',' + (base - (base - 1) * v / high).toFixed(1)).join(' ')
}

export function Replay({ run, ghost, course, sound, reduced, muted, toggleMute, onClose }: Review) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const sky = useRef<HTMLImageElement>(null)
  const track = useRef<Track | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [rate, setRate] = useState(1)
  const trace = useMemo(() => graph(run, ghost), [run, ghost])
  const player = replay(run, time)
  const rival = ghost && replay(ghost, time)
  const gap = rival ? player.distance - rival.distance : 0
  const pct = time / run.ms * 100
  const end = time >= run.ms
  const toggle = () => {
    if (end) setTime(0)
    setPlaying(!playing)
  }
  const seek = (ms: number) => {
    setPlaying(false)
    setTime(Math.max(0, Math.min(ms, run.ms)))
  }
  const handleKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    switch (e.code) {
      case 'Escape': onClose(); break
      case 'Space': case 'KeyP': if (!e.repeat) toggle(); break
      case 'ArrowLeft': seek(time - 500); break
      case 'ArrowRight': seek(time + 500); break
      case 'KeyM': if (!e.repeat) toggleMute(); break
      default: return
    }
    e.preventDefault()
  })

  const paint = useEffectEvent(() => {
    const boosted = run.boostStarts.some(ms => time >= ms && time < ms + BOOST_MS)
    track.current?.draw({
      time, ghost: rival, reduced, boosted: boosted && !end,
      player: end ? { distance: run.distance, speed: replay(run, run.ms - .01).speed } : player,
    })
  })

  useLayoutEffect(() => {
    const el = canvas.current!
    track.current = new Track(el, sky.current!, course)
    const size = new ResizeObserver(() => { track.current?.resize(); paint() })
    size.observe(el)
    const key = (event: KeyboardEvent) => handleKey(event)
    const stop = () => setPlaying(false)
    document.addEventListener('keydown', key)
    window.addEventListener('blur', stop)
    sound.silenceCoach()
    return () => {
      size.disconnect()
      document.removeEventListener('keydown', key)
      window.removeEventListener('blur', stop)
      sound.silenceCoach()
    }
  }, [course, sound])

  useLayoutEffect(() => { paint() }, [time])

  const currentTime = useEffectEvent(() => time)
  useLayoutEffect(() => {
    if (!playing) return
    const start = performance.now()
    const position = currentTime()
    let nextCall = start + 1450
    let frame = 0
    function tick() {
      const now = performance.now()
      const ms = Math.min(run.ms, position + (now - start) * rate)
      setTime(ms)
      if (ghost && now >= nextCall && (run.ms - ms) / rate > 1650) {
        sound.gap(replay(run, ms).distance - replay(ghost, ms).distance)
        nextCall = now + 3000
      }
      if (ms >= run.ms) setPlaying(false)
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      sound.silenceCoach()
    }
  }, [playing, rate, sound, run, ghost])

  return (
    <section className="game playback" aria-label="Race replay">
      <div className="race-view" aria-hidden="true">
        <img ref={sky} src={asset('art/' + course.sky + '.png')} alt="" className="sky" />
        <div className="race-shade" />
        <canvas ref={canvas} />
      </div>
      <Readout name="Replay" ms={time} gap={gap} ghost={ghost} finished={end} solo="Solo run">
        <div className="tools">
          <Mute muted={muted} onToggle={toggleMute} />
          <button className="block tool" aria-label="Back to results" title="Back to results" onClick={onClose}><Icon name="close" /></button>
        </div>
        <Progress distance={player.distance} rival={rival?.distance} course={course} />
      </Readout>
      <div className="playback-controls">
        <button className="block tool" aria-label={playing ? 'Pause replay' : 'Play replay'} onClick={toggle}>
          <Icon name={playing ? 'pause' : end ? 'repeat' : 'play'} />
        </button>
        <div className="timeline">
          <div className="timeline-title">
            <span>{ghost ? 'Gap to ghost' : 'Speed'}</span>
            <span>{formatTime(run.ms)}</span>
          </div>
          <div className="graph">
            <svg viewBox="0 0 240 32" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient x2="0%" y2="100%" id="curve" gradientUnits="userSpaceOnUse">
                  <stop offset="50%" stopColor="#ffda38" />
                  <stop offset="50%" stopColor="#4bf7ff" />
                </linearGradient>
              </defs>
              {ghost && <path d="M0 16H240" stroke="#797fb1" strokeWidth=".7" />}
              <polyline points={trace} fill="none" stroke={ghost ? 'url(#curve)' : '#ffda38'} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="cursor" style={{ left: pct + '%' }} />
            <input type="range" aria-label="Replay position" aria-valuetext={formatTime(time)} min="0" max={run.ms} step="any"
              value={time} onPointerDown={() => setPlaying(false)} onChange={e => seek(e.currentTarget.valueAsNumber)} />
          </div>
        </div>
        <button className="block tool playback-rate" aria-label={'Replay speed ' + rate + 'x'} onClick={() => setRate(rate === 1 ? 0.5 : rate === .5 ? 2 : 1)}>
          {rate}×
        </button>
      </div>
    </section>
  )
}
