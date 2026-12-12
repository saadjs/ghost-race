import type { Course } from './courses.ts'
import { sprite } from './sprites.ts'
import type { Brush } from './world.ts'
import { bloom, motionTrail, noise, pixel, rooftop, stars } from './world.ts'

type Racer = { distance: number; speed: number }

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
const white = '#fff8e9'
const navy = '#080929'
const gold = '#ffdb35'
const aqua = '#45faff'

function pine(c: Brush, x: number, height: number, seed: number) {
  const h = Math.round(height)
  pixel(c, '#0a173d', x - 1, -h, 3, h)
  for (let level = 0; level < 6; level++) {
    const top = -h + Math.round(h * .14 * level)
    const span = Math.round(h * (.05 + .032 * level))
    for (const side of [-1, 1]) {
      const length = Math.round(span * (.72 + .37 * noise(seed * 71 + level + side * 8)))
      for (let k = 0; k < length; k++) {
        const n = noise(seed * 19 + level * 80 + side * k)
        const yy = top + Math.floor(k * (.68 + 1 / (level + 1)) + n * 2)
        const snow = n < .24 ? '#7cceff' : n < .65 ? '#3471ad' : '#204176'
        pixel(c, '#0b1842', x + k * side, yy, 2, 2 + Math.floor((length - k) * .64 + n * 3))
        pixel(c, '#142d5a', x + k * side, yy + 1, 2, 2 + Math.round(n * 3))
        if (n < .78) pixel(c, snow, x + k * side, yy, 2, 1 + (k % 2))
      }
    }
  }
}

function bay(c: Brush, w: number, offset: number, t: number) {
  const y = -27
  const water = c.createLinearGradient(0, y, 0, 0)
  water.addColorStop(0, '#e85a6a')
  water.addColorStop(.25, '#af3969')
  water.addColorStop(1, '#48185d')
  c.fillStyle = water
  c.fillRect(0, y, w, -y)
  const sun = w * .72
  bloom(c, sun, y + 6, w * .25, 24, '#ffbd487d')
  for (let i = 0; i < w / 2; i++) {
    const d = noise(i * 23)
    const x = noise(i) * w + Math.sin(t + i) * 2
    const shine = Math.abs(sun - x) / w < .034 + noise(i * 19) * .11
    pixel(c, shine ? '#ffda79c9' : '#f1818348', x, y + d * 26, noise(i * 23 + 11) * 11 + 1)
  }
  for (let j = -Math.floor(offset * .38) % 297; j <= w + 12; j += 297) {
    const x = j - 13
    const deck = y + 5 + Math.round(Math.sin(2 * t))
    pixel(c, '#462049', x - 13, deck, 27, 2)
    pixel(c, '#290f40', x - 10, deck + 2, 21)
    pixel(c, '#6f274d', x, deck - 25, 1, 25)
    for (let i = 0; i < 20; i++) {
      pixel(c, '#fba678', x - 1 - Math.ceil(i * .42), deck - 22 + i, 1 + i * .42)
      if (i > 5) pixel(c, '#732e55', x + 2, deck - 22 + i, (i - 5) * .69)
    }
  }
}

