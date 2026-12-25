const RAD = Math.PI / 180
const DAY_MS = 86_400_000

export interface SubsolarPoint {
  lon: number
  lat: number
}

/** The point on Earth where the sun is directly overhead. Accurate to about a degree of latitude. */
export function subsolarPoint(t: number): SubsolarPoint {
  const date = new Date(t)
  const dayOfYear = (t - Date.UTC(date.getUTCFullYear(), 0, 0)) / DAY_MS
  const hours = (((t % DAY_MS) + DAY_MS) % DAY_MS) / 3_600_000
  return {
    lon: 180 - hours * 15,
    lat: -23.44 * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365),
  }
}

/** Sine of the sun's elevation: 1 overhead, 0 on the horizon, negative at night. */
export function sunElevation(lon: number, lat: number, sun: SubsolarPoint): number {
  return (
    Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) +
    Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD)
  )
}

/** Latitude of the day/night line at a longitude. */
export function terminatorLatitude(lon: number, sun: SubsolarPoint): number {
  // Near an equinox the line runs pole to pole and the tangent blows up.
  const tilt = Math.abs(sun.lat) < 0.5 ? 0.5 * Math.sign(sun.lat || 1) : sun.lat
  return Math.atan(-Math.cos((lon - sun.lon) * RAD) / Math.tan(tilt * RAD)) / RAD
}
