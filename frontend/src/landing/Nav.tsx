import { useState } from 'react'
import { Menu, Moon, Sun, X } from 'lucide-react'

export const NAV_ITEMS = [
  { id: 'solutions', label: 'Solutions' }, 
  { id: 'agriculture', label: 'Agriculture' },
  { id: 'urban', label: 'Urban' },
  { id: 'manufacturing', label: 'Manufacturing' },
  { id: 'documents', label: 'Documents' },
  { id: 'about', label: 'About' },
]

export function Nav({ solid, onNavigate, theme, onToggleTheme }: {
  solid: boolean
  onNavigate: (id: string) => void
  theme: 'dark' | 'light'
  onToggleTheme: () => void
}) {
  const [open, setOpen] = useState(false)
  const go = (id: string) => { setOpen(false); onNavigate(id) }

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        solid
          ? 'border-b border-white/10 bg-[#0b1220]/85 shadow-lg backdrop-blur-xl'
          : 'bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 md:h-20 md:px-8">
        <button onClick={() => go('top')} className="flex items-center gap-2.5 text-white" aria-label="KSHITVA home">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-[#04201a] shadow-lg shadow-emerald-500/30">
            <svg width="22" height="22" viewBox="0 0 400 400" aria-hidden="true">
              <mask id="nav-mark"><circle cx="200" cy="200" r="200" fill="#fff" /><g fill="none" stroke="#000" strokeWidth="44"><path d="M136 -20V420" /><path d="M362 -22L140 200L362 422" /></g></mask>
              <rect width="400" height="400" fill="currentColor" mask="url(#nav-mark)" />
            </svg>
          </span>
          <span className="tm-display text-xl font-semibold tracking-tight">KSHITVA</span>
        </button>

        <nav className="ml-8 hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map(i => (
            <button
              key={i.id}
              onClick={() => go(i.id)}
              className="rounded-full px-4 py-2 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              {i.label}
            </button>
          ))}
        </nav>

        <button
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="ml-auto flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-2 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>

        <button
          onClick={() => setOpen(o => !o)}
          className="rounded-lg p-2 text-white lg:hidden"
          aria-label="Toggle menu"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {open && (
        <div className="border-t border-white/10 bg-[#0b1220]/95 px-5 pb-5 pt-2 backdrop-blur-xl lg:hidden">
          {NAV_ITEMS.map(i => (
            <button
              key={i.id}
              onClick={() => go(i.id)}
              className="block w-full rounded-lg px-3 py-3 text-left text-slate-200 hover:bg-white/10"
            >
              {i.label}
            </button>
          ))}
        </div>
      )}
    </header>
  )
}
