import VegetationMap from '../components/VegetationMap'
import { useEffect, useRef, useState } from 'react'
import './landing.css'
import { Nav } from './Nav'
import { Hero } from './Hero'
import { Workspace, type WsTab } from './Workspace'
import { About, Cta, DocIntel, Footer, HowItWorks, Modules } from './Sections'
import { Heading } from './ui'
import { ManufacturingPanel } from '../components/ManufacturingPanel'
import { useLiveData } from './liveData'
import type { AskRequest } from '../components/AgentChat'

export type Theme = 'dark' | 'light'
const THEME_KEY = 'terramind.theme'
const readTheme = (): Theme => {
  try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

const SCREENS = [
  ['solutions', 'Solutions', 'All three modules together'], 
  ['agriculture', 'Agriculture', 'Crop insights and farmer schemes'],
  ['urban', 'Urban', 'Hospitals, schools and more on the map'],
  ['manufacturing', 'Manufacturing', 'Check a product photo'],
  ['documents', 'Documents', 'Upload files and ask about them'],
  ['about', 'About', 'How it works'],
]
/** Older section names used by the footer and hero buttons. */
const ALIASES: Record<string, string> = { platform: 'solutions', 'how-it-works': 'about', top: 'home' }
const readScreen = () => {
  const name = window.location.hash.replace('#/', '')
  return SCREENS.some(s => s[0] === name) ? name : 'home'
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

  const [screen, setScreen] = useState(readScreen)
  useEffect(() => {
    const onHash = () => {
      const next = readScreen()
      // a question already sent must not be sent again when the chat is reopened
      if (next !== 'workspace') setAsk(null)
      if (next === 'urban') setTab('map')
      if (next === 'agriculture') setTab('overview')
      setScreen(next)
    }
    onHash()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => { root.current?.scrollTo({ top: 0 }) }, [screen])

  const navigate = (id: string) => {
    const name = ALIASES[id] ?? id
    window.location.hash = name === 'home' ? '' : `/${name}`
  }

  const open = (t: WsTab, q?: string) => {
    if (q) { setAsk({ id: Date.now(), q }); setTab('agent') } else setTab(t)
    const target = t === 'map' ? 'urban' : t === 'manufacturing' ? 'manufacturing' : 'agriculture'; if (!q) { if (screen === target) root.current?.querySelector('.tm-ws')?.scrollIntoView({ behavior: 'smooth' }); else navigate(target) }
  }

  const workspace = (focus?: 'agriculture' | 'urban') => (
    <section className="bg-gradient-to-b from-[#14243a] to-[#0b1220] px-3 pb-12 pt-24 md:px-8">
      <div className="mx-auto max-w-7xl">
        <Workspace key={focus ?? 'all'} focus={focus} live={live} tab={tab} setTab={setTab} ask={ask} onAsk={q => open('agent', q)} theme={theme} onToggleTheme={toggleTheme} />
      </div>
    </section>
  )
  const module = (area: string) => <div className="pt-16"><Modules key={area} only={area} live={live} onOpen={open} /></div>

  return (
    <div ref={root} className="tm-landing" data-theme={theme}>
      <Nav solid={solid || screen !== 'home'} onNavigate={navigate} theme={theme} onToggleTheme={toggleTheme} />
      {screen === 'home' && (
        <>
          <Hero live={live} onOpen={open} onNavigate={navigate} /><Modules key={'home'} live={live} onOpen={open} />
          <div className="px-5 pb-20 md:px-8">
            <Heading eyebrow="Features" title={<>Choose a <span className="tm-gradient-text">screen</span></>} />
            <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SCREENS.map(([id, label, text]) => (
                <button key={id} onClick={() => navigate(id)} className="rounded-2xl border border-neutral-500/40 p-6 text-left">
                  <span className="block text-lg font-semibold">{label}</span>
                  <span className="mt-1 block text-sm text-neutral-500">{text}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      {screen === 'workspace' && workspace()}{screen === 'solutions' && <div className={'pt-16'}><Modules live={live} onOpen={open} /></div>}
      {screen === 'agriculture' && <>{module('Agriculture')}<VegetationMap />{workspace('agriculture')}</>}
      {screen === 'urban' && <>{module('Urban')}{workspace('urban')}</>}
      {screen === 'manufacturing' && (
        <>
          {module('Manufacturing')}
          <div className="mx-auto max-w-5xl px-5 pb-16"><ManufacturingPanel /></div>
        </>
      )}
      {screen === 'documents' && <div className="pt-16"><DocIntel onOpen={open} /></div>}
      {screen === 'about' && (
        <div className="pt-16">
          <HowItWorks />
          <About />
          <Cta onOpen={open} />
          <Footer onNavigate={navigate} />
        </div>
      )}
    </div>
  )
}
