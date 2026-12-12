import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'vite'

const browser = await chromium.launch({ channel: process.env.CHANNEL })
const dir = 'test-results'
await mkdir(dir, { recursive: true })
const dimensions = process.argv.length > 2 ? process.argv.slice(2) : ['1440x900', '390x844']
let server
try {
  let origin = process.env.URL
  if (!origin) {
    server = await createServer({ server: { port: 0 }, logLevel: 'error' })
    await server.listen()
    origin = server.resolvedUrls.local[0]
  }
  for (const entry of dimensions) {
    if (entry === 'strides') {
      const page = await browser.newPage({ viewport: { width: 1320, height: 1248 } })
      await page.goto(origin)
      await page.evaluate(async () => {
        const { sprite } = await import('/src/game/sprites.ts')
        const c = document.createElement('canvas')
        c.width = 1320
        c.height = 1248
        document.body.replaceChildren(c)
        const b = c.getContext('2d')
        b.fillStyle = '#393386'
        b.fillRect(0, 0, c.width, c.height)
        b.imageSmoothingEnabled = false
        for (let i = 0; i < 16; i++) {
          const x = i % 4 * 330
          const y = Math.floor(i / 4) * 312
          b.fillStyle = '#a39bcf'
          b.fillRect(x, y + 300, 330, 3)
          b.drawImage(sprite(i / 12, i >= 13, i === 12 || i === 13), x, y, 330, 312)
        }
      })
      await page.screenshot({ path: dir + '/strides.png' })
      await page.close()
      continue
    }
    const [width, height] = entry.split('x').map(Number)
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900 })
    page.on('pageerror', e => console.error(e.message))
    page.on('console', e => { if (e.type() === 'error') console.error(e.text()) })
    await page.goto(origin, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: dir + '/menu-' + entry + '.png' })
    await page.close()
  }
} finally {
  await server?.close()
  await browser.close()
}
