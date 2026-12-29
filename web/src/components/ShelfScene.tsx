import { Candy, Coffee, Cookie, Donut, Package, type LucideIcon } from 'lucide-react'

// Drawn right to left, the way the rep reads the shelf.
const slots: { icon: LucideIcon; x: number }[] = [
  { icon: Cookie, x: 244 }, { icon: Coffee, x: 186 }, { icon: Package, x: 128 }, { icon: Candy, x: 70 }, { icon: Donut, x: 12 },
]
const gap = 2

const Gull = ({ y, size, second }: { y: number; size: number; second?: boolean }) => (
  <g className={`glide ${second ? 'second' : ''}`}><path className="wing" d={`M0 ${y} q${size * 0.28} ${-size * 0.35} ${size / 2} 0 q${size * 0.22} ${-size * 0.35} ${size / 2} 0`} fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2.5" strokeLinecap="round" /></g>
)

/** What the rep does, in one loop: check the shelf, find the gap, get it filled. */
export function ShelfScene({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 132" className={`scene overflow-hidden ${className}`} aria-hidden="true">
      <Gull y={18} size={26} />
      <Gull y={34} size={18} second />
      {slots.map(({ icon: Icon, x }, i) => {
        const missing = i === gap
        return (
          <g key={x} style={{ '--i': i } as React.CSSProperties}>
            {missing && <rect className="gap" x={x + 1} y="67" width="42" height="42" rx="11" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="5 5" />}
            <g className={missing ? 'fill' : 'drop'}>
              <rect x={x} y="66" width="44" height="44" rx="12" fill={missing ? 'var(--color-accent)' : '#fff'} />
              <Icon x={x + 10} y={76} width={24} height={24} color={missing ? 'var(--color-ink)' : 'var(--color-brand)'} strokeWidth={1.9} />
            </g>
            {!missing && <g className="tick"><circle cx={x + 40} cy="66" r="9" fill="var(--color-ok)" stroke="#fff" strokeWidth="2" /><path d={`M${x + 36} 66 l3 3 l5 -6`} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></g>}
          </g>
        )
      })}
      <g className="scan" fill="none" stroke="var(--color-accent)" strokeWidth="3.5" strokeLinecap="round">
        <path d="M238 72 v-6 q0 -6 6 -6 h6 M282 60 h6 q6 0 6 6 v6 M294 104 v6 q0 6 -6 6 h-6 M250 116 h-6 q-6 0 -6 -6 v-6" />
      </g>
      <rect x="0" y="112" width="300" height="6" rx="3" fill="#fff" />
      <path d="M28 118 v12 M272 118 v12" stroke="#fff" strokeOpacity=".6" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}
