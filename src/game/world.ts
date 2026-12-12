import type { Course } from './courses.ts'

export type Brush = CanvasRenderingContext2D

export function noise(i: number) {
  const n = Math.sin(i * 97.3 + 127.1) * 43758.5453
  return n - Math.floor(n)
}

export function pixel(c: Brush, color: string, x: number, y: number, w = 1, h = 1) {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

export function bloom(c: Brush, x: number, y: number, rx: number, ry: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(rx, ry)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = g
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

export function stars(c: Brush, w: number, h: number, time: number, course: Course) {
  const sunset = course.sky === 'sunset'
  const count = Math.round(w * h / 1800)
  c.save()
  for (let i = 0; i < count; i++) {
    const x = Math.round(noise(i) * w)
    const y = Math.round(noise(i + 500) * h * 0.48)
    const twinkle = 0.5 + 0.5 * Math.cos(i + time * (0.95 + noise(i) * 2))
    c.globalAlpha = twinkle * (sunset ? 0.12 : 0.93)
    if (i % 8 === 0 && twinkle > 0.6) {
      const n = twinkle > 0.85 ? 2 : 1
      bloom(c, x, y, 6, 6, '#559aff90')
      pixel(c, '#76bfff', x - n, y, 2 * n + 1, 1)
      pixel(c, '#76bfff', x, y - n, 1, 2 * n + 1)
    }
    pixel(c, i % 2 ? '#d4deff' : '#ffffff', x, y)
  }
  const t = (time + 0.85) % 9
  if (t < 1 && time > 0 && !sunset) {
    const cycle = Math.floor((time + 0.85) / 9)
    const leadX = w * (0.64 + 0.33 * noise(cycle))
    const leadY = h * 0.12 * noise(cycle + 50)
    for (let i = 0; i < 63; i++) {
      const d = t * 215 - i
      c.globalAlpha = Math.sin(t * Math.PI) * (1 - i / 63) ** 2
      pixel(c, i < 3 ? '#ffffff' : '#72c8ff', leadX - d, leadY + d * 0.35, 2)
    }
  }
  if (course.sky === 'aurora' && time > 0) {
    for (let i = 0; i < w / 5; i++) {
      const drift = noise(900 + i)
      const x = (noise(10 + i) * w + time * (3 + 12 * drift) + 4 * Math.sin(time + i) + w) % w
      const y = (noise(i) * h + time * (8 + 22 * drift)) % (h * .74)
      c.globalAlpha = (.25 + .6 * drift) * Math.min(1, y / 30, (h * .74 - y) / 22)
      pixel(c, '#ccfdff', x, y, drift > .92 ? 2 : 1)
    }
  }
  c.restore()
}

const ink = '#080927'
const steel = '#19194b'

export function rooftop(c: Brush, w: number, y: number, offset: number, course: Course, race: boolean) {
  const { rail, glow } = course
  const scroll = Math.round(offset)
  const back = Math.round(scroll * 0.85)
  const wide = race ? 74 : 44
  c.save()
  c.translate(0, Math.round(y))

  // The handrail and maintenance walkway sit a little farther away than the track.
  pixel(c, '#090929', 0, -31, w, 4)
  pixel(c, rail, 0, -31, w)
  pixel(c, steel, 0, -30, w)
  pixel(c, '#101039', 0, -17, w, 2)
  pixel(c, '#060724', 0, -9, w)
  for (let i = -back % 64 - 16; i < w + 8; i += 64) {
    pixel(c, ink, i, -32, 5, 32)
    pixel(c, '#302972', i, -31, 1, 32)
    pixel(c, '#6661a5', i, -32, 4)
    pixel(c, '#0a0b24', i - 1, -4, 7, 4)
    pixel(c, '#242564', i - 1, -5, 7)
    pixel(c, '#3b3374', i + 5, -17, 59)
    pixel(c, '#453995', i + 7, -30, 19)
  }

  pixel(c, '#0b092c', 0, -3, w, 8)
  pixel(c, rail, 0, -3, w)
  pixel(c, '#363263', 0, -1, w)
  pixel(c, course.track, 0, 5, w, wide)
  const light = c.createLinearGradient(0, 5, 0, wide)
  light.addColorStop(0, '#03072968')
  light.addColorStop(.42, course.haze + '48')
  light.addColorStop(1, '#07092947')
  c.fillStyle = light
  c.fillRect(0, 5, w, wide)
  pixel(c, '#09092196', 0, 5, w, 3)

  for (let x = -scroll % 94 - 94; x < w; x += 94) {
    pixel(c, '#080923', x + 10, -3, 2, 8)
    pixel(c, '#080923', x + 65, -3, 1, 8)
    pixel(c, glow, x + 14, -1, 23, 2)
    pixel(c, '#ffe0f0', x + 15, -1, 21)
    bloom(c, x + 25, 0, 36, 5, glow + '7f')
    bloom(c, x + 25, 7, 24, 8, glow + '47')
    pixel(c, '#9992ff', x + 47, 2, 2)
    pixel(c, '#8881e7', x + 58, 2, 2)
    for (let j = 0; j < 25; j++) {
      const s = j + Math.round((x + scroll) / 94) * 100
      pixel(c, j % 2 ? '#100b3334' : '#8c85ff30', x + 94 * noise(s), 7 + noise(s + 80) * wide, 1 + noise(s + 53) ** 3 * 18)
    }
  }

  pixel(c, rail, 0, 9, w)
  pixel(c, '#18113980', 0, 10, w)
  const lane = Math.round(wide / 2) + 6
  for (let x = -scroll % 72 - 72; x < w; x += 72) {
    pixel(c, '#19154590', x, lane + 1, 43, 2)
    pixel(c, '#c7c7ff93', x, lane, 42, 2)
    pixel(c, '#e4d1ff97', x, lane, 42)
  }
  pixel(c, '#090b27a6', 0, wide, w, 4)
  pixel(c, rail, 0, wide, w, 2)
  pixel(c, '#ddd5ff', 0, wide, w)
  c.translate(0, wide + 3)
  pixel(c, ink, 0, 0, w, 380)
  pixel(c, '#242053', 0, 0, w, 3)
  pixel(c, '#41368b', 0, 3, w)
  pixel(c, '#111237', 0, 6, w, 8)
  pixel(c, '#20184f', 0, 14, w)
  for (let x = -scroll % 130 - 130; x < w; x += 130) {
    pixel(c, '#16133c', x + 10, 7, 54, 17)
    pixel(c, '#0a0b26', x + 13, 9, 50, 13)
    for (let j = 0; j < 6; j++) {
      pixel(c, '#2d285a', x + 14 + j * 8, 10, 5, 11)
    }
    pixel(c, '#211c54', x + 69, 6, 50, 9)
    pixel(c, '#16143c', x + 69, 15, 50, 14)
    pixel(c, '#0a0a2a', x + 69, 7, 50, 5)
    pixel(c, '#454ba6', x + 71, 8, 46, 2)
    pixel(c, '#86b9ff', x + 72, 8, 44)
    bloom(c, x + 94, 9, 37, 6, '#4869ff66')
    pixel(c, '#302762', x + 123, 1, 3, 28)
    pixel(c, '#121339', x + 126, 1, 2, 28)
    pixel(c, '#0d0c2e', x, 3, 2, 6)
  }
  const fade = c.createLinearGradient(0, 0, 0, 37)
  fade.addColorStop(0, '#06072300')
  fade.addColorStop(1, '#050620')
  c.fillStyle = fade
  c.fillRect(0, 0, w, 380)
  c.restore()
}

export function motionTrail(c: Brush, x: number, y: number, size: number, t: number, ghost: boolean) {
  c.save()
  const n = ghost ? 61 : 18
  for (let i = 0; i < n; i++) {
    const life = (noise(i + 330) + t * (0.65 + noise(i + 124) * 0.95)) % 1
    const dx = size * ((ghost ? 0.56 : 0.34) * life + 0.05 + noise(i + 3) * 0.23)
    const dy = size * (0.25 + noise(i * 7) * 0.6)
    const color = ghost ? ['#02d6ff', '#b0ffff', '#2ffbff'][i % 3] : '#ff802f'
    c.globalAlpha = (1 - life) * (ghost ? 0.95 : 0.75)
    const len = i % 4 === 0 ? size * life * noise(i + 414) * 0.55 : i % 2 === 0 ? 1 : 2
    pixel(c, color, x - dx, y - dy, len, i % 2 === 0 ? 1 : 2)
  }
  c.restore()
}
