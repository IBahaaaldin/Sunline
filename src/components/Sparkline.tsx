/** A small trend line with a marker on the latest value. */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const W = 120
  const H = 32
  const PAD = 5
  const min = Math.min(...values)
  const spread = Math.max(...values) - min
  const points = values.map((v, i) => [
    PAD + (i / Math.max(1, values.length - 1)) * (W - PAD * 2),
    spread === 0 ? H / 2 : H - PAD - ((v - min) / spread) * (H - PAD * 2),
  ] as const)
  const last = points.at(-1)
  if (!last || !points.flat().every(Number.isFinite)) return null
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-full max-w-30" aria-hidden>
      <polyline
        points={points.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}
        fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
      />
      <circle cx={last[0]} cy={last[1]} r="4" fill={color} stroke="var(--color-panel)" strokeWidth="2" />
    </svg>
  )
}
