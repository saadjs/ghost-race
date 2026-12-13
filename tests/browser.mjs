import { chromium, webkit, firefox } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { formatTime } from '../src/game/sprint.ts'

const browsers = { chromium, webkit, firefox }
const engine = process.argv[2] || 'chromium'
const options = engine === 'chromium' ? { channel: process.env.CHANNEL } : {}
let profileHome
if (engine === 'firefox' && process.platform === 'darwin') {
  profileHome = await mkdtemp(join(tmpdir(), 'ghost-firefox-'))
  await mkdir(join(profileHome, 'Downloads'))
  await mkdir(join(profileHome, 'Library/Application Support/Firefox/Profiles'), { recursive: true })
  await mkdir(join(profileHome, 'Library/Caches/Firefox'), { recursive: true })
  options.env = { ...process.env, HOME: profileHome, CFFIXED_USER_HOME: profileHome }
}
const browser = await browsers[engine].launch(options)
const origin = process.env.URL || new URL('../dist/ghost-race.html', import.meta.url).href
const folder = 'test-results/' + engine
const errors = []
await mkdir(folder, { recursive: true })

const width = Number(process.argv[3]) || 390
const height = Number(process.argv[4]) || 844
const phone = engine !== 'firefox' && width < 900
const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, reducedMotion: 'reduce' })
const page = await context.newPage()
page.on('pageerror', e => { errors.push(e.message); console.error(e) })
page.setDefaultTimeout(4500)
if (origin.startsWith('file:')) {
  await page.context().setOffline(true)
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push('External request ' + req.url()) })
}
await page.addInitScript(() => {
  if (!navigator.audioSession) {
    Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } })
  }
  window.spoken = []
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.spoken.push(this.buffer.duration)
    return start.apply(this, args)
  }
})
const get = name => page.getByRole('button', { name, exact: true })
const click = async name => {
  const el = typeof name === 'string' ? get(name) : name
  if (phone) await el.tap()
  else await el.click()
}
const snap = async name => {
  if (phone) {
    const issues = await page.evaluate(() => {
      const panel = document.querySelector('dialog[open]')
      const root = panel || document.querySelector('.playback') || document
      const controls = [...root.querySelectorAll('button, input[type=range]')]
        .filter(el => el.getClientRects().length)
      const problems = []
      for (const el of controls) {
        const { width, height, left, right, top, bottom } = el.getBoundingClientRect()
        const label = el.ariaLabel || el.innerText || el.type
        if (el.offsetWidth < 44 || el.offsetHeight < 44) problems.push([label, width, height])
        // Long dialogs scroll vertically. The menu and track must fit without scrolling.
        if (left < 0 || right > innerWidth || (!panel && (top < 0 || bottom > innerHeight))) {
          problems.push([label, 'outside viewport'])
        }
      }
      return problems
    })
    assert.deepEqual(issues, [], name + ': ' + JSON.stringify(issues))
  }
  if (!process.env.SKIP_SHOTS) await page.screenshot({ path: folder + '/' + width + '-' + name + '.png' })
}
const read = selector => page.locator(selector).first().innerText()
const advance = n => page.clock.fastForward(n)
const records = () => page.evaluate(() => JSON.parse(localStorage.getItem('ghost-race.runs.v1') || '[]'))
const sleepFrame = () => page.waitForTimeout(45)

async function sprint(stepCount, dt, name, touch = phone) {
  await advance(2850)
  const initial = await read('.race-time')
  assert.ok(initial.includes('00:00.'), initial)
  let padCenters
  if (touch) {
    padCenters = await page.locator('.pad').evaluateAll(els => els.map(x => {
      const { x: left, width, y, height } = x.getBoundingClientRect()
      return [left + width / 2, y + height / 2]
    }))
  }
  for (let i = 0; i < stepCount; i++) {
    if (touch) await page.touchscreen.tap(...padCenters[i % 2])
    else await page.keyboard.press(i % 2 ? 'ArrowRight' : 'ArrowLeft')
    await advance(dt)
    if (i === 8 || i === 19) {
      await sleepFrame()
      await snap(name + '-' + i)
      console.log(name, i, await read('.comparison'), await read('.meter-numbers'))
    }
    if (i % 3 === 2 && !await page.locator('.controls').count()) break
  }
  await advance(1700)
  await page.getByRole('dialog').waitFor()
  await snap(name + '-result')
  console.log(await read('h2'), await read('.result-time'))
}

