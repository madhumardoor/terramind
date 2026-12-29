import { createPortal } from 'react-dom'
import { useEffect, useId, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { ArrowUp, MapPin, SquarePen } from 'lucide-react'
import { queryAgent, type AgentResponse, type ChatTurn } from '../api'

interface Msg {
  role: 'user' | 'agent'
  text: string
  result?: AgentResponse
  error?: boolean
  fresh?: boolean // animate with typewriter
}

export interface MapJump { amenityType?: string; radiusM?: number; center?: [number, number]; focusName?: string }
export interface AskRequest { id: number; q: string }

const SUGGESTIONS = [
  'What is the vegetation health?',
  'How many hospitals within 5km?',
  'Analyse agricultural risks',
  'Where are most schools concentrated?',
]

const ID_KEY = 'kshitva.chatId'
const MSGS_KEY = 'kshitva.messages'

/** Browser storage can be blocked, so every read and write is guarded. */
function readStored(key: string): string | null {
  try { return sessionStorage.getItem(key) } catch { return null }
}
function writeStored(key: string, value: string) {
  try { sessionStorage.setItem(key, value) } catch { /* memory still works until refresh */ }
}

function newChatId(): string {
  const id = crypto.randomUUID()
  writeStored(ID_KEY, id)
  return id
}

function loadMessages(): Msg[] {
  try {
    const saved = JSON.parse(readStored(MSGS_KEY) ?? '[]') as Msg[]
    return saved.map(m => ({ ...m, fresh: false }))
  } catch {
    return []
  }
}

/** Recent messages in the shape the server expects. Error notices are left out. */
function toHistory(msgs: Msg[]): ChatTurn[] {
  return msgs
    .filter(m => !m.error)
    .slice(-10)
    .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text.slice(0, 4000) }))
}

/** Pull an amenity type / radius out of the agent's tool calls so we can show it on the map. */
function mapJumpFrom(result?: AgentResponse): MapJump | null {
  const f = result?.map_focus
  if (f) {
    return {
      amenityType: f.amenity_type ?? undefined,
      radiusM: f.radius_m ?? undefined,
      center: f.lat != null && f.lon != null ? [f.lon, f.lat] : undefined,
      focusName: f.name ?? undefined,
    }
  }
  const call = result?.tool_calls.find(t => t.tool === 'find_nearby_amenities')
  if (!call) return null
  const type = call.args.amenity_type
  const radius = call.args.radius_m
  return {
    amenityType: typeof type === 'string' ? type : undefined,
    radiusM: typeof radius === 'number' ? radius : undefined,
  }
}

/** KSHITVA mark: a planet with a K cut out of it. */
function Logo({ size }: { size: number }) {
  const id = 'k' + useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 400 400" aria-hidden="true">
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="400">
        <circle cx="200" cy="200" r="200" fill="#fff" />
        <g fill="none" stroke="#000" strokeWidth={size < 40 ? 44 : 30}>
          <path d="M136 -20V420" />
          <path d="M362 -22L140 200L362 422" />
        </g>
        {size >= 40 && (
          <>
            <path d="M220 135A92 92 0 0 1 220 265M261 94A150 150 0 0 1 261 306" fill="none" stroke="#000" strokeWidth="16" />
            <path d="M205 180L225 200L205 220L185 200Z" fill="#000" />
          </>
        )}
      </mask>
      <rect width="400" height="400" fill="#ffffff" mask={`url(#${id})`} />
    </svg>
  )
}

const VOICES: Record<string, string> = {
  English: 'en-IN', Kannada: 'kn-IN', Hindi: 'hi-IN', Tamil: 'ta-IN', Telugu: 'te-IN', Marathi: 'mr-IN', Bengali: 'bn-IN',
}

