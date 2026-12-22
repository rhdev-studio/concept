import type { Pt } from './model.ts'
type Sample = Pt & { time: number; start: boolean }
const lifetime = 800
export class LaserTrail {
  points: Sample[] = []
  add(p: Pt, time: number, start = false) {
    this.points.push({ ...p, time, start })
    if (this.points.length > 512) this.points.shift()
  }
  clear() {
    this.points.length = 0
  }
  paint(ctx: CanvasRenderingContext2D, now: number, zoom: number, dpr = 1) {
    const pts = this.points
    if (!pts.length) return false
    const first = pts.findIndex((p) => now - p.time < lifetime)
    if (first < 0) {
      this.clear()
      return false
    }
    if (first) pts.splice(0, first)
    ctx.save()
    ctx.lineCap = 'round'
    ctx.shadowColor = '#ff1744'
    ctx.shadowBlur = 9 * dpr
    ctx.strokeStyle = '#ff324f'
    ctx.fillStyle = '#ff324f'
    for (const [i, p] of pts.entries()) {
      const a = pts[i - 1],
        b = pts[i + 1]
      const fade = Math.min(1, 1 - (now - p.time) / lifetime)
      ctx.globalAlpha = fade
      ctx.beginPath()
      if (!a || p.start) {
        ctx.arc(p.x, p.y, (2.3 * fade) / zoom, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.lineWidth = (1 + 4 * fade) / zoom
        ctx.moveTo(i === 1 || a.start ? a.x : (a.x + p.x) / 2, i === 1 || a.start ? a.y : (a.y + p.y) / 2)
        if (!b || b.start) ctx.lineTo(p.x, p.y)
        else ctx.quadraticCurveTo(p.x, p.y, (p.x + b.x) / 2, (p.y + b.y) / 2)
        ctx.stroke()
      }
    }
    ctx.restore()
    return true
  }
}