async function replay(name) {
  const before = await records()
  const margin = await read('.comparison')
  await click('Replay')
  await advance(2020)
  await click('Pause replay')
  const then = await read('.playback .race-time')
  await advance(3000)
  assert.equal(await read('.playback .race-time'), then)
  await click('Replay speed 1x')
  await click('Play replay')
  await advance(1000)
  await click('Pause replay')
  await snap(name + '-replay')
  const range = page.getByRole('slider')
  assert.ok(Math.abs(Number(await range.inputValue()) - 2520) < 30)
  const rect = await range.boundingBox()
  const target = [rect.x + rect.width * .75, rect.y + rect.height / 2]
  if (phone) await page.touchscreen.tap(...target)
  else await page.mouse.click(...target)
  await sleepFrame()
  assert.ok(Math.abs(Number(await range.inputValue()) / before[0].ms - .75) < .04)
  await page.keyboard.press('ArrowLeft')
  await click('Replay speed 0.5x')
  await snap(name + '-seek')
  await click('Play replay')
  await advance(10000)
  await get('Play replay').waitFor()
  assert.equal(Number(await range.inputValue()).toFixed(0), before[0].ms.toFixed(0))
  assert.equal(await read('.playback .comparison'), before[0].ghostId ? margin : 'SOLO RUN')
  await click('Back to results')
  await page.getByRole('dialog').waitFor()
  assert.deepEqual(await records(), before)
}

