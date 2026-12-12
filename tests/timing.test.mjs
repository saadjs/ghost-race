import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { RaceController } from '../src/game/controller.ts'
import { COUNT_MS } from '../src/game/sprint.ts'
import { AudioDirector } from '../src/game/audio.ts'
import { defaults } from '../src/game/storage.ts'

function controller(t) {
  let now = 0
  let frame
  const results = []
  t.mock.method(performance, 'now', () => now)
  globalThis.requestAnimationFrame = cb => { frame = cb; return 1 }
  globalThis.cancelAnimationFrame = () => { frame = undefined }
  t.after(() => {
    delete globalThis.requestAnimationFrame
    delete globalThis.cancelAnimationFrame
  })
  const race = new RaceController({
    track: { course: { distance: 100 }, draw() {} },
    sound: { music() {}, count() {}, say() {}, step() {}, tick() {}, unlock() {}, finish() {} },
    ghost: null, best: null, course: 0, reduced: false,
    onFrame() {}, onFinish: run => results.push(run),
  })
  return { race, results, at: ms => { now = COUNT_MS + ms }, draw: () => frame() }
}

test('delayed inputs use event time, reject false starts and exclude paused time', t => {
  const { race, at, draw } = controller(t)
  at(400)
  draw()
  race.step('left', COUNT_MS - 100)
  race.step('right', COUNT_MS + 50)
  race.step('left', performance.timeOrigin + COUNT_MS + 275)
  assert.deepEqual(race.sprint.strides.map(([ms]) => ms), [50, 275])
  race.pause()
  at(2400)
  race.togglePause()
  race.step('right', COUNT_MS + 2300)
  at(2550)
  race.step('right', COUNT_MS + 2500)
  assert.deepEqual(race.sprint.strides.map(([ms]) => ms), [50, 275, 500])
})

test('hiding the game after crossing saves once even before the next frame', t => {
  const { race, results, at, draw } = controller(t)
  for (let ms = 0; ms < race.sprint.finish; ms += 225) {
    at(ms)
    race.step(ms % 450 ? 'left' : 'right', COUNT_MS + ms)
  }
  at(race.sprint.finish + 1)
  race.pause()
  assert.equal(results.length, 1)
  assert.equal(results[0].ms, race.sprint.finish)
  at(race.sprint.finish + 900)
  draw()
  assert.ok(race.done)
  assert.equal(results.length, 1)
})

test('late GO expires and the finish announcement waits for the last distance cue', async t => {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  const started = []
  const stopped = []
  const channel = { gain: { cancelScheduledValues() {}, setTargetAtTime() {} } }
  const sound = new AudioDirector({ ...defaults, music: false, effects: false })
  sound.mix = { voice: channel, music: channel, effects: channel }
  sound.ctx = {
    get currentTime() { return now / 1000 },
    decodeAudioData: async () => ({ duration: 1.13 }),
    createBufferSource: () => ({
      connect() {}, start(time) { started.push(time) }, stop() { stopped.push(now) },
    }),
  }
  const pack = Promise.withResolvers()
  sound.pack = pack.promise
  sound.say('go')
  now = 1500
  pack.resolve(new ArrayBuffer(1))
  await setImmediate()
  assert.deepEqual(started, [])
  sound.say('final')
  await setImmediate()
  now += 810
  sound.finish(true, 'saved')
  await setImmediate()
  assert.deepEqual(stopped, [])
  assert.equal(started.length, 2)
  assert.ok(started[1] >= started[0] + 1.13)
  sound.silenceCoach()
  assert.equal(stopped.length, 2)
})
