import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { NdviStats } from '../api'

const NDVI_COLOURS: Record<string, string> = {
  dense_vegetation: '#22c55e',
  moderate_vegetation: '#86efac',
  sparse_vegetation: '#eab308',
  non_vegetation: '#64748b',
}
const tooltipStyle = { background: '#111a2e', border: '1px solid #1f2b45', borderRadius: 8, fontSize: 12 }

export function NdviDonut({ ndvi }: { ndvi: NdviStats }) {
  const data = Object.entries(ndvi.statistics.class_coverage).map(([k, v]) => ({
    name: k.replace(/_/g, ' '), key: k, value: +v.toFixed(1),
  }))
  return (
    <div className="flex items-center gap-4">
      <div className="h-44 w-44 shrink-0 relative">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={52} outerRadius={78} paddingAngle={2} stroke="none">
              {data.map(d => <Cell key={d.key} fill={NDVI_COLOURS[d.key] ?? '#64748b'} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v}%`} />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 grid place-items-center pointer-events-none text-center">
          <div>
            <div className="text-xl font-bold">{ndvi.interpretation.mean_ndvi.toFixed(2)}</div>
            <div className="text-[10px] text-slate-400">mean NDVI</div>
          </div>
        </div>
      </div>
      <ul className="space-y-1.5 text-xs flex-1">
        {data.map(d => (
          <li key={d.key} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: NDVI_COLOURS[d.key] ?? '#64748b' }} />
            <span className="text-slate-300 capitalize">{d.name}</span>
            <span className="ml-auto tabular-nums text-slate-400">{d.value}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function AmenityBars({ counts, onPick }: { counts: Record<string, number>; onPick: (type: string) => void }) {
  const data = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([name, value]) => ({ name, value }))
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={90} tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: '#1f2b45' }} contentStyle={tooltipStyle} />
          <Bar dataKey="value" radius={4} onClick={(d) => onPick(String((d as { name?: string }).name))} className="cursor-pointer">
            {data.map(d => <Cell key={d.name} fill="#a78bfa" />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
