import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: process.env.CHANNEL })
const dir = 'test-results'
await mkdir(dir, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true })
  page.on('crash', () => console.error('Renderer crashed'))
  page.on('pageerror', e => console.error(e.message))
  page.on('console', e => { if (e.type() === 'error') console.error(e.text()) })
  page.setDefaultTimeout(4000)
  await page.addInitScript(() => {
    window.recording = []
    window.callouts = []
    window.frameTimes = []
    const sample = now => {
      if(document.querySelector('.controls')) window.frameTimes.push(now)
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (...args) {
      if (args[0] === this.context.destination) {
        const dest = this.context.createMediaStreamDestination()
        connect.call(this, dest)
        const recorder = new MediaRecorder(dest.stream)
        window.recorder = recorder
        recorder.ondataavailable = e => window.recording.push(e.data)
        recorder.start()
      }
      return connect.apply(this, args)
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.callouts.push(this.buffer.duration)
      return start.apply(this, args)
    }
  })
  await page.goto(process.env.URL || new URL('../dist/ghost-race.html', import.meta.url).href, { waitUntil: 'networkidle' })
  const snap = name => page.screenshot({ path: dir + '/' + name + '.png' })
  const button = name => page.getByRole('button', { name, exact: true })
  const read = selector => page.locator(selector).innerText()
  const wait = ms => page.waitForTimeout(ms)
  async function sprint(gap, prefix, touch = false) {
    await page.getByText('GO!', { exact: true }).waitFor()
    const positions = await page.locator('.pad').evaluateAll(buttons => buttons.map(el => {
      const r = el.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2]
    }))
    const at = performance.now()
    for (let i = 0; i < 100; i++) {
      await wait(Math.max(0, at + i * gap - performance.now()))
      if (!await page.locator('.controls').isVisible()) break
      if (touch) await page.touchscreen.tap(...positions[i % 2])
      else await page.keyboard.press(i % 2 ? 'd' : 'a')
      if ([5, 11, 18, 30].includes(i)) {
        await snap(prefix + i)
        console.log(i, await read('.race-time'), await read('.comparison'), await read('.velocity'))
      }
    }
    await page.getByRole('dialog').waitFor()
    await wait(350)
    await snap(prefix + 'finish')
    console.log(await read('dialog'))
  }
  await button('Start race').click()
  await wait(450)
  await snap('countdown')
  await sprint(315, 'solo')
  await button('Race my ghost').click()
  await wait(500)
  await snap('vs-countdown')
  await sprint(235, 'vs')
  await wait(600)
  await button('Race my ghost').click()
  await sprint(310, 'chase', true)
  await wait(700)
  await button('My runs').click()
  await wait(500)
  await snap('history')
  assert.equal(await page.locator('.runs-list li').count(), 3)
  await button('Close').click()
  await wait(300)
  await snap('home-best')
  const info = await page.evaluate(() => {
    const steps = window.frameTimes.map((n,i,a) => n - a[i-1]).slice(1).sort((a,b) => a-b)
    return {
      voices: window.callouts, frames: steps.length, median: steps[Math.floor(steps.length*.5)], p95: steps[Math.floor(steps.length*.95)],
      times: JSON.parse(localStorage['ghost-race.runs.v1']).map(r=>[r.ms, r.strides.length]),
    }
  })
  console.log(info)
  if (await page.evaluate(() => !!window.recorder)) {
    const base64 = await page.evaluate(async () => {
      const data = new Promise(resolve => window.recorder.onstop = resolve)
      window.recorder.stop()
      await data
      const file = new Blob(window.recording)
      return new Promise(res => {
        const reader = new FileReader()
        reader.onload = () => res(reader.result.split(',')[1])
        reader.readAsDataURL(file)
      })
    })
    await writeFile(dir + '/game.webm', Buffer.from(base64, 'base64'))
  }
  assert.ok(info.voices.length >= 14)
  assert.ok(info.times[1][0] < info.times[0][0])
  assert.ok(info.times[1][0] < info.times[2][0])
} finally {
  await browser.close()
}
