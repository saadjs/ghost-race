import type { Brush } from './world.ts'

type Point = [x: number, y: number]
const tau = Math.PI * 2
const add = (p: Point, x: number, y: number): Point => [p[0] + x, p[1] + y]
const polar = (p: Point, a: number, r: number) => add(p, r * Math.sin(a), r * Math.cos(a))
const angle = (p: Point, q: Point) => Math.atan2(q[0] - p[0], q[1] - p[1])

const skin = {
  k: '#080820', d: '#11153c', b: '#233679', l: '#3474d6', c: '#5cdbff',
  s: '#743022', m: '#bc562a', t: '#f18c45', h: '#ffbc6d', y: '#ffda97',
  r: '#8c0934', e: '#f41733', o: '#ff5a22', a: '#ffab22',
  g: '#545999', i: '#9eafea', w: '#ecf3ff', f: '#ffffff',
}

const spectral: typeof skin = {
  k: '#b4ffff', d: '#0436b4', b: '#0659dc', l: '#089efa', c: '#e4ffff',
  s: '#055ddb', m: '#008cf7', t: '#00d4ff', h: '#53fafa', y: '#dcffff',
  r: '#074aca', e: '#00b9f4', o: '#0fe7ff', a: '#66fffa',
  g: '#037dea', i: '#00bdff', w: '#54fffb', f: '#eaffff',
}

type Color = keyof typeof skin
const head = [
  '........kkkkkk.......',
  '...kkk..kbblllkk.kk..',
  '....kdkkkdbbbblbkkbk.',
  '.kkkkddbkkdddbblbbbkk',
  '..kllbbbddkkdddbbddbk',
  '...kdbddkkkkkdddkkddk',
  'kkkddkkdbdbddkkkdkkdk',
  '.kdbbbbbddkkkddkkkkdk',
  '..kdddkkkrrrrreeeeekk',
  '.kkkrrreeeeeeeeeeeek.',
  '..krrekdkdkkddkkkkhk.',
  '...kkkdmttkddkthhhhk.',
  '..kkdddhtmkdktttkkhk.',
  '....kkktstkdkthhwfkk.',
  '......kmttktmthhhtkk.',
  '.......ksmtmthhhhhhtk',
  '........ksmthhhhtkkk.',
  '.........ksmthhkkk...',
  '..........ksmttthk...',
  '............kssskk...',
  '.............kkk.....',
]

// Draw directly on a low-resolution grid so that pivoting a limb never blurs its edges.
class Ink {
  c: Brush
  colors: typeof skin
  constructor(c: Brush, ghost: boolean) {
    this.c = c
    this.colors = ghost ? spectral : skin
  }

  dot(color: Color, x: number, y: number, w = 1, h = 1) {
    this.c.fillStyle = this.colors[color]
    this.c.fillRect(Math.round(x), Math.round(y), w, h)
  }

  poly(color: Color, points: Point[]) {
    const rows = points.map(p => p[1])
    const last = Math.max(...rows)
    this.c.fillStyle = this.colors[color]
    for (let row = Math.floor(Math.min(...rows)); row <= last; row++) {
      const y = row + 0.5
      const xs: number[] = []
      for (let i = 0; i < points.length; i++) {
        const a = points[i]
        const b = points[(i + 1) % points.length]
        if ((a[1] <= y) === (b[1] <= y)) continue
        xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]))
      }
      xs.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x = Math.round(xs[i])
        this.c.fillRect(x, row, Math.max(1, Math.round(xs[i + 1]) - x), 1)
      }
    }
  }

  // Local coordinates run along a bone, from its upper to its lower joint.
  at(p: Point, radians = 0) {
    const s = Math.sin(radians)
    const c = Math.cos(radians)
    return (color: Color, ...xy: number[]) => {
      const points: Point[] = []
      for (let i = 0; i < xy.length; i += 2) {
        points.push(add(p, c * xy[i] + s * xy[i + 1], c * xy[i + 1] - s * xy[i]))
      }
      this.poly(color, points)
    }
  }
}

// Ankle positions relative to the hip horizontally and the track vertically.
// Contact, toe-off, recovery, knee drive and extension make one full cycle.
const keys = [
  [0, 13, -5, 0], [.07, 0, -5, 0], [.13, -11, -7, .22], [.18, -21, -11, .7],
  [.245, -31, -15, 1.08], [.32, -36, -25, 1.39], [.39, -33, -35, 1.67],
  [.45, -26, -38, 1.74], [.52, -17, -33, 1.48], [.6, -7, -25, 1.08],
  [.7, 2, -23, .5], [.78, 13, -22, .09], [.845, 23, -21, -.05],
  [.92, 22, -13, -.21], [.96, 18, -8, -.16], [1, 13, -5, 0],
]

function ankle(phase: number) {
  const i = keys.findIndex(k => k[0] > phase)
  const a = keys[i - 1]
  const b = keys[i]
  const t = (phase - a[0]) / (b[0] - a[0])
  return a.map((v, j) => v + (b[j] - v) * t)
}

