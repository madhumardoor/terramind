import { useState, useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  fetchNdvi, fetchWeather, fetchAmenitySummary,
  fetchCatalogue, queryAgent, fetchNearbyAmenities,
  type NdviStats, type AgentResponse, type CatalogueEntry
} from './api'
import {
  Leaf, Cloud, MapPin, Database,
  Bot, Send, Loader2, Activity
} from 'lucide-react'

// ── helpers ────────────────────────────────────────────────────────────────

function ndviColour(mean: number): string {
  if (mean > 0.4) return '#22c55e'
  if (mean > 0.2) return '#eab308'
  return '#ef4444'
}

function ndviLabel(mean: number): string {
  if (mean > 0.4) return 'Good'
  if (mean > 0.2) return 'Moderate'
  return 'Poor'
}

// ── sub-components ─────────────────────────────────────────────────────────

function StatCard({
  icon, title, value, sub, colour = '#3b82f6'
}: {
  icon: React.ReactNode
  title: string
  value: string
  sub?: string
  colour?: string
}) {
  return (
    <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
      <div className="flex items-center gap-2 mb-2">
        <span style={{ color: colour }}>{icon}</span>
        <span className="text-slate-400 text-sm">{title}</span>
      </div>
      <div className="text-2xl font-bold text-white">{value}</div>
      {sub && <div className="text-slate-400 text-xs mt-1">{sub}</div>}
    </div>
  )
}

// ── Map component ───────────────────────────────────────────────────────────

function MapPanel({ amenityType }: { amenityType: string }) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<maplibregl.Map | null>(null)
  const markers = useRef<maplibregl.Marker[]>([])

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return
    mapInstance.current = new maplibregl.Map({
      container: mapRef.current,
      style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
      center: [77.5946, 12.9716],
      zoom: 11,
    })
    mapInstance.current.addControl(new maplibregl.NavigationControl())
  }, [])

  useEffect(() => {
    if (!mapInstance.current) return

    // Clear previous markers
    markers.current.forEach(m => m.remove())
    markers.current = []

    if (!amenityType) return

    fetchNearbyAmenities(amenityType, 5000).then(res => {
      const features = res.data?.geojson?.features ?? []
      features.slice(0, 80).forEach((f: AmenityFeature) => {
        const [lng, lat] = f.geometry.coordinates
        const colour =
          amenityType === 'hospital' ? '#ef4444' :
          amenityType === 'school'   ? '#3b82f6' :
          amenityType === 'bank'     ? '#eab308' : '#8b5cf6'

        const el = document.createElement('div')
        el.style.cssText = `width:8px;height:8px;border-radius:50%;background:${colour};border:1.5px solid white;`

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([lng, lat])
          .setPopup(new maplibregl.Popup({ offset: 10 })
            .setHTML(`<strong>${f.properties.name}</strong><br/>${f.properties.amenity}`))
          .addTo(mapInstance.current!)

        markers.current.push(marker)
      })
    }).catch(() => {})
  }, [amenityType])

  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-700 flex items-center gap-2">
        <MapPin size={16} className="text-blue-400" />
        <span className="text-sm font-medium">Bengaluru — Interactive Map</span>
        <span className="text-xs text-slate-500 ml-auto">OSM © OpenStreetMap contributors</span>
      </div>
      <div ref={mapRef} style={{ height: 420 }} />
    </div>
  )
}

// ── Agent Chat ──────────────────────────────────────────────────────────────

