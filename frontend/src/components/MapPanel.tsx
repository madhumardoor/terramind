import { useEffect, useMemo, useRef, useState } from 'react'
import type { Feature, FeatureCollection, Point } from 'geojson'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Crosshair, Flame, List, Loader2, MapPin, Maximize, Navigation, RotateCcw, Search, X } from 'lucide-react'
import { fetchNearbyAmenities } from '../api'
import {
  AMENITY_COLOURS, AMENITY_TYPES, DEFAULT_CENTER, FALLBACK_COLOUR, colourOf, type MapState,
} from '../mapTypes'

type Coord = [number, number]
type Feat = Feature<Point, { name?: string; amenity?: string; kind: string }>
interface PlaceHit { place_id: number; display_name: string; lat: string; lon: string }

const DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
const OSM_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      attribution: '© OpenStreetMap contributors' },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-brightness-max': 0.6, 'raster-saturation': -0.5 } }],
}
const BASEMAP_KEY = 'tm:basemap'
const STOP_WORDS = new Set([
  'hospital', 'hospitals', 'school', 'schools', 'bank', 'restaurant', 'road', 'main', 'cross', 'stage',
  'layout', 'nagar', 'near', 'with', 'from', 'private', 'limited', 'centre', 'center', 'branch', 'bangalore', 'bengaluru',
])
const BASIC_CAP = 100 // backend `limit` — counts at the cap are shown as "100+"
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

function circlePolygon([lng, lat]: Coord, radiusM: number): Feature {
  const pts: Coord[] = []
  const dLat = radiusM / 111320
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180))
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI
    pts.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)])
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [pts] } }
}