function knee(hip: Point, foot: Point) {
  const dx = foot[0] - hip[0]
  const dy = foot[1] - hip[1]
  const length = Math.hypot(dx, dy)
  const bend = Math.sqrt(Math.max(0, 21.5 ** 2 - length ** 2 / 4)) / length
  return add(hip, dx / 2 + dy * bend, dy / 2 - dx * bend)
}

function shoe(ink: Ink, foot: Point, tilt: number, far: boolean) {
  const p = ink.at(foot, -tilt)
  p('k', -4,-4, 1,-4, 6,-1, 11,-1, 12,0, 12,3, 8,5, -4,5, -5,3, -5,-2)
  p('r', -4,-3, 1,-3, 6,0, 11,0, 10,3, -4,4)
  p('e', -4,-2, 0,-2, 4,0, 10,0, 8,2, -4,2)
  p('o', -4,-2, -1,-2, -3,1, -4,1)
  p('a', 1,-2, 3,-1, 1,2, -1,2)
  p('a', 4,0, 5,0, 4,2, 2,2)
  p(far ? 'i' : 'y', -4,3, 3,3, 11,1, 11,3, 7,4, -4,4)
}

function leg(ink: Ink, hip: Point, phase: number, far: boolean, ready: boolean) {
  const [, x, y, tilt] = ready ? (far ? [0, -24, -11, .72] : [0, 11, -5, 0]) : ankle(phase)
  const foot: Point = [x, y]
  const joint = knee(hip, foot)
  const shin = ink.at(joint, angle(joint, foot))
  const thigh = ink.at(hip, angle(hip, joint))
  const lit = far ? 't' : 'h'
  const mid = far ? 'm' : 't'

  shin('k', -4,-2, 3,-2, 4,2, 3,16, 3,22, -3,22, -5,10, -5,4)
  shin('s', -3,-2, 2,-2, 3,2, 2,19, -2,19, -4,9)
  shin(mid, -3,1, 3,2, 2,12, 1,18, -1,18, -1,12, -3,9)
  shin(lit, 2,2, 3,2, 2,13, 1,15, 1,8)
  shin(far ? 'g' : 'i', -2.4,16, 2.5,16, 2.5,21, -2,21)
  shin(far ? 'i' : 'f', 0,16, 2.5,16, 2.5,20, 0,20)
  if (!far) shin('l', -4,4, -3,4, -3,10, -4,8)
  shoe(ink, foot, tilt, far)
  thigh('k', -7,-4, 5,-4, 7,6, 6,14, 4,23, 2,25, -3,24, -5,18, -7,11)
  thigh('s', -6,0, 5,0, 6,11, 3,23, 0,24, -4,20)
  thigh(mid, -4,4, 5,5, 5,14, 3,23, -1,23, -3,19, 0,19, -3,17)
  thigh(lit, 2,6, 6,7, 5,14, 3,20, 2,13, -1,17)
  thigh('m', -4,12, 0,15, -3,15)
  thigh('k', -8,-2, -6,-6, 5,-6, 7,-1, 8,5, 6,12, 0,10, -7,11, -8,6)
  thigh('d', -7,-2, -5,-5, 4,-5, 7,2, 6,10, 2,9, -6,10)
  thigh('b', -7,-1, -4,-4, 4,-4, -3,1, -5,7)
  if (!far) {
    thigh('l', -7,1, -6,-3, -4,-4, -5,0)
    thigh('e', 0,-4, 2,-4, -1,4, 0,10, -2,10, -3,5)
  }
}

function arm(ink: Ink, shoulder: Point, phase: number, far: boolean, ready: boolean) {
  const swing = ready ? (far ? .72 : -.8) : Math.cos(tau * (phase - .3))
  const a = -.42 + 1.23 * swing
  const b = 1.06 + 1.55 * swing
  const elbow = polar(shoulder, a, 15)
  const wrist = polar(elbow, b, 13)
  const upper = ink.at(shoulder, a)
  const fore = ink.at(elbow, b)
  const fist = ink.at(wrist, b)
  const lit = far ? 't' : 'h'
  const mid = far ? 'm' : 't'

  upper('k', -5,-3, -3,-5, 3,-5, 5,-2, 5,6, 3,17, -2,19, -4,13, -5,7)
  upper('s', -4,-3, -2,-4, 2,-4, 4,-2, 4,8, 2,17, -2,17, -4,7)
  upper(mid, -4,-2, -1,-4, 2,-4, 4,-2, 4,4, 3,5, 4,8, 2,15, -1,15, -3,8, 0,5, -3,5)
  upper(lit, -1,-3, 2,-3, 4,0, 3,3, 1,1, -2,2)
  upper(lit, 1,6, 4,6, 3,10, 1,13, 2,9)
  if (!far) upper('c', -4,-3, -2,-4, 1,-4, -3,-2, -4,1)
  fore('k', -3,0, 2,-2, 4,1, 4,5, 2,13, -2,13, -4,5)
  fore('s', -2,-1, 2,-1, 3,1, 3,6, 1,13, -1,13, -3,4)
  fore(mid, -1,-1, 2,-1, 3,3, 2,10, 1,13, -1,12, -1,6, -2,3)
  fore(lit, 1,0, 3,2, 3,6, 1,10, 2,5)
  fist('k', -3,-1, 2,-1, 4,0, 4,3, 2,5, -2,5, -4,4, -4,1)
  fist('s', -2,-2, 2,-2, 3,0, 3,3, -2,4, -3,3)
  fist(mid, -2,-2, 2,-2, 2,2, -2,3, -3,1)
  fist(lit, -2,0, 2,0, 2,1, -2,1)
}

