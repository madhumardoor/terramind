import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Cloud, Database, Factory, LayoutDashboard, Leaf, Loader2, Map as MapIcon, MapPin, Moon, Search, Sun, X } from 'lucide-react'
import { StatCard } from '../components/StatCard'
import { SlideOver } from '../components/SlideOver'
import { ManufacturingPanel } from '../components/ManufacturingPanel'
import type { AskRequest, MapJump } from '../components/AgentChat'
import { DEFAULT_CENTER, type MapState } from '../mapTypes'
import { osmTotal, type LiveData } from './liveData'
import './theme.css'


const MapPanel = lazy(() => import('../components/MapPanel').then(m => ({ default: m.MapPanel })))
const AgentChat = lazy(() => import('../components/AgentChat').then(m => ({ default: m.AgentChat })))
const NdviDonut = lazy(() => import('../components/Charts').then(m => ({ default: m.NdviDonut })))
const AmenityBars = lazy(() => import('../components/Charts').then(m => ({ default: m.AmenityBars })))

export type WsTab = 'overview' | 'map' | 'agent' | 'manufacturing' | 'data'

const TABS: { id: WsTab; label: string; icon: typeof Leaf }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'manufacturing', label: 'Manufacturing', icon: Factory },
  { id: 'data', label: 'Data', icon: Database },
]

const PROMPTS = [
  'Explain this vegetation score',
  'Which areas need irrigation?',
  'Hospital coverage within 5 km',
  'Summarise agricultural risks',
]

const NEUTRAL = '#a3a3a3' // icons and card accents stay grey so the page is strictly black and white
const ndviLabel = (m: number) => (m > 0.4 ? 'Good' : m > 0.2 ? 'Moderate' : 'Poor')

const Skeleton = ({ className = '' }: { className?: string }) => (
  <div className={`animate-pulse rounded-xl bg-slate-700/40 ${className}`} />
)
const Fallback = ({ label }: { label: string }) => (
  <div className="grid h-full min-h-[300px] place-items-center text-sm text-slate-300">
    <span className="flex items-center gap-2"><Loader2 size={16} className="animate-spin text-emerald-300" />{label}</span>
  </div>
)
const Card = ({ title, icon, right, className = '', children }: {
  title: string; icon: React.ReactNode; right?: string; className?: string; children: React.ReactNode
}) => (
  <section className={`rounded-2xl border border-white/10 bg-white/5 p-4 ${className}`}>
    <div className="mb-4 flex items-center gap-2 text-sm font-medium text-white">
      {icon}{title}<span className="ml-auto text-xs font-normal text-slate-400">{right}</span>
    </div>
    {children}
  </section>
)