function distanceM([lng1, lat1]: Coord, [lng2, lat2]: Coord) {
  const R = 6371000, rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

function labelNode(name: string, kind: string) {
  const node = document.createElement('div')
  const title = document.createElement('div')
  title.textContent = name || 'Unnamed'
  title.style.cssText = 'font-weight:600;color:#f8fafc;font-size:13px'
  const sub = document.createElement('div')
  sub.textContent = kind.replace(/_/g, ' ')
  sub.style.cssText = 'color:#94a3b8;text-transform:capitalize;margin-top:1px'
  node.append(title, sub)
  return node
}

/** One persistent popup at a time (the old code stacked a new one on every click). */
function openPopup(map: maplibregl.Map, ref: { current: maplibregl.Popup | null }, c: Coord, name: string, kind: string) {
  ref.current?.remove()
  ref.current = new maplibregl.Popup({ offset: 12, maxWidth: '260px' }).setLngLat(c).setDOMContent(labelNode(name, kind)).addTo(map)
}

const same = (a: Coord | null, b: Coord) => !!a && a[0] === b[0] && a[1] === b[1]

export function MapPanel({ state, onChange, basicTypes }: {
  state: MapState
  onChange: (s: Partial<MapState>) => void
  basicTypes?: string[]
}) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const popupRef = useRef<maplibregl.Popup | null>(null)
  const tipRef = useRef<maplibregl.Popup | null>(null)
  const cache = useRef(new Map<string, Feat[]>())
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const skipSearch = useRef(false)

  const [styleVer, setStyleVer] = useState(0)
  const [basemapNote, setBasemapNote] = useState('')
  const [mode, setMode] = useState<'points' | 'heat'>('points')
  const [all, setAll] = useState<Feat[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [draftRadius, setDraftRadius] = useState(state.radiusM)
  const [search, setSearch] = useState('')
  const [showList, setShowList] = useState(true)
  const [asideTab, setAsideTab] = useState<'results' | 'basics'>('results')
  const [sortBy, setSortBy] = useState<'distance' | 'name'>('distance')
  const [basics, setBasics] = useState<Record<string, number>>({})
  const [active, setActive] = useState<Coord | null>(null)
  const [hover, setHover] = useState<Coord | null>(null)

  const [place, setPlace] = useState<string | null>(null)
  const [placeQuery, setPlaceQuery] = useState('')
  const [placeHits, setPlaceHits] = useState<PlaceHit[]>([])
  const [placeLoading, setPlaceLoading] = useState(false)

  useEffect(() => setDraftRadius(state.radiusM), [state.radiusM])

  const typesKey = state.amenityTypes.join(',')
  const allSelected = AMENITY_TYPES.every(t => state.amenityTypes.includes(t))
  const extraTypes = state.amenityTypes.filter(t => !(AMENITY_TYPES as readonly string[]).includes(t))

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    all.forEach(f => { c[f.properties.kind] = (c[f.properties.kind] ?? 0) + 1 })
    return c
  }, [all])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? all.filter(f => (f.properties.name ?? '').toLowerCase().includes(q)) : all
  }, [all, search])

  const listed = useMemo(() => {
    const rows = filtered.map(f => ({ f, d: distanceM(state.center, f.geometry.coordinates as Coord) }))
    rows.sort(sortBy === 'name'
      ? (a, b) => (a.f.properties.name ?? '￿').localeCompare(b.f.properties.name ?? '￿')
      : (a, b) => a.d - b.d)
    return rows.slice(0, 150)
  }, [filtered, state.center, sortBy])

  // "classify on name": most common words in the loaded names become one-click filters
  const keywords = useMemo(() => {
    const m = new Map<string, number>()
    all.forEach(f => {
      const toks = new Set((f.properties.name ?? '').toLowerCase().match(/[a-z]{4,}/g) ?? [])
      toks.forEach(t => { if (!STOP_WORDS.has(t)) m.set(t, (m.get(t) ?? 0) + 1) })
    })
    return [...m.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 14)
  }, [all])

  const basicList = useMemo(
    () => [...new Set([...AMENITY_TYPES, ...(basicTypes ?? [])])].slice(0, 10),
    [basicTypes],
  )

  // one cached request per (type, point, radius) — shared by the map and the "nearby basics" tab
  const loadType = async (type: string, lng: number, lat: number, radius: number) => {
    const key = `${type}|${lng.toFixed(5)},${lat.toFixed(5)}|${radius}`
    const hit = cache.current.get(key)
    if (hit) return hit
    const res = await fetchNearbyAmenities(type, radius, lat, lng)
    const raw = (res.data?.geojson?.features ?? []) as Feature<Point, { name?: string; amenity?: string }>[]
    const feats: Feat[] = raw.map(f => ({ ...f, properties: { ...f.properties, kind: type } }))
    cache.current.set(key, feats)
    return feats
  }

  // ── init map ──
  useEffect(() => {
    if (!container.current) return
    let fellBack = false
    try { fellBack = localStorage.getItem(BASEMAP_KEY) === 'osm' } catch { /* ignore */ }

    const map = new maplibregl.Map({
      container: container.current,
      style: fellBack ? OSM_STYLE : DARK_STYLE,
      center: DEFAULT_CENTER,
      zoom: 11,
    })
    mapRef.current = map
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    if (fellBack) setBasemapNote('OpenStreetMap basemap')

    // Blocked/slow CARTO style → switch to OSM tiles (and remember, so next load is instant)
    const useFallback = () => {
      if (fellBack) return
      fellBack = true
      try { localStorage.setItem(BASEMAP_KEY, 'osm') } catch { /* ignore */ }
      setBasemapNote('OpenStreetMap basemap')
      map.setStyle(OSM_STYLE)
    }
    const watchdog = setTimeout(() => { if (!map.isStyleLoaded()) useFallback() }, 2500)
    map.on('error', () => { if (!map.isStyleLoaded()) useFallback() })

    const addLayers = () => {
      clearTimeout(watchdog)
      if (map.getSource('amenities')) return
      const kindColour = ['match', ['get', 'kind'], ...Object.entries(AMENITY_COLOURS).flat(), FALLBACK_COLOUR] as unknown as maplibregl.ExpressionSpecification

      map.addSource('amenities', { type: 'geojson', data: EMPTY, cluster: true, clusterRadius: 45, clusterMaxZoom: 14 })
      map.addSource('amenities-raw', { type: 'geojson', data: EMPTY })
      map.addSource('search-area', { type: 'geojson', data: EMPTY })
      map.addSource('focus', { type: 'geojson', data: EMPTY })

      map.addLayer({ id: 'area-fill', type: 'fill', source: 'search-area', filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#818cf8', 'fill-opacity': 0.07 } })
      map.addLayer({ id: 'area-line', type: 'line', source: 'search-area', filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'line-color': '#818cf8', 'line-width': 1.5, 'line-dasharray': [2, 2] } })
      map.addLayer({ id: 'heat', type: 'heatmap', source: 'amenities-raw', layout: { visibility: 'none' },
        paint: { 'heatmap-radius': 28, 'heatmap-intensity': 1.2, 'heatmap-opacity': 0.85 } })
      map.addLayer({ id: 'clusters', type: 'circle', source: 'amenities', filter: ['has', 'point_count'],
        paint: {
          'circle-color': ['step', ['get', 'point_count'], '#38bdf8', 10, '#818cf8', 30, '#e879f9'],
          'circle-opacity': 0.9, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5,
          'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 30, 24],
        } })
      if (map.getStyle().glyphs) {
        map.addLayer({ id: 'cluster-count', type: 'symbol', source: 'amenities', filter: ['has', 'point_count'],
          layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Montserrat Medium', 'Open Sans Regular'] },
          paint: { 'text-color': '#fff' } })
      }
      map.addLayer({ id: 'points', type: 'circle', source: 'amenities', filter: ['!', ['has', 'point_count']],
        paint: { 'circle-color': kindColour, 'circle-radius': 6.5, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } })
      map.addLayer({ id: 'focus-ring', type: 'circle', source: 'focus',
        paint: { 'circle-radius': 13, 'circle-color': '#ffffff', 'circle-opacity': 0.12, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
      map.addLayer({ id: 'center', type: 'circle', source: 'search-area', filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-color': '#818cf8', 'circle-radius': 5, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
      setStyleVer(v => v + 1)
    }
    map.on('style.load', addLayers)

    map.on('click', 'clusters', async e => {
      const f = map.queryRenderedFeatures(e.point, { layers: ['clusters'] })[0]
      if (!f) return
      const src = map.getSource('amenities') as maplibregl.GeoJSONSource
      const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id)
      map.easeTo({ center: (f.geometry as Point).coordinates as Coord, zoom })
    })
    map.on('click', 'points', e => {
      const f = e.features?.[0]
      if (!f) return
      const c = (f.geometry as Point).coordinates as Coord
      tipRef.current?.remove(); tipRef.current = null
      openPopup(map, popupRef, c, String(f.properties?.name || ''), String(f.properties?.kind ?? ''))
      setActive(c)
    })
    map.on('click', e => {
      if (!map.getLayer('points')) return
      if (map.queryRenderedFeatures(e.point, { layers: ['points', 'clusters'] }).length) return
      popupRef.current?.remove(); popupRef.current = null
      setActive(null); setPlace(null)
      onChangeRef.current({ center: [e.lngLat.lng, e.lngLat.lat] })
    })
    // hover: pointer cursor + lightweight name tooltip
    map.on('mouseenter', 'points', e => {
      map.getCanvas().style.cursor = 'pointer'
      const f = e.features?.[0]
      if (!f) return
      tipRef.current?.remove()
      tipRef.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'tm-tip' })
        .setLngLat((f.geometry as Point).coordinates as Coord)
        .setDOMContent(labelNode(String(f.properties?.name || ''), String(f.properties?.kind ?? '')))
        .addTo(map)
    })
    map.on('mouseleave', 'points', () => {
      map.getCanvas().style.cursor = 'crosshair'
      tipRef.current?.remove(); tipRef.current = null
    })
    map.on('mouseenter', 'clusters', () => (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', 'clusters', () => (map.getCanvas().style.cursor = 'crosshair'))
    map.getCanvas().style.cursor = 'crosshair'

    const ro = new ResizeObserver(() => map.resize())
    ro.observe(container.current)
    return () => {
      clearTimeout(watchdog); ro.disconnect(); popupRef.current?.remove(); tipRef.current?.remove()
      map.remove(); mapRef.current = null; setStyleVer(0)
    }
  }, [])

  // ── search area circle + camera ──
  useEffect(() => {
    const map = mapRef.current
    if (!styleVer || !map) return
    const area: FeatureCollection = {
      type: 'FeatureCollection',
      features: [circlePolygon(state.center, state.radiusM),
        { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: state.center } }],
    }
    ;(map.getSource('search-area') as maplibregl.GeoJSONSource).setData(area)
    const zoom = Math.max(9, Math.min(15, 14.3 - Math.log2(state.radiusM / 500)))
    map.easeTo({ center: state.center, zoom, duration: 500 })
  }, [styleVer, state.center, state.radiusM])

  // ── fetch (parallel, cached; keeps old results on screen while loading) ──
  useEffect(() => {
    let cancelled = false
    setLoading(true); setError('')
    const [lng, lat] = state.center
    Promise.all(state.amenityTypes.map(t => loadType(t, lng, lat, state.radiusM)))
      .then(groups => { if (!cancelled) setAll(groups.flat()) })
      .catch(() => { if (!cancelled) { setError('Could not load amenities.'); setAll([]) } })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [typesKey, state.center, state.radiusM])

  // ── nearby basics ──
  useEffect(() => {
    if (!showList || asideTab !== 'basics') return
    let cancelled = false
    setBasics({})
    const [lng, lat] = state.center
    basicList.forEach(t =>
      loadType(t, lng, lat, state.radiusM)
        .then(f => { if (!cancelled) setBasics(b => ({ ...b, [t]: f.length })) })
        .catch(() => { if (!cancelled) setBasics(b => ({ ...b, [t]: -1 })) }))
    return () => { cancelled = true }
  }, [asideTab, showList, state.center, state.radiusM, basicList.join(',')])

  // ── place search (debounced, cancellable) ──
  useEffect(() => {
    if (skipSearch.current) { skipSearch.current = false; return }
    const q = placeQuery.trim()
    if (q.length < 3) { setPlaceHits([]); return }
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setPlaceLoading(true)
      try {
        const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in'
          + `&viewbox=77.3,13.25,77.9,12.7&q=${encodeURIComponent(q)}`
        const r = await fetch(url, { signal: ctrl.signal })
        setPlaceHits(await r.json())
      } catch { if (!ctrl.signal.aborted) setPlaceHits([]) }
      finally { if (!ctrl.signal.aborted) setPlaceLoading(false) }
    }, 350)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [placeQuery])

  // ── push filtered data / focus ring / mode ──
  useEffect(() => {
    const map = mapRef.current
    if (!styleVer || !map) return
    const data: FeatureCollection = { type: 'FeatureCollection', features: filtered }
    ;(map.getSource('amenities') as maplibregl.GeoJSONSource).setData(data)
    ;(map.getSource('amenities-raw') as maplibregl.GeoJSONSource).setData(data)
  }, [styleVer, filtered])

  useEffect(() => {
    const map = mapRef.current
    if (!styleVer || !map) return
    const c = hover ?? active
    ;(map.getSource('focus') as maplibregl.GeoJSONSource).setData(c
      ? { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }
      : EMPTY)
  }, [styleVer, hover, active])

  useEffect(() => {
    const map = mapRef.current
    if (!styleVer || !map) return
    const heat = mode === 'heat'
    map.setLayoutProperty('heat', 'visibility', heat ? 'visible' : 'none')
    for (const l of ['points', 'clusters', 'cluster-count'])
      if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', heat ? 'none' : 'visible')
  }, [mode, styleVer])

  // ── actions ──
  const pickCategory = (t: string) => {
    if (t === 'all') return onChange({ amenityTypes: [...AMENITY_TYPES] })
    if (allSelected) return onChange({ amenityTypes: [t] }) // from "All" → solo that category
    const has = state.amenityTypes.includes(t)
    if (has && state.amenityTypes.length === 1) return
    onChange({ amenityTypes: has ? state.amenityTypes.filter(x => x !== t) : [...state.amenityTypes, t] })
  }

  const pickPlace = (h: PlaceHit) => {
    const short = h.display_name.split(',').slice(0, 2).join(',').trim()
    skipSearch.current = true
    setPlaceQuery(short); setPlace(short); setPlaceHits([])
    onChange({ center: [parseFloat(h.lon), parseFloat(h.lat)] })
  }

  const fitResults = () => {
    const map = mapRef.current
    if (!map || filtered.length === 0) return
    const b = new maplibregl.LngLatBounds()
    filtered.forEach(f => b.extend(f.geometry.coordinates as Coord))
    map.fitBounds(b, { padding: 60, maxZoom: 16 })
  }

  const reset = () => {
    setSearch(''); setPlace(null); setPlaceQuery(''); setPlaceHits([]); setActive(null)
    popupRef.current?.remove(); popupRef.current = null
    onChange({ center: DEFAULT_CENTER, radiusM: 5000, amenityTypes: [...AMENITY_TYPES] })
  }

  const focusFeature = (f: Feat) => {
    const map = mapRef.current
    if (!map) return
    const c = f.geometry.coordinates as Coord
    map.flyTo({ center: c, zoom: Math.max(map.getZoom(), 15), duration: 700 })
    openPopup(map, popupRef, c, f.properties.name ?? '', f.properties.kind)
    setActive(c)
  }

  // ── UI helpers ──
  const Cat = ({ id, label, on, colour, count }: { id: string; label: string; on: boolean; colour?: string; count?: number }) => (
    <button onClick={() => pickCategory(id)}
      className={`px-3 py-1.5 rounded-lg text-sm transition flex items-center gap-1.5 ${on ? 'text-white font-medium' : 'text-slate-300 hover:text-white hover:bg-slate-800'}`}
      style={on ? {
        background: colour ? `${colour}2e` : 'linear-gradient(90deg, rgba(99,102,241,.35), rgba(217,70,239,.25))',
        boxShadow: `inset 0 0 0 1px ${colour ? `${colour}99` : 'rgba(129,140,248,.6)'}`,
      } : undefined}>
      <span className="w-2 h-2 rounded-full" style={{ background: colour ?? 'linear-gradient(90deg,#6366f1,#d946ef)', opacity: on ? 1 : 0.55 }} />
      {label}
      {on && count != null && <span className="text-xs tabular-nums text-slate-300">{count}</span>}
    </button>
  )

  const input = 'w-full bg-slate-900/70 border border-edge rounded-xl pl-9 pr-8 py-2 text-sm text-slate-100 placeholder-slate-400 outline-none focus:border-indigo-400 transition'

  return (
    <div className="spotlight bg-panel/70 backdrop-blur rounded-2xl border border-edge overflow-hidden flex flex-col h-full min-h-[480px]">
      <div className="relative z-20 px-4 pt-3 pb-3 border-b border-edge space-y-3">
        {/* row 1 — category */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/60 border border-edge p-1">
            <Cat id="all" label="All" on={allSelected} count={all.length} />
            {AMENITY_TYPES.map(t => (
              <Cat key={t} id={t} label={`${t[0].toUpperCase()}${t.slice(1)}s`} colour={colourOf(t)}
                on={!allSelected && state.amenityTypes.includes(t)} count={counts[t]} />
            ))}
            {extraTypes.map(t => (
              <Cat key={t} id={t} label={t.replace(/_/g, ' ')} colour={colourOf(t)} on count={counts[t]} />
            ))}
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="flex rounded-lg overflow-hidden border border-edge text-xs">
              {([['points', MapPin, 'Points'], ['heat', Flame, 'Heat']] as const).map(([id, Icon, label]) => (
                <button key={id} onClick={() => setMode(id)}
                  className={`px-2.5 py-1.5 flex items-center gap-1 transition ${mode === id ? 'bg-indigo-500/25 text-white' : 'text-slate-300 hover:text-white'}`}>
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>
            <div className="flex gap-0.5 text-slate-300">
              <button title="Fit to results" onClick={fitResults} className="p-1.5 rounded-lg hover:bg-slate-800 hover:text-white"><Maximize size={15} /></button>
              <button title="Reset" onClick={reset} className="p-1.5 rounded-lg hover:bg-slate-800 hover:text-white"><RotateCcw size={15} /></button>
              <button title="Toggle side panel" onClick={() => setShowList(s => !s)}
                className={`p-1.5 rounded-lg hover:bg-slate-800 hover:text-white ${showList ? 'text-indigo-300' : ''}`}><List size={15} /></button>
            </div>
          </div>
        </div>

        {/* row 2 — place, name filter, radius */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Navigation size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-300" />
            <input value={placeQuery} placeholder="Go to a place… e.g. Chandapura" className={input}
              onChange={e => { setPlaceQuery(e.target.value); if (!e.target.value) setPlace(null) }} />
            {placeLoading && <Loader2 size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />}
            {placeHits.length > 0 && (
              <ul className="pop-in absolute left-0 right-0 top-full mt-1 rounded-xl border border-edge bg-panel shadow-2xl overflow-hidden">
                {placeHits.map(h => (
                  <li key={h.place_id}>
                    <button onClick={() => pickPlace(h)} className="w-full text-left px-3 py-2 text-sm text-slate-200 hover:bg-indigo-500/15 truncate">
                      {h.display_name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Filter results by name…" className={input} />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"><X size={14} /></button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/60 border border-edge rounded-xl px-3 py-2">
            <span>Radius</span>
            <input type="range" min={500} max={15000} step={500} value={draftRadius}
              onChange={e => setDraftRadius(+e.target.value)}
              onPointerUp={() => onChange({ radiusM: draftRadius })}
              onKeyUp={() => onChange({ radiusM: draftRadius })}
              className="accent-indigo-400 w-24" />
            <span className="tabular-nums w-12 text-white">{(draftRadius / 1000).toFixed(1)} km</span>
          </div>
        </div>

        {/* row 3 — name groups */}
        {keywords.length > 0 && (
          <div className="flex items-center gap-1.5 text-xs overflow-x-auto no-scrollbar whitespace-nowrap">
            <span className="text-slate-400 mr-1 shrink-0">Name groups</span>
            {[['', all.length] as [string, number], ...keywords].map(([w, n]) => {
              const on = w === '' ? search === '' : search.toLowerCase() === w
              return (
                <button key={w || 'all'} onClick={() => setSearch(w === '' || on ? '' : w)}
                  className={`shrink-0 rounded-full border px-2.5 py-1 capitalize transition ${
                    on ? 'border-indigo-400 bg-indigo-500/25 text-white' : 'border-edge text-slate-300 hover:text-white hover:border-slate-500'}`}>
                  {w === '' ? 'All' : w} <span className="text-slate-400 tabular-nums ml-0.5">{n}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="flex flex-1 min-h-0">
        {/* map */}
        <div className="relative flex-1 min-w-0">
          <div ref={container} style={{ position: 'absolute', inset: 0 }} />
          <div className="absolute left-3 top-3 flex items-center gap-2 bg-ink/90 backdrop-blur border border-edge rounded-lg px-3 py-1.5 text-xs text-slate-100">
            {loading ? <Loader2 size={13} className="animate-spin text-indigo-300" /> : <Crosshair size={13} className="text-indigo-300" />}
            {error ? <span className="text-red-400">{error}</span> : (
              <span>
                {place && <b className="text-indigo-200 font-medium">{place} · </b>}
                {filtered.length}{search && ` of ${all.length}`} results · {(state.radiusM / 1000).toFixed(1)} km
              </span>
            )}
          </div>
          <div className="absolute left-3 bottom-3 text-[11px] text-slate-300 bg-ink/80 rounded px-2 py-1">
            Click the map to search from that point{basemapNote && ` · ${basemapNote}`}
          </div>
        </div>

        {/* side panel */}
        {showList && (
          <aside className="hidden lg:flex w-80 shrink-0 flex-col border-l border-edge bg-ink/40">
            <div className="flex border-b border-edge text-sm">
              {(['results', 'basics'] as const).map(t => (
                <button key={t} onClick={() => setAsideTab(t)}
                  className={`flex-1 py-2.5 transition ${asideTab === t ? 'text-white bg-indigo-500/15 shadow-[inset_0_-2px_0_#818cf8]' : 'text-slate-300 hover:text-white'}`}>
                  {t === 'results' ? 'Places' : 'Nearby basics'}
                </button>
              ))}
            </div>

            {asideTab === 'basics' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <div className="text-xs text-slate-400 mb-1">
                  Within {(state.radiusM / 1000).toFixed(1)} km of {place ?? 'the selected point'} · click to show on map
                </div>
                {basicList.map(t => {
                  const n = basics[t]
                  const max = Math.max(1, ...basicList.map(x => Math.max(0, basics[x] ?? 0)))
                  const on = !allSelected && state.amenityTypes.includes(t)
                  return (
                    <button key={t} onClick={() => onChange({ amenityTypes: on && state.amenityTypes.length === 1 ? state.amenityTypes : [t] })}
                      className={`w-full text-left rounded-xl border px-3 py-2.5 transition ${on ? 'border-indigo-400/60 bg-indigo-500/10' : 'border-edge hover:bg-slate-800/60'}`}>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="w-2 h-2 rounded-full" style={{ background: colourOf(t) }} />
                        <span className="capitalize text-slate-100 flex-1">{t.replace(/_/g, ' ')}</span>
                        <span className="tabular-nums text-slate-200 text-sm">
                          {n === undefined ? <span className="inline-block h-3 w-6 rounded bg-slate-700 animate-pulse" /> : n < 0 ? '—' : n >= BASIC_CAP ? `${BASIC_CAP}+` : n}
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-slate-800 mt-2 overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${n && n > 0 ? (n / max) * 100 : 0}%`, background: colourOf(t) }} />
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {asideTab === 'results' && (
              <>
                <div className="flex items-center justify-between px-3 py-2 text-xs text-slate-300 border-b border-edge">
                  <span>{listed.length < filtered.length ? `Showing ${listed.length} of ${filtered.length}` : `${filtered.length} places`}</span>
                  <div className="flex rounded-md overflow-hidden border border-edge">
                    {(['distance', 'name'] as const).map(s => (
                      <button key={s} onClick={() => setSortBy(s)}
                        className={`px-2 py-0.5 ${sortBy === s ? 'bg-indigo-500/25 text-white' : 'text-slate-300 hover:text-white'}`}>
                        {s === 'distance' ? 'Nearest' : 'A–Z'}
                      </button>
                    ))}
                  </div>
                </div>
                <ul className={`flex-1 overflow-y-auto transition-opacity ${loading ? 'opacity-50' : ''}`}>
                  {listed.map(({ f, d }) => {
                    const c = f.geometry.coordinates as Coord
                    const on = same(active, c)
                    return (
                      <li key={`${f.properties.kind}${c[0]},${c[1]}${f.properties.name}`}>
                        <button onClick={() => focusFeature(f)} onMouseEnter={() => setHover(c)} onMouseLeave={() => setHover(null)}
                          className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 border-b border-edge/60 transition ${on ? 'bg-indigo-500/15' : 'hover:bg-indigo-500/10'}`}>
                          <span className="mt-1.5 w-2 h-2 rounded-full shrink-0" style={{ background: colourOf(f.properties.kind) }} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm text-slate-100 truncate">{f.properties.name || 'Unnamed'}</span>
                            <span className="block text-xs text-slate-400 capitalize">{f.properties.kind.replace(/_/g, ' ')}</span>
                          </span>
                          <span className="text-xs text-slate-300 tabular-nums mt-0.5">
                            {d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                  {listed.length === 0 && !loading && <li className="text-center text-sm text-slate-400 py-10">No places match</li>}
                </ul>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}