function upperBody(ink: Ink, hip: Point, lean: number, shoulder: Point) {
  const p = ink.at(hip, -lean)
  p('k', -7,1, -9,-3, -7,-10, -10,-21, -8,-27, -4,-29, 6,-28, 9,-23, 9,-14, 6,-4, 7,1)
  p('g', -7,0, -8,-3, -6,-10, -9,-21, -7,-26, -3,-28, 6,-27, 8,-23, 8,-15, 5,-4, 6,0)
  p('i', -7,-2, -6,-6, -2,-6, -7,-10, -8,-22, -5,-26, 5,-26, 8,-22, 8,-15, 4,-5, 0,-7, 4,-1)
  p('w', -5,-5, -1,-8, -7,-12, -8,-23, -4,-27, 6,-26, 8,-19, 7,-14, 2,-10, 5,-6, 0,-9)
  p('f', -6,-11, 0,-14, 3,-21, 6,-22, 7,-15, 2,-11)
  p('f', -6,-4, -2,-5, 5,-2, 6,0, 1,-2, -7,-1)
  p('g', -6,-10, -1,-12, -3,-9, 2,-8)
  p('c', -8,-21, -6,-14, -7,-15)
  p('e', -9,-24, -5,-28, 0,-27, 1,-19, -2,-15, -6,-13)
  p('s', -8,-23, -5,-27, -1,-27, -1,-19, -5,-15, -7,-16)
  p('m', -8,-24, -2,-26, -1,-21, -4,-18)
  p('e', 1,-27, 6,-27, 9,-22, 6,-18, 3,-23)
  const neck = ink.at(shoulder)
  neck('k', -1,-2, 3,-10, 12,-5, 7,2, 4,4)
  neck('s', 0,-2, 4,-9, 10,-4, 5,3)
  neck('t', 1,-2, 4,-8, 8,-5, 3,0)
  neck('h', 7,-3, 7,0, 5,2)
}

function hair(ink: Ink, shoulder: Point, phase: number, ready: boolean) {
  const x = Math.round(shoulder[0] - 3)
  const y = Math.round(shoulder[1] - 19)
  const origin = [x, y + 10]
  for (let strip = 0; strip < 2; strip++) {
    const len = strip ? 25 : 19
    for (let j = len; j >= 0; j--) {
      const wave = Math.sin(j * .34 + phase * tau + strip * 2) * (j / len) * 2
      const f = Math.round(origin[1] + wave + (ready ? j * .26 : -j * .16) + (strip ? -1 : 2))
      ink.dot('r', x - j, f, 2, 3)
      ink.dot(strip ? 'e' : 'o', x - j, f, 1, 1)
    }
  }
  head.forEach((line, row) => {
    for (let i = 0; i < line.length; i++) {
      const color = line[i]
      if (color !== '.') ink.dot(color as Color, x + i, y + row)
    }
  })
}

// Cache the articulated poses as small transparent pixel sprites. Advance the
// pose by distance so replay and live footfalls stay in sync at any frame rate.
const poses = new Map<string, HTMLCanvasElement>()
const frames = 36
export function sprite(phase: number, ghost: boolean, ready: boolean) {
  const frame = Math.floor(((phase % 1) + 1) % 1 * frames)
  const id = [frame, ghost, ready].join('-')
  const cached = poses.get(id)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = 110
  canvas.height = 104
  const c = canvas.getContext('2d')!
  c.translate(55, 100)
  const ink = new Ink(c, ghost)
  const near = frame / frames
  const far = (near + 0.5) % 1
  const bob = Math.cos(tau * 2 * (near - .072))
  const hip: Point = [0, ready ? -31 + bob * 0.65 : -41.5 + 2.5 * bob]
  const lean = ready ? 0.65 : 0.36 + Math.sin(near * tau * 2) * .037
  const shoulder = polar(hip, Math.PI - lean, 25)
  const twist = Math.cos(tau * (near - .3)) * 2
  leg(ink, hip, far, true, ready)
  arm(ink, add(shoulder, 4 - twist, 0), far, true, ready)
  leg(ink, hip, near, false, ready)
  upperBody(ink, hip, lean, shoulder)
  hair(ink, shoulder, near, ready)
  arm(ink, add(shoulder, -3 + twist, 1), near, false, ready)
  poses.set(id, canvas)
  return canvas
}
