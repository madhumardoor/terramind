import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  Bot, Cloud, Command, Database, Droplets, Factory, Leaf, LayoutDashboard, Loader2,
  Map as MapIcon, MapPin, PanelLeft, Search, Sparkles, Wind,
} from 'lucide-react'
import {
  fetchCatalogue, fetchHealth, fetchAmenitySummary, fetchNdvi, fetchWeather,
} from './api'
import { StatCard } from './components/StatCard'
import { GoalSlides } from './components/GoalSlides'
import { SlideOver } from './components/SlideOver'
import { ManufacturingPanel } from './components/ManufacturingPanel'
import { DEFAULT_CENTER, type MapState } from './mapTypes'
import { usePersisted } from './usePersisted'
import type { AskRequest, MapJump } from './components/AgentChat'

// Heavy tabs are code-split: the Overview paints without downloading MapLibre / markdown.
const loadMap = () => import('./components/MapPanel')
const loadAgent = () => import('./components/AgentChat')
const MapPanel = lazy(() => loadMap().then(m => ({ default: m.MapPanel })))
const AgentChat = lazy(() => loadAgent().then(m => ({ default: m.AgentChat })))
// charts (recharts) load after the first paint, behind skeletons
const NdviDonut = lazy(() => import('./components/Charts').then(m => ({ default: m.NdviDonut })))
const AmenityBars = lazy(() => import('./components/Charts').then(m => ({ default: m.AmenityBars })))
const preload: Partial<Record<string, () => void>> = { map: () => void loadMap(), agent: () => void loadAgent() }

function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-slate-700/40 ${className}`} />
}
const PanelFallback = ({ label }: { label: string }) => (
  <div className="h-full min-h-[480px] rounded-2xl border border-edge bg-panel/60 grid place-items-center text-slate-300 text-sm gap-2">
    <span className="flex items-center gap-2"><Loader2 size={16} className="animate-spin text-indigo-300" />{label}</span>
  </div>
)
import { CommandPalette } from './components/CommandPalette'

type Tab = 'overview' | 'map' | 'agent' | 'manufacturing' | 'data'

const TABS: { id: Tab; label: string; icon: typeof Leaf }[] = [
  { id: 'overview',      label: 'Overview',      icon: LayoutDashboard },
  { id: 'map',           label: 'Map',           icon: MapIcon },
  { id: 'agent',         label: 'AI Agent',      icon: Bot },
  { id: 'manufacturing', label: 'Manufacturing', icon: Factory },
  { id: 'data',          label: 'Data',          icon: Database },
]

const ndviColour = (m: number) => (m > 0.4 ? '#22c55e' : m > 0.2 ? '#eab308' : '#ef4444')
const ndviLabel  = (m: number) => (m > 0.4 ? 'Good' : m > 0.2 ? 'Moderate' : 'Poor')

function Panel({ title, icon, right, children, className = '' }: {
  title: string; icon: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string
}) {
  return (
    <section className={`fade-up spotlight bg-panel/70 backdrop-blur rounded-2xl border border-edge p-4 ${className}`}>
      <div className="flex items-center gap-2 mb-4">
        {icon}
        <h2 className="text-sm font-medium">{title}</h2>
        <span className="ml-auto text-xs text-slate-400">{right}</span>
      </div>
      {children}
    </section>
  )
}

export default function App() {
  const [tab, setTab] = useState<Tab>('overview')
  const [collapsed, setCollapsed] = useState(false)
  const [online, setOnline] = useState<boolean | null>(null)
  const [detail, setDetail] = useState<null | 'veg' | 'weather'>(null)

  const ndviQ = usePersisted('ndvi', () => fetchNdvi().then(r => r.data))
  const weatherQ = usePersisted('weather', () => fetchWeather().then(r => r.data.weather_analysis as Record<string, number>))
  const amenityQ = usePersisted('amenity', () => fetchAmenitySummary().then(r => r.data.amenity_counts as Record<string, number>))
  const catalogueQ = usePersisted('catalogue', () => fetchCatalogue().then(r => r.data.datasets))
  const ndvi = ndviQ.data
  const weather = weatherQ.data
  const amenity = amenityQ.data
  const catalogue = catalogueQ.data ?? []
  const [filter, setFilter] = useState('')

  const [mapState, setMapState] = useState<MapState>({ amenityTypes: ['hospital'], center: DEFAULT_CENTER, radiusM: 5000 })
  const patchMap = (p: Partial<MapState>) => setMapState(s => ({ ...s, ...p }))

  // warm the heavy chunks while the browser is idle so tab switches feel instant
  useEffect(() => {
    const id = window.setTimeout(() => { preload.map?.(); preload.agent?.() }, 1200)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    const ping = () => fetchHealth().then(() => setOnline(true)).catch(() => setOnline(false))
    ping()
    const id = setInterval(ping, 30000)
    return () => clearInterval(id)
  }, [])

  // tabs are mounted on first visit and then kept alive (chat history + map state survive tab switches)
  const [visited, setVisited] = useState<Set<Tab>>(new Set(['overview']))
  const go = (t: Tab) => { setTab(t); setVisited(v => (v.has(t) ? v : new Set(v).add(t))) }

  const [ask, setAsk] = useState<AskRequest | null>(null)
  const askAgent = (q: string) => { setAsk({ id: Date.now(), q }); go('agent') }

  const [paletteOpen, setPaletteOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(o => !o) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // cursor spotlight on any .spotlight element
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('.spotlight')
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - r.left}px`)
      el.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  const goMap = (p: Partial<MapState>) => { patchMap(p); go('map') }
  const showOnMap = (j: MapJump) =>
    goMap({ ...(j.amenityType && { amenityTypes: [j.amenityType] }), ...(j.radiusM && { radiusM: j.radiusM }) })

  const osmTotal = useMemo(() => (amenity ? Object.values(amenity).reduce((a, b) => a + b, 0) : null), [amenity])
  const basicTypes = useMemo(
    () => (amenity ? Object.entries(amenity).sort((a, b) => b[1] - a[1]).map(([k]) => k) : undefined),
    [amenity],
  )
  const rows = catalogue.filter(d => `${d.dataset_name} ${d.industry}`.toLowerCase().includes(filter.toLowerCase()))
  const mean = ndvi?.interpretation.mean_ndvi

  return (
    <div className="relative h-full flex flex-col md:flex-row text-slate-200">
      <div className="aurora"><i /><i /><i /></div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)}
        actions={{ ask: askAgent, go, showType: t => goMap({ amenityTypes: [t] }) }} />

      {/* Sidebar (desktop) */}
      <aside className={`relative z-10 hidden md:flex flex-col shrink-0 border-r border-edge bg-ink/60 backdrop-blur transition-all duration-300 ${collapsed ? 'w-[68px]' : 'w-56'}`}>
        <div className="h-14 px-4 flex items-center gap-3 border-b border-edge">
          <span className="relative shrink-0 h-8 w-8 rounded-xl bg-gradient-to-br from-indigo-500 via-fuchsia-500 to-emerald-400 grid place-items-center shadow-lg shadow-fuchsia-500/30">
            <Sparkles size={16} className="text-white" />
          </span>
          {!collapsed && <span className="font-bold ai-text">TerraMind AI</span>}
        </div>
        <nav className="p-2 space-y-1 flex-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)} onMouseEnter={() => preload[id]?.()} title={label}
              className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                tab === id ? 'bg-gradient-to-r from-indigo-500/25 to-fuchsia-500/15 text-white shadow-[inset_0_0_0_1px_rgba(129,140,248,0.35)]' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'}`}>
              <Icon size={18} className="shrink-0" />
              {!collapsed && label}
            </button>
          ))}
        </nav>
        <button onClick={() => setCollapsed(c => !c)}
          className="m-2 p-2.5 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-slate-200 flex items-center gap-3 text-sm">
          <PanelLeft size={18} className="shrink-0" />{!collapsed && 'Collapse'}
        </button>
      </aside>

      <div className="relative z-10 flex-1 min-w-0 flex flex-col min-h-0">
        <header className="h-14 shrink-0 px-5 border-b border-edge flex items-center gap-3">
          <h1 className="font-semibold capitalize">{TABS.find(t => t.id === tab)?.label}</h1>
          <button onClick={() => setPaletteOpen(true)}
            className="ml-auto sm:ml-6 flex items-center gap-2 rounded-xl border border-edge bg-slate-900/60 hover:border-indigo-400/60 px-3 py-1.5 text-sm text-slate-400 transition sm:w-72">
            <Sparkles size={14} className="text-fuchsia-400" />
            <span className="flex-1 text-left hidden sm:inline">Ask TerraMind anything…</span>
            <kbd className="hidden sm:flex items-center gap-0.5 text-[10px] border border-edge rounded px-1.5 py-0.5"><Command size={10} />K</kbd>
          </button>
          <div className="ml-auto hidden md:flex items-center gap-2 text-xs text-slate-400">
            <span className={`w-2 h-2 rounded-full ${online === null ? 'bg-slate-500' : online ? 'bg-green-400 animate-pulse' : 'bg-red-500'}`} />
            {online === false ? 'Backend offline' : 'Bengaluru, Karnataka'}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-7xl mx-auto">
            {tab === 'overview' && (
              <div className="space-y-6">
                <GoalSlides onGo={t => go(t as Tab)} />

                <div className="fade-up ai-border rounded-2xl p-px">
                  <div className="rounded-[15px] bg-ink/90 backdrop-blur p-5 md:p-6">
                    <div className="flex items-center gap-2 text-xs text-indigo-300 mb-2">
                      <Sparkles size={13} /> AI snapshot · Bengaluru
                    </div>
                    <p className="text-lg md:text-xl font-semibold leading-snug text-white">
                      {mean == null && weather == null && osmTotal == null && <span className="text-slate-300">Gathering live data for Bengaluru…</span>}
                      {mean != null ? <>Vegetation is <span style={{ color: ndviColour(mean) }}>{ndviLabel(mean).toLowerCase()}</span> (NDVI {mean.toFixed(2)})</> : 'Platform ready'}
                      {weather?.mean_temperature_c != null && <>, around <span className="text-sky-300">{weather.mean_temperature_c.toFixed(1)}°C</span></>}
                      {osmTotal != null && <>, with <span className="text-violet-300">{osmTotal.toLocaleString()}</span> mapped features.</>}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-4">
                      {['Explain this vegetation score', 'Which areas need irrigation?', 'Hospital coverage within 5 km', 'Summarise agricultural risks'].map(q => (
                        <button key={q} onClick={() => askAgent(q)}
                          className="text-sm rounded-full border border-edge bg-slate-900/70 hover:bg-indigo-500/15 hover:border-indigo-400/60 px-3 py-1.5 text-slate-300 transition flex items-center gap-1.5">
                          <Sparkles size={12} className="text-fuchsia-400" />{q}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                  <StatCard icon={<Leaf size={18} />} title="Vegetation Health" colour={mean != null ? ndviColour(mean) : '#3b82f6'} loading={ndviQ.pending && !ndvi}
                    text={mean != null ? ndviLabel(mean) : '—'} sub={mean != null ? `NDVI ${mean.toFixed(3)} · details` : undefined}
                    onClick={() => setDetail('veg')} />
                  <StatCard icon={<Cloud size={18} />} title="Temperature" colour="#38bdf8" delay={60} loading={weatherQ.pending && !weather}
                    value={weather?.mean_temperature_c ?? null} format={n => `${n.toFixed(1)}°C`}
                    sub={weather ? `Rain ${weather.precipitation_mm_day?.toFixed(1)} mm/day · details` : undefined}
                    onClick={() => setDetail('weather')} />
                  <StatCard icon={<MapPin size={18} />} title="OSM Features" colour="#a78bfa" delay={120} loading={amenityQ.pending && !amenity}
                    value={osmTotal} sub={amenity ? `${Object.keys(amenity).length} amenity types · open map` : undefined}
                    onClick={() => go('map')} />
                  <StatCard icon={<Database size={18} />} title="Datasets" colour="#fb923c" delay={180} loading={catalogueQ.pending && !catalogueQ.data}
                    value={catalogue.length} sub="in catalogue · view" onClick={() => go('data')} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {ndvi ? (
                    <Panel title="NDVI Land Cover" icon={<Leaf size={16} className="text-green-400" />} right="Sentinel-2">
                      <Suspense fallback={<Skeleton className="h-44" />}><NdviDonut ndvi={ndvi} /></Suspense>
                    </Panel>
                  ) : ndviQ.pending && <Skeleton className="h-52" />}
                  {weather ? (
                    <Panel title="Weather" icon={<Cloud size={16} className="text-sky-400" />} right="NASA POWER">
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        {[
                          { l: 'Max', v: `${weather.max_temperature_c?.toFixed(1)}°C`, i: <Cloud size={14} /> },
                          { l: 'Min', v: `${weather.min_temperature_c?.toFixed(1)}°C`, i: <Cloud size={14} /> },
                          { l: 'Humidity', v: `${weather.relative_humidity_pct?.toFixed(0)}%`, i: <Droplets size={14} /> },
                          { l: 'Wind', v: `${weather.wind_speed_ms?.toFixed(1)} m/s`, i: <Wind size={14} /> },
                        ].map(x => (
                          <div key={x.l} className="bg-slate-900/60 border border-edge rounded-xl p-3">
                            <div className="flex items-center gap-1.5 text-slate-400 text-xs mb-1">{x.i}{x.l}</div>
                            <div className="text-lg font-semibold tabular-nums">{x.v}</div>
                          </div>
                        ))}
                      </div>
                    </Panel>
                  ) : weatherQ.pending && <Skeleton className="h-52" />}
                  {amenity ? (
                    <Panel title="Amenities in Bengaluru" icon={<MapPin size={16} className="text-violet-400" />}
                      right="click a bar to see it on the map" className="lg:col-span-2">
                      <Suspense fallback={<Skeleton className="h-64" />}>
                        <AmenityBars counts={amenity} onPick={t => goMap({ amenityTypes: [t] })} />
                      </Suspense>
                    </Panel>
                  ) : amenityQ.pending && <Skeleton className="h-64 lg:col-span-2" />}
                </div>
              </div>
            )}

            {visited.has('map') && (
              <div className={`h-[calc(100vh-8.5rem)] min-h-[520px] ${tab === 'map' ? '' : 'hidden'}`}>
                <Suspense fallback={<PanelFallback label="Loading map…" />}>
                  <MapPanel state={mapState} onChange={patchMap} basicTypes={basicTypes} />
                </Suspense>
              </div>
            )}

            {visited.has('agent') && (
              <div className={`h-[calc(100vh-8.5rem)] min-h-[520px] max-w-4xl mx-auto ${tab === 'agent' ? '' : 'hidden'}`}>
                <Suspense fallback={<PanelFallback label="Loading agent…" />}>
                  <AgentChat onShowOnMap={showOnMap} ask={ask} />
                </Suspense>
              </div>
            )}

            {tab === 'manufacturing' && <ManufacturingPanel />}

            {tab === 'data' && (
              <Panel title="Data Catalogue" icon={<Database size={16} className="text-orange-400" />} right={`${rows.length} of ${catalogue.length}`}>
                <div className="relative mb-3">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter datasets…"
                    className="w-full bg-slate-900 border border-edge rounded-xl pl-9 pr-3 py-2 text-sm outline-none focus:border-orange-400" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs text-slate-400 text-left">
                      <tr><th className="py-2 pr-4">Dataset</th><th className="pr-4">Industry</th><th className="pr-4 text-right">Records</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {rows.map(d => (
                        <tr key={d.dataset_id} className="border-t border-edge hover:bg-slate-800/50">
                          <td className="py-2.5 pr-4 text-slate-200">{d.dataset_name}</td>
                          <td className="pr-4 text-slate-400 capitalize">{d.industry}</td>
                          <td className="pr-4 text-right tabular-nums text-slate-300">{d.record_count?.toLocaleString()}</td>
                          <td><span className="text-green-400 bg-green-400/10 rounded-full px-2 py-0.5 text-xs">{d.processing_status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {rows.length === 0 && (catalogueQ.pending
                    ? <div className="space-y-2 py-3"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" /></div>
                    : <div className="text-center text-slate-400 text-sm py-6">No datasets match.</div>)}
                </div>
              </Panel>
            )}

            <footer className="text-center text-xs text-slate-500 pt-8 pb-2">
              TerraMind AI · OSM © OpenStreetMap contributors (ODbL) · NASA POWER · Contains modified Copernicus Sentinel data
            </footer>
          </div>
        </main>

        {/* Bottom nav (mobile) */}
        <nav className="relative z-10 md:hidden shrink-0 grid grid-cols-5 border-t border-edge bg-ink">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)}
              className={`py-2.5 flex flex-col items-center gap-0.5 text-[11px] ${tab === id ? 'text-white' : 'text-slate-400'}`}>
              <Icon size={18} />{label}
            </button>
          ))}
        </nav>
      </div>

      <SlideOver
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail === 'veg' ? 'Vegetation health' : 'Weather summary'}
      >
        {detail === 'veg' && ndvi && (
          <div className="space-y-3 text-sm text-slate-300">
            <p>
              Mean NDVI is <b>{ndvi.interpretation.mean_ndvi.toFixed(3)}</b> ({ndviLabel(ndvi.interpretation.mean_ndvi)}).
              NDVI runs from -1 to 1, and values above 0.4 indicate healthy vegetation. Bengaluru reads low
              because most of the scene is built-up land.
            </p>
            {Object.entries(ndvi.statistics.class_coverage).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-edge py-1">
                <span>{k.replace(/_/g, ' ')}</span>
                <span>{Number(v).toFixed(1)}%</span>
              </div>
            ))}
            <p className="text-xs text-slate-500">Source: Sentinel-2, modified Copernicus data.</p>
          </div>
        )}
        {detail === 'weather' && weather && (
          <div className="space-y-2 text-sm text-slate-300">
            <div className="flex justify-between border-b border-edge py-1"><span>Mean temperature</span><span>{weather.mean_temperature_c?.toFixed(1)} °C</span></div>
            <div className="flex justify-between border-b border-edge py-1"><span>Rainfall</span><span>{weather.precipitation_mm_day?.toFixed(1)} mm/day</span></div>
            <div className="flex justify-between border-b border-edge py-1"><span>Humidity</span><span>{weather.relative_humidity_pct?.toFixed(0)} %</span></div>
            <div className="flex justify-between border-b border-edge py-1"><span>Wind</span><span>{weather.wind_speed_ms?.toFixed(1)} m/s</span></div>
            <p className="pt-2 text-xs text-slate-500">Source: NASA POWER, 30-day average.</p>
          </div>
        )}
      </SlideOver>
    </div>
  )
}