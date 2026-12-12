import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { AudioDirector } from '../game/audio.ts'
import { courses } from '../game/courses.ts'
import type { Course } from '../game/courses.ts'
import { formatTime } from '../game/sprint.ts'
import type { Run } from '../game/sprint.ts'
import { bestRun, MAX_RUNS } from '../game/storage.ts'
import type { Settings } from '../game/storage.ts'
import { Icon } from './Icon.tsx'
import type { IconName } from './Icon.tsx'

export type Modal = 'how' | 'settings' | 'runs'

type PanelProps = {
  title: string
  icon: IconName
  onClose: () => void
  children: ReactNode
  className?: string
  closeButton?: boolean
}

export function Panel({ title, icon, children, onClose, className = '', closeButton = true }: PanelProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const item = ref.current!
    item.showModal()
    const first = item.querySelector<HTMLButtonElement>('[data-focus]')
    first?.focus({ preventScroll: true })
    return () => item.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="panel-title" className={'panel ' + className}
      onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (e.currentTarget === e.target && closeButton) onClose() }}>
      <div className="pane">
        <header className="panel-header">
          <h2 id="panel-title"><Icon name={icon} />{title}</h2>
          {closeButton && <button aria-label="Close" className="close" onClick={onClose}><Icon name="close" /></button>}
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Mute({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button className="block tool" aria-label={muted ? 'Unmute' : 'Mute'} title={muted ? 'Unmute' : 'Mute'} onClick={onToggle}>
      <Icon name={muted ? 'mute' : 'sound'} />
    </button>
  )
}

export function Instructions({ onClose, onStart }: { onClose: () => void; onStart: () => void }) {
  return (
    <Panel title="How to play" icon="gamepad" onClose={onClose} className="instructions">
      <div className="keys-demo" aria-hidden="true">
        <kbd>A</kbd><kbd>D</kbd><span>or</span><kbd>←</kbd><kbd>→</kbd>
      </div>
      <ol>
        <li><b>1</b><div><h3>Alternate to run</h3><p>After GO, alternate A and D or the left and right arrows. On touchscreens, tap the two foot buttons in turn.</p></div></li>
        <li><b>2</b><div><h3>Find your rhythm</h3><p>Aim for four to five steps per second. Six green steps fill your boost meter for two seconds of extra speed.</p></div></li>
        <li><b>3</b><div><h3>Beat your ghost</h3><p>Finish once to save a ghost. Race your best automatically or pick a finish in My runs. Your coach calls out the gap.</p></div></li>
      </ol>
      <button data-focus className="block action" onClick={onStart}><Icon name="play" />Start race</button>
    </Panel>
  )
}

const options = [
  ['voice', 'Voice coach', 'Hear how far ahead or behind you are.'],
  ['music', 'Music', 'Follow the beat as you run.'],
  ['effects', 'Sound effects', 'Steps, boosts and countdown tones.'],
  ['reduced', 'Reduced motion', 'Fewer moving layers and effects.'],
] as const

export function Preferences({ settings, onChange, sound, onClose }: {
  settings: Settings
  onChange: (s: Settings) => void
  sound: AudioDirector
  onClose: () => void
}) {
  return (
    <Panel title="Settings" icon="settings" onClose={onClose}>
      {settings.muted && <button className="mute-tip" onClick={() => onChange({ ...settings, muted: false })}>
        <Icon name="mute" />All audio is muted. <strong>Unmute</strong>
      </button>}
      <div className="settings-list">
        {options.map(([key, label, description]) => (
          <button key={key} role="switch" aria-label={label} aria-checked={settings[key]}
            onClick={() => {
              onChange({ ...settings, [key]: !settings[key] })
              if (key === 'voice' && !settings.voice) sound.say('test')
            }}>
            <span><span className="option-name">{label}</span><small>{description}</small></span>
            <span className="toggle"><span /></span>
          </button>
        ))}
      </div>
      <button className="block action" onClick={onClose}>Done</button>
    </Panel>
  )
}

function dateOfRun(date: number) {
  return new Date(date).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function History({ runs, course, changeCourse, onClose, onStart, review, remove, offline }: {
  runs: Run[]
  course: Course
  changeCourse: (index: number) => void
  onClose: () => void
  onStart: (run?: Run) => void
  review: (run: Run) => void
  remove: (run: Run) => void
  offline: boolean
}) {
  const [confirm, setConfirm] = useState<string | null>(null)
  const list = runs.filter(r => r.distance === course.distance)
  const best = bestRun(list, course.distance)
  return (
    <Panel title="My runs" icon="trophy" onClose={onClose} className="history">
      <div className="tabs" aria-label="Courses">
        {courses.map((c, i) => (
          <button aria-pressed={course === c} key={c.name} onClick={() => { changeCourse(i); setConfirm(null) }}>
            {c.distance} m<span>{c.name}</span>
          </button>
        ))}
      </div>
      {best ? (
        <>
          <p className="runs-hint">Watch a replay or race its ghost.</p>
          <ol className="runs-list" key={course.name}>
            {list.map(item => (
              <li key={item.id}>
                {confirm === item.id ? (
                  <>
                    <div className="run-data"><h3>Delete run?</h3><small>{formatTime(item.ms)}</small></div>
                    <button className="cancel-delete" onClick={() => setConfirm(null)}>Cancel</button>
                    <button className="remove" onClick={() => { remove(item); setConfirm(null) }}>Delete</button>
                  </>
                ) : (
                  <>
                    <button className="watch-run" aria-label={'Replay ' + formatTime(item.ms)} title="Watch replay" onClick={() => review(item)}><Icon name="play" /></button>
                    <div className="run-data">
                      <h3>{formatTime(item.ms)} {item === best && <span className="best-tag"><Icon name="trophy" />Best</span>}</h3>
                      <small>{dateOfRun(item.date)}</small>
                    </div>
                    <button className="race-this" aria-label={'Race ghost ' + formatTime(item.ms)} onClick={() => onStart(item)}><Icon name="ghost" />Race</button>
                    <button className="delete" aria-label={'Delete run ' + formatTime(item.ms)} onClick={() => setConfirm(item.id)}><Icon name="trash" /></button>
                  </>
                )}
              </li>
            ))}
          </ol>
          <small className="storage-note">{offline ? 'Storage unavailable. Runs last until this tab closes.' : 'Up to ' + MAX_RUNS + ' finishes per course in this browser, including your best.'}</small>
        </>
      ) : (
        <div className="empty">
          <Icon name="ghost" />
          <h3>No ghost yet</h3>
          <p>Finish {course.distance} m in {course.name} to record your first ghost here.</p>
          <button data-focus className="block action" onClick={() => onStart()}><Icon name="play" />Start race</button>
        </div>
      )}
    </Panel>
  )
}
