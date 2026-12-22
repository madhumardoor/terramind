import { useRef, type ReactNode } from 'react'
import { ArrowRight, Bot, Cloud, Leaf, MapPin } from 'lucide-react'
import { Globe } from './Globe'
import { CountUp } from './ui'
import { osmTotal, type LiveData } from './liveData'
import type { WsTab } from './Workspace'

function Float({ className, depth, onClick, children }: {
  className: string; depth: number; onClick: () => void; children: ReactNode
}) {
  return (
    <div className={`absolute ${className}`}
      style={{ transform: `translate(calc(var(--px, 0) * ${depth}px), calc(var(--py, 0) * ${depth}px))`, transition: 'transform 0.15s ease-out' }}>
      <button onClick={onClick}
        className="tm-glass tm-float block rounded-2xl px-4 py-3 text-left text-white transition hover:border-emerald-300/60 hover:bg-white/15">
        {children}
      </button>
    </div>
  )
}

const Label = ({ icon, text }: { icon: ReactNode; text: string }) => (
  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-emerald-200">{icon}{text}</div>
)

export function Hero({ live, onOpen, onNavigate }: {
  live: LiveData
  onOpen: (tab: WsTab, q?: string) => void
  onNavigate: (id: string) => void
}) {
  const ref = useRef<HTMLElement>(null)
  const move = (e: React.MouseEvent) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--px', String((e.clientX - r.left) / r.width - 0.5))
    el.style.setProperty('--py', String((e.clientY - r.top) / r.height - 0.5))
  }
  const mean = live.ndviQ.data?.interpretation.mean_ndvi
  const temp = live.weatherQ.data?.mean_temperature_c
  const osm = osmTotal(live.amenityQ.data ?? undefined)

  return (
    <section ref={ref} onMouseMove={move}
      className="relative overflow-hidden bg-gradient-to-b from-[#0b1220] via-[#0e1a2e] to-[#14243a] pb-20 pt-28 md:pb-28 md:pt-36">
      <div className="tm-grid-bg absolute inset-0" />
      <div className="pointer-events-none absolute -left-40 top-20 h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 md:px-8 lg:grid-cols-2">
        <div>
          <span className="tm-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-emerald-100">
            <span className="relative flex h-2 w-2">
              <span className="tm-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            Live geospatial intelligence for Bengaluru
          </span>
          <h1 className="tm-display mt-6 text-5xl text-white md:text-7xl">
            Understand Earth.
            <br />
            <span className="tm-gradient-text">Transform Decisions.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 md:text-lg">
            TerraMind combines geospatial intelligence, satellite imagery, artificial intelligence and document
            intelligence to turn complex real-world data into actionable insights.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button onClick={() => onOpen('overview')} className="tm-btn-primary flex items-center gap-2 px-6 py-3 text-sm">
              Explore Platform <ArrowRight size={16} />
            </button>
            <button onClick={() => onNavigate('how-it-works')} className="tm-btn-ghost px-6 py-3 text-sm">How It Works</button>
          </div>
          <div className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
            {[
              { v: 49.3, d: 1, s: 'M', l: 'satellite pixels' },
              { v: 6253, d: 0, s: '', l: 'mapped features' },
              { v: 30, d: 0, s: '', l: 'days of weather' },
            ].map(x => (
              <div key={x.l}>
                <div className="text-2xl font-semibold text-white"><CountUp value={x.v} decimals={x.d} suffix={x.s} /></div>
                <div className="text-xs text-slate-400">{x.l}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="tm-globe-wrap relative mx-auto aspect-square w-full max-w-[560px]">
          <Globe />
          <Float className="left-0 top-[12%]" depth={-18} onClick={() => onOpen('overview')}>
            <Label icon={<Leaf size={12} />} text="Vegetation health" />
            <div className="mt-1 text-xl font-semibold">{mean != null ? mean.toFixed(3) : '…'}</div>
          </Float>
          <Float className="right-0 top-[22%]" depth={22} onClick={() => onOpen('overview')}>
            <Label icon={<Cloud size={12} />} text="Mean temperature" />
            <div className="mt-1 text-xl font-semibold">{temp != null ? `${temp.toFixed(1)}°C` : '…'}</div>
          </Float>
          <Float className="bottom-[16%] left-[2%]" depth={26} onClick={() => onOpen('map')}>
            <Label icon={<MapPin size={12} />} text="Places mapped" />
            <div className="mt-1 text-xl font-semibold">{osm != null ? osm.toLocaleString() : '…'}</div>
          </Float>
          <Float className="bottom-[8%] right-[4%]" depth={-14} onClick={() => onOpen('agent')}>
            <Label icon={<Bot size={12} />} text="Kshitva AI" />
            <div className="mt-1 text-sm font-medium">Ask a question</div>
          </Float>
        </div>
      </div>
      <p className="relative mt-8 text-center text-xs text-slate-500">Drag the globe. Click a card to open it in the live workspace.</p>
    </section>
  )
}