/** Read an answer aloud, picking the voice from the script it is written in. */
function speak(text: string) {
  const u = new SpeechSynthesisUtterance(text.replace(/[*_#>`\\]/g, ''))
  u.lang = /[\u0C80-\u0CFF]/.test(text) ? 'kn-IN' : /[\u0B80-\u0BFF]/.test(text) ? 'ta-IN'
    : /[\u0C00-\u0C7F]/.test(text) ? 'te-IN' : /[\u0980-\u09FF]/.test(text) ? 'bn-IN'
    : /[\u0900-\u097F]/.test(text) ? 'hi-IN' : 'en-IN'
  speechSynthesis.cancel()
  speechSynthesis.speak(u)
}

function Typed({ text, animate, onTick }: { text: string; animate: boolean; onTick: () => void }) {
  const [n, setN] = useState(animate ? 0 : text.length)
  useEffect(() => {
    if (!animate) return
    const id = setInterval(() => {
      setN(v => {
        if (v >= text.length) { clearInterval(id); return v }
        return Math.min(text.length, v + Math.max(2, Math.ceil(text.length / 160)))
      })
      onTick()
    }, 16)
    return () => clearInterval(id)
  }, [animate, text, onTick])
  return (
    <div className={`md ${n < text.length ? 'caret' : ''}`}>
      <Markdown>{text.slice(0, n)}</Markdown>
    </div>
  )
}

export function AgentChat({ onShowOnMap, onAutoMap, ask, variant = 'card' }: {
  onShowOnMap: (j: MapJump) => void
  /** Called by itself when an answer is about a place, so the map follows the conversation */
  onAutoMap?: (j: MapJump) => void
  ask: AskRequest | null
  variant?: 'card' | 'panel'
}) {
  const [msgs, setMsgs] = useState<Msg[]>(loadMessages)
  const [chatId, setChatId] = useState(() => readStored(ID_KEY) ?? newChatId())
  const [input, setInput] = useState('')
  const [full, setFull] = useState(false)
  useEffect(() => {
    if (!full) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false) }
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', close)
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', close) }
  }, [full])
  const [lang, setLang] = useState('English')
  const [loading, setLoading] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const handled = useRef<number | null>(null)
  const loadingRef = useRef(false)
  const autoMapRef = useRef(onAutoMap)
  autoMapRef.current = onAutoMap

  // Scroll only the message list. scrollIntoView would also scroll the whole page and push the typing box off screen.
  const scroll = () => { const el = box.current; if (el) el.scrollTop = el.scrollHeight }
  useEffect(() => { scroll() }, [msgs, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { writeStored(MSGS_KEY, JSON.stringify(msgs)) }, [msgs])

  const startNewChat = () => {
    if (loadingRef.current) return
    setChatId(newChatId())
    setMsgs([])
  }

  const send = async (q: string) => {
    q = q.trim()
    if (!q || loadingRef.current) return
    loadingRef.current = true
    setInput('')
    setMsgs(m => [...m, { role: 'user', text: q }])
    setLoading(true)
    try {
      const res = await queryAgent(lang === 'English' ? q : `${q}\n\n(Please answer in ${lang}.)`, chatId, toHistory(msgs))
      setMsgs(m => [...m, { role: 'agent', text: res.data.answer, result: res.data, fresh: true }])
      const jump = res.data.map_focus ? mapJumpFrom(res.data) : null
      if (jump) autoMapRef.current?.(jump)
    } catch (e: any) {
      const detail = String(e?.response?.data?.detail ?? '')
      const busy = detail.includes('503') || detail.includes('UNAVAILABLE')
      setMsgs(m => [...m, {
        role: 'agent',
        text: busy
          ? 'The AI model is busy right now. Please try again in a minute.'
          : 'Agent query failed. The server may be waking up, so try again in a minute.',
        error: true,
      }])
    } finally {
      loadingRef.current = false
      setLoading(false)
    }
  }

  // questions fired from the ⌘K palette / overview prompt chips
  useEffect(() => {
    if (!ask || handled.current === ask.id) return
    handled.current = ask.id
    void send(ask.q)
  }, [ask]) // eslint-disable-line react-hooks/exhaustive-deps

  const inPanel = variant === 'panel'
  const topic = window.location.hash === '#/agriculture' ? /vegetation|agricultur/i : window.location.hash === '#/urban' ? /hospital|school/i : null
  const suggestions = SUGGESTIONS.filter(s => !topic || topic.test(s)).slice(0, inPanel ? 3 : 4)

  const view = (
    <div className={`${full ? 'fixed inset-0 z-[1000] px-[max(0px,calc((100vw-56rem)/2))]' : 'h-full'} flex min-h-0 flex-col bg-[#0a0a0a] text-sm text-[#ececec] ${
      inPanel ? '' : 'min-h-[480px] overflow-hidden rounded-2xl border border-[#262626]'}`}>
      {!inPanel && (
        <div className="flex items-center gap-2 border-b border-[#262626] px-4 py-3">
          <Logo size={20} />
          <span className="font-medium">Kshitva AI</span>
        </div>
      )}

      <div className="flex justify-end px-3 pt-2">
        <button onClick={() => setFull(v => !v)} className="rounded-full border border-[#333333] px-3 py-1 text-xs">
          {full ? 'Exit full screen' : 'Full screen'}
        </button>
      </div>

      <div ref={box} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <style>{'.kx-answer, .kx-answer * { color: #ececec !important; }'}</style>
        {msgs.length === 0 && (
          <div className="flex min-h-full flex-col items-center justify-center gap-4 text-center">
            <Logo size={48} />
            <p className="text-lg font-semibold">What do you want to know about Bengaluru?</p>
            <div className="grid w-full gap-2">
              {suggestions.map(s => (
                <button key={s} onClick={() => send(s)}
                  className="rounded-xl border border-[#333333] bg-[#171717] px-3 py-2.5 text-left text-[#d4d4d4] hover:border-[#21d4a0]">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m, i) => {
          const jump = mapJumpFrom(m.result)
          return m.role === 'user' ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-3xl bg-[#262626] px-4 py-2.5">{m.text}</div>
            </div>
          ) : (
            <div key={i} className="flex gap-3">
              <span className="mt-0.5 shrink-0"><Logo size={24} /></span>
              <div className={`min-w-0 flex-1 break-words leading-7 ${m.error ? 'text-[#fca5a5]' : 'kx-answer'}`}>
                <Typed text={m.text} animate={!!m.fresh} onTick={scroll} />
                <button onClick={() => speak(m.text)} className="mt-1 mr-3 text-xs underline underline-offset-4">Listen</button>
                {jump && (
                  <button onClick={() => onShowOnMap(jump)}
                    className="mt-2 flex items-center gap-1 rounded-full border border-[#333333] px-3 py-1 text-xs hover:border-[#21d4a0]">
                    <MapPin size={12} /> Show on map
                  </button>
                )}
              </div>
            </div>
          )
        })}

        {loading && (
          <div className="flex items-center gap-3 text-[#a3a3a3]">
            <span className="animate-pulse"><Logo size={24} /></span>
            Looking that up…
          </div>
        )}
      </div>

      <div className="px-3 pb-3 pt-2">
        <select value={lang} onChange={e => setLang(e.target.value)} aria-label="Answer language"
          className="mb-2 rounded-full border border-[#333333] bg-[#171717] px-3 py-1 text-xs text-[#ececec]">
          {Object.keys(VOICES).map(l => <option key={l}>{l}</option>)}
        </select>
        {msgs.length > 0 && (
          <button onClick={startNewChat} disabled={loading}
            className="mb-2 flex items-center gap-1 text-xs text-[#a3a3a3] hover:text-[#ffffff] disabled:opacity-40">
            <SquarePen size={12} /> New chat
          </button>
        )}
        <div className="flex items-end gap-2 rounded-[28px] border border-[#333333] bg-[#171717] p-2 focus-within:border-[#21d4a0]">
          <textarea
            rows={1}
            aria-label="Message Kshitva AI"
            className="max-h-32 min-w-0 flex-1 resize-none bg-transparent px-3 py-1.5 leading-6 text-[#ececec] placeholder-[#8a8a8a] outline-none [field-sizing:content]"
            placeholder="Message Kshitva AI"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void send(input)
              }
            }}
          />
          <button onClick={() => send(input)} disabled={loading || !input.trim()} aria-label="Send"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#21d4a0] text-[#000000] disabled:opacity-30">
            <ArrowUp size={18} />
          </button>
        </div>
      </div>
    </div>
  )

  return full ? createPortal(view, document.body) : view
}