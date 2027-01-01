export interface Picture { width: number; height: number; data: Uint8ClampedArray }

/**
 * A piece of text: centre, length along the text, height across it, and slope in radians.
 * On a curved pack the line sags: at distance d from the centre it is off by lean * d + bend * d * d.
 */
export interface TextBox { x: number; y: number; w: number; h: number; angle: number; tall: boolean; lean: number; bend: number }

export type Piece = TextBox & { text: string }

/** Low, because a lone digit such as "7" scores far less than a word. */
const FAINT = 0.2

/** Turns the detector's "is this text?" map into boxes. */
export function findText(map: Float32Array, w: number, h: number, sx: number, sy: number): TextBox[] {
  const seen = new Uint8Array(w * h)
  const queue = new Int32Array(w * h)
  const shapes: { xs: number[]; ys: number[]; mx: number; my: number; angle: number; long: number; tall: boolean }[] = []
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] < FAINT) continue
    let head = 0, tail = 0, score = 0
    const xs: number[] = [], ys: number[] = []
    queue[tail++] = start
    seen[start] = 1
    while (head < tail) {
      const i = queue[head++]
      const x = i % w, y = (i / w) | 0
      xs.push(x * sx)
      ys.push(y * sy)
      score += map[i]
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < map.length && !seen[j] && map[j] >= FAINT) {
          seen[j] = 1
          queue[tail++] = j
        }
      }
    }
    if (tail < 6 || score / tail < 0.3) continue
    const n = xs.length
    const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n
    let xx = 0, yy = 0, xy = 0
    for (let i = 0; i < n; i++) {
      xx += (xs[i] - mx) ** 2
      yy += (ys[i] - my) ** 2
      xy += (xs[i] - mx) * (ys[i] - my)
    }
    const angle = 0.5 * Math.atan2(2 * xy, xx - yy)
    const spread = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)
    const long = Math.sqrt((xx + yy + spread) / Math.max(1e-6, xx + yy - spread))
    shapes.push({ xs, ys, mx, my, angle, long, tall: Math.abs(angle) > Math.PI / 4 && long > 1.8 })
  }

  // A short shape such as "7 g" has no reliable slope of its own, so it borrows its neighbours'.
  const guides = shapes.filter((s) => s.long > 4 && !s.tall)
  return shapes.map((s) => {
    let angle = s.angle
    if (s.long <= 4 && !s.tall) {
      const near = [...guides].sort((a, b) => Math.hypot(a.mx - s.mx, (a.my - s.my) * 3) - Math.hypot(b.mx - s.mx, (b.my - s.my) * 3)).slice(0, 5)
      angle = near.length ? near.map((g) => g.angle).sort((a, b) => a - b)[near.length >> 1] : 0
    }
    const curve = s.long > 6 && !s.tall ? sag(s, angle) : { tilt: 0, bend: 0 }
    angle += curve.tilt
    const bend = curve.bend
    const cos = Math.cos(angle), sin = Math.sin(angle)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    for (let i = 0; i < s.xs.length; i++) {
      const dx = s.xs[i] - s.mx, dy = s.ys[i] - s.my
      const u = dx * cos + dy * sin, v = dy * cos - dx * sin - bend * u * u
      if (u < u0) u0 = u
      if (u > u1) u1 = u
      if (v < v0) v0 = v
      if (v > v1) v1 = v
    }
    const bw = u1 - u0 + sx, bh = v1 - v0 + sy
    // The detector marks a shrunken core of each line; grow it back to the full letters.
    const grow = (bw * bh * 1.6) / (2 * (bw + bh))
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2 + bend * cu * cu
    return { x: s.mx + cu * cos - cv * sin, y: s.my + cu * sin + cv * cos, w: bw + 2 * grow, h: bh + 2 * grow, angle, tall: s.tall, lean: 2 * bend * cu, bend }
  })
}