function midground(c: Brush, course: Course, w: number, offset: number, y: number, t: number) {
  c.save()
  c.translate(0, y)
  if (course.sky === 'sunset') bay(c, w, offset, t)
  const start = Math.floor(offset / 64)
  for (let n = start; n <= start + w / 64 + 1; n++) {
    const x = Math.round(n * 64 - offset)
    const a = noise(n)
    const b = noise(n + 52)
    if (course.sky === 'moonrise') {
      const h = Math.round(12 + a * a * 49)
      const width = 27 + Math.round(b * 25)
      pixel(c, '#141453', x - 1, -h, width, h)
      pixel(c, '#282384', x + 3, -h - 4, 11, 5)
      pixel(c, '#37328a', x, -h, 3, h)
      pixel(c, '#545ad5', x, -h, width)
      if (b > .5) {
        pixel(c, '#292978', x + 13, -h - 20, 1, 20)
        pixel(c, '#ffc5b0', x + 13, -h - 20)
        if (Math.sin(t * 5 + n) > 0.5) bloom(c, x + 13, -h - 20, 5, 5, '#fc3c80db')
      }
      if (a > .78) {
        pixel(c, '#0a0e34', x + width - 8, -h - 9, 6, 9)
        pixel(c, '#7473cf', x + width - 8, -h - 9, 6)
      }
      for (let ix = 5; ix < width - 5; ix += 6) {
        for (let iy = 3; iy < h; iy += 5) {
          const amount = noise(n * 41 + ix * iy)
          pixel(c, amount > .8 ? '#ffa471' : amount > .54 ? '#41abec' : '#262978', x + ix, iy - h, 3, 2)
        }
      }
      if (a > .6 && b < .8) {
        pixel(c, navy, x + width - 6, -h + 5, 9, 26)
        const color = a > .85 ? '#fd489e' : aqua
        pixel(c, color, x + width - 4, -h + 7, 5, 22)
        for (let k = 0; k < 4; k++) {
          pixel(c, '#fff6e7', x + width - 3, -h + 9 + k * 5, 3)
          pixel(c, '#fff6e7', x + width - 2, -h + 8 + k * 5, 1, 4)
        }
        bloom(c, x + width - 1, -h + 16, 13, 25, color + '55')
      }
    } else if (course.sky === 'aurora') {
      if (b > .4) pine(c, x + 12, 28 + 32 * a, n + 31)
      if (a > .23) pine(c, x + 25 + Math.round(29 * a), 31 + 55 * b, n)
    } else {
      // Waterfront pier supports and low bollards leave the sunset visible.
      pixel(c, '#412056', x + 4, -17, 8, 17)
      pixel(c, '#21173c', x + 3, -18, 10, 4)
      pixel(c, '#fc8584', x + 3, -18, 10)
      for (let i = 0; i < 16; i++) pixel(c, '#391842', x + 8 + i * 4, -12 + 5 * Math.sin(Math.PI * i / 16), 4)
    }
  }
  c.restore()
}

function lights(c: Brush, w: number, offset: number, y: number, color: string) {
  c.save()
  c.translate(0, y)
  for (let x = 80 - Math.round(offset) % 254; x < w + 28; x += 254) {
    pixel(c, '#101035', x, -87, 4, 87)
    pixel(c, '#59588d', x + 3, -86, 1, 86)
    pixel(c, '#100e36', x - 2, -19, 8, 19)
    for (let j = 0; j < 9; j++) pixel(c, '#151039', x - j, -87 - j, 4, 4)
    pixel(c, '#282257', x - 32, -97, 26, 4)
    pixel(c, '#111338', x - 32, -95, 28, 4)
    pixel(c, color, x - 30, -92, 20, 2)
    pixel(c, white, x - 28, -92, 17)
    bloom(c, x - 20, -89, 30, 15, color + 'a8')
    const light = c.createLinearGradient(0, -91, 0, 0)
    light.addColorStop(0, color + '4f')
    light.addColorStop(1, color + '00')
    c.fillStyle = light
    c.beginPath()
    c.moveTo(x - 30, -90)
    c.lineTo(x - 11, -90)
    c.lineTo(x + 10, 0)
    c.lineTo(x - 62, 0)
    c.fill()
  }
  c.restore()
}

function label(c: Brush, x: number, y: number, text: string, color: string, height: number) {
  c.save()
  c.font = height + "px 'Jersey 10', monospace"
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const width = Math.round(c.measureText(text).width / 2) + 5
  pixel(c, navy, x - width, y - height * .54, width * 2, height * 1.1)
  c.fillStyle = color
  c.fillText(text, Math.round(x), Math.round(y + 0.5))
  c.restore()
}

