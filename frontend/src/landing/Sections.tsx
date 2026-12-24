import { AgriPanel } from './AgriPanel'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Brain, Building2, Factory, Leaf, Layers, ScanSearch, Workflow } from 'lucide-react'
import { CountUp, Heading, Reveal } from './ui'
import { osmTotal, type LiveData } from './liveData'
import type { WsTab } from './Workspace'

type Open = (tab: WsTab, q?: string) => void

function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div ref={ref} className={className} style={{ transition: 'transform .2s ease', transformStyle: 'preserve-3d' }}
      onMouseMove={e => {
        const el = ref.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width - 0.5
        const y = (e.clientY - r.top) / r.height - 0.5
        el.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`
      }}
      onMouseLeave={() => { if (ref.current) ref.current.style.transform = '' }}>
      {children}
    </div>
  )
}

export function Modules({ live, onOpen, only }: { live: LiveData; onOpen: Open; only?: string }) {
  const mean = live.ndviQ.data?.interpretation.mean_ndvi
  const osm = osmTotal(live.amenityQ.data)
  const [area, setArea] = useState(only ?? 'All')
  const cards: {
    icon: ReactNode; tag: string; title: string; photo: string; alt: string; tab: WsTab; bullets: string[]; metrics: [string, string][]
  }[] = [
    { icon: <Leaf size={18} />, tag: 'Agriculture', title: 'Agriculture Intelligence', photo: '/agriculture.jpg', alt: 'Farm fields seen from above', tab: 'overview',
      bullets: ['Satellite pictures show how green the land is', 'Recent warmth, rain, wind and humidity', 'Crop risk scoring from vegetation and weather'],
      metrics: [['Vegetation index', mean != null ? mean.toFixed(3) : '…'], ['Satellite pixels', '49.3M']] },
    { icon: <Building2 size={18} />, tag: 'Urban', title: 'Urban Infrastructure Intelligence', photo: '/urban.jpg', alt: 'City roads at dusk seen from above', tab: 'map',
      bullets: ['Hospitals, schools, banks and more on one map', 'Find what is within a set distance of you', 'Accessibility score for any location'],
      metrics: [['Places mapped', osm != null ? osm.toLocaleString() : '…'], ['Kinds of places', '18']] },
    { icon: <Factory size={18} />, tag: 'Manufacturing', title: 'Manufacturing Intelligence', photo: '/manufacturing.jpg', alt: 'Camera inspecting metal parts', tab: 'manufacturing',
      bullets: ['Upload a product photo to check it', 'Looks for visible cracks and damage, and says when it cannot tell', 'Risk level and recommendation per image'],
      metrics: [['Possible results', '3'], ['Setup needed', 'None']] },
  ]
  return (
    <section id="solutions" className="scroll-mt-20 px-5 py-24 md:px-8">
      <div className="mx-auto max-w-7xl">
        {!only && (<>
        <Heading eyebrow="Solutions" title={<>Three intelligence <span className="tm-gradient-text">modules</span></>}
          sub="Each module is built on shared engines, so new industries plug in without rebuilding the platform." />
        <div className="mb-8 flex flex-wrap justify-center gap-2">
          {['All', 'Agriculture', 'Urban', 'Manufacturing'].map(a => (
            <button key={a} onClick={() => setArea(a)} aria-pressed={area === a}
              className={`rounded-full border border-neutral-500/50 px-5 py-2 text-sm ${area === a ? 'bg-neutral-500 text-[#ffffff]' : ''}`}>{a}</button>
          ))}
        </div>
        </>)}
        <div className={area === 'All' ? 'grid gap-6 lg:grid-cols-3' : 'mx-auto grid max-w-md gap-6'}>
          {cards.filter(c => area === 'All' || c.tag === area).map((c, i) => (
            <Reveal key={c.title} delay={i * 120}>
              <Tilt className="h-full">
                <article className="tm-card flex h-full flex-col overflow-hidden">
                  <div className="relative h-44 overflow-hidden">
                    <img src={c.photo} alt={c.alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                    <span className="absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-xs text-[#ffffff]">{c.icon}{c.tag}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-6">
                    <h3 className="tm-display text-2xl">{c.title}</h3>
                    <ul className="mt-4 space-y-2 text-sm text-slate-600">
                      {c.bullets.map(b => <li key={b} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />{b}</li>)}
                    </ul>
                    <div className="mt-auto grid grid-cols-2 gap-3 pt-5">
                      {c.metrics.map(([l, v]) => (
                        <div key={l} className="rounded-xl bg-[#f5f8f7] p-3"><div className="text-lg font-semibold">{v}</div><div className="text-xs text-slate-500">{l}</div></div>
                      ))}
                    </div>
                    <button onClick={() => onOpen(c.tab)}
                      className="mt-6 flex items-center justify-center gap-2 rounded-full bg-[#0b1220] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#14243a]">
                      Explore Module <ArrowRight size={16} />
                    </button>
                  </div>
                </article>
              </Tilt>
            </Reveal>
          ))}
        </div>
        {area === 'Agriculture' && <AgriPanel />}
      </div>
    </section>
  )
}



export { DocIntel } from './DocUpload'

const STEPS = [
  { icon: <Layers size={22} />, t: 'Collect real-world data', d: 'Maps, satellite pictures, weather records and reports are gathered, with a record of where each came from.' },
  { icon: <ScanSearch size={22} />, t: 'Process geospatial and visual information', d: 'Distances are measured to the metre, satellite pictures become a greenness score, and product photos are checked for damage.' },
  { icon: <Brain size={22} />, t: 'Apply AI intelligence', d: 'An assistant decides what it needs to look up and grounds its answers in the documents.' },
  { icon: <Workflow size={22} />, t: 'Generate actionable insights', d: 'Risk levels, accessibility scores, inspection results and sourced answers.' },
]

export function HowItWorks() {
  const [a, setA] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const id = setTimeout(() => setA(v => (v + 1) % STEPS.length), 4500)
    return () => clearTimeout(id)
  }, [a, paused])
  return (
    <section id="how-it-works" className="scroll-mt-20 px-5 py-24 md:px-8">
      <div className="mx-auto max-w-6xl" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        <Heading eyebrow="How it works" title={<>From raw data to <span className="tm-gradient-text">decisions</span></>} />
        <div className="grid gap-4 md:grid-cols-4">
          {STEPS.map((st, i) => (
            <Reveal key={st.t} delay={i * 100}>
              <button onClick={() => setA(i)}
                className={`relative h-full w-full overflow-hidden rounded-3xl border p-6 text-left transition ${
                  a === i ? 'border-emerald-400 bg-white shadow-xl' : 'border-slate-200 bg-white/60 hover:bg-white'}`}>
                <div className={`mb-4 grid h-11 w-11 place-items-center rounded-2xl ${a === i ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-[#04201a]' : 'bg-slate-100 text-slate-500'}`}>{st.icon}</div>
                <div className="text-xs font-semibold text-emerald-600">0{i + 1}</div>
                <div className="mt-1 text-base font-semibold leading-snug">{st.t}</div>
                {a === i && !paused && <span key={a} className="absolute bottom-0 left-0 h-1 bg-emerald-400" style={{ animation: 'tm-bar 4.5s linear forwards' }} />}
              </button>
            </Reveal>
          ))}
        </div>
        <p key={a} className="fade-up mx-auto mt-8 max-w-2xl text-center text-lg text-slate-600">{STEPS[a].d}</p>
      </div>
    </section>
  )
}