/** Least-squares fit of a gentle curve through a long line of text. */
function sag(s: { xs: number[]; ys: number[]; mx: number; my: number }, angle: number): { tilt: number; bend: number } {
  const cos = Math.cos(angle), sin = Math.sin(angle), n = s.xs.length
  let u2 = 0, u3 = 0, u4 = 0, uv = 0, u2v = 0
  for (let i = 0; i < n; i++) {
    const dx = s.xs[i] - s.mx, dy = s.ys[i] - s.my
    const u = dx * cos + dy * sin, v = dy * cos - dx * sin
    u2 += u * u; u3 += u ** 3; u4 += u ** 4; uv += u * v; u2v += u * u * v
  }
  // Both u and v average zero, so the constant term drops out of the equations below.
  const a = u4 - (u2 * u2) / n, det = u2 * a - u3 * u3
  if (!(Math.abs(det) > 1e-6)) return { tilt: 0, bend: 0 }
  return { tilt: Math.atan((uv * a - u2v * u3) / det), bend: (u2 * u2v - u3 * uv) / det }
}

const MAIN = /energ|pr[o0]?t[ei]|carbo|hydrat|total\s*f|\bfat/i
const NUMBER = /^[<~]?\s*\d[\d.,\s]*(k?cal|kj|g|mg|9)?\W*$/i

/** Puts the pieces of each table row back on one line, following rows that slope or bend. */
export function joinRows(boxes: Piece[], extraSlope = 0): string {
  const rows: Piece[][] = []
  for (const b of [...boxes].sort((p, q) => p.x - p.w / 2 - (q.x - q.w / 2))) {
    let best: Piece[] | undefined
    let bestGap = Infinity
    for (const row of rows) {
      const last = row[row.length - 1]
      if (b.x - b.w / 2 < last.x + last.w / 2 - Math.min(b.h, last.h)) continue
      const slope = Math.tan((last.angle + b.angle) / 2) + extraSlope
      const gap = Math.abs(b.y - (last.y + slope * (b.x - last.x))) / Math.min(b.h, last.h)
      if (gap < 0.55 && gap < bestGap) {
        best = row
        bestGap = gap
      }
    }
    if (best) best.push(b)
    else rows.push([b])
  }
  // A lone digit can sit a little off its row. Give it to the nearest name that has no number.
  for (const row of [...rows]) {
    if (!row.every((p) => NUMBER.test(p.text))) continue
    const [first] = row
    let home: Piece[] | undefined
    let nearest = 1.05
    for (const r of rows) {
      const name = r[r.length - 1]
      if (r === row || !MAIN.test(name.text) || r.some((p) => NUMBER.test(p.text)) || name.x + name.w / 2 > first.x) continue
      const gap = Math.abs(first.y - (name.y + (Math.tan(name.angle) + extraSlope) * (first.x - name.x))) / first.h
      if (gap < nearest) {
        home = r
        nearest = gap
      }
    }
    if (home) {
      home.push(...row)
      rows.splice(rows.indexOf(row), 1)
    }
  }
  return rows.sort((a, b) => a[0].y - b[0].y).map((r) => r.map((p) => p.text).join('  ')).join('\n')
}

export interface Area { x: number; y: number; w: number; h: number }

const TABLE_WORDS = /nutri|energ|protein|prot[ea]|carbo|hydrat|\bfat\b|total\s*fat|fatty|satur|sugar|sodium|cholest|kcal|calor/i

