/** 12 色柔和调色盘（SaaS 风格），按姓名首字 hash 分配，保证视觉丰富 */
const PALETTE: Array<{ bg: string; color: string }> = [
  { bg: '#6366F1', color: '#fff' }, // indigo
  { bg: '#8B5CF6', color: '#fff' }, // violet
  { bg: '#EC4899', color: '#fff' }, // pink
  { bg: '#F97316', color: '#fff' }, // orange
  { bg: '#F59E0B', color: '#fff' }, // amber
  { bg: '#10B981', color: '#fff' }, // emerald
  { bg: '#14B8A6', color: '#fff' }, // teal
  { bg: '#06B6D4', color: '#fff' }, // cyan
  { bg: '#3B82F6', color: '#fff' }, // blue
  { bg: '#64748B', color: '#fff' }, // slate
  { bg: '#EF4444', color: '#fff' }, // red
  { bg: '#A855F7', color: '#fff' }, // purple
]

export function getAvatarColor(name: string): { bg: string; color: string } {
  if (!name) return PALETTE[0]
  const first = name.codePointAt(0) ?? 0
  const second = name.codePointAt(1) ?? 0
  const hash = (first * 31 + second) >>> 0
  return PALETTE[hash % PALETTE.length]
}
