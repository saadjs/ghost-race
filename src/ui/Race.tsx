import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { asset } from '../game/assets.ts'
import { RaceController, finishMessage, snapshot } from '../game/controller.ts'
import type { Snapshot } from '../game/controller.ts'
import type { AudioDirector } from '../game/audio.ts'
import { Track } from '../game/raceArt.ts'
import { BOOST_MS, CHARGE, COUNT_MS, Sprint, finishMargin, formatTime } from '../game/sprint.ts'
import type { Foot, Run } from '../game/sprint.ts'
import type { Settings } from '../game/storage.ts'
import type { Course } from '../game/courses.ts'
import { Icon } from './Icon.tsx'
import { Mute, Panel } from './Panels.tsx'
import { Progress, Readout } from './RaceHud.tsx'
import { Replay } from './Replay.tsx'
import './race.css'

type Props = {
  course: Course
  index: number
  best: Run | null
  ghost: Run | null
  settings: Settings
  sound: AudioDirector
  toggleMute: () => void
  home: (runs?: boolean) => void
  start: (rival?: Run | null) => void
  save: (run: Run) => void
  offline: boolean
}

function Controls({ state, step }: { state: Snapshot; step: (foot: Foot, timestamp: number) => void }) {
  const { lastFoot, boost, ms, lastStep, charge, feedback, feedbackAt } = state
  const idle = ms - lastStep > 1300
  const reaction = ms - feedbackAt < 600
  const prompt = lastFoot === 'left' ? 'Right' : 'Left'
  const label = feedback === 'switch' && reaction ? prompt + ' next'
    : boost ? 'Boost!' : idle ? 'Alternate' : feedback === 'fast' ? 'Slow down'
    : feedback === 'slow' ? 'Faster' : feedback === 'perfect' ? 'Perfect!' : 'Keep going'
  const pad = (foot: Foot) => {
    const next = lastFoot && foot !== lastFoot
    const active = foot === lastFoot && ms - lastStep < 120
    return (
      <button type="button" aria-label={foot === 'left' ? 'Left foot' : 'Right foot'}
        className={'block pad ' + foot + (next ? ' next' : '') + (active ? ' pressed' : '')}
        onContextMenu={e => e.preventDefault()}
        onPointerDown={e => {
          if (e.button !== 0) return
          e.preventDefault()
          step(foot, e.timeStamp)
        }}
        onClick={e => { if (e.detail === 0) step(foot, e.timeStamp) }}>
        <Icon name={foot} />
        <span className="keyboard">{foot === 'left' ? 'A' : 'D'}</span>
        <span className="touch">{foot}</span>
      </button>
    )
  }
  return (
    <div className={'controls' + (boost ? ' boosting' : '')}>
      {pad('left')}
      <div className="performance">
        <span className={'call ' + (boost ? 'gold' : feedback === 'perfect' && !idle ? 'green' : '')}>{label}</span>
        <div className="charge" aria-label="Boost energy">
          <Icon name="bolt" />
          {Array.from({ length: CHARGE }, (_, i) => (
            <i className={i < (boost ? boost / BOOST_MS * CHARGE : charge) ? 'lit' : ''} key={i} />
          ))}
        </div>
        <span className="velocity">{(state.player.speed * 3.6).toFixed(1)} <small>km/h</small></span>
      </div>
      {pad('right')}
    </div>
  )
}

function Result({ run, ghost, best, start, home, course, offline, watch }: Props & { run: Run; watch: () => void }) {
  const message = finishMessage(run, ghost, best)
  const title = { saved: 'Ghost set!', pb: 'New best!', win: 'You win!', lose: 'Ghost wins', tie: 'Photo finish' }[message]
  const delta = ghost ? finishMargin(run.ms, ghost.ms) : 0
  const again = message === 'lose' || message === 'tie'
  return (
    <Panel title={title} icon={again ? 'ghost' : 'trophy'} onClose={() => home()} className="results" closeButton={false}>
      <div className="result-body">
        <p>{course.name} <i /> {course.distance} m</p>
        <div className="result-time">{formatTime(run.ms)}</div>
        {ghost ? <p className={delta < 0 ? 'pink' : 'green'}>{Math.abs(delta).toFixed(2)} s {delta === 0 ? 'apart' : delta > 0 ? 'ahead of your ghost' : 'behind your ghost'}</p>
          : <p className="cyan">Your first ghost is ready to race.</p>}
      </div>
      <div className="stats">
        {ghost && <div>Ghost time<strong>{formatTime(ghost.ms)}</strong></div>}
        <div>Best streak<strong>{run.streak}</strong></div>
        <div>Boosts<strong>{run.boosts}</strong></div>
      </div>
      {offline && <small className="storage-note">Storage unavailable. This ghost lasts until the tab closes.</small>}
      <button className="block action" data-focus onClick={() => start(again ? ghost : undefined)}>
        <Icon name={again ? 'repeat' : 'ghost'} />{again ? 'Rematch' : message === 'win' ? 'Race best' : 'Race my ghost'}
      </button>
      <div className="twins result-links">
        <button className="block secondary" onClick={() => home()}><Icon name="home" />Menu</button>
        <button className="block secondary" onClick={watch}><Icon name="play" />Replay</button>
        <button className="block secondary" onClick={() => home(true)}><Icon name="trophy" />My runs</button>
      </div>
    </Panel>
  )
}