function markers(c: Brush, course: Course, w: number, y: number, camera: number, ppm: number, otherX: number) {
  const first = Math.max(0, Math.floor((camera - 30) / ppm / 5))
  for (let i = first; i <= course.distance / 5; i++) {
    const x = Math.round(i * 5 * ppm - camera)
    if (x > w + 45) break
    const finish = i * 5 === course.distance
    pixel(c, '#f8f5ffad', x - 1, y + 10, i % 2 ? 1 : 2, 64)
    if (i % 2) continue
    if (finish) {
      pixel(c, navy, x - 2, y - 92, 4, 97)
      pixel(c, '#ffede8', x - 1, y - 92, 2, 97)
      for (let n = 0; n < 8; n++) {
        for (let j = 0; j < 4; j++) {
          pixel(c, (n + j) % 2 ? white : navy, x + n * 4 + 1, y - 92 + j * 4, 4, 4)
        }
      }
      for (let n = 0; n < 16; n++) {
        for (let j = 0; j < 3; j++) {
          pixel(c, (n + j) % 2 ? white : navy, x - 6 + j * 4, y + 10 + n * 4, 4, 4)
        }
      }
    }
    if (i && Math.abs(x - otherX) > 44) {
      label(c, x, y - 32, finish ? 'FINISH' : i * 5 + ' M', finish ? gold : white, 13)
    }
    pixel(c, gold, x - 6, y + 69, 13, 3)
  }
}

function runner(c: Brush, point: Racer, x: number, y: number, scale: number, t: number, ghost: boolean, boosted: boolean, reduced: boolean) {
  const ready = point.speed < .25
  const phase = ready ? (reduced ? 0 : t * .31) : point.distance / 4.65
  const pose = sprite(phase, ghost, ready)
  const r = Math.max(0.12, Math.min(1, point.speed / 9))
  bloom(c, x, y, scale * 45, scale * 5, ghost ? '#07d7fc9a' : '#05051eee')
  if (ghost || boosted) {
    bloom(c, x, y - 33 * scale, scale * 51, scale * 48, ghost ? '#10dffe84' : '#ff861975')
    if (!reduced && !ready) motionTrail(c, x, y, 87 * scale, t * 1.7, ghost)
  }
  c.save()
  if (!ready && !reduced) {
    for (let i = 0; i < (boosted ? 35 : 13); i++) {
      const f = (noise(20 + i) + t * (2.5 + noise(i))) % 1
      const dy = Math.sin(f * Math.PI) * (3 + noise(i + 45) ** 3 * 15) * r
      c.globalAlpha = (1 - f) * .98
      const tint = ghost ? aqua : (boosted ? [gold, '#ff6032', white][i % 3] : '#bfaeff')
      pixel(c, tint, x - (9 + 54 * f * r) * scale, y - dy, 2 + noise(i) * (boosted ? 9 : 3), 1 + (i % 2))
    }
  }
  c.imageSmoothingEnabled = false
  if (boosted && !reduced) {
    for (let i = 3; i > 0; i--) {
      c.globalAlpha = .22 / i
      c.drawImage(pose, x - (55 + 10 * i) * scale, y - 100 * scale, 110 * scale, 104 * scale)
    }
  }
  c.globalAlpha = ghost ? .88 : 1
  c.drawImage(pose, Math.round(x - 55 * scale), Math.round(y - 99 * scale), Math.round(110 * scale), Math.round(104 * scale))
  c.restore()
}

function speedLines(c: Brush, w: number, h: number, t: number) {
  c.save()
  for (let i = 0; i < 54; i++) {
    const x = w * (1.2 - 1.5 * ((t * (1.2 + noise(i)) + noise(i + 100)) % 1))
    const y = h * (.17 + .57 * noise(i + 240))
    const len = 10 + noise(i + 123) * 38
    c.globalAlpha = (0.22 + noise(i + 341) * .48) * Math.min(1, Math.abs(x / w - .5) * 2)
    pixel(c, i % 2 ? white : gold, x, y, len)
  }
  c.restore()
}

export function confetti(c: Brush, w: number, h: number, t: number) {
  c.save()
  c.globalAlpha = Math.min(1, Math.max(0, (2.3 - t) * 2))
  for (let i = 0; i < 175; i++) {
    const x = i % 2 ? 0 : w
    const vx = (i % 2 ? 1 : -1) * (.15 + noise(i) * .65) * w
    const vy = (-.8 - noise(i + 500) * 1.2) * h
    const colors = [gold, '#f74e9b', '#864fff', aqua, white]
    pixel(c, colors[i % 5], x + vx * t, h * .68 + vy * t + .98 * h * t * t, 2 + 1.8 * Math.cos(i + t * 8), 3)
  }
  c.restore()
}

