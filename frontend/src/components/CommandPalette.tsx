import { useEffect, useMemo, useRef, useState } from 'react'
import { CornerDownLeft, Database, Layers, LayoutDashboard, Map as MapIcon, Search, Sparkles } from 'lucide-react'

export interface PaletteActions {
  ask: (q: string) => void
  go: (tab: 'overview' | 'map' | 'agent' | 'data') => void
  showType: (type: string) => void
}

interface Item { id: string; label: string; hint?: string; icon: React.ReactNode; run: () => void }

export function CommandPalette({ open, onClose, actions }: { open: boolean; onClose: () => void; actions: PaletteActions }) {
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => input.current?.focus(), 20) } }, [open])

  const items = useMemo<Item[]>(() => {
    const base: Item[] = [
      { id: 'go-overview', label: 'Go to Overview', icon: <LayoutDashboard size={15} />, run: () => actions.go('overview') },
      { id: 'go-map', label: 'Open Map', icon: <MapIcon size={15} />, run: () => actions.go('map') },
      { id: 'go-data', label: 'Open Data Catalogue', icon: <Database size={15} />, run: () => actions.go('data') },
      ...['hospital', 'school', 'bank', 'restaurant'].map(t => ({
        id: `show-${t}`, label: `Show ${t}s on map`, icon: <Layers size={15} />, run: () => actions.showType(t),
      })),
      ...['What is the vegetation health?', 'Analyse agricultural risks', 'How many hospitals within 5km?'].map(s => ({
        id: `ask-${s}`, label: s, hint: 'Ask AI', icon: <Sparkles size={15} />, run: () => actions.ask(s),
      })),
    ]
    const needle = q.trim().toLowerCase()
    const filtered = needle ? base.filter(i => i.label.toLowerCase().includes(needle)) : base
    return needle
      ? [{ id: 'ask-free', label: `Ask AI: “${q.trim()}”`, hint: 'Enter', icon: <Sparkles size={15} className="text-fuchsia-400" />, run: () => actions.ask(q.trim()) }, ...filtered]
      : filtered
  }, [q, actions])

  if (!open) return null
  const run = (i?: Item) => { if (!i) return; onClose(); i.run() }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] px-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="pop-in w-full max-w-xl rounded-2xl border border-edge bg-panel shadow-2xl shadow-indigo-900/30 overflow-hidden"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 border-b border-edge">
          <Search size={16} className="text-slate-400" />
          <input ref={input} value={q} onChange={e => { setQ(e.target.value); setIdx(0) }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(i + 1, items.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(i - 1, 0)) }
              if (e.key === 'Enter') run(items[idx])
              if (e.key === 'Escape') onClose()
            }}
            placeholder="Ask the AI or jump anywhere…"
            className="flex-1 bg-transparent py-4 text-sm outline-none placeholder-slate-500" />
          <kbd className="text-[10px] text-slate-400 border border-edge rounded px-1.5 py-0.5">ESC</kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-2">
          {items.map((it, i) => (
            <li key={it.id}>
              <button onMouseEnter={() => setIdx(i)} onClick={() => run(it)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left ${i === idx ? 'bg-indigo-500/15 text-white' : 'text-slate-300'}`}>
                <span className="text-indigo-300">{it.icon}</span>
                <span className="flex-1 truncate">{it.label}</span>
                {it.hint && <span className="text-[11px] text-slate-400">{it.hint}</span>}
                {i === idx && <CornerDownLeft size={13} className="text-slate-400" />}
              </button>
            </li>
          ))}
          {items.length === 0 && <li className="text-center text-sm text-slate-400 py-6">Nothing found</li>}
        </ul>
      </div>
    </div>
  )
}