export function Race(props: Props) {
  const { sound, settings, ghost, course, index, toggleMute, home, start, best, save } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const sky = useRef<HTMLImageElement>(null)
  const controller = useRef<RaceController | null>(null)
  const [watch, setWatch] = useState(false)
  const [run, setRun] = useState<Run | null>(null)
  const [state, setState] = useState(() => snapshot(new Sprint(course.distance), -COUNT_MS, 'active', ghost))
  const finish = useEffectEvent((item: Run) => {
    setRun(item)
    save(item)
  })
  const mute = useEffectEvent(toggleMute)
  const pause = () => controller.current?.togglePause()
  const step = (foot: Foot, timestamp: number) => controller.current?.step(foot, timestamp)
  const { ms, status, gap, lastFoot } = state

  useLayoutEffect(() => {
    const el = canvas.current!
    const engine = new RaceController({
      track: new Track(el, sky.current!, course),
      sound, ghost, best, course: index, reduced: settings.reduced,
      onFrame: setState, onFinish: finish,
    })
    controller.current = engine
    const resize = new ResizeObserver(() => engine.resize())
    resize.observe(el)
    const onKey = (event: KeyboardEvent) => {
      if (engine.done || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
      if (document.querySelector('dialog[open]') && event.code !== 'KeyP') return
      switch (event.code) {
        case 'ArrowLeft': case 'KeyA': engine.step('left', event.timeStamp); break
        case 'ArrowRight': case 'KeyD': engine.step('right', event.timeStamp); break
        case 'KeyM': mute(); break
        case 'Escape': case 'KeyP': engine.togglePause(); break
        default: return
      }
      event.preventDefault()
    }
    const onBlur = () => engine.pause()
    const onHidden = () => { if (document.hidden) onBlur() }
    document.addEventListener('keydown', onKey)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      resize.disconnect()
      engine.dispose()
      controller.current = null
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [course, index, sound, ghost, best, settings.reduced])

  const counting = ms < 0
  const racing = status === 'active' || status === 'paused'
  const count = Math.ceil(-ms / (COUNT_MS / 3))
  const startHint = counting || (!lastFoot && ms > 620)
  return (
    <>
    <section className="game" inert={watch} aria-label={course.name + ' race'}>
      <div className="race-view" aria-hidden="true">
        <img ref={sky} src={asset('art/' + course.sky + '.png')} alt="" className="sky" />
        <div className="race-shade" />
        <canvas ref={canvas} />
      </div>
      <Readout name={course.name} ms={ms} gap={gap} ghost={ghost} finished={!racing} solo="First run">
        <div className="tools">
          <Mute muted={settings.muted} onToggle={toggleMute} />
          <button className="block tool" aria-label="Pause" title="Pause (Esc)" onClick={pause} disabled={!racing}><Icon name="pause" /></button>
        </div>
        <Progress distance={state.player.distance} rival={state.rival?.distance} course={course} />
      </Readout>
      {racing && (ms < 620 || startHint) && (
        <div className="start-instructions" role="status">
          {ms < 620 && <div key={count} className={'count' + (counting ? '' : ' green')}>{counting ? count : 'GO!'}</div>}
          {startHint && <div className="hint">
            {!ghost && <span className="first-time">Finish to set your ghost</span>}
            <span className="keyboard">Alternate A &amp; D or ← &amp; →</span>
            <span className="touch">Tap left and right in turn</span>
          </div>}
        </div>
      )}
      {racing && <Controls state={state} step={step} />}
      {!racing && <div className="finish-banner">Finish!</div>}
      {status === 'paused' && (
        <Panel title="Paused" icon="pause" className="pause-panel" closeButton={false} onClose={pause}>
          <p>{course.name} · {Math.floor(state.player.distance)} / {course.distance} m</p>
          <button data-focus className="block action" onClick={pause}><Icon name="play" />Resume</button>
          <div className="twins">
            <button className="block secondary" onClick={() => start(ghost)}><Icon name="repeat" />Restart</button>
            <button className="block secondary" onClick={() => home()}><Icon name="home" />Menu</button>
          </div>
        </Panel>
      )}
      {status === 'result' && run && !watch && <Result {...props} run={run} watch={() => { sound.click(); setWatch(true) }} />}
    </section>
    {watch && run && <Replay run={run} ghost={ghost} course={course} sound={sound} muted={settings.muted}
      reduced={settings.reduced} toggleMute={toggleMute} onClose={() => { sound.click(); setWatch(false) }} />}
    </>
  )
}
