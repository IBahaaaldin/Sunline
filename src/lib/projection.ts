/** Miller cylindrical projection, cropped to the populated latitudes. */
const RAD = Math.PI / 180
export const LON_MIN = -168
export const LON_MAX = 180
const LAT_MIN = -56
const LAT_MAX = 74

const miller = (lat: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD))
const TOP = miller(LAT_MAX)
const HEIGHT = TOP - miller(LAT_MIN)
const WIDTH = (LON_MAX - LON_MIN) * RAD

export const MAP_ASPECT = WIDTH / HEIGHT
/** SVG user units used by every map overlay. */
export const MAP_W = 1000
export const MAP_H = MAP_W / MAP_ASPECT

export const projectX = (lon: number) => (lon - LON_MIN) / (LON_MAX - LON_MIN)
export const projectY = (lat: number) => (TOP - miller(Math.max(-85, Math.min(85, lat)))) / HEIGHT
/** Radians of map height covered by one map-width fraction row. */
export const rowToY = (row: number, stepDeg: number) => ((row + 0.5) * stepDeg * RAD * 0.866) / HEIGHT
export function yToLat(y: number): number {
  const m = TOP - y * HEIGHT
  return ((Math.atan(Math.exp(0.8 * m)) - Math.PI / 4) / 0.4) / RAD
}