/** Where the nutrition table is, judging by the words in it. Undefined if fewer than three are in sight. */
export function findTable(boxes: Piece[], width: number, height: number, margin: number): Area | undefined {
  const words = boxes.filter((b) => !b.tall && TABLE_WORDS.test(b.text))
  // Packs mention sugar and fat elsewhere too; keep the biggest group of words close together.
  let best: typeof words = []
  for (const start of words) {
    const group = [start]
    for (let i = 0; i < group.length; i++) {
      const a = group[i]
      for (const b of words) {
        if (group.includes(b)) continue
        const reach = 4.5 * Math.max(a.h, b.h)
        if (Math.abs(a.y - b.y) < reach && Math.abs(a.x - b.x) < (a.w + b.w) / 2 + reach) group.push(b)
      }
    }
    if (group.length > best.length) best = group
  }
  if (best.length < 3) return undefined
  const line = best.map((b) => b.h).sort((a, b) => a - b)[best.length >> 1]
  let x0 = Math.min(...best.map((b) => b.x - b.w / 2)), x1 = Math.max(...best.map((b) => b.x + b.w / 2))
  const y0 = Math.min(...best.map((b) => b.y)) - line * (2 + margin), y1 = Math.max(...best.map((b) => b.y)) + line * (2 + margin)
  // The numbers stand to the right of the names, sometimes far off and sometimes not found yet.
  x1 += Math.max(x1 - x0, line * 8) * (0.5 + margin / 4)
  for (const b of boxes) {
    if (/\d/.test(b.text) && b.y > y0 && b.y < y1 && b.x - b.w / 2 < x1 && b.x > x0) x1 = Math.max(x1, b.x + b.w / 2)
  }
  x0 = Math.max(0, x0 - line * (1 + margin))
  x1 = Math.min(width, x1 + line)
  const top = Math.max(0, y0), bottom = Math.min(height, y1)
  return { x: x0, y: top, w: x1 - x0, h: bottom - top }
}

/** Every plausible way to match the pieces into table rows, most likely first. */
export const rowings = (pieces: Piece[]) =>
  [...new Set([0, 0.03, -0.03, 0.06, -0.06, 0.1, -0.1, 0.14, -0.14, 0.19, -0.19, 0.24, -0.24].map((slope) => joinRows(pieces, slope)))]

const middle = (n: number[]) => [...n].sort((a, b) => a - b)[n.length >> 1]

/** Lone digits are easily overlooked. Says where to look again: beside a main row, in line with the other numbers. */
export function gaps(pieces: Piece[]): TextBox[] {
  const names = pieces.filter((p) => !p.tall && /[a-z]{3}/i.test(p.text) && !NUMBER.test(p.text))
  const found: { name: Piece; number: Piece }[] = []
  for (const number of pieces.filter((p) => NUMBER.test(p.text))) {
    const left = names
      .filter((n) => n.x + n.w / 2 < number.x && Math.abs(n.y + Math.tan(n.angle) * (number.x - n.x) - number.y) < 0.6 * number.h)
      .sort((a, b) => b.x - a.x)[0]
    if (left && !found.some((f) => f.name === left && f.number.x < number.x)) found.push({ name: left, number })
  }
  if (found.length < 3) return []
  const w = Math.max(...found.map((f) => f.number.w)), h = middle(found.map((f) => f.number.h))
  const out: TextBox[] = []
  for (const name of names) {
    if (!MAIN.test(name.text) || /\d\s*(g|k?cal)?$/i.test(name.text)) continue
    // Nearby rows tell where the column is here, and how far it sits above or below its names.
    const near = found.filter((f) => f.name !== name).sort((a, b) => Math.abs(a.name.y - name.y) - Math.abs(b.name.y - name.y)).slice(0, 3)
    const x = middle(near.map((f) => f.number.x)), y = name.y + middle(near.map((f) => f.number.y - f.name.y))
    // A number further right belongs to the next column, often the % of daily needs.
    const own = found.find((f) => f.name === name)
    if (own && own.number.x - own.number.w / 2 < x + w) continue
    if (Math.abs(near[0].name.y - name.y) > 8 * h || x <= name.x + name.w / 2) continue
    // Something was already read there.
    if (pieces.some((p) => /\d/.test(p.text) && Math.abs(p.y - y) < 0.6 * h && Math.abs(p.x - x) < (p.w + w) / 2)) continue
    out.push({ x, y, w: w * 1.1, h, angle: near[0].number.angle, tall: false, lean: 0, bend: 0 })
  }
  return out
}
