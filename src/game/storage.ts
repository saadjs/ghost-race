import { courses } from './courses.ts'
import { completeTrajectory } from './sprint.ts'
import type { Run } from './sprint.ts'

export const RUNS_KEY = 'ghost-race.runs.v1'
const SETTINGS_KEY = 'ghost-race.settings.v1'
export const MAX_RUNS = 50
export const defaults = {
  muted: false,
  music: true,
  effects: true,
  voice: true,
  reduced: false,
  course: 0,
}

export type Settings = typeof defaults

function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return undefined
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function getSettings(): Settings {
  const saved = read(SETTINGS_KEY)
  const settings = { ...defaults, reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches }
  if (typeof saved !== 'object' || !saved) return settings
  for (const key of ['muted', 'music', 'effects', 'voice', 'reduced'] as const) {
    if (typeof saved[key] === 'boolean') settings[key] = saved[key]
  }
  if (Number.isInteger(saved.course) && courses[saved.course]) settings.course = saved.course
  return settings
}

export const saveSettings = (settings: Settings) => write(SETTINGS_KEY, settings)
export const saveRuns = (runs: Run[]) => write(RUNS_KEY, runs)

function validRun(run: Run) {
  if (!run || typeof run.id !== 'string' || !Number.isFinite(run.date) || !Number.isFinite(run.ms)
    || run.ms <= 0 || !courses.some(c => run.distance === c.distance)
    || !Number.isInteger(run.streak) || !Number.isInteger(run.boosts)) return false
  if (!Array.isArray(run.boostStarts)) run.boostStarts = []
  if (!run.boostStarts.every(t => Number.isFinite(t) && t >= 0 && t < run.ms)) return false
  return completeTrajectory(run)
}

export function getRuns(fallback: Run[] = []): Run[] {
  const runs = read(RUNS_KEY)
  if (runs === undefined) return fallback
  return Array.isArray(runs) ? runs.filter(validRun) : []
}

export function bestRun(runs: Run[], distance: number): Run | null {
  let best: Run | null = null
  for (const r of runs) {
    if (r.distance === distance && (!best || r.ms < best.ms)) best = r
  }
  return best
}

// Bound per-course storage and always protect the fastest recording.
export function addRun(runs: Run[], run: Run): Run[] {
  const all = [run, ...runs.filter(r => r.id !== run.id)]
  const best = bestRun(all, run.distance)
  let kept = 0
  return all.filter(r => r.distance !== run.distance || r === best || ++kept < MAX_RUNS)
}

export type RunHistory = { runs: Run[]; unsavedFrom?: Run[] }

// A failed write leaves edits in this tab. Apply only those edits to the
// latest stored list, so a retry preserves additions and deletions elsewhere.
export function refreshHistory(current: RunHistory, stored: Run[]): RunHistory {
  if (!current.unsavedFrom) return { runs: stored }
  const baseline = new Set(current.unsavedFrom.map(r => r.id))
  const kept = new Set(current.runs.map(r => r.id))
  let runs = stored.filter(r => !baseline.has(r.id) || kept.has(r.id))
  for (const run of current.runs.slice().reverse()) {
    if (!baseline.has(run.id)) runs = addRun(runs, run)
  }
  return { runs, unsavedFrom: stored }
}

export function editHistory(current: RunHistory, edit: (runs: Run[]) => Run[]): RunHistory {
  const stored = getRuns(current.unsavedFrom ?? current.runs)
  const runs = edit(refreshHistory(current, stored).runs)
  return saveRuns(runs) ? { runs } : { runs, unsavedFrom: stored }
}
