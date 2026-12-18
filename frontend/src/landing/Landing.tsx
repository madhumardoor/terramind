import { useEffect, useRef, useState } from 'react'
import './landing.css'
import { Nav } from './Nav'

const STUBS = [
  { id: 'platform', title: 'Platform preview', note: 'Phase 3' },
  { id: 'solutions', title: 'Three intelligence modules', note: 'Phase 4' },
  { id: 'technology', title: 'Technology architecture', note: 'Phase 5' },
  { id: 'how-it-works', title: 'How TerraMind works', note: 'Phase 5' },
  { id: 'about', title: 'About the project', note: 'Phase 6' },
]

export default function Landing() {
  const root = useRef<HTMLDivElement>(null)
  const [solid, setSolid] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const onScroll = () => setSolid(el.scrollTop > 24)
    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const navigate = (id: string) => {
    if (id === 'top') { root.current?.scrollTo({ top: 0, behavior: 'smooth' }); return }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const launch = () => { window.location.hash = '#/app' }

  return (
    <div ref={root} className="tm-landing">
      <Nav solid={solid} onNavigate={navigate} onLaunch={launch} />

      {/* Hero placeholder (built in Phase 3) */}
      <section className="grid min-h-[80vh] place-items-center bg-gradient-to-b from-[#0b1220] to-[#14243a] px-6 text-center">
        <div>
          <h1 className="tm-display text-5xl text-white md:text-7xl">
            Understand Earth. <span className="tm-gradient-text">Transform Decisions.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-slate-300">Hero section arrives in Phase 3.</p>
          <button onClick={launch} className="tm-btn-primary mt-8 px-7 py-3 text-sm">Launch Application</button>
        </div>
      </section>

      {STUBS.map(s => (
        <section key={s.id} id={s.id} className="scroll-mt-20 px-6 py-24">
          <div className="mx-auto max-w-7xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600">{s.note}</p>
            <h2 className="tm-display mt-2 text-3xl md:text-5xl">{s.title}</h2>
          </div>
        </section>
      ))}

      <footer className="bg-[#0b1220] px-6 py-10 text-center text-sm text-slate-400">
        TerraMind AI. Footer is completed in Phase 6.
      </footer>
    </div>
  )
}