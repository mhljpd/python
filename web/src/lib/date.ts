/** 本地日历日 YYYY-MM-DD，避免 toISOString 在东八区晚上变成前一天 */
export function localYmd(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
