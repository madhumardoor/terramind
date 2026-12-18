import { useEffect, useRef, useState, type ReactNode } from 'react'

export function useInView<T extends Element>(threshold = 0.15) {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSeen(true); io.disconnect() }
    }, { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])
  return [ref, seen] as const
}

export function Reveal({ children, className = '', delay = 0 }: {
  children: ReactNode; className?: string; delay?: number
}) {
  const [ref, seen] = useInView<HTMLDivElement>(0.12)
  return (
    <div ref={ref} style={{ transitionDelay: `${delay}ms` }}
      className={`tm-reveal ${seen ? 'tm-in' : ''} ${className}`}>
      {children}
    </div>
  )
}

export function CountUp({ value, decimals = 0, suffix = '', prefix = '' }: {
  value: number; decimals?: number; suffix?: string; prefix?: string
}) {
  const [ref, seen] = useInView<HTMLSpanElement>(0.3)
  const [v, setV] = useState(0)
  useEffect(() => {
    if (!seen) return
    const start = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1100)
      setV(value * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [seen, value])
  return (
    <span ref={ref}>
      {prefix}{v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}
    </span>
  )
}

export function Heading({ eyebrow, title, sub, dark = false }: {
  eyebrow: string; title: ReactNode; sub?: string; dark?: boolean
}) {
  return (
    <Reveal className="mx-auto mb-12 max-w-3xl text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">{eyebrow}</p>
      <h2 className={`tm-display mt-3 text-4xl md:text-6xl ${dark ? 'text-white' : 'text-[#0b1220]'}`}>{title}</h2>
      {sub && <p className={`mt-4 text-base leading-relaxed md:text-lg ${dark ? 'text-slate-300' : 'text-slate-600'}`}>{sub}</p>}
    </Reveal>
  )
}