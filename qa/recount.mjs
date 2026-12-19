// Independent of app, scorer and solver. Reconstruct the Bloom region in Cartesian
// coordinates by testing all five ellipses at each subpixel, then integrate the
// *archived* linear primary render. No display transfer or brightness rescaling.
import { readFileSync } from 'node:fs'
const file = new URL('../docs/data/linear/bloom-smooth-primary.json', import.meta.url)
const { image, pixels, screen } = JSON.parse(readFileSync(file))
const d = screen / pixels
let count = 0,
  power = 0
for (let i = 0; i < image.length; i++) {
  let weight = 0
  for (let k = 0; k < 16; k++) {
    const u = d * ((i % pixels) + ((k % 4) + 0.5) / 4) - screen / 2
    const v = d * (Math.floor(i / pixels) + (Math.floor(k / 4) + 0.5) / 4) - screen / 2
    const r = Math.sqrt(u * u + v * v)
    let intensity = Math.max(0, Math.min(1, 4 * (1.64 - r)))
    for (let j = 0; j < 5; j++) {
      const a = (2 * Math.PI * j) / 5,
        s = Math.sin(a),
        c = Math.cos(a)
      const radius = Math.sqrt(((s * u - c * v - 5.53) / 3.65) ** 2 + ((c * u + s * v) / 2.16) ** 2)
      intensity = Math.max(intensity, Math.min(1, 3 * (r - 2.38), 6 * (1 - radius)))
    }
    weight += intensity / 16
  }
  if (weight > 0.1) {
    count++
    power += image[i] * d * d
  }
}
export const displayed = (100 * power).toFixed(2) + '%'
console.log('Bloom region pixels:', count, 'integral:', power, 'display:', displayed)
