import { useEffect, useEffectEvent, useState } from 'react'
import { AudioDirector } from './game/audio.ts'
import { courses, courseAt } from './game/courses.ts'
import { formatTime } from './game/sprint.ts'
import type { Run } from './game/sprint.ts'
import { addRun, bestRun, editHistory, getRuns, getSettings, refreshHistory, RUNS_KEY, saveSettings } from './game/storage.ts'
import type { RunHistory, Settings } from './game/storage.ts'
import { Icon } from './ui/Icon.tsx'
import { Wordmark } from './ui/Wordmark.tsx'
import { TitleScene } from './ui/TitleScene.tsx'
import { History, Instructions, Mute, Preferences } from './ui/Panels.tsx'
import type { Modal } from './ui/Panels.tsx'
import { Race } from './ui/Race.tsx'
import { Replay } from './ui/Replay.tsx'
import './ui/panels.css'

type Session = { token: number; ghost: Run | null; best: Run | null }

export function App() {
  const [settings, setSettings] = useState(getSettings)
  const [sound] = useState(() => new AudioDirector(settings))
  const [history, setHistory] = useState<RunHistory>(() => ({ runs: getRuns() }))
  const { runs } = history
  const offline = Boolean(history.unsavedFrom)
  const [panel, setPanel] = useState<Modal | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [review, setReview] = useState<Run | null>(null)
  const [full, setFull] = useState(false)
  const [fsError, setFsError] = useState(false)
  const course = courseAt(settings.course)
  const best = bestRun(runs, course.distance)

  function change(s: Settings) {
    setSettings(s)
    saveSettings(s)
    sound.configure(s)
    sound.click()
  }

  function toggleMute() {
    change({ ...settings, muted: !settings.muted })
  }

  function select(i: number) {
    change({ ...settings, course: (i + courses.length) % courses.length })
  }

  function record(run: Run) {
    const entry = session?.ghost ? { ...run, ghostId: session.ghost.id } : run
    setHistory(editHistory(history, list => addRun(list, entry)))
  }

  function open(item: Modal | null) {
    sound.click()
    setPanel(item)
  }

  function start(ghost: Run | null = best) {
    sound.click(true)
    sound.silenceCoach()
    setPanel(null)
    setSession(last => ({ token: (last?.token ?? 0) + 1, ghost, best }))
  }

  function home(history = false) {
    setSession(null)
    open(history ? 'runs' : null)
  }

  async function fullscreen() {
    sound.click()
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFsError(true)
      window.setTimeout(() => setFsError(false), 2800)
    }
  }

  const menuKeys = useEffectEvent((event: KeyboardEvent) => {
    if (session || panel || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
    const focusedButton = document.activeElement?.tagName === 'BUTTON'
    switch (event.code) {
      case 'ArrowLeft': select(settings.course - 1); break
      case 'ArrowRight': select(settings.course + 1); break
      case 'KeyM': toggleMute(); break
      case 'Space': case 'Enter':
        if (focusedButton) return
        start()
        break
      default: return
    }
    event.preventDefault()
  })

  useEffect(() => {
    sound.preload()
    const sync = (event: StorageEvent) => {
      if (event.key === RUNS_KEY || event.key === null) {
        const stored = getRuns()
        setHistory(previous => refreshHistory(previous, stored))
      }
    }
    const onVisibility = () => sound.setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    const onFull = () => setFull(Boolean(document.fullscreenElement))
    const onKey = (e: KeyboardEvent) => menuKeys(e)
    document.addEventListener('fullscreenchange', onFull)
    document.addEventListener('keydown', onKey)
    window.addEventListener('storage', sync)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      sound.setVisible(false)
      document.removeEventListener('fullscreenchange', onFull)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('storage', sync)
    }
  }, [sound])

  if (review) {
    const opponent = runs.find(r => r.id === review.ghostId && r.distance === review.distance) ?? null
    return (
      <main className={settings.reduced ? 'reduced' : ''}>
        <Replay run={review} ghost={opponent} course={course} sound={sound} reduced={settings.reduced}
          muted={settings.muted} toggleMute={toggleMute} onClose={() => { sound.click(); setReview(null) }} />
      </main>
    )
  }

  return (
    <main className={settings.reduced ? 'reduced' : ''}>
      {session ? (
        <Race key={session.token} course={course} index={settings.course} settings={settings}
          ghost={session.ghost} best={session.best} sound={sound} toggleMute={toggleMute}
          start={start} home={home} save={record} offline={offline} />
      ) : (
        <>
          <TitleScene course={course} still={settings.reduced || Boolean(panel)} />
          <div className="tools">
            <Mute muted={settings.muted} onToggle={toggleMute} />
            <button className="block tool" aria-label="Settings" title="Settings" onClick={() => open('settings')}><Icon name="settings" /></button>
            {document.fullscreenEnabled && <button className="block tool" aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
              title={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={fullscreen}><Icon name={full ? 'shrink' : 'expand'} /></button>}
            {fsError && <span role="status" className="fs-error">Fullscreen unavailable</span>}
          </div>
          <section className="menu">
            <h1><Wordmark /></h1>
            <div className="menu-controls">
              <button className="block action start" onClick={() => start()}><Icon name="play" />Start race</button>
              <div className="twins">
                <button className="block secondary" onClick={() => open('runs')}><Icon name="trophy" />My runs</button>
                <button className="block secondary" onClick={() => open('how')}><Icon name="gamepad" />How to play</button>
              </div>
            </div>
          </section>
          {best && <button className="best" onClick={() => open('runs')}>
            <Icon name="ghost" />Best ghost <b>{formatTime(best.ms)}</b>
          </button>}
          <div className="courses" aria-label="Course selection">
            <button className="course-arrow" aria-label="Previous course" onClick={() => select(settings.course - 1)}><Icon name="left" /></button>
            <div className="course-info" aria-live="polite"><Icon name="pin" /><span>{course.name}</span><i />{course.distance}m</div>
            <button className="course-arrow" aria-label="Next course" onClick={() => select(settings.course + 1)}><Icon name="right" /></button>
          </div>
          {panel === 'how' && <Instructions onClose={() => open(null)} onStart={() => start()} />}
          {panel === 'settings' && <Preferences settings={settings} onChange={change} sound={sound} onClose={() => open(null)} />}
          {panel === 'runs' && <History runs={runs} course={course} changeCourse={select} onClose={() => open(null)} onStart={start}
            review={item => { sound.click(); setReview(item) }}
            remove={item => setHistory(editHistory(history, list => list.filter(r => r.id !== item.id)))} offline={offline} />}
        </>
      )}
    </main>
  )
}
