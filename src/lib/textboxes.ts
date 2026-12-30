export interface Picture { width: number; height: number; data: Uint8ClampedArray }

/** A piece of text: centre, length along the text, height across it, and slope in radians. */
export interface TextBox { x: number; y: number; w: number; h: number; angle: number; tall: boolean }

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
    if (tail < 6 || score / tail < 0.4) continue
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
    const cos = Math.cos(angle), sin = Math.sin(angle)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    for (let i = 0; i < s.xs.length; i++) {
      const dx = s.xs[i] - s.mx, dy = s.ys[i] - s.my
      const u = dx * cos + dy * sin, v = dy * cos - dx * sin
      if (u < u0) u0 = u
      if (u > u1) u1 = u
      if (v < v0) v0 = v
      if (v > v1) v1 = v
    }
    const bw = u1 - u0 + sx, bh = v1 - v0 + sy
    // The detector marks a shrunken core of each line; grow it back to the full letters.
    const grow = (bw * bh * 1.6) / (2 * (bw + bh))
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2
    return { x: s.mx + cu * cos - cv * sin, y: s.my + cu * sin + cv * cos, w: bw + 2 * grow, h: bh + 2 * grow, angle, tall: s.tall }
  })
}

/** Puts the pieces of each table row back on one line, following rows that slope or bend. */
export function joinRows(boxes: (TextBox & { text: string })[], extraSlope = 0): string {
  type Piece = (typeof boxes)[number]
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
  return rows.sort((a, b) => a[0].y - b[0].y).map((r) => r.map((p) => p.text).join('  ')).join('\n')
}
