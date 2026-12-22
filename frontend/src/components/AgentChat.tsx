import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { Bot, MapPin, Send, Sparkles, User } from 'lucide-react'
import { queryAgent, type AgentResponse, type ChatTurn } from '../api'

interface Msg {
  role: 'user' | 'agent'
  text: string
  result?: AgentResponse
  error?: boolean
  fresh?: boolean // animate with typewriter
}

export interface MapJump { amenityType?: string; radiusM?: number }
export interface AskRequest { id: number; q: string }

const SUGGESTIONS = [
  'What is the vegetation health?',
  'How many hospitals within 5km?',
  'Analyse agricultural risks',
  'Where are most schools concentrated?',
]

const ID_KEY = 'terramind.chatId'
const MSGS_KEY = 'terramind.messages'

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
  const call = result?.tool_calls.find(t => t.tool === 'find_nearby_amenities')
  if (!call) return null
  const type = call.args.amenity_type
  const radius = call.args.radius_m
  return {
    amenityType: typeof type === 'string' ? type : undefined,
    radiusM: typeof radius === 'number' ? radius : undefined,
  }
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

export function AgentChat({ onShowOnMap, ask, variant = 'card' }: {
  onShowOnMap: (j: MapJump) => void
  ask: AskRequest | null
  variant?: 'card' | 'panel'
}) {
  const [msgs, setMsgs] = useState<Msg[]>(loadMessages)
  const [chatId, setChatId] = useState(() => readStored(ID_KEY) ?? newChatId())
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const handled = useRef<number | null>(null)
  const loadingRef = useRef(false)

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
      const res = await queryAgent(q, chatId, toHistory(msgs))
      setMsgs(m => [...m, { role: 'agent', text: res.data.answer, result: res.data, fresh: true }])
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

  // Plain side-panel version used on the landing page: no icons, gradients or glow.
  if (variant === 'panel') {
    return (
      <div className="flex h-full min-h-0 flex-col bg-white text-sm text-neutral-900">
        <div ref={box} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {msgs.length === 0 && (
            <div>
              <p className="text-neutral-700">Ask Kshitva AI about Bengaluru's vegetation, weather, places or farming risk.</p>
              <ul className="mt-3 space-y-2">
                {SUGGESTIONS.slice(0, 3).map(s => (
                  <li key={s}>
                    <button onClick={() => send(s)}
                      className="text-left text-neutral-900 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-900">
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {msgs.map((m, i) => {
            const jump = mapJumpFrom(m.result)
            return m.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] rounded-xl bg-neutral-900 px-3 py-2 text-[#ffffff]">{m.text}</div>
              </div>
            ) : (
              <div key={i} className={`leading-relaxed ${m.error ? 'text-red-700' : 'text-neutral-800'}`}>
                <Typed text={m.text} animate={!!m.fresh} onTick={scroll} />
                {jump && (
                  <button onClick={() => onShowOnMap(jump)} className="mt-1 text-xs text-neutral-900 underline underline-offset-4">
                    Show on map
                  </button>
                )}
              </div>
            )
          })}
          {loading && <div className="text-neutral-500">Looking that up…</div>}
        </div>
        <div className="border-t border-neutral-200 px-3 py-3">
          {msgs.length > 0 && (
            <button onClick={startNewChat} disabled={loading} className="mb-2 text-xs text-neutral-500 underline underline-offset-4 hover:text-neutral-900 disabled:opacity-40">
              New chat
            </button>
          )}
          <div className="flex gap-2">
            <input
              className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-neutral-900 placeholder-neutral-400 outline-none focus:border-neutral-900"
              placeholder="Message Kshitva AI"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && send(input)}
            />
            <button onClick={() => send(input)} disabled={loading || !input.trim()}
              className="rounded-lg bg-neutral-900 px-4 py-2 text-[#ffffff] disabled:opacity-40">
              Send
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="spotlight bg-panel/70 backdrop-blur rounded-2xl border border-edge flex flex-col h-full min-h-[480px]">
      <div className="px-4 py-3 border-b border-edge flex items-center gap-2">
        <span className="h-6 w-6 rounded-lg bg-gradient-to-br from-indigo-500 to-fuchsia-500 grid place-items-center">
          <Sparkles size={13} className="text-white" />
        </span>
        <span className="text-sm font-medium">TerraMind Agent</span>
        {msgs.length > 0 && (
          <button onClick={startNewChat} disabled={loading}
            className="ml-auto text-xs border border-edge rounded-full px-2.5 py-1 text-slate-300 hover:border-indigo-400/50 disabled:opacity-40">
            New chat
          </button>
        )}
      </div>

      <div ref={box} className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
        {msgs.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center gap-5 py-8">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-fuchsia-500/30 blur-xl animate-pulse" />
              <div className="relative p-4 rounded-2xl bg-gradient-to-br from-indigo-500/30 to-fuchsia-500/30 border border-indigo-400/30">
                <Sparkles size={28} className="text-indigo-200" />
              </div>
            </div>
            <div>
              <div className="font-semibold text-lg ai-text">Ask anything about Bengaluru</div>
              <div className="text-sm text-slate-400 mt-1">Vegetation, weather, amenities, agricultural risk…</div>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-lg">
              {SUGGESTIONS.map(s => (
                <button key={s} onClick={() => send(s)}
                  className="text-sm bg-slate-800/70 hover:bg-indigo-500/15 hover:border-indigo-400/50 border border-edge rounded-full px-3 py-1.5 text-slate-300 transition">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m, i) => {
          const jump = mapJumpFrom(m.result)
          return (
            <div key={i} className={`fade-up flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
              {m.role === 'agent' && (
                <span className="shrink-0 h-7 w-7 rounded-lg bg-gradient-to-br from-indigo-500/30 to-fuchsia-500/30 text-indigo-200 grid place-items-center"><Bot size={15} /></span>
              )}
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                m.role === 'user' ? 'bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white'
                : m.error ? 'bg-red-900/20 text-red-300' : 'bg-slate-900/70 border border-edge text-slate-200'}`}>
                {m.role === 'agent'
                  ? <Typed text={m.text} animate={!!m.fresh} onTick={scroll} />
                  : m.text}

                {jump && (
                  <div className="mt-2 flex border-t border-edge pt-2 text-xs">
                    <button onClick={() => onShowOnMap(jump)}
                      className="flex items-center gap-1 text-indigo-300 hover:text-indigo-200">
                      <MapPin size={12} /> Show on map
                    </button>
                  </div>
                )}
              </div>
              {m.role === 'user' && (
                <span className="shrink-0 h-7 w-7 rounded-lg bg-slate-700 grid place-items-center"><User size={15} /></span>
              )}
            </div>
          )
        })}

        {loading && (
          <div className="flex items-center gap-3 text-sm text-slate-400">
            <span className="shrink-0 h-7 w-7 rounded-lg bg-gradient-to-br from-indigo-500/30 to-fuchsia-500/30 grid place-items-center"><Bot size={15} className="text-indigo-200" /></span>
            <span className="flex gap-1">
              <i className="think-dot w-1.5 h-1.5 rounded-full bg-indigo-300" />
              <i className="think-dot w-1.5 h-1.5 rounded-full bg-fuchsia-300" />
              <i className="think-dot w-1.5 h-1.5 rounded-full bg-emerald-300" />
            </span>
            Looking that up…
          </div>
        )}
      </div>

      <div className="p-3 border-t border-edge">
        <div className="ai-glow flex gap-2 rounded-2xl bg-slate-900/80 border border-edge p-1.5 transition">
          <input
            className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder-slate-500 outline-none"
            placeholder="Ask about Bengaluru's vegetation, hospitals, weather…"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && send(input)}
          />
          <button onClick={() => send(input)} disabled={loading || !input.trim()}
            className="bg-gradient-to-br from-indigo-500 to-fuchsia-500 hover:brightness-110 disabled:opacity-40 rounded-xl px-4 transition">
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}
