export const sectors = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
]
export function value(x: number, y: number) {
  const r = Math.hypot(x, y)
  if (r < 0.04) return 50
  if (r < 0.096) return 25
  if (r > 1) return 0
  const n = sectors[(Math.round((Math.atan2(x, y) * 10) / Math.PI) + 20) % 20]
  return n * (r > 0.945 ? 2 : r > 0.575 && r < 0.63 ? 3 : 1)
}
