import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, ScanSearch, Upload } from 'lucide-react'
import { inspectProduct, type InspectResult } from '../manufacturingApi'

export function ManufacturingPanel() {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<InspectResult | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // counts picks and runs, so a late reply is never shown under a different image
  const request = useRef(0)

  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const pick = (f?: File | null) => {
    if (!f) return
    request.current += 1
    setLoading(false)
    setFile(f)
    setResult(null)
    setError('')
  }

  const run = async () => {
    if (!file || loading) return
    const mine = ++request.current
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const res = await inspectProduct(file)
      if (mine !== request.current) return
      setResult(res.data)
    } catch (e: any) {
      if (mine !== request.current) return
      const status = e?.response?.status
      const detail = String(e?.response?.data?.detail ?? '')
      setError(
        status === 413 || status === 429 || status === 502
          ? detail || 'Inspection failed. Please try again.'
          : status === 422
          ? detail || 'Unsupported image. Use JPEG, PNG or WebP.'
          : status === 503
            ? detail || 'Inspection is not available on this server right now.'
            : status
              ? `Server error ${status}: ${detail || 'inspection failed.'}`
              : 'Could not reach the server, or it ran out of memory. Try again in a minute.',
      )
    } finally {
      if (mine === request.current) setLoading(false)
    }
  }

  const bad = !!result?.is_defective
  const unsure = result?.label === 'UNCERTAIN'
  const tone = unsure ? 'text-amber-300' : bad ? 'text-red-400' : 'text-green-400'

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="fade-up rounded-2xl border border-edge bg-panel/70 p-4 backdrop-blur">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium">
          <ScanSearch size={16} className="text-fuchsia-300" />
          Product image
        </div>
        <div
          onClick={() => input.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); pick(e.dataTransfer.files?.[0]) }}
          className="grid h-72 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-edge bg-slate-900/60 hover:border-indigo-400/60"
        >
          {preview ? (
            <img src={preview} alt="product" className="max-h-full max-w-full object-contain" />
          ) : (
            <div className="text-center text-sm text-slate-400">
              <Upload className="mx-auto mb-2" />
              Drop an image or click to choose
              <br />
              JPEG, PNG or WebP
            </div>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={e => pick(e.target.files?.[0])}
        />
        <button
          onClick={run}
          disabled={!file || loading}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 py-2.5 text-sm font-medium disabled:opacity-40"
        >
          {loading ? (<><Loader2 size={16} className="animate-spin" />Inspecting…</>) : 'Inspect product'}
        </button>
      </section>

      <section className="fade-up rounded-2xl border border-edge bg-panel/70 p-4 backdrop-blur">
        <div className="mb-3 text-sm font-medium">Inspection result</div>
        {error && <div className="rounded-xl bg-red-900/20 p-3 text-sm text-red-300">{error}</div>}
        {!result && !error && <div className="text-sm text-slate-400">Upload an image and press Inspect.</div>}
        {result && (
          <div className="space-y-4">
            <div className={`flex items-center gap-2 text-2xl font-bold ${tone}`}>
              {bad || unsure ? <AlertTriangle /> : <CheckCircle2 />}
              {result.label}
            </div>
            {result.confidence != null && (
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-400">
                <span>Confidence</span>
                <span>{(Number(result.confidence) * 100).toFixed(1)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full ${bad ? 'bg-red-400' : 'bg-green-400'}`}
                  style={{ width: `${Math.min(100, Number(result.confidence) * 100)}%` }}
                />
              </div>
            </div>
            )}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-edge bg-slate-900/60 p-3">
                <div className="text-xs text-slate-400">Risk level</div>
                {result.risk_level}
              </div>
              <div className="rounded-xl border border-edge bg-slate-900/60 p-3">
                <div className="text-xs text-slate-400">
                  {result.engine === 'gemini' ? 'Checked by' : 'Score / threshold'}
                </div>
                {result.engine === 'gemini'
                  ? 'Gemini (visual check)'
                  : `${Number(result.anomaly_score).toFixed(3)} / ${Number(result.threshold).toFixed(3)}`}
              </div>
            </div>
            {result.summary && <p className="text-sm leading-relaxed text-slate-200">{result.summary}</p>}
            {!!result.defects?.length && (
              <ul className="list-disc space-y-1 pl-4 text-sm text-slate-300">
                {result.defects.map((d, i) => (
                  <li key={i}>{d.type}{d.location && `, ${d.location}`} ({d.severity})</li>
                ))}
              </ul>
            )}
            <p className="text-sm leading-relaxed text-slate-300">{result.recommendation}</p>
          </div>
        )}
      </section>
    </div>
  )
}
