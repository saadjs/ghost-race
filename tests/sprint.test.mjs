import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gapClips } from '../src/game/audio.ts'
import { finishMessage, snapshot } from '../src/game/controller.ts'
import { Sprint, finishMargin, formatTime, formatGap, raceCall, replay, BOOST_MS } from '../src/game/sprint.ts'
import { addRun, bestRun, getRuns, saveRuns, MAX_RUNS } from '../src/game/storage.ts'

function runAt(dt, distance = 100) {
  const race = new Sprint(distance)
  for (let i = 0; i * dt < race.finish; i++) {
    race.step(i % 2 === 0 ? 'left' : 'right', i * dt)
  }
  return race.result(race.finish)
}

test('false starts, stacked keys and an unalternated foot cannot advance the runner', () => {
  const game = new Sprint(100)
  assert.equal(game.step('left', -1), null)
  assert.equal(game.step('right', 0), 'start')
  assert.equal(game.step('left', 1), null)
  assert.equal(game.step('right', 250), 'switch')
  assert.equal(game.strides.length, 1)
  assert.ok(game.sample(200).distance > 0)
  assert.deepEqual(game.sample(3000), game.sample(8000))
  assert.equal(game.sample(8000).speed, 0)
  assert.equal(game.step('left', 8000), 'start')
  assert.throws(() => game.result(8000))
})

test('six rewarded strides trigger a finite boost and a steady cadence beats mashing', () => {
  const game = new Sprint(100)
  for (let i = 0; i < 7; i++) game.step(i % 2 ? 'left' : 'right', i * 225)
  assert.equal(game.feedback, 'boost')
  assert.equal(game.boosts, 1)
  assert.equal(game.boostEnd, 1350 + BOOST_MS)
  assert.equal(snapshot(game, game.boostEnd, 'active', null).boost, 0)
  const clean = runAt(225)
  assert.ok(clean.ms < runAt(90).ms)
  assert.ok(clean.ms < runAt(360).ms)
  assert.ok(clean.ms > 8000 && clean.ms < 10000)
})

test('a JSON roundtrip replays the actual pace at every point, including a stop and a late surge', () => {
  const race = new Sprint(400)
  const observations = []
  const steps = [325, 60, 159, 180, 222, 225, 235, 228, 244, 188, 250, 298, 365]
  let elapsed = 830
  for (let i = 0; i < 1000 && elapsed < race.finish; i++) {
    const foot = i % 2 === 0 ? 'left' : 'right'
    race.step(foot, elapsed)
    const interval = i === 36 ? 3800 : steps[i % steps.length]
    for (let j = 0; j < interval; j += 13) {
      observations.push([elapsed + j, race.sample(elapsed + j)])
    }
    elapsed += interval
  }
  const copy = JSON.parse(JSON.stringify(race.result(elapsed)))
  assert.ok(copy.boosts > 1)
  assert.equal(replay(copy, 829.999).distance, 0)
  for (const [ms, position] of observations) {
    assert.deepEqual(replay(copy, ms), position)
  }
  assert.ok(Math.abs(replay(copy, copy.ms - .001).distance - 400) < .0001)
  assert.equal(replay(copy, copy.ms).distance, 400)
  assert.equal(replay(copy, copy.ms + 2000).speed, 0)
  assert.equal(race.step('left', copy.ms + .01), null)
})

test('ghost comparison uses the live distance gap and finish margins use the displayed precision', () => {
  const rival = runAt(300)
  const me = new Sprint(100)
  assert.ok(snapshot(me, 1000, 'active', rival).gap < 0)
  assert.equal(snapshot(me, 1000, 'active', null).gap, 0)
  assert.equal(finishMessage(rival, null, null), 'saved')
  assert.equal(finishMessage(rival, rival, rival), 'tie')
  assert.equal(finishMessage(runAt(225), rival, rival), 'pb')
  assert.equal(finishMessage(rival, runAt(400), runAt(225)), 'win')
  assert.equal(finishMessage(rival, runAt(225), runAt(225)), 'lose')
  assert.equal(finishMargin(10005, 10004), -.01)
  assert.equal(finishMargin(9999, 10004), 0)
  assert.equal(finishMargin(9998, 10225), .23)
  assert.equal(formatTime(59999.5), '01:00.00')
  assert.equal(formatTime(61040), '01:01.04')
  assert.equal(formatGap(0), 'Even')
  assert.equal(formatGap(-3.46), '3.5 m behind')
  assert.equal(raceCall(.62), 'Half a meter ahead')
  assert.equal(raceCall(-1.32), 'One meter behind')
  assert.equal(raceCall(-8.4), '8 meters behind')
})

test('voice sample map covers all announceable gaps with complete MP3 data', () => {
  const clips = JSON.parse(readFileSync('src/game/voice.json', 'utf8'))
  const data = readFileSync('public/voice.pack')
  let last = 0
  for (const [offset, size] of Object.values(clips)) {
    assert.equal(offset, last)
    assert.equal(data.subarray(offset, offset + 3).toString(), 'ID3')
    assert.ok(size > 1000)
    last = offset + size
  }
  assert.equal(last, data.length)
  for (let i = -4000; i <= 4000; i++) {
    for (const key of gapClips(i / 10)) assert.ok(clips[key], key)
  }
  assert.deepEqual(gapClips(.05), ['even'])
  assert.deepEqual(gapClips(-.48), ['half-behind'])
  assert.deepEqual(gapClips(1.22), ['1-ahead'])
  assert.deepEqual(gapClips(-225.9), ['prefix2', '26-behind'])
})

test('course histories stay independent and retain the fastest recording at the cap', () => {
  const record = runAt(225)
  const long = runAt(260, 200)
  const slow = runAt(430)
  let runs = [record, long]
  for (let i = 0; i <= MAX_RUNS + 5; i++) runs = addRun(runs, { ...slow, id: String(i) })
  assert.equal(runs.length, MAX_RUNS + 1)
  assert.equal(bestRun(runs, 100), record)
  assert.equal(bestRun(runs, 200), long)
  assert.equal(bestRun(runs, 400), null)
  assert.equal(addRun(runs, long).length, runs.length)
})

test('storage failures and corrupt recordings do not break valid ghosts', () => {
  const valid = runAt(230)
  let saved
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: () => saved,
      setItem: (_, json) => { saved = json },
    } })
    assert.equal(saveRuns([valid]), true)
    assert.deepEqual(getRuns(), [valid])
    saved = JSON.stringify([null, 1, { ...valid, strides: [] }, { ...valid, strides: [[2, 4, null]] }, valid])
    assert.deepEqual(getRuns(), [valid])
    const truncated = { ...valid, ms: 1000, strides: valid.strides.slice(0, 3) }
    const jump = structuredClone(valid)
    jump.strides[2][1] += .1
    saved = JSON.stringify([truncated, jump, { ...valid, ms: valid.ms + 100 }, valid])
    assert.deepEqual(getRuns(), [valid])
    saved = '{'
    assert.deepEqual(getRuns(), [])
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Unavailable') } })
    assert.deepEqual(getRuns(), [])
    assert.equal(saveRuns([valid]), false)
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  }
})
