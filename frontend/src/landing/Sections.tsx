import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Brain, Building2, CodeXml, Factory, FileText, Leaf, Layers, ScanSearch, Sparkles, Workflow } from 'lucide-react'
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

const AgriArt = () => (
  <svg viewBox="0 0 200 110" className="h-full w-full">
    {Array.from({ length: 60 }).map((_, k) => {
      const i = k % 10
      const j = Math.floor(k / 10)
      const t = ((i * 7 + j * 13) % 10) / 10
      return <rect key={k} x={i * 20 + 1} y={j * 18 + 1} width={18} height={16} rx={3}
        fill={`rgb(${Math.round(40 + 90 * (1 - t))},${Math.round(120 + 90 * t)},${Math.round(70 + 20 * t)})`} />
    })}
  </svg>
)
const UrbanArt = () => {
  const pts: [number, number][] = [[30, 30], [80, 18], [130, 40], [170, 22], [60, 70], [115, 80], [160, 76], [20, 92]]
  const links = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 2], [5, 6], [3, 6], [4, 7]]
  return (
    <svg viewBox="0 0 200 110" className="h-full w-full">
      {links.map(([a, b]) => <line key={`${a}${b}`} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} stroke="#5eead4" strokeOpacity="0.5" />)}
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 6 : 4} fill={i % 3 === 0 ? '#fbbf24' : '#34d399'} />)}
    </svg>
  )
}
const MfgArt = () => (
  <div className="relative h-full w-full overflow-hidden">
    <svg viewBox="0 0 200 110" className="h-full w-full">
      <rect x="30" y="14" width="140" height="82" rx="10" fill="#94a3b8" />
      <circle cx="56" cy="36" r="6" fill="#475569" /><circle cx="144" cy="74" r="6" fill="#475569" />
      <path d="M92 16 L100 40 L90 56 L108 72 L100 94" stroke="#1e293b" strokeWidth="3" fill="none" />
    </svg>
    <div className="tm-scan absolute inset-x-6 top-2 h-0.5 rounded bg-emerald-300 shadow-[0_0_14px_3px_rgba(52,211,153,0.8)]" />
  </div>
)

