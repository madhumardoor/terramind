import { useEffect, useState } from 'react'
import { Brain, ChevronLeft, ChevronRight, Database, Factory, Globe2 } from 'lucide-react'

const SLIDES = [
  {
    icon: Globe2,
    title: 'One platform, many industries',
    text: 'TerraMind turns satellite, weather and map data into plain-language answers for agriculture, cities and manufacturing.',
    cta: 'Ask the agent',
    go: 'agent',
  },
  {
    icon: Database,
    title: 'Built on real data',
    text: 'Sentinel-2 imagery (49M pixels), NASA POWER weather, 6,253 OpenStreetMap features and indexed PDF reports.',
    cta: 'View datasets',
    go: 'data',
  },
  {
    icon: Brain,
    title: 'AI engines that reason',
    text: 'Geospatial analysis, NDVI, document search and a LangGraph agent that chooses its own tools.',
    cta: 'Open the map',
    go: 'map',
  },
  {
    icon: Factory,
    title: 'Industry modules',
    text: 'Agriculture risk, urban accessibility scoring and visual defect inspection on product images.',
    cta: 'Try inspection',
    go: 'manufacturing',
  },
]

export function GoalSlides({ onGo }: { onGo: (tab: string) => void }) {
  const [i, setI] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setI(v => (v + 1) % SLIDES.length), 7000)
    return () => clearInterval(id)
  }, [i])

  const move = (d: number) => setI(v => (v + d + SLIDES.length) % SLIDES.length)

  return (
    <div className="relative overflow-hidden rounded-2xl border border-edge bg-panel/70 backdrop-blur">
      <div
        className="flex transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${i * 100}%)` }}
      >
        {SLIDES.map(s => (
          <div key={s.title} className="w-full shrink-0 p-6 pb-14 md:p-8 md:pb-14">
            <s.icon size={28} className="mb-3 text-indigo-300" />
            <h2 className="text-xl font-semibold text-white md:text-2xl">{s.title}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">{s.text}</p>
            <button
              onClick={() => onGo(s.go)}
              className="mt-4 rounded-full border border-indigo-400/50 bg-indigo-500/15 px-4 py-1.5 text-sm text-indigo-100 transition hover:bg-indigo-500/30"
            >
              {s.cta}
            </button>
          </div>
        ))}
      </div>
      <div className="absolute bottom-4 right-4 flex items-center gap-2">
        <button onClick={() => move(-1)} className="rounded-full p-1.5 hover:bg-slate-800">
          <ChevronLeft size={16} />
        </button>
        {SLIDES.map((s, k) => (
          <button
            key={s.title}
            onClick={() => setI(k)}
            className={`h-1.5 rounded-full transition-all ${k === i ? 'w-6 bg-indigo-400' : 'w-1.5 bg-slate-600'}`}
          />
        ))}
        <button onClick={() => move(1)} className="rounded-full p-1.5 hover:bg-slate-800">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}