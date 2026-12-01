import { useEffect, useState, type ReactNode } from 'react'

function useCountUp(target: number | null, duration = 900) {
  const [val, setVal] = useState(0)
  useEffect(() => {
    if (target == null) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setVal(target * (1 - Math.pow(1 - t, 3)))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return val
}

export function StatCard({
  icon, title, value, format = n => Math.round(n).toLocaleString(), text, sub, colour, onClick, delay = 0, loading = false,
}: {
  icon: ReactNode
  title: string
  value?: number | null
  format?: (n: number) => string
  text?: string
  sub?: string
  colour: string
  onClick?: () => void
  delay?: number
  loading?: boolean
}) {
  const animated = useCountUp(value ?? null)
  const display = text ?? (value == null ? '—' : format(animated))
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      style={{ animationDelay: `${delay}ms` }}
      className="fade-up spotlight group text-left bg-panel/70 backdrop-blur rounded-2xl p-4 border border-edge
                 transition enabled:hover:-translate-y-0.5 enabled:hover:border-slate-500 enabled:cursor-pointer disabled:cursor-default"
    >
      <div className="flex items-center gap-2 mb-3">
        <span className="p-1.5 rounded-lg" style={{ color: colour, background: `${colour}1f` }}>{icon}</span>
        <span className="text-slate-400 text-sm">{title}</span>
      </div>
      {loading
        ? <div className="h-9 w-24 rounded-lg bg-slate-700/50 animate-pulse" />
        : <div className="text-3xl font-bold tracking-tight text-white tabular-nums">{display}</div>}
      {sub && <div className="text-slate-400 text-xs mt-1">{sub}</div>}
    </button>
  )
}
