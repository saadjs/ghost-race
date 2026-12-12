import { useEffect, useRef, useState } from 'react'
import { asset } from '../game/assets.ts'
import type { Course } from '../game/courses.ts'
import { bloom, motionTrail, noise, pixel, rooftop, stars } from '../game/world.ts'

function illustration(path: string) {
  const image = new Image()
  image.src = asset('art/' + path)
  return image
}

export function TitleScene({ course, still }: { course: Course; still: boolean }) {
  const road = useRef<HTMLCanvasElement>(null)
  const effects = useRef<HTMLCanvasElement>(null)
  const cover = useRef<HTMLCanvasElement>(null)
  const [hero] = useState(() => illustration('sprinter.png'))
  const [ghost] = useState(() => illustration('echo.png'))

  useEffect(() => {
    const el = cover.current!
    const c = el.getContext('2d')!
    const particles = effects.current!
    const track = road.current!
    const fx = particles.getContext('2d')!
    const surface = track.getContext('2d')!
    let frame = 0
    const start = performance.now()

    function refresh() {
      cancelAnimationFrame(frame)
      const h = 360
      const w = Math.round(h * el.clientWidth / Math.max(1, el.clientHeight))
      const ratio = Math.min(2, devicePixelRatio || 1)
      el.width = Math.round(el.clientWidth * ratio)
      el.height = Math.round(el.clientHeight * ratio)
      c.setTransform(el.width / w, 0, 0, el.height / h, 0, 0)
      c.imageSmoothingQuality = 'high'
      particles.width = track.width = w
      particles.height = track.height = h
      const portrait = w / h < 0.95
      const y = Math.round(h * (portrait ? 0.602 : 0.748))
      const humanSize = portrait ? Math.min(w * 0.55, h * 0.399) : Math.min(w * 0.344, h * 0.61)
      const ghostSize = humanSize * 0.78
      const heroX = w * (portrait ? 0.669 : 0.796)
      const ghostX = heroX - humanSize * 0.66
      const foot = y + (portrait ? 18 : 31)
      const backFoot = y + (portrait ? 5 : 12)
      rooftop(surface, w, y, 0, course, false)
      bloom(surface, heroX, foot + 2, humanSize * 0.52, 6, '#08051be6')
      bloom(surface, ghostX, backFoot + 2, ghostSize * 0.52, 5, '#16d6ffd7')
      bloom(c, ghostX, backFoot - ghostSize * 0.414, ghostSize * 0.75, ghostSize * 0.56, '#009affbb')
      c.globalAlpha = 0.94
      if (ghost.naturalWidth) c.drawImage(ghost, ghostX - ghostSize / 2, backFoot - ghostSize * 0.884, ghostSize, ghostSize)
      c.globalAlpha = 1
      if (hero.naturalWidth) c.drawImage(hero, heroX - humanSize / 2, foot - humanSize * 0.895, humanSize, humanSize)

      // Only the small particle layer changes between frames.
      let last = -Infinity
      function draw(now: number) {
        if (!still) frame = requestAnimationFrame(draw)
        if (now - last < 1000 / 32) return
        last = now
        const t = still ? 0 : (now - start) / 1000
        fx.clearRect(0, 0, w, h)
        stars(fx, w, h, t, course)
        motionTrail(fx, ghostX, backFoot, ghostSize, t, true)
        for (let i = 0; i < 42; i++) {
          const p = (noise(110 + i) + t * (1 + noise(120 + i))) % 1
          const x = heroX + (0.37 - p * 0.65) * humanSize
          const sy = foot + 2 - Math.sin(Math.PI * p) * (noise(i + 4) ** 3 * 10 + 1)
          fx.globalAlpha = (1 - p) * 0.93
          pixel(fx, i % 2 ? '#ff7a43' : '#ffd366', x, sy, noise(i) * 6 + 1)
        }
        fx.globalAlpha = 1
      }
      draw(performance.now())
    }
    hero.onload = ghost.onload = refresh
    const observer = new ResizeObserver(refresh)
    observer.observe(el)
    refresh()
    return () => {
      hero.onload = ghost.onload = null
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [course, still, hero, ghost])

  return (
    <div className="title-scene" aria-hidden="true">
      <img key={course.sky} src={asset('art/' + course.sky + '.png')} className="sky" alt="" />
      <div className="vignette" />
      <canvas ref={road} className="pixelated" />
      <canvas ref={effects} className="pixelated" />
      <canvas ref={cover} />
    </div>
  )
}
