import { crc32, deflateSync } from 'node:zlib'

// Minimal 8-bit grayscale PNG writer. No browser or raster libraries required.
function chunk(name, bytes) {
  const buf = Buffer.alloc(bytes.length + 12)
  buf.writeUInt32BE(bytes.length, 0)
  buf.write(name, 4, 4, 'ascii')
  bytes.copy(buf, 8)
  buf.writeUInt32BE(crc32(buf.subarray(4, -4)), buf.length - 4)
  return buf
}

export function comparison(rows, pixels) {
  const zoom = 3,
    gap = 6,
    tile = pixels * zoom + gap
  const width = rows[0].length * tile - gap,
    height = rows.length * tile - gap
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  const scan = Buffer.alloc((width + 1) * height, 40)
  for (let y = 0; y < height; ++y) {
    scan[y * (width + 1)] = 0 // PNG filter type
    for (let x = 0; x < width; ++x) {
      const u = Math.floor((x % tile) / zoom),
        v = Math.floor((y % tile) / zoom)
      if (u >= pixels || v >= pixels) continue
      const I = rows[Math.floor(y / tile)][Math.floor(x / tile)][v * pixels + u]
      scan[y * (width + 1) + x + 1] = Math.round((255 * I) / (I + 0.005))
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(scan)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