export type RaceFrame = {
  time: number
  player: Racer
  ghost: Racer | null
  boosted: boolean
  reduced: boolean
  finishTime?: number
}

export class Track {
  c: Brush
  course: Course
  sky: HTMLImageElement
  scale = 1
  constructor(el: HTMLCanvasElement, sky: HTMLImageElement, course: Course) {
    this.c = el.getContext('2d')!
    this.sky = sky
    this.course = course
    this.resize()
  }
  resize() {
    const el = this.c.canvas
    const ratio = Math.min(2, devicePixelRatio || 1)
    el.width = Math.round(el.clientWidth * ratio)
    el.height = Math.round(el.clientHeight * ratio)
    this.scale = Math.max(1, el.height / 360)
    this.c.setTransform(this.scale, 0, 0, this.scale, 0, 0)
    this.c.imageSmoothingEnabled = false
  }
  draw(frame: RaceFrame) {
    const { c, course } = this
    const { player, ghost, boosted, reduced } = frame
    const w = c.canvas.width / this.scale
    const h = c.canvas.height / this.scale
    const t = Math.max(0, frame.time + 2700) / 1000
    const unit = clamp(w / 255, .56, 1)
    const ppm = 38 * unit
    const gap = ghost ? player.distance - ghost.distance : 0
    const mid = ghost ? 0.475 + .14 * Math.tanh(gap * ppm / w * 3) : .405
    const x = Math.round(w * mid)
    const y = Math.round(h * .546)
    const offset = ppm * player.distance - x
    const dx = x - gap * ppm
    const backY = y + 23
    const frontY = y + 61
    this.sky.style.transform = 'translate3d(' + (reduced ? -5 : -10 * player.distance / course.distance) + '%,0,0)'
    c.clearRect(0, 0, w, h)
    stars(c, w, h, reduced ? 0 : t, course)
    if (!reduced) {
      midground(c, course, w, offset * .21, y, t)
      lights(c, w, offset * .65, y, course.rail)
    }
    rooftop(c, w, y, offset, course, true)
    markers(c, course, w, y, offset, ppm, ghost ? dx : Infinity)
    if (boosted && !reduced) speedLines(c, w, h, t)
    if (ghost) {
      if (dx > -24 * unit && dx < w + 24 * unit) {
        runner(c, ghost, dx, backY, unit * .91, t, true, false, reduced)
      }
      if (frame.time > 620 && player.distance > 0 && frame.finishTime === undefined) {
        const tagX = clamp(dx + 5 * unit, 29, w - 29)
        const tagY = backY - 88 * unit
        const beyond = dx < 0 || dx > w
        const title = dx < 0 ? '< GHOST' : dx > w ? 'GHOST >' : 'GHOST'
        if (beyond) {
          // Keep a live miniature replay at the edge when the gap exceeds the camera.
          pixel(c, '#050729d6', tagX - 23, tagY, 46, 47)
          pixel(c, '#1296bd', tagX - 23, tagY + 47, 46)
          const phase = ghost.speed < .25 ? t * .3 : ghost.distance / 4.65
          const small = sprite(phase, true, ghost.speed < .25)
          c.drawImage(small, tagX - 23, Math.round(tagY) + 4, 47, 44)
        }
        label(c, tagX, tagY, title, aqua, w < 300 ? 10 : 12)
        if (!beyond) {
          pixel(c, aqua, tagX - 2, tagY + 8, 5)
          pixel(c, aqua, tagX - 1, tagY + 9, 3)
          pixel(c, aqua, tagX, tagY + 10)
        }
      }
    }
    runner(c, player, x, frontY, unit, t, false, boosted, reduced)
    if (ghost) {
      pixel(c, gold, x, frontY + 3)
      pixel(c, gold, x - 1, frontY + 4, 3)
      pixel(c, gold, x - 2, frontY + 5, 5)
      label(c, x, frontY + 13, 'YOU', gold, w < 300 ? 10 : 12)
    }
    if (frame.finishTime !== undefined && !reduced) confetti(c, w, h, frame.finishTime)
  }
}
