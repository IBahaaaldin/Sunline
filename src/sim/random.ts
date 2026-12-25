/** Mulberry32. Pure: returns the value and the seed to use next. */
export function nextRandom(seed: number): [value: number, seed: number] {
  const next = (seed + 0x6d2b79f5) | 0
  let x = Math.imul(next ^ (next >>> 15), 1 | next)
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
  return [((x ^ (x >>> 14)) >>> 0) / 4_294_967_296, next]
}
