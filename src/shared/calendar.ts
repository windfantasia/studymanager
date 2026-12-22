export function seoulDay(now: number) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now)
}

// Arithmetic on calendar dates, independent of the browser's local timezone.
export function sevenDays(start: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return []
  const first = Date.parse(start + 'T00:00:00Z')
  if (!Number.isFinite(first) || new Date(first).toISOString().slice(0, 10) !== start) return []
  return Array.from({ length: 7 }, (_, i) =>
    new Date(first + i * 86400000).toISOString().split('T')[0])
}
