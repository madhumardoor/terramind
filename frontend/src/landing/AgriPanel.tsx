import { useState } from 'react'

// [name, category, what you get, extra search words, official website]
const PORTAL = 'https://www.myscheme.gov.in'
const SCHEMES: [string, string, string, string, string][] = [
  ['PM-KISAN', 'Money', '₹6,000 a year in three instalments to eligible land-holding farmer families. e-KYC is required.', 'income support cash', 'https://pmkisan.gov.in'],
  ['PM Kisan Maandhan (PM-KMY)', 'Money', '₹3,000 monthly pension after age 60 for small and marginal farmers who join between 18 and 40 and contribute monthly.', 'pension old age', 'https://pmkmy.gov.in'],
  ['PM Fasal Bima Yojana', 'Insurance', 'Crop insurance. The farmer’s premium is capped at 2% for Kharif, 1.5% for Rabi and 5% for commercial and horticultural crops.', 'crop loss flood drought pest', 'https://pmfby.gov.in'],
  ['Kisan Credit Card', 'Loans', 'Short-term farm credit at lower interest, also for dairy and fisheries. Apply at your bank.', 'loan kcc credit', PORTAL],
  ['Agriculture Infrastructure Fund', 'Loans', 'Financing for warehouses, cold storage and other post-harvest facilities.', 'loan storage godown', 'https://agriinfra.dac.gov.in'],
  ['Soil Health Card', 'Farming', 'Soil testing with fertiliser advice for your field.', 'soil test fertiliser', 'https://soilhealth.dac.gov.in'],
  ['PM Krishi Sinchayee Yojana', 'Water', 'Support for irrigation and water-saving methods such as drip and sprinkler.', 'irrigation drip sprinkler', 'https://pmksy.gov.in'],
  ['PM-KUSUM', 'Water', 'Support for solar irrigation pumps.', 'solar pump electricity', 'https://pmkusum.mnre.gov.in'],
  ['Farm Mechanisation (SMAM)', 'Farming', 'Subsidy on tractors, tools and other farm machines.', 'machine tractor equipment subsidy', 'https://agrimachinery.nic.in'],
  ['e-NAM', 'Selling', 'Online national market to get bids for your produce.', 'market price sell mandi', 'https://enam.gov.in'],
  ['PM Dhan-Dhaanya Krishi Yojana', 'Farming', 'Combined agriculture development in 100 selected districts.', 'district productivity', PORTAL],
]
const CATEGORIES = ['All', 'Money', 'Insurance', 'Loans', 'Water', 'Farming', 'Selling']

/** AgriVoice: find government schemes for farmers. */
export function AgriPanel() {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('All')
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const found = SCHEMES.filter(([name, cat, text, tags]) =>
    (category === 'All' || cat === category) &&
    words.every(w => `${name} ${cat} ${text} ${tags}`.toLowerCase().includes(w)))

  const listen = (text: string) => {
    speechSynthesis.cancel()
    speechSynthesis.speak(new SpeechSynthesisUtterance(text))
  }

  return (
    <div className="mx-auto mt-8 max-w-5xl">
      <h3 className="tm-display text-center text-3xl">AgriVoice: schemes for farmers</h3>
      <input value={q} onChange={e => setQ(e.target.value)} aria-label="Search schemes" placeholder="Search: loan, insurance, pump, pension…"
        className="mx-auto mt-4 block w-full max-w-xl rounded-full border border-neutral-500/50 bg-transparent px-5 py-3 outline-none" />
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {CATEGORIES.map(c => (
          <button key={c} onClick={() => setCategory(c)} aria-pressed={category === c}
            className={`rounded-full border border-neutral-500/50 px-4 py-1.5 text-sm ${category === c ? 'bg-neutral-500 text-[#ffffff]' : ''}`}>{c}</button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {found.map(([name, cat, text, , url]) => (
          <article key={name} className="rounded-2xl border border-neutral-500/40 p-5">
            <p className="text-xs text-neutral-500">{cat}</p>
            <h4 className="text-lg font-semibold">{name}</h4>
            <p className="mt-1 text-sm leading-6">{text}</p>
            <div className="mt-3 flex gap-4 text-sm underline">
              <a href={url} target="_blank" rel="noreferrer">{url === PORTAL ? 'Find on myScheme' : 'Official website'}</a>
              <button className="underline" onClick={() => listen(`${name}. ${text}`)}>Listen</button>
            </div>
          </article>
        ))}
      </div>
      {found.length === 0 && <p className="mt-4 text-center text-neutral-500">No match here. Try the myScheme portal below.</p>}
      <p className="mt-5 text-center text-sm text-neutral-500">
        Main central schemes, checked December 2026. Rules change, so confirm on the official site. For state and other schemes, search{' '}
        <a className="underline" href={PORTAL} target="_blank" rel="noreferrer">myScheme</a>.
      </p>
    </div>
  )
}