try {
  await page.clock.install({ time: new Date('2026-01-02T12:00:00.000Z') })
  await page.goto(origin, { waitUntil: 'load' })
  await page.locator('.start').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.clock.pauseAt(new Date('2026-01-02T12:01:00.000Z'))
  await sleepFrame()
  await snap('home')
  assert.equal(await page.locator('.sky').evaluate(img => img.naturalWidth > 0), true)
  assert.deepEqual(await records(), [])
  const sessionType = () => page.evaluate(() => navigator.audioSession.type)
  const initialSession = await sessionType()
  await click('How to play')
  assert.equal(await sessionType(), 'playback')
  await snap('help')
  await click('Close')
  await click('Settings')
  await snap('settings')
  const option = name => page.getByRole('switch', { name, exact: true })
  assert.equal(await option('Reduced motion').getAttribute('aria-checked'), 'true')
  await click(option('Reduced motion'))
  await click(option('Music'))
  await click(option('Voice coach'))
  await click(option('Voice coach'))
  await click('Done')
  await click('Mute')
  assert.equal(await sessionType(), initialSession)
  await snap('muted')
  await click('Unmute')
  assert.equal(await sessionType(), 'playback')
  await click('Next course')
  await page.locator('.sky').evaluate(img => img.decode())
  await sleepFrame()
  await snap('bay')
  await click('Next course')
  await page.locator('.sky').evaluate(img => img.decode())
  await sleepFrame()
  await snap('peak')
  await click('Next course')
  await click('My runs')
  await snap('empty')
  assert.equal(await page.locator('.runs-list').count(), 0)
  await click(page.locator('dialog .action'))
  await advance(380)
  await snap('countdown')
  await page.keyboard.press('a')
  await advance(2400)
  assert.equal(await read('.meter-numbers'), '0 / 100 M')
  await page.keyboard.press('a')
  await advance(250)
  await page.keyboard.press('a')
  await advance(85)
  assert.equal(await read('.call'), 'RIGHT NEXT')
  await click('Pause')
  await snap('pause')
  const paused = await read('.race-time')
  await advance(25000)
  assert.equal(await read('.race-time'), paused)
  await click('Resume')
  await advance(180)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await get('Resume').waitFor()
  await page.keyboard.press('p')
  await advance(200)
  await get('Resume').waitFor({ state: 'detached' })
  await page.keyboard.press('Escape')
  await click('Restart')
  await advance(100)
  assert.equal(await read('.meter-numbers'), '0 / 100 M')
  await page.keyboard.press('p')
  await click('Menu')
  assert.deepEqual(await records(), [])
  await click('Start race')
  await sprint(60, 225, 'solo')
  assert.equal(await read('h2'), 'GHOST SET!')
  await replay('solo')
  assert.equal((await records()).length, 1)
  const time = await read('.result-time')
  await click('Menu')
  await page.reload({ waitUntil: 'load' })
  await page.locator('.best').waitFor()
  assert.ok((await read('.best')).includes(time))
  await advance(100)
  await snap('best')
  await click('Settings')
  assert.equal(await option('Music').getAttribute('aria-checked'), 'false')
  await click('Done')
  await click('Start race')
  await advance(320)
  await snap('comparison')
  assert.ok((await read('.comparison')).includes(time))
  await sprint(60, 320, 'slower')
  assert.equal(await read('h2'), 'GHOST WINS')
  assert.match(await read('.comparison'), / S BEHIND$/)
  await replay('race')
  assert.equal((await records()).length, 2)
  const second = await read('.result-time')
  await click('My runs')
  await snap('history')
  assert.equal(await page.locator('.best-tag').count(), 1)
  await click('Replay ' + second)
  await advance(2900)
  assert.ok((await read('.playback .comparison')).includes('BEHIND'))
  await click('Back to results')
  await click('Replay ' + time)
  await advance(2800)
  assert.equal(await read('.playback .comparison'), 'SOLO RUN')
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor()
  await click('Race ghost ' + second)
  assert.ok((await read('.comparison')).includes(second))
  await sprint(60, 235, 'faster', false)
  assert.ok(['YOU WIN!', 'NEW BEST!'].includes(await read('h2')))
  assert.match(await read('.comparison'), / S AHEAD$/)
  await click('My runs')
  await click(page.locator('.delete').first())
  await click('Cancel')
  await click(page.locator('.delete').first())
  await click('Delete')
  assert.equal((await records()).length, 2)
  await click('Close')
  const voiceCount = await page.evaluate(() => window.spoken.length)
  console.log('Voice clips after reload', voiceCount)
  assert.ok(voiceCount >= 8, 'Missing decoded coach clips')
  if (!process.env.QUICK) {
    for (const distance of [200, 400]) {
      await click('Next course')
      await click('Start race')
      assert.equal(await read('.comparison'), 'FIRST RUN')
      await sprint(Math.ceil(distance / 2), 225, 'solo' + distance, false)
      const data = await records()
      assert.equal(data[0].distance, distance)
      await click('Menu')
    }
    const saved = await records()
    assert.equal(saved.length, 4)
    await click('Next course')
    await page.evaluate(() => {
      const setItem = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key === 'ghost-race.runs.v1') {
          Storage.prototype.setItem = setItem
          throw new DOMException('Full', 'QuotaExceededError')
        }
        return setItem.call(this, key, value)
      }
    })
    await click('Start race')
    await sprint(60, 280, 'session-only')
    assert.match(await read('.storage-note'), /Storage unavailable/i)
    assert.deepEqual(await records(), saved)
    const latest = await read('.result-time')
    await click('My runs')
    await click('Race ghost ' + latest)
    assert.ok((await read('.comparison')).includes(latest))
    await click('Pause')
    await click('Menu')

    // A second tab deletes a different finish during the failed write.
    const other = await context.newPage()
    other.setDefaultTimeout(4500)
    await other.goto(origin)
    const inOther = name => other.getByRole('button', { name, exact: true }).click()
    await inOther('My runs')
    await inOther('Delete run ' + second)
    await inOther('Delete')
    await other.close()
    assert.equal((await records()).length, 3)
    await click('My runs')
    await click('Delete run ' + time)
    await click('Delete')
    const recovered = (await records()).filter(r => r.distance === 100)
    assert.equal(recovered.length, 1)
    assert.equal(formatTime(recovered[0].ms), latest)
  }
  assert.deepEqual(errors, [])
  console.log('PASS', engine, width, height, origin.startsWith('file:') ? 'offline' : 'server')
} catch (error) {
  console.error(await page.locator('body').innerText().catch(() => 'No body'))
  await page.screenshot({ path: folder + '/' + width + '-error.png' }).catch(() => {})
  throw error
} finally {
  await browser.close()
  if (profileHome) await rm(profileHome, { recursive: true, force: true })
}
