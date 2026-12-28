import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Feature, LineString } from 'geojson'

// The monthly update writes /satellite/ndvi.json and /satellite/ndvi.png.
// If they are not there yet, the page falls back to the original picture.
type Info = {
  acquired: string
  cloud_cover_pct: number | null
  image: string
  bounds: { W: number; S: number; E: number; N: number }
  shares: { dense: number | null; moderate: number | null; sparse: number | null; none: number | null }
}

const FALLBACK: Info = {
  acquired: '2026-11-26',
  cloud_cover_pct: null,
  image: '/vegetation.png',
  bounds: { W: 76.8472, S: 13.4637, E: 77.8731, N: 14.4655 },
  shares: { dense: 0, moderate: 5.9, sparse: 89.9, none: 4.2 },
}

const pct = (n: number | null) => (n === null || n === undefined ? '' : `${n}%`)

function longDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

function cloudText(c: number | null) {
  if (c === null || c === undefined) return ''
  return c < 1 ? ' Cloud cover: under 1%.' : ` Cloud cover: ${c.toFixed(1)}%.`
}

export default function VegetationMap() {
  const box = useRef<HTMLDivElement>(null)
  const [info, setInfo] = useState<Info | null>(null)
  const [note, setNote] = useState('Loading rivers…')

  useEffect(() => {
    let alive = true
    fetch('/satellite/ndvi.json', { cache: 'no-cache' })
      .then(r => (r.ok ? (r.json() as Promise<Info>) : Promise.reject()))
      .then(j => { if (alive) setInfo(j.acquired && j.bounds ? j : FALLBACK) })
      .catch(() => { if (alive) setInfo(FALLBACK) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!box.current || !info) return
    const { W, S, E, N } = info.bounds
    const stop = new AbortController()
    const map = new maplibregl.Map({
      container: box.current,
      bounds: [[W, S], [E, N]],
      cooperativeGestures: true,
      style: {
        version: 8,
        sources: { osm: { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '© OpenStreetMap contributors · Copernicus Sentinel data' } },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
    })
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }))
    map.on('load', async () => {
      map.addSource('veg', { type: 'image', url: `${info.image}?v=${info.acquired}`, coordinates: [[W, N], [E, N], [E, S], [W, S]] })
      map.addLayer({ id: 'veg', type: 'raster', source: 'veg', paint: { 'raster-opacity': 0.65, 'raster-resampling': 'nearest' } })
      try {
        const query = `[out:json][timeout:25];way["waterway"="river"](${S},${W},${N},${E});out geom;`
        const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: query }), signal: stop.signal })
        const data: { elements: { tags?: { name?: string }; geometry: { lat: number; lon: number }[] }[] } = await res.json()
        const features: Feature<LineString>[] = data.elements.map(r => ({
          type: 'Feature', properties: { name: r.tags?.['name:en' as 'name'] ?? r.tags?.name ?? 'Unnamed river' },
          geometry: { type: 'LineString', coordinates: r.geometry.map(p => [p.lon, p.lat]) },
        }))
        map.addSource('rivers', { type: 'geojson', data: { type: 'FeatureCollection', features } })
        map.addLayer({ id: 'rivers', type: 'line', source: 'rivers', paint: { 'line-color': '#2563eb', 'line-width': 4 } })
        map.on('click', 'rivers', e => {
          new maplibregl.Popup().setLngLat(e.lngLat).setText(String(e.features?.[0]?.properties?.name)).addTo(map)
        })
        const names = [...new Set(features.map(f => String(f.properties?.name)))]
        setNote(names.length ? `Rivers here: ${names.join(', ')}. Click a blue line for its name.` : 'No mapped rivers in this area.')
      } catch {
        if (!stop.signal.aborted) setNote('Rivers could not be loaded. Refresh to try again.')
      }
    })
    return () => { stop.abort(); map.remove() }
  }, [info])

  const shares = (info ?? FALLBACK).shares
  const legend: [string, string, string][] = [
    ['#15803d', 'Dense vegetation', pct(shares.dense)],
    ['#86efac', 'Moderate', pct(shares.moderate)],
    ['#f97316', 'Sparse', pct(shares.sparse)],
    ['#94a3b8', 'No vegetation', pct(shares.none)],
    ['#2563eb', 'Rivers', ''],
  ]
  const shown = info ?? FALLBACK
  const south = shown.bounds.S.toFixed(2)
  const north = shown.bounds.N.toFixed(2)

  return (
    <div className="mx-auto max-w-7xl px-5 pb-10 md:px-8">
      <h3 className="tm-display text-center text-3xl">Vegetation and rivers</h3>
      <div className="mt-3 flex flex-wrap justify-center gap-4 text-sm">
        {legend.map(([colour, label, share]) => (
          <span key={label} className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: colour }} />{label} {share}</span>
        ))}
      </div>
      <div ref={box} className="mt-4 h-[75vh] min-h-[420px] overflow-hidden rounded-2xl" />
      <p className="mt-2 text-center text-sm text-neutral-500">{note}</p>
      <p className="mt-1 text-center text-sm text-neutral-500">
        Satellite image of {longDate(shown.acquired)}, updated every month.{cloudText(shown.cloud_cover_pct)} It covers an area north of Bengaluru ({south}–{north}° N), not the city itself.
      </p>
    </div>
  )
}
