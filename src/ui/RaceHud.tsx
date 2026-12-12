import type { ReactNode } from 'react'
import type { Course } from '../game/courses.ts'
import { finishMargin, formatGap, formatTime } from '../game/sprint.ts'
import type { Run } from '../game/sprint.ts'
import { Icon } from './Icon.tsx'

export function RaceClock({ ms }: { ms: number }) {
  return <strong className="clock">{Array.from(formatTime(ms), (c, i) =>
    c === ':' || c === '.' ? c : <span key={i}>{c}</span>
  )}</strong>
}

export function Progress({ distance, rival, course }: { distance: number; rival?: number; course: Course }) {
  return (
    <div className="race-progress" aria-label="Course progress">
      <span className="meter-numbers"><b>{Math.floor(distance)}</b> / {course.distance} m</span>
      <div className="meter">
        <div className="rail">
          <span className="fill" style={{ width: distance / course.distance * 100 + '%' }} />
        </div>
        {rival !== undefined && <div className="rail rival">
          <span className="fill" style={{ width: rival / course.distance * 100 + '%' }} />
        </div>}
      </div>
      <Icon name="flag" />
    </div>
  )
}

export function Readout({ name, ms, gap, ghost, finished, solo, children }: {
  name: string
  ms: number
  gap: number
  ghost: Run | null
  finished: boolean
  solo: string
  children: ReactNode
}) {
  const margin = ghost && finished ? finishMargin(ms, ghost.ms) : null
  const lead = margin ?? (Math.abs(gap) < .1 ? 0 : gap)
  const message = !ghost ? solo : ms < 0 ? 'vs ' + formatTime(ghost.ms)
    : margin === null ? formatGap(gap) : margin === 0 ? 'Dead heat'
    : Math.abs(margin).toFixed(2) + ' s ' + (margin > 0 ? 'ahead' : 'behind')
  return (
    <div className="race-hud">
      <div className="race-time">
        <span>{name}</span>
        <RaceClock ms={Math.max(0, ms)} />
      </div>
      <div className={'comparison ' + (ms < 0 || lead < 0 ? 'cyan' : lead > 0 ? 'gold' : '')}>
        <Icon name="ghost" />{message}
      </div>
      {children}
    </div>
  )
}