function AgentChat() {
  const [query, setQuery]     = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult]   = useState<AgentResponse | null>(null)
  const [error, setError]     = useState('')

  const submit = async () => {
    if (!query.trim() || loading) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const res = await queryAgent(query)
      setResult(res.data)
    } catch {
      setError('Agent query failed. Is the backend running?')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Bot size={16} className="text-purple-400" />
        <span className="text-sm font-medium">AI Agent</span>
        <span className="text-xs text-slate-500 ml-auto">LangGraph + Gemini</span>
      </div>

      <div className="flex gap-2 mb-3">
        <input
          className="flex-1 bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-400 outline-none focus:border-purple-500"
          placeholder="Ask about Bengaluru's vegetation, hospitals, weather…"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && submit()}
        />
        <button
          onClick={submit}
          disabled={loading}
          className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-lg px-3 py-2 transition-colors"
        >
          {loading
            ? <Loader2 size={16} className="animate-spin" />
            : <Send size={16} />}
        </button>
      </div>

      {/* Quick queries */}
      <div className="flex flex-wrap gap-2 mb-3">
        {[
          'What is the vegetation health?',
          'How many hospitals within 5km?',
          'Analyse agricultural risks',
        ].map(q => (
          <button
            key={q}
            onClick={() => { setQuery(q); }}
            className="text-xs bg-slate-700 hover:bg-slate-600 rounded px-2 py-1 text-slate-300 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="text-red-400 text-sm bg-red-900/20 rounded p-2">{error}</div>
      )}

      {result && (
        <div className="space-y-3">
          <div className="bg-slate-900 rounded-lg p-3">
            <div className="text-xs text-slate-400 mb-1">Answer</div>
            <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
              {result.answer}
            </div>
          </div>
          <div className="text-xs text-slate-500">
            {result.total_steps} steps · Tools: {result.tool_calls.map(t => t.tool).join(', ')}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main App ────────────────────────────────────────────────────────────────

export default function App() {
  const [ndvi, setNdvi]           = useState<NdviStats | null>(null)
  const [weather, setWeather]     = useState<Record<string, number> | null>(null)
  const [amenity, setAmenity]     = useState<Record<string, number> | null>(null)
  const [catalogue, setCatalogue] = useState<CatalogueEntry[]>([])
  const [amenityType, setAmenityType] = useState('hospital')
  const [loading, setLoading]     = useState(true)

  useEffect(() => {
    Promise.allSettled([
      fetchNdvi().then(r => setNdvi(r.data)),
      fetchWeather().then(r => setWeather(r.data.weather_analysis)),
      fetchAmenitySummary().then(r => setAmenity(r.data.amenity_counts)),
      fetchCatalogue().then(r => setCatalogue(r.data.datasets)),
    ]).finally(() => setLoading(false))
  }, [])

  const colour = ndvi ? ndviColour(ndvi.interpretation.mean_ndvi) : '#3b82f6'

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-3 flex items-center gap-3">
        <Activity size={20} className="text-green-400" />
        <span className="font-bold text-lg">TerraMind AI</span>
        <span className="text-slate-400 text-sm">Geospatial Intelligence Platform</span>
        <div className="ml-auto flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-400"></span>
          <span className="text-xs text-slate-400">Bengaluru, Karnataka</span>
        </div>
      </header>

      <main className="p-6 space-y-6 max-w-7xl mx-auto">

        {loading && (
          <div className="flex items-center justify-center py-12 gap-3 text-slate-400">
            <Loader2 size={20} className="animate-spin" />
            Loading platform data…
          </div>
        )}

        {/* Stat cards */}
        {!loading && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              icon={<Leaf size={18} />}
              title="Vegetation Health"
              value={ndvi ? ndviLabel(ndvi.interpretation.mean_ndvi) : '—'}
              sub={ndvi ? `NDVI ${ndvi.interpretation.mean_ndvi.toFixed(3)}` : undefined}
              colour={colour}
            />
            <StatCard
              icon={<Cloud size={18} />}
              title="Temperature"
              value={weather ? `${weather.mean_temperature_c?.toFixed(1)}°C` : '—'}
              sub={weather ? `Rain ${weather.precipitation_mm_day?.toFixed(1)} mm/day` : undefined}
              colour="#38bdf8"
            />
            <StatCard
              icon={<MapPin size={18} />}
              title="OSM Features"
              value={amenity ? Object.values(amenity).reduce((a, b) => a + b, 0).toLocaleString() : '—'}
              sub={amenity ? `${Object.keys(amenity).length} amenity types` : undefined}
              colour="#a78bfa"
            />
            <StatCard
              icon={<Database size={18} />}
              title="Datasets"
              value={catalogue.length.toString()}
              sub="in catalogue"
              colour="#fb923c"
            />
          </div>
        )}

        {/* Map + Agent side by side */}
        {!loading && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              {/* Amenity type selector */}
              <div className="flex gap-2 flex-wrap">
                {['hospital', 'school', 'bank', 'restaurant'].map(type => (
                  <button
                    key={type}
                    onClick={() => setAmenityType(type)}
                    className={`px-3 py-1 rounded-full text-sm capitalize transition-colors ${
                      amenityType === type
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                    }`}
                  >
                    {type}s
                  </button>
                ))}
              </div>
              <MapPanel amenityType={amenityType} />
            </div>

            <div className="space-y-4">
              <AgentChat />

              {/* NDVI breakdown */}
              {ndvi && (
                <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <Leaf size={16} className="text-green-400" />
                    <span className="text-sm font-medium">NDVI Land Cover</span>
                    <span className="text-xs text-slate-500 ml-auto">Sentinel-2</span>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(ndvi.statistics.class_coverage).map(([cls, pct]) => (
                      <div key={cls}>
                        <div className="flex justify-between text-xs text-slate-400 mb-1">
                          <span>{cls.replace(/_/g, ' ')}</span>
                          <span>{pct.toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              background:
                                cls === 'dense_vegetation'    ? '#22c55e' :
                                cls === 'moderate_vegetation' ? '#86efac' :
                                cls === 'sparse_vegetation'   ? '#eab308' : '#64748b',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Data catalogue */}
              {catalogue.length > 0 && (
                <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <Database size={16} className="text-orange-400" />
                    <span className="text-sm font-medium">Data Catalogue</span>
                  </div>
                  <div className="space-y-2">
                    {catalogue.map(d => (
                      <div key={d.dataset_id} className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 truncate max-w-48">{d.dataset_name}</span>
                        <span className="text-green-400 ml-2">{d.processing_status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="text-center text-xs text-slate-600 py-4 border-t border-slate-800">
        TerraMind AI · OSM © OpenStreetMap contributors (ODbL) ·
        NASA POWER · Contains modified Copernicus Sentinel data
      </footer>
    </div>
  )
}