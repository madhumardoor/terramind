import { useEffect, useRef, useState } from 'react'
import './landing.css'
import { Nav } from './Nav'
import { Hero } from './Hero'
import { Workspace, type WsTab } from './Workspace'
import { About, Cta, DocIntel, Footer, HowItWorks, Modules } from './Sections'
import { Heading } from './ui'
import { useLiveData } from './liveData'
import type { AskRequest } from '../components/AgentChat'

export type Theme = 'dark' | 'light'
const THEME_KEY = 'terramind.theme'
const readTheme = (): Theme => {
  try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

export default function Landing() {
  const root = useRef<HTMLDivElement>(null)
  const [solid, setSolid] = useState(false)
  const [tab, setTab] = useState<WsTab>('overview')
  const [ask, setAsk] = useState<AskRequest | null>(null)
  const live = useLiveData()
  const [theme, setTheme] = useState<Theme>(readTheme)
  const toggleTheme = () => setTheme(t => {
    const n: Theme = t === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem(THEME_KEY, n) } catch { /* the theme still works until refresh */ }
    return n
  })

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

  // Everything happens on this one page: open a workspace tab (optionally asking the agent) and scroll to it.
  const open = (t: WsTab, q?: string) => {
    if (q) { setAsk({ id: Date.now(), q }); setTab('agent') } else setTab(t)
    setTimeout(() => navigate('workspace'), 40)
  }

  return (
    <div ref={root} className="tm-landing" data-theme={theme}>
      <Nav solid={solid} onNavigate={navigate} theme={theme} onToggleTheme={toggleTheme} />
      <Hero live={live} onOpen={open} onNavigate={navigate} />

      <section id="platform" className="scroll-mt-16 bg-gradient-to-b from-[#14243a] to-[#0b1220] px-3 pb-24 pt-8 md:px-8">
        <div className="mx-auto max-w-7xl">
          <Heading dark eyebrow="Platform" title={<>The live <span className="tm-gradient-text">workspace</span></>}
            sub="This is the running application, not a mockup. Switch tabs, query the map, ask the agent." />
          <Workspace live={live} tab={tab} setTab={setTab} ask={ask} onAsk={q => open('agent', q)} theme={theme} onToggleTheme={toggleTheme} />
        </div>
      </section>

      <Modules live={live} onOpen={open} />
      <DocIntel onOpen={open} />
      <HowItWorks />
      <About />
      <Cta onOpen={open} />
      <Footer onNavigate={navigate} />
    </div>
  )
}
