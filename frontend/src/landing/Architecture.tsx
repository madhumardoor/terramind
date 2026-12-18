import { useState } from 'react'
import { Heading } from './ui'

type N = { id: string; label: string }
const COLS: { title: string; nodes: N[] }[] = [
  { title: 'DATA SOURCES', nodes: [
    { id: 'osm', label: 'OpenStreetMap' }, { id: 'nasa', label: 'NASA POWER' },
    { id: 's2', label: 'Sentinel-2' }, { id: 'pdf', label: 'PDF Documents' }] },
  { title: 'PROCESSING', nodes: [
    { id: 'ing', label: 'Data Ingestion' }, { id: 'geo', label: 'Geospatial Processing' },
    { id: 'cv', label: 'Computer Vision' }, { id: 'ndvi', label: 'NDVI Analysis' },
    { id: 'doc', label: 'Document Processing' }] },
  { title: 'INTELLIGENCE', nodes: [
    { id: 'lg', label: 'LangGraph' }, { id: 'rag', label: 'RAG' },
    { id: 'ml', label: 'AI Models' }, { id: 'an', label: 'Anomaly Detection' }] },
  { title: 'OUTPUT', nodes: [
    { id: 'o1', label: 'Geospatial Insights' }, { id: 'o2', label: 'Agricultural Intelligence' },
    { id: 'o3', label: 'Urban Intelligence' }, { id: 'o4', label: 'Manufacturing Insights' }] },
]
const EDGES: [string, string][] = [
  ['osm', 'ing'], ['nasa', 'ing'], ['s2', 'ing'], ['pdf', 'ing'],
  ['ing', 'geo'], ['ing', 'ndvi'], ['ing', 'doc'], ['ing', 'cv'],
  ['geo', 'lg'], ['ndvi', 'lg'], ['ndvi', 'ml'], ['doc', 'rag'], ['cv', 'ml'], ['cv', 'an'],
  ['rag', 'lg'], ['lg', 'o1'], ['lg', 'o2'], ['lg', 'o3'], ['ml', 'o2'], ['an', 'o4'], ['ml', 'o4'],
]

const XS = [110, 370, 630, 890]
const W = 170
const pos: Record<string, { x: number; y: number }> = {}
COLS.forEach((c, ci) => c.nodes.forEach((n, i) => {
  const cnt = c.nodes.length
  pos[n.id] = { x: XS[ci], y: cnt === 1 ? 215 : 80 + i * (270 / (cnt - 1)) }
}))

function chain(id: string) {
  const seen = new Set([id])
  const walk = (dir: 0 | 1) => {
    const stack = [id]
    while (stack.length) {
      const c = stack.pop() as string
      for (const [from, to] of EDGES) {
        const [a, b] = dir === 0 ? [to, from] : [from, to]
        if (a === c && !seen.has(b)) { seen.add(b); stack.push(b) }
      }
    }
  }
  walk(0)
  walk(1)
  return seen
}

export function Architecture() {
  const [hot, setHot] = useState<string | null>(null)
  const set = hot ? chain(hot) : null

  return (
    <section id="technology" className="scroll-mt-20 bg-[#0b1220] px-5 py-24 md:px-8">
      <div className="mx-auto max-w-6xl">
        <Heading dark eyebrow="Technology" title={<>How the platform is <span className="tm-gradient-text">wired</span></>}
          sub="Hover or tap any block to trace its path from raw data to insight." />
        <div className="overflow-x-auto rounded-3xl border border-white/10 bg-white/5 p-4 md:p-8">
          <svg viewBox="0 0 1000 400" className="min-w-[760px] w-full" role="img" aria-label="TerraMind architecture diagram">
            {COLS.map((c, i) => (
              <text key={c.title} x={XS[i]} y={26} textAnchor="middle" fill="#64748b" fontSize="12" letterSpacing="2">{c.title}</text>
            ))}
            {EDGES.map(([a, b]) => {
              const p = pos[a]
              const q = pos[b]
              const on = !set || (set.has(a) && set.has(b))
              const x1 = p.x + W / 2
              const x2 = q.x - W / 2
              return (
                <path key={a + b} d={`M${x1} ${p.y} C${x1 + 45} ${p.y}, ${x2 - 45} ${q.y}, ${x2} ${q.y}`} fill="none"
                  stroke={set && on ? '#34d399' : '#14b8a6'} strokeWidth={set && on ? 2.5 : 1.4}
                  strokeDasharray="6 8" className="tm-flow" opacity={on ? (set ? 1 : 0.45) : 0.08}
                  style={{ transition: 'opacity .25s' }} />
              )
            })}
            {COLS.flatMap(c => c.nodes).map(n => {
              const p = pos[n.id]
              const on = !set || set.has(n.id)
              return (
                <g key={n.id} tabIndex={0} style={{ cursor: 'pointer', outline: 'none' }}
                  onMouseEnter={() => setHot(n.id)} onMouseLeave={() => setHot(null)}
                  onFocus={() => setHot(n.id)} onBlur={() => setHot(null)}
                  onClick={() => setHot(h => (h === n.id ? null : n.id))}>
                  <rect x={p.x - W / 2} y={p.y - 22} width={W} height={44} rx={14}
                    fill={hot === n.id ? 'rgba(16,185,129,0.25)' : 'rgba(255,255,255,0.06)'}
                    stroke={on ? 'rgba(52,211,153,0.6)' : 'rgba(255,255,255,0.1)'} style={{ transition: 'all .25s' }} />
                  <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize="14" fontWeight="500"
                    fill={on ? '#fff' : '#475569'}>{n.label}</text>
                </g>
              )
            })}
          </svg>
        </div>
      </div>
    </section>
  )
}