import type { RadarScores } from '../types'

const LABELS: Record<keyof RadarScores, string> = {
  attendance: '出勤',
  homework: '作业',
  participation: '参与',
  mastery: '掌握',
  progress: '进步',
}

const KEYS = Object.keys(LABELS) as (keyof RadarScores)[]

export function RadarChart({ scores, size = 220 }: { scores: RadarScores; size?: number }) {
  const padding = 28
  const center = size / 2
  const radius = (size - padding * 2) / 2
  const angleStep = (Math.PI * 2) / KEYS.length
  const startAngle = -Math.PI / 2

  function point(value: number, i: number) {
    const angle = startAngle + i * angleStep
    const r = (value / 100) * radius
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    }
  }

  function axisPoint(i: number) {
    const angle = startAngle + i * angleStep
    return {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
    }
  }

  const values = KEYS.map((k) => scores[k])
  const pathPoints = values.map((v, i) => point(v, i))
  const pathD = pathPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(' ') + ' Z'

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="radar-chart">
      {[0.25, 0.5, 0.75, 1].map((ratio) => {
        const r = radius * ratio
        const polygon = Array.from({ length: KEYS.length })
          .map((_, i) => {
            const a = startAngle + i * angleStep
            return `${center + r * Math.cos(a)},${center + r * Math.sin(a)}`
          })
          .join(' ')
        return (
          <polygon
            key={ratio}
            points={polygon}
            fill="none"
            stroke="var(--panel-border)"
            strokeWidth={1}
            opacity={0.6}
          />
        )
      })}

      {KEYS.map((_, i) => {
        const p = axisPoint(i)
        return (
          <line
            key={i}
            x1={center}
            y1={center}
            x2={p.x}
            y2={p.y}
            stroke="var(--panel-border)"
            strokeWidth={1}
            opacity={0.6}
          />
        )
      })}

      <path
        d={pathD}
        fill="url(#radarFill)"
        stroke="var(--accent)"
        strokeWidth={2}
        strokeLinejoin="round"
      />

      {pathPoints.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={4}
          fill="var(--accent)"
          stroke="var(--panel-solid)"
          strokeWidth={2}
        />
      ))}

      {KEYS.map((key, i) => {
        const p = axisPoint(i)
        const label = LABELS[key]
        const dx = p.x - center
        const dy = p.y - center
        const textX = p.x + (dx > 0 ? 8 : dx < 0 ? -8 : 0)
        const textY = p.y + (dy > 0 ? 14 : dy < 0 ? -6 : 0)
        const textAnchor = dx > 0 ? 'start' : dx < 0 ? 'end' : 'middle'
        return (
          <text
            key={key}
            x={textX}
            y={textY}
            textAnchor={textAnchor}
            fill="var(--text-2)"
            fontSize={11}
            fontWeight={500}
          >
            {label}
          </text>
        )
      })}

      <defs>
        <linearGradient id="radarFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.08} />
        </linearGradient>
      </defs>
    </svg>
  )
}
