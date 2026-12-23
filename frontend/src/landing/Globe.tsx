import { useEffect, useRef } from 'react'

const LAT = (12.97 * Math.PI) / 180
const LON = (77.59 * Math.PI) / 180

const POINTS: [number, number, number][] = (() => {
  const n = 1500
  const g = Math.PI * (3 - Math.sqrt(5))
  const out: [number, number, number][] = []
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    out.push([Math.cos(g * i) * r, y, Math.sin(g * i) * r])
  }
  return out
})()

export function Globe() {
  const ref = useRef<HTMLCanvasElement>(null)
  const rot = useRef({ y: -LON, x: 0.35 })
  const drag = useRef({ on: false, x: 0, y: 0 })

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 0
    let h = 0
    let raf = 0

    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const frame = (t: number) => {
      const R = Math.min(w, h) * 0.33
      const cx = w / 2
      const cy = h / 2
      if (!drag.current.on && !reduce) rot.current.y += 0.0022
      const ca = Math.cos(rot.current.y)
      const sa = Math.sin(rot.current.y)
      const cb = Math.cos(rot.current.x)
      const sb = Math.sin(rot.current.x)
      const project = (x: number, y: number, z: number) => {
        const x1 = x * ca + z * sa
        const z1 = -x * sa + z * ca
        const y2 = y * cb - z1 * sb
        const z2 = y * sb + z1 * cb
        return [cx + x1 * R, cy - y2 * R, z2] as const
      }

      ctx.clearRect(0, 0, w, h)
      const glow = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 1.7)
      glow.addColorStop(0, 'rgba(16,185,129,0.20)')
      glow.addColorStop(1, 'rgba(16,185,129,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, w, h)

      // orbit ring + satellite
      const tilt = -0.38
      const a = R * 1.45
      const b = R * 0.42
      ctx.strokeStyle = 'rgba(94,234,212,0.28)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(cx, cy, a, b, tilt, 0, Math.PI * 2)
      ctx.stroke()

      // globe dots
      for (const [px, py, pz] of POINTS) {
        const [x, y, z] = project(px, py, pz)
        if (z <= 0) continue
        ctx.fillStyle = `rgba(45,212,191,${0.12 + z * 0.75})`
        ctx.beginPath()
        ctx.arc(x, y, 0.7 + z * 1.1, 0, Math.PI * 2)
        ctx.fill()
      }

      // Bengaluru marker
      const [mx, my, mz] = project(Math.cos(LAT) * Math.sin(LON), Math.sin(LAT), Math.cos(LAT) * Math.cos(LON))
      if (mz > 0.05) {
        const pulse = (t / 1400) % 1
        ctx.strokeStyle = `rgba(251,191,36,${1 - pulse})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(mx, my, 5 + pulse * 22, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = '#fbbf24'
        ctx.beginPath()
        ctx.arc(mx, my, 4.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.font = '600 13px -apple-system, Segoe UI, sans-serif'
        ctx.fillText('Bengaluru', mx + 12, my + 4)
      }

      // satellite
      const th = t / 2600
      const ex = a * Math.cos(th)
      const ey = b * Math.sin(th)
      const sx = cx + ex * Math.cos(tilt) - ey * Math.sin(tilt)
      const sy = cy + ex * Math.sin(tilt) + ey * Math.cos(tilt)
      ctx.fillStyle = 'rgba(56,189,248,0.25)'
      ctx.beginPath()
      ctx.arc(sx, sy, 11, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#e2e8f0'
      ctx.fillRect(sx - 4, sy - 3, 8, 6)
      ctx.fillStyle = '#38bdf8'
      ctx.fillRect(sx - 13, sy - 2, 8, 4)
      ctx.fillRect(sx + 5, sy - 2, 8, 4)

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [])

  return (
    <canvas
      ref={ref}
      className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      style={{ touchAction: 'pan-y' }}
      onPointerDown={e => {
        drag.current = { on: true, x: e.clientX, y: e.clientY }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e => {
        if (!drag.current.on) return
        rot.current.y += (e.clientX - drag.current.x) * 0.006
        rot.current.x = Math.max(-1, Math.min(1, rot.current.x + (e.clientY - drag.current.y) * 0.006))
        drag.current.x = e.clientX
        drag.current.y = e.clientY
      }}
      onPointerUp={() => { drag.current.on = false }}
      onPointerCancel={() => { drag.current.on = false }}
    />
  )
}