export function Workspace({ live, tab, setTab, ask, onAsk, theme, onToggleTheme, focus }: {
  focus?: 'agriculture' | 'urban'
  live: LiveData
  tab: WsTab
  setTab: (t: WsTab) => void
  ask: AskRequest | null
  onAsk: (q: string) => void
  theme: 'dark' | 'light'
  onToggleTheme: () => void
}) {
  const { ndviQ, weatherQ, amenityQ, catalogueQ } = live
  const ndvi = ndviQ.data
  const weather = weatherQ.data
  const amenity = amenityQ.data
  const catalogue = catalogueQ.data ?? []
  const mean = ndvi?.interpretation.mean_ndvi
  const total = osmTotal(amenity)

  const [visited, setVisited] = useState<Set<WsTab>>(new Set(['overview']))
  useEffect(() => { setVisited(v => (v.has(tab) ? v : new Set(v).add(tab))) }, [tab])

  // The assistant is a side panel docked on the right (a drawer on phones), not a tab.
  // Anything that asks for the 'agent' tab opens the panel and leaves the current page alone.
  const [assistantOpen, setAssistantOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024)
  const [assistantSeen, setAssistantSeen] = useState(assistantOpen)
  const lastTab = useRef<WsTab>('overview')
  useEffect(() => {
    if (tab === 'agent') { setAssistantOpen(true); setTab(lastTab.current) }
    else lastTab.current = tab
  }, [tab, setTab])
  useEffect(() => { if (assistantOpen) setAssistantSeen(true) }, [assistantOpen])

  const [mapState, setMapState] = useState<MapState>({ amenityTypes: ['hospital'], center: DEFAULT_CENTER, radiusM: 5000 })
  const [detail, setDetail] = useState<null | 'veg' | 'weather'>(null)
  const [filter, setFilter] = useState('')

  const basicTypes = useMemo(
    () => (amenity ? Object.entries(amenity).sort((a, b) => b[1] - a[1]).map(([k]) => k) : undefined),
    [amenity],
  )
  const showType = (t: string) => { setMapState(s => ({ ...s, amenityTypes: [t] })); setTab('map') }
  const showOnMap = (j: MapJump) => {
    setMapState(s => ({ ...s, ...(j.amenityType && { amenityTypes: [j.amenityType] }), ...(j.center && { center: j.center }), ...(j.radiusM && { radiusM: j.radiusM }), focus: j.focusName }))
    setTab('map')
  }
  // the map follows the chat, but only while the map is the screen being looked at
  const autoMap = (j: MapJump) => {
    if (tab !== 'map') return
    setMapState(s => ({
      ...s,
      ...(j.amenityType && { amenityTypes: [j.amenityType] }),
      ...(j.center && { center: j.center }),
      ...(j.radiusM && { radiusM: j.radiusM }),
      focus: j.focusName,
    }))
  }
  const rows = catalogue.filter(d => `${d.dataset_name} ${d.industry}`.toLowerCase().includes(filter.toLowerCase()))
  const waking = !ndvi && ndviQ.pending
  // a topic screen shows only what belongs to that topic
  const farm = focus !== 'urban'
  const city = focus !== 'agriculture'
  const tabs = TABS.filter(t => !focus || (focus === 'urban' ? t.id === 'overview' || t.id === 'map' : false))
  const prompts = PROMPTS.filter(p => !focus || (focus === 'urban') === p.startsWith('Hospital'))

  return (
    <div id="workspace" data-theme={theme} className="tm-ws scroll-mt-24 overflow-clip rounded-3xl border border-white/10 bg-[#0b1220] text-slate-200 shadow-2xl shadow-black/50">
      <div className="flex items-center gap-3 border-b border-white/10 bg-[#0e1a2e] px-4 py-3">
        <span className="flex gap-1.5"><i className="h-3 w-3 rounded-full bg-red-400/80" /><i className="h-3 w-3 rounded-full bg-amber-400/80" /><i className="h-3 w-3 rounded-full bg-emerald-400/80" /></span>
        <span className="ml-2 hidden text-xs text-slate-400 sm:block">KSHITVA · live workspace</span>
        <button onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="ml-auto flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300 transition hover:text-white">
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}{theme === 'dark' ? 'Light' : 'Dark'}
        </button>
        <span className="flex items-center gap-2 text-xs text-slate-400">
          <span className={`h-2 w-2 rounded-full ${ndvi ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`} />
          {ndvi ? 'Connected to live data' : waking ? 'Waking the server, up to a minute…' : 'Backend not reachable'}
        </span>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-white/10 bg-[#0e1a2e]/60 p-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm transition ${
              tab === id
                ? 'bg-gradient-to-r from-emerald-500/25 to-teal-500/15 text-white shadow-[inset_0_0_0_1px_rgba(52,211,153,0.4)]'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
            <Icon size={16} />{label}
          </button>
        ))}
        <button onClick={() => setAssistantOpen(o => !o)} aria-pressed={assistantOpen}
          className={`ml-auto flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm transition ${
            assistantOpen
              ? 'bg-gradient-to-r from-emerald-500/25 to-teal-500/15 text-white shadow-[inset_0_0_0_1px_rgba(52,211,153,0.4)]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}>
          Kshitva AI
        </button>
      </div>

      <div className="flex">
      <div className="min-w-0 flex-1">

      <div className="p-4 md:p-6">
        {tab === 'overview' && (
          <div key="overview" className="fade-up space-y-5">
            <p className="text-sm text-slate-400">
              Ask Kshitva AI:{' '}
              {prompts.map((q, i) => (
                <span key={q}>
                  <button onClick={() => onAsk(q)} className="text-slate-200 underline decoration-slate-600 underline-offset-4 hover:decoration-slate-200">{q}</button>
                  {i < prompts.length - 1 && <span className="mx-2 text-slate-600">·</span>}
                </span>
              ))}
            </p>

            <div className="grid grid-cols-2 gap-4 2xl:grid-cols-4">
{farm && (<>
              <StatCard icon={<Leaf size={18} />} title="Vegetation Health" colour={NEUTRAL} loading={ndviQ.pending && !ndvi}
                text={mean != null ? ndviLabel(mean) : '—'} sub={mean != null ? `Index ${mean.toFixed(3)} · details` : undefined}
                onClick={() => setDetail('veg')} />
              <StatCard icon={<Cloud size={18} />} title="Temperature" colour={NEUTRAL} delay={60} loading={weatherQ.pending && !weather}
                value={weather?.mean_temperature_c ?? null} format={n => `${n.toFixed(1)}°C`}
                sub={weather ? `Rain ${weather.precipitation_mm_day?.toFixed(1)} mm/day · details` : undefined}
                onClick={() => setDetail('weather')} />
</>)}
{city && (<>
              <StatCard icon={<MapPin size={18} />} title="Places Mapped" colour={NEUTRAL} delay={120} loading={amenityQ.pending && !amenity}
                value={total} sub={amenity ? `${Object.keys(amenity).length} kinds of places · open map` : undefined}
                onClick={() => setTab('map')} />
</>)}
{city && !focus && (<>
              <StatCard icon={<Database size={18} />} title="Datasets" colour={NEUTRAL} delay={180} loading={catalogueQ.pending && !catalogueQ.data}
                value={catalogue.length} sub="in catalogue · view" onClick={() => setTab('data')} />
</>)}
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              {farm && (<>
{ndvi ? (
                <Card title="Land Cover" icon={<Leaf size={16} />} right="Satellite">
                  <Suspense fallback={<Skeleton className="h-44" />}><NdviDonut ndvi={ndvi} /></Suspense>
                </Card>
              ) : <Skeleton className="h-56" />}
              {weather ? (
                <Card title="Weather" icon={<Cloud size={16} />} right="Last 30 days · click for details">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    {[
                      ['Max', `${weather.max_temperature_c?.toFixed(1)}°C`],
                      ['Min', `${weather.min_temperature_c?.toFixed(1)}°C`],
                      ['Humidity', `${weather.relative_humidity_pct?.toFixed(0)}%`],
                      ['Wind', `${weather.wind_speed_ms?.toFixed(1)} m/s`],
                    ].map(([l, v]) => (
                      <button key={l} onClick={() => setDetail('weather')}
                        className="rounded-xl border border-white/10 bg-white/5 p-3 text-left transition hover:border-sky-400/50">
                        <div className="mb-1 text-xs text-slate-400">{l}</div>
                        <div className="text-lg font-semibold tabular-nums text-white">{v}</div>
                      </button>
                    ))}
                  </div>
                </Card>
              ) : <Skeleton className="h-56" />}
</>)}
{city && (<>
{amenity ? (
                <Card title="Amenities in Bengaluru" icon={<MapPin size={16} />} right="click a bar to see it on the map" className="lg:col-span-2">
                  <Suspense fallback={<Skeleton className="h-64" />}><AmenityBars counts={amenity} onPick={showType} /></Suspense>
                </Card>
              ) : <Skeleton className="h-64 lg:col-span-2" />}
</>)}
            </div>
          </div>
        )}

        {visited.has('map') && (
          <div className={`tm-map h-[640px] ${tab === 'map' ? 'fade-up' : 'hidden'}`}>
            <Suspense fallback={<Fallback label="Loading map…" />}>
              <MapPanel state={mapState} onChange={p => setMapState(s => ({ ...s, ...p }))} basicTypes={basicTypes} />
            </Suspense>
          </div>
        )}

        {tab === 'manufacturing' && (
          <div key="mfg" className="fade-up">
            <p className="mb-4 text-xs text-slate-400">Upload a product photo to check it for visible cracks and damage. It can be wrong or unsure, so have a person confirm anything important.</p>
            <ManufacturingPanel />
          </div>
        )}

        {tab === 'data' && (
          <div key="data" className="fade-up">
            <div className="relative mb-3">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter datasets…"
                className="w-full rounded-xl border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-400" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-400">
                  <tr><th className="py-2 pr-4">Dataset</th><th className="pr-4">Industry</th><th className="pr-4 text-right">Records</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {rows.map(d => (
                    <tr key={d.dataset_id} className="border-t border-white/10 hover:bg-white/5">
                      <td className="py-2.5 pr-4 text-slate-200">{d.dataset_name}</td>
                      <td className="pr-4 capitalize text-slate-400">{d.industry}</td>
                      <td className="pr-4 text-right tabular-nums text-slate-300">{d.record_count?.toLocaleString()}</td>
                      <td><span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-slate-300">{d.processing_status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && <div className="py-6 text-center text-sm text-slate-400">{catalogueQ.pending ? 'Loading…' : 'No datasets match.'}</div>}
            </div>
          </div>
        )}
      </div>
      </div>

      {assistantSeen && (
        <aside data-theme="light" className={`tm-assistant ${assistantOpen
          ? 'fixed inset-x-0 bottom-0 top-16 z-[60] flex flex-col bg-[#0b1220] lg:static lg:inset-auto lg:z-auto lg:sticky lg:top-24 lg:h-[calc(100vh-6.5rem)] lg:self-start lg:w-[440px] xl:w-[420px]'
          : 'hidden'} shrink-0 border-white/10 lg:border-l`}>
          <div className="flex items-center border-b border-neutral-200 bg-neutral-100 px-4 py-2.5 text-sm font-medium text-neutral-900">
            Kshitva AI
            <button onClick={() => setAssistantOpen(false)} aria-label="Close Kshitva AI"
              className="ml-auto rounded p-1 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900"><X size={15} /></button>
          </div>
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0 [&>div]:min-h-0">
              <Suspense fallback={<Fallback label="Loading Kshitva AI…" />}>
                <AgentChat onShowOnMap={showOnMap} onAutoMap={autoMap} ask={ask} variant="panel" />
              </Suspense>
            </div>
          </div>
        </aside>
      )}
      </div>

      {!assistantOpen && (
        <button onClick={() => setAssistantOpen(true)}
          className="tm-fab fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium shadow-xl lg:hidden">
          Kshitva AI
        </button>
      )}

      <SlideOver open={detail !== null} onClose={() => setDetail(null)} title={detail === 'veg' ? 'Vegetation health' : 'Weather summary'}>
        {detail === 'veg' && ndvi && (
          <div className="space-y-3 text-sm text-slate-300">
            <p>Mean NDVI is <b>{ndvi.interpretation.mean_ndvi.toFixed(3)}</b> ({ndviLabel(ndvi.interpretation.mean_ndvi)}). NDVI runs from -1 to 1, and values above 0.4 indicate healthy vegetation. Bengaluru reads low because most of the scene is built-up land.</p>
            {Object.entries(ndvi.statistics.class_coverage).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-white/10 py-1"><span>{k.replace(/_/g, ' ')}</span><span>{Number(v).toFixed(1)}%</span></div>
            ))}
            <p className="text-xs text-slate-500">Source: Sentinel-2, modified Copernicus data.</p>
          </div>
        )}
        {detail === 'weather' && weather && (
          <div className="space-y-2 text-sm text-slate-300">
            {[
              ['Mean temperature', `${weather.mean_temperature_c?.toFixed(1)} °C`],
              ['Rainfall', `${weather.precipitation_mm_day?.toFixed(1)} mm/day`],
              ['Humidity', `${weather.relative_humidity_pct?.toFixed(0)} %`],
              ['Wind', `${weather.wind_speed_ms?.toFixed(1)} m/s`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-white/10 py-1"><span>{k}</span><span>{v}</span></div>
            ))}
            <p className="pt-2 text-xs text-slate-500">Source: NASA POWER, 30-day average.</p>
          </div>
        )}
      </SlideOver>
    </div>
  )
}
