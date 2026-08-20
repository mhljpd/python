import type { CSSProperties } from 'react'

export function Skeleton({
  width,
  height,
  circle,
  className = '',
  style,
}: {
  width?: string | number
  height?: string | number
  circle?: boolean
  className?: string
  style?: CSSProperties
}) {
  return (
    <span
      className={`skeleton ${className}`}
      style={{
        width,
        height,
        borderRadius: circle ? '50%' : undefined,
        ...style,
      }}
    />
  )
}

export function SkeletonText({ lines = 1 }: { lines?: number }) {
  return (
    <div className="skeleton-text">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} height={14} />
      ))}
    </div>
  )
}

export function RosterSkeleton() {
  return (
    <div className="roster-skeleton">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="roster-skeleton-item">
          <Skeleton width={36} height={36} circle />
          <div style={{ flex: 1 }}>
            <Skeleton width="60%" height={14} />
            <Skeleton width="40%" height={12} style={{ marginTop: 8 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function DetailSkeleton() {
  return (
    <div className="detail-skeleton">
      <div className="detail-header-skeleton">
        <Skeleton width={56} height={56} />
        <div style={{ flex: 1 }}>
          <Skeleton width={120} height={22} />
          <Skeleton width={200} height={14} style={{ marginTop: 10 }} />
        </div>
      </div>
      <Skeleton width="100%" height={120} />
      <Skeleton width="100%" height={180} style={{ marginTop: 16 }} />
      <Skeleton width="100%" height={180} style={{ marginTop: 16 }} />
    </div>
  )
}
