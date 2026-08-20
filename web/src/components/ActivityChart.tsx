import { useMemo, useState } from 'react'
import type { DailyLog } from '../types'

export function ActivityChart({
  logs,
  height = 120,
}: {
  logs: DailyLog[]
  height?: number
}) {
  const [hover, setHover] = useState<{ idx: number; x: number; y: number } | null>(null)

  const data = useMemo(() => {
    const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date))
    return sorted.slice(-30)
  }, [logs])

  const max = useMemo(() => {
    return Math.max(1, ...data.map((d) => d.activity || 0))
  }, [data])

  if (!data.length) {
    return (
      <div
        className="activity-chart-empty"
        style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <span style={{ color: 'var(--text-3)', fontSize: 13 }}>暂无数据</span>
      </div>
    )
  }

  const barWidth = Math.max(4, Math.min(18, 360 / data.length))
  const gap = 2

  return (
    <div className="activity-chart" style={{ position: 'relative' }}>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${data.length * (barWidth + gap)} ${height}`}
        preserveAspectRatio="none"
      >
        {data.map((d, i) => {
          const h = ((d.activity || 0) / max) * (height - 24)
          const x = i * (barWidth + gap)
          const y = height - h - 16
          return (
            <rect
              key={d.date}
              x={x}
              y={y}
              width={barWidth}
              height={Math.max(2, h)}
              rx={2}
              fill="var(--accent)"
              opacity={0.85}
              onMouseEnter={(e) =>
                setHover({
                  idx: i,
                  x: e.clientX,
                  y: e.clientY,
                })
              }
              onMouseMove={(e) =>
                setHover({
                  idx: i,
                  x: e.clientX,
                  y: e.clientY,
                })
              }
              onMouseLeave={() => setHover(null)}
            />
          )
        })}
      </svg>
      {hover && (
        <div
          className="activity-tooltip"
          style={{
            position: 'fixed',
            left: hover.x + 12,
            top: hover.y - 36,
            zIndex: 90,
          }}
        >
          <div>{data[hover.idx].date}</div>
          <div>活跃度 {data[hover.idx].activity}</div>
        </div>
      )}
    </div>
  )
}
