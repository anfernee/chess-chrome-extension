// One-off icon generator: draws a pawn silhouette on a rounded square and
// encodes it as a PNG by hand (no image libraries available on this machine).
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const BG = [49, 46, 129, 255] // indigo-900
const FG = [248, 250, 252, 255] // slate-50

function crc32(buf) {
  let c
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      t[n] = c
    }
    return t
  })())
  c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0 // no filter
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride)
  }
  const idat = deflateSync(raw)

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// Signed distance-ish helpers for the pawn silhouette, in normalized [0,1] coords.
function insideRoundedRect(nx, ny, radius) {
  const dx = Math.max(0, Math.abs(nx - 0.5) - (0.5 - radius))
  const dy = Math.max(0, Math.abs(ny - 0.5) - (0.5 - radius))
  return dx * dx + dy * dy <= radius * radius
}

function insidePawn(nx, ny) {
  // head
  if ((nx - 0.5) ** 2 + (ny - 0.27) ** 2 <= 0.16 ** 2) return true
  // neck taper
  if (ny >= 0.4 && ny <= 0.46 && Math.abs(nx - 0.5) <= 0.09) return true
  // body (linear taper from neck to base)
  if (ny > 0.46 && ny <= 0.76) {
    const t = (ny - 0.46) / (0.76 - 0.46)
    const halfWidth = 0.12 + t * 0.22
    if (Math.abs(nx - 0.5) <= halfWidth) return true
  }
  // base plate
  const bx = (nx - 0.5) / 0.34
  const by = (ny - 0.85) / 0.11
  if (bx * bx + by * by <= 1) return true
  return false
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4)
  const SS = 4 // supersample factor for anti-aliasing
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bgHits = 0
      let fgHits = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const nx = (x + (sx + 0.5) / SS) / size
          const ny = (y + (sy + 0.5) / SS) / size
          if (!insideRoundedRect(nx, ny, 0.22)) continue
          bgHits++
          if (insidePawn(nx, ny)) fgHits++
        }
      }
      const total = SS * SS
      const coverage = bgHits / total
      const fgCoverage = fgHits / total
      const i = (y * size + x) * 4
      for (let c = 0; c < 3; c++) {
        rgba[i + c] = Math.round(BG[c] * (coverage - fgCoverage) + FG[c] * fgCoverage)
      }
      rgba[i + 3] = Math.round(255 * coverage)
    }
  }
  return encodePNG(size, size, rgba)
}

mkdirSync('public/icons', { recursive: true })
for (const size of [16, 32, 48, 128]) {
  writeFileSync(`public/icons/icon${size}.png`, renderIcon(size))
  console.log(`wrote public/icons/icon${size}.png`)
}