export function About() {
  return (
    <section id="about" className="scroll-mt-20 bg-white px-5 py-24 md:px-8">
      <div className="mx-auto max-w-6xl">
        <Heading eyebrow="About" title={<>Built on <span className="tm-gradient-text">real data</span></>}
          sub="KSHITVA is a portfolio project that brings maps, satellite pictures, weather, product photos and documents together in one place." />
        <div className="mb-12 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { v: 18099, d: 0, s: '', l: 'places mapped' },
            { v: 49.3, d: 1, s: 'M', l: 'satellite pixels processed' },
            { v: 30, d: 0, s: '', l: 'days of weather' },
            { v: 230, d: 0, s: '', l: 'indexed document passages' },
          ].map((x, i) => (
            <Reveal key={x.l} delay={i * 80}>
              <div className="tm-card p-6 text-center">
                <div className="tm-display text-4xl text-[#0b1220]"><CountUp value={x.v} decimals={x.d} suffix={x.s} /></div>
                <div className="mt-1 text-sm text-slate-500">{x.l}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Cta({ onOpen }: { onOpen: Open }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#0b1220] via-[#14243a] to-[#0b1220] px-5 py-24 text-center md:px-8">
      <div className="tm-grid-bg absolute inset-0" />
      <Reveal className="relative mx-auto max-w-3xl">
        <h2 className="tm-display text-4xl text-white md:text-6xl">Turn Geographic Data <span className="tm-gradient-text">Into Intelligence.</span></h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button onClick={() => onOpen('overview')} className="tm-btn-primary flex items-center gap-2 px-7 py-3.5 text-sm">Explore KSHITVA <ArrowRight size={16} /></button>
        </div>
      </Reveal>
    </section>
  )
}

export function Footer({ onNavigate }: { onNavigate: (id: string) => void }) {
  const links = [['platform', 'Live workspace'], ['solutions', 'Solutions'], ['how-it-works', 'How it works'], ['about', 'About']]
  return (
    <footer className="bg-[#080e1a] px-5 py-12 text-slate-400 md:px-8">
      <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-3">
        <div>
          <div className="tm-display text-2xl text-white">KSHITVA</div>
          <p className="mt-2 max-w-xs text-sm">Geospatial, satellite, vision and document intelligence for Bengaluru, Karnataka.</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {links.map(([id, l]) => <button key={id} onClick={() => onNavigate(id)} className="hover:text-white">{l}</button>)}
        </div>
        <p className="text-xs leading-relaxed">
          Map data © OpenStreetMap contributors (ODbL). Education, health and water: Karnataka GIS, BBMP, NIN, NIC, NHP. Weather: NASA POWER. Contains modified Copernicus Sentinel data.
          Built by Madhu.
        </p>
      </div>
    </footer>
  )
}
