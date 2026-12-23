import { useState } from 'react'
import Markdown from 'react-markdown'

const API = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')

async function call(path: string, init: RequestInit) {
  const res = await fetch(`${API}/docchat/${path}`, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Something went wrong. Try again.')
  return data
}

export function DocIntel(_props: { onOpen?: unknown }) {
  const [doc, setDoc] = useState<{ session_id: string; files: string[] } | null>(null)
  const [q, setQ] = useState('')
  const [chat, setChat] = useState<{ q: string; a: string; sources: string[]; cached: boolean }[]>([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label)
    setError('')
    try { await work() } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.') }
    setBusy('')
  }

  const upload = (list?: FileList | null) => {
    const files = Array.from(list ?? [])
    if (!files.length) return
    void run('Reading your files…', async () => {
      let session = doc?.session_id ?? ''
      for (const file of files) {
        const body = new FormData()
        body.append('file', file)
        body.append('session_id', session)
        const result = await call('upload', { method: 'POST', body })
        session = result.session_id
        setDoc(result)
      }
      setChat([])
    })
  }

  const ask = () => {
    const question = q.trim()
    if (!doc || !question || busy) return
    void run('Finding the answer…', async () => {
      const r = await call('ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: doc.session_id, question }),
      })
      setChat(c => [...c, { q: question, a: r.answer, sources: r.sources, cached: r.cached }])
      setQ('')
    })
  }

  return (
    <section id="documents" className="scroll-mt-20 px-5 py-24 md:px-8">
      <div className="mx-auto max-w-3xl">
        <h2 className="tm-display text-center text-4xl md:text-6xl">Ask your documents</h2>
        <p className="mt-4 text-center text-neutral-500">Upload PDF, DOCX, TXT, MD or CSV files (5 MB each), then ask about them.</p>

        <label className="mt-8 block cursor-pointer rounded-3xl border-2 border-dashed border-neutral-500/50 p-8 text-center focus-within:border-neutral-500"
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); if (!busy) upload(e.dataTransfer.files) }}>
          <input type="file" multiple accept=".pdf,.docx,.txt,.md,.csv" className="sr-only" disabled={!!busy}
            onChange={e => { upload(e.target.files); e.target.value = '' }} />
          <span className="font-semibold">{doc ? doc.files.join(', ') : 'Click to choose files, or drop them here'}</span>
          {doc && <span className="mt-1 block text-sm text-neutral-500">Click to add more files</span>}
        </label>
        <p className="mt-2 text-center text-xs text-neutral-500">No AI is used. Your file text and questions may be saved, so do not upload private documents.</p>

        <div className="mt-6 space-y-5">
          {chat.map((c, i) => (
            <div key={i} className="rounded-2xl border border-neutral-500/30 p-5">
              <p className="font-semibold">{c.q}</p>
              <div className="md mt-2 leading-7"><Markdown>{c.a}</Markdown></div>
              <p className="mt-2 text-xs text-neutral-500">{c.cached ? 'Saved answer, no tokens used. ' : ''}{c.sources.length > 0 && `Searched: ${c.sources.join(', ')}`}</p>
            </div>
          ))}
        </div>

        <p role="status" className="mt-4 text-center text-sm text-neutral-500">{busy}</p>
        {error && <p role="alert" className="text-center text-sm text-red-500">{error}</p>}

        {doc && (
          <div className="mt-4 flex gap-2">
            <input value={q} maxLength={500} aria-label="Your question" placeholder="Ask about your document"
              onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && ask()}
              className="min-w-0 flex-1 rounded-full border border-neutral-500/50 bg-transparent px-5 py-3 outline-none focus:border-neutral-500" />
            <button onClick={ask} disabled={!!busy || !q.trim()}
              className="rounded-full border border-neutral-500/50 px-6 py-3 font-medium disabled:opacity-40">Ask</button>
          </div>
        )}
      </div>
    </section>
  )
}