export function Modules({ live, onOpen }: { live: LiveData; onOpen: Open }) {
  const mean = live.ndviQ.data?.interpretation.mean_ndvi
  const osm = osmTotal(live.amenityQ.data)
  const cards: {
    icon: ReactNode; tag: string; title: string; art: ReactNode; tab: WsTab; bullets: string[]; metrics: [string, string][]
  }[] = [
    { icon: <Leaf size={18} />, tag: 'Agriculture', title: 'Agriculture Intelligence', art: <AgriArt />, tab: 'overview',
      bullets: ['Sentinel-2 imagery and NDVI analysis', 'NASA POWER weather intelligence', 'Crop risk scoring from vegetation and weather'],
      metrics: [['Mean NDVI', mean != null ? mean.toFixed(3) : '…'], ['Pixels processed', '49.3M']] },
    { icon: <Building2 size={18} />, tag: 'Urban', title: 'Urban Infrastructure Intelligence', art: <UrbanArt />, tab: 'map',
      bullets: ['OpenStreetMap amenity and infrastructure mapping', 'Proximity search with metre-accurate distances', 'Accessibility score for any location'],
      metrics: [['Mapped features', osm != null ? osm.toLocaleString() : '…'], ['Amenity types', '15']] },
    { icon: <Factory size={18} />, tag: 'Manufacturing', title: 'Manufacturing Intelligence', art: <MfgArt />, tab: 'manufacturing',
      bullets: ['ResNet50 feature extraction', 'PCA anomaly detection, no defect labels needed', 'Risk level and recommendation per image'],
      metrics: [['Training images', '20'], ['PCA components', '10']] },
  ]
  return (
    <section id="solutions" className="scroll-mt-20 px-5 py-24 md:px-8">
      <div className="mx-auto max-w-7xl">
        <Heading eyebrow="Solutions" title={<>Three intelligence <span className="tm-gradient-text">modules</span></>}
          sub="Each module is built on shared engines, so new industries plug in without rebuilding the platform." />
        <div className="grid gap-6 lg:grid-cols-3">
          {cards.map((c, i) => (
            <Reveal key={c.title} delay={i * 120}>
              <Tilt>
                <article className="tm-card flex h-full flex-col overflow-hidden">
                  <div className="relative h-44 bg-gradient-to-br from-[#0b1220] to-[#14243a] p-4">
                    <span className="absolute left-4 top-4 z-10 flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-emerald-200">{c.icon}{c.tag}</span>
                    <div className="h-full pt-5">{c.art}</div>
                    <span className="absolute bottom-2 right-3 text-[10px] text-slate-500">Illustration</span>
                  </div>
                  <div className="flex flex-1 flex-col p-6">
                    <h3 className="tm-display text-2xl">{c.title}</h3>
                    <ul className="mt-4 space-y-2 text-sm text-slate-600">
                      {c.bullets.map(b => <li key={b} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />{b}</li>)}
                    </ul>
                    <div className="mt-5 grid grid-cols-2 gap-3">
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
      </div>
    </section>
  )
}

const STAGES = [
  { t: 'PDF ingestion', d: 'Reports are parsed to text with PyMuPDF.' },
  { t: 'Chunking', d: 'Text is split into overlapping passages (230 indexed so far).' },
  { t: 'Embedding', d: 'Each passage becomes a vector for semantic search.' },
  { t: 'Retrieval', d: 'The agent fetches the passages closest to your question.' },
  { t: 'Grounded answer', d: 'Gemini answers using those passages, with the source file named.' },
]

export function DocIntel({ onOpen }: { onOpen: Open }) {
  const [s, setS] = useState(0)
  const asks = [
    'What does NDVI tell us about vegetation health?',
    'How is NDVI used to monitor crops?',
    'What do the indexed reports say about climate risks to agriculture?',
  ]
  return (
    <section id="documents" className="scroll-mt-20 bg-white px-5 py-24 md:px-8">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">Document intelligence</p>
          <h2 className="tm-display mt-3 text-4xl md:text-6xl">Ask your documents, <span className="tm-gradient-text">get sourced answers</span></h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">
            Retrieval-Augmented Generation connects the agent to indexed reports, so answers come from documents rather than guesses.
          </p>
          <p className="mt-3 max-w-xl rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            Documents are indexed in advance. Uploading your own PDFs is not available yet.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {asks.map(q => (
              <button key={q} onClick={() => onOpen('agent', q)}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-left text-sm transition hover:border-emerald-400 hover:bg-emerald-50">
                <Sparkles size={13} className="text-emerald-500" />{q}
              </button>
            ))}
          </div>
        </Reveal>
        <Reveal delay={150}>
          <div className="rounded-3xl bg-gradient-to-br from-[#0b1220] to-[#14243a] p-6 text-white shadow-2xl">
            <div className="mb-4 flex items-center gap-2 text-sm text-emerald-200"><FileText size={16} />Pipeline (click a stage)</div>
            <div className="space-y-2">
              {STAGES.map((st, i) => (
                <button key={st.t} onClick={() => setS(i)}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    s === i ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}>
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${s === i ? 'bg-emerald-400 text-[#04201a]' : 'bg-white/10'}`}>{i + 1}</span>
                  <span><span className="block text-sm font-medium">{st.t}</span>
                    {s === i && <span className="mt-1 block text-sm text-slate-300">{st.d}</span>}</span>
                </button>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

const STEPS = [
  { icon: <Layers size={22} />, t: 'Collect real-world data', d: 'OpenStreetMap, NASA POWER, Sentinel-2 and PDF reports are ingested with retries and metadata tracking.' },
  { icon: <ScanSearch size={22} />, t: 'Process geospatial and visual information', d: 'UTM-projected distances, NDVI from the red and near-infrared bands, and ResNet50 image features.' },
  { icon: <Brain size={22} />, t: 'Apply AI intelligence', d: 'A LangGraph agent chooses among seven tools, and RAG grounds answers in documents.' },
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

const STACK = ['Python', 'TypeScript', 'React', 'Vite', 'Tailwind CSS', 'FastAPI', 'LangGraph', 'PyTorch', 'FAISS', 'GeoPandas',
  'Rasterio', 'MapLibre GL', 'Gemini', 'OpenStreetMap', 'NASA POWER', 'Sentinel-2']

export function StackAbout() {
  return (
    <section id="about" className="scroll-mt-20 bg-white px-5 py-24 md:px-8">
      <div className="mx-auto max-w-6xl">
        <Heading eyebrow="About" title={<>Built on <span className="tm-gradient-text">real data</span></>}
          sub="TerraMind is a portfolio project that integrates data engineering, geospatial analysis, computer vision and agentic AI in one platform." />
        <div className="mb-12 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { v: 6253, d: 0, s: '', l: 'OSM features mapped' },
            { v: 49.3, d: 1, s: 'M', l: 'satellite pixels processed' },
            { v: 54, d: 0, s: '', l: 'automated tests' },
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
        <div className="flex flex-wrap justify-center gap-2.5">
          {STACK.map(t => (
            <span key={t} className="rounded-full border border-slate-200 bg-[#f5f8f7] px-4 py-2 text-sm font-medium text-slate-700 transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-50">{t}</span>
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
          <button onClick={() => onOpen('overview')} className="tm-btn-primary flex items-center gap-2 px-7 py-3.5 text-sm">Explore TerraMind <ArrowRight size={16} /></button>
          <a href="https://github.com/madhumardoor/terramind" target="_blank" rel="noreferrer" className="tm-btn-ghost flex items-center gap-2 px-7 py-3.5 text-sm">
            <CodeXml size={16} />View GitHub Repository
          </a>
        </div>
      </Reveal>
    </section>
  )
}

export function Footer({ onNavigate }: { onNavigate: (id: string) => void }) {
  const links = [['platform', 'Live workspace'], ['solutions', 'Solutions'], ['technology', 'Technology'], ['how-it-works', 'How it works'], ['about', 'About']]
  return (
    <footer className="bg-[#080e1a] px-5 py-12 text-slate-400 md:px-8">
      <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-3">
        <div>
          <div className="tm-display text-2xl text-white">TerraMind</div>
          <p className="mt-2 max-w-xs text-sm">Geospatial, satellite, vision and document intelligence for Bengaluru, Karnataka.</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {links.map(([id, l]) => <button key={id} onClick={() => onNavigate(id)} className="hover:text-white">{l}</button>)}
        </div>
        <p className="text-xs leading-relaxed">
          Map data © OpenStreetMap contributors (ODbL). Weather: NASA POWER. Contains modified Copernicus Sentinel data.
          Built by Madhu. Source on GitHub.
        </p>
      </div>
    </footer>
  )
}