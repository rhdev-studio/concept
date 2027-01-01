import { brushKeys, brushSettings, loadBrushes, type BrushStyle } from './brushStyle.ts'
import { styleTools, toolStyle, type ToolStyle } from './toolStyle.ts'
import { connectorStyle, type ConnectorStyle } from './connectorStyle.ts'
import { markers } from './lineStyles.ts'
import { arrange, arrangementUnits, type Arrangement } from './arrange.ts'
import { layoutName, type TopicBox } from './mind.ts'
import { crossesMarquee, routeGeometry, grips, labelPoint, placeLabel, slideTrack } from './connectors.ts'
import {
  arrangeCards,
  updatePreviews,
  detachPosition,
  card,
  stack,
  isBoardItem,
  stackAction,
  stackDrop,
  placeCard,
  cardWidth,
  stackWidth,
  stackHeader,
  stackFoot,
} from './cards.ts'
import { blockRoots, frameAt, frameName, includeContents, resolveFrames, rotateItem } from './frames.ts'
import { type TableEdit, nextName, normalizeLinks, prepareTableCopies } from './database.ts'
import { flowStep, type FlowSide } from './flowSteps.ts'
import { LaserTrail } from './laser.ts'
import { routes } from './toolkit.ts'
import { isSymbol, symbols, symbolStyle, symbolText, type SymbolKind } from './flowchart.ts'
import { readable } from './colors.ts'
import {
  type Page,
  type Typography,
  fontStack,
  type Item,
  type Pt,
  type Box,
  type Camera,
  type End,
  rotated,
  center,
  box,
  pos,
  move,
  turn,
  layout,
  layoutMaps,
  removeItems,
  make,
  root,
  topic,
  wire,
  table,
  tableHeader,
  tableHeight,
  rowHeight,
  stroke,
  clamp,
  ancestor,
  family,
  anchors,
  ends,
  linkHandle,
  connectorEnd,
  tips,
  swappedMarkers,
  isRelation,
  shapes,
  cloneItems,
  inside,
  intersects,
  dist,
  expand,
} from './model.ts'
import {
  Paint,
  Scene,
  fit,
  background,
  path,
  outline,
  wireLine,
  labelBounds,
  drawStroke,
  drawItem,
  width,
  labelInk,
  frameTitle,
  noteLayout,
  canvasTextLayout,
  fitCanvasText,
  editingTopic,
  sizeTopic,
  topicLines,
  topicPadding,
  topicRadius,
  surfaceDark,
  wrap,
} from './render.ts'
import { text, sticky, frame } from './templates.ts'
type Change = { before: Item[]; after: Item[]; ids: string[]; next: string[]; session?: symbol }
type History = { undo: Change[]; redo: Change[] }
type Hooks = {
  saveBrush?: (name: string, style: BrushStyle) => void
  saveToolStyles?: (styles: Map<string, ToolStyle>) => void
  saveConnectorStyle?: (style: ConnectorStyle, route?: string) => void
  sync: () => void
  edit: () => void
  view: () => void
  pointerMoved?: () => void
  resized?: (zoom: number) => void
  card: (item: Item) => void
  topicNote: (item: Item) => void
  pages: () => Page[]
  database: (edit: TableEdit) => void
  menu: (x: number, y: number) => void
  notify: (s: string) => void
}
const test = document.createElement('canvas').getContext('2d')
const angle = (p: Pt, c: Pt) => (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI
const equal = (a: Item[], b: Item[]) => a.length === b.length && a.every((o, i) => o === b[i])
const press = (e: PointerEvent) => (e.pointerType === 'pen' && e.pressure ? e.pressure : 0.5)
const blue = '#456aee'
const scaleHandles = (b: Box) => [
  pos(b.x, b.y),
  pos(b.x + b.w / 2, b.y),
  pos(b.x + b.w, b.y),
  pos(b.x + b.w, b.y + b.h / 2),
  pos(b.x + b.w, b.y + b.h),
  pos(b.x + b.w / 2, b.y + b.h),
  pos(b.x, b.y + b.h),
  pos(b.x, b.y + b.h / 2),
]
export class Engine {
  main: HTMLCanvasElement
  overlay: HTMLCanvasElement
  hooks: Hooks
  page: Page
  scene: Scene
  histories = new Map<string, History>()
  selection = new Set<string>()
  toolDefaults = new Map<string, ToolStyle>()
  connectorDefaults?: ConnectorStyle
  clip: Item[] = []
  clipPage?: string
  tool = 'select'
  laser = new LaserTrail()
  get darkPaper() {
    return this.page.paper === 'auto' ? this.dark : readable(this.page.paper) === '#ffffff'
  }
  get connecting() {
    return this.tool === 'connector' || routes.has(this.tool)
  }
  brushes = loadBrushes()
  updateBrush(patch: Partial<BrushStyle>, name = this.tool) {
    if (!Object.hasOwn(this.brushes,name)) return
    const style = brushSettings(this.brushes[name],patch)
    this.brushes[name] = style
    this.hooks.saveBrush?.(name,style)
    if (this.tool === name) {
      this.hooks.sync()
      this.render()
    }
  }
  cam: Camera = { x: 0, y: 0, z: 1 }
  w = 0
  h = 0
  dpr = 1
  dark = false
  gridSnap = false
  objectSnap = true
  space = false
  pointers = new Map<number, Pt>()
  drag: any
  editor?: HTMLTextAreaElement | HTMLInputElement
  editing?: Item
  tablePreview?: Scene
  hover?: Item
  selectionControls?: HTMLElement
  flowControls?: HTMLElement
  preview?: ReturnType<typeof flowStep>
  last: Pt = { x: 0, y: 0 }
  guides: { x?: number; y?: number } = {}
  seen: Item[] = []
  stats = { frames: 0, ms: 0, fps: 0, visible: 0 }
  times: number[] = []
  frameId = 0
  transition?: { from: Camera; to: Camera; start: number; duration: number; autoFit: boolean }
  highlightTimer?: ReturnType<typeof setTimeout>
  highlight?: { id: string; until: number; still: boolean }
  reflow?: { target: Scene; view: Scene; moves: { node: Item; from: Item; to: Item }[]; start: number }
  dirty = true
  observer: ResizeObserver
  events = new AbortController()
  constructor(main: HTMLCanvasElement, overlay: HTMLCanvasElement, page: Page, hooks: Hooks) {
    this.main = main
    this.overlay = overlay
    this.hooks = hooks
    this.open(page)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(main)
    const options = { signal: this.events.signal }
    overlay.addEventListener('pointerdown', (e) => this.down(e), options)
    overlay.addEventListener('pointermove', (e) => this.motion(e), options)
    overlay.addEventListener('pointerup', (e) => this.up(e), options)
    overlay.addEventListener(
      'pointercancel',
      (e) => {
        this.pointers.delete(e.pointerId)
        this.cancel()
      },
      options,
    )
    overlay.addEventListener(
      'pointerleave',
      () => {
        this.hover = undefined
        this.render(false)
      },
      options,
    )
    overlay.addEventListener('wheel', (e) => this.wheel(e), { ...options, passive: false })
    overlay.addEventListener(
      'dblclick',
      (e) => {
        if (this.tool === 'select') {
          const point = this.world(this.point(e))
          const o = this.hit(point)
          if (o?.kind === 'card') return this.openCard(o)
          if (o && !stackAction(o, point)) this.editText(o, o.fields ? this.fieldIndex(o, point) : -1)
        }
      },
      options,
    )
    overlay.addEventListener(
      'contextmenu',
      (e) => {
        e.preventDefault()
        const o = this.hit(this.world(this.point(e)))
        if (o && !this.selection.has(o.id)) this.select([o.id])
        this.hooks.menu(e.clientX, e.clientY)
      },
      options,
    )
    window.addEventListener(
      'blur',
      () => {
        this.pointers.clear()
        this.space = false
        this.previewStep()
        this.cursor()
        this.cancel()
      },
      options,
    )
  }
  destroy() {
    this.editor?.blur()
    this.observer.disconnect()
    this.events.abort()
    clearTimeout(this.highlightTimer)
    cancelAnimationFrame(this.frameId)
    this.transition = undefined
  }
  get selected() {
    return Array.from(this.selection)
      .map((id) => this.scene.map.get(id))
      .filter(Boolean)
  }
  get history() {
    return this.histories.get(this.page.id)
  }
  get brush() {
    return this.brushes[this.tool]
  }
  buildScene(items = this.page.items) {
    return new Scene(items, this.page.typography)
  }
  setTypography(style: Typography) {
    this.page.typography = style
    const items = this.page.items.map(o => o.kind === 'mind' && !o.typography ? sizeTopic(o, style) : o)
    const roots = items.filter(o => o.kind === 'mind' && !o.parent)
    if (roots.length) this.page.items = layoutMaps(items, roots.map(o => o.id))
    this.scene = this.buildScene()
    this.render()
    this.hooks.edit()
  }
  open(page: Page) {
    clearTimeout(this.highlightTimer)
    this.highlightTimer = undefined
    this.highlight = undefined
    this.reflow = undefined
    this.laser.clear()
    this.transition = undefined
    this.editor?.blur()
    this.cancel()
    this.pointers.clear()
    this.page = page
    page.items = updatePreviews(page.items, page.id, this.hooks.pages())
    page.items = resolveFrames(arrangeCards(page.items, width))
    this.scene = this.buildScene()
    this.selection.clear()
    this.preview = undefined
    this.hover = undefined
    this.tool = 'select'
    if (!this.histories.has(page.id)) this.histories.set(page.id, { undo: [], redo: [] })
    this.resize()
    if (page.camera) this.cam = page.camera
    this.cursor()
    this.render()
  }
  keepView() {
    if (this.page.camera) return
    this.setCam({ ...this.cam })
  }
  resize() {
    this.w = this.main.clientWidth
    this.h = this.main.clientHeight
    this.dpr = window.devicePixelRatio || 1
    if (!this.page.camera) {
      this.cam = this.fitted()
      this.hooks.resized?.(this.cam.z)
    }
    this.positionEditor()
    this.render()
  }
  fitted(selected = false) {
    const items = selected ? this.selected : this.scene.visible
    if (!items.length) return { x: 0, y: 0, z: 1 }
    const pad = this.w < 600 ? 18 : Math.min(74, this.w * 0.05)
    const b = this.scene.area(items)
    const v = fit(b, this.w, this.h + 2 * pad - (this.h < 500 ? 50 : 100), pad, selected ? 2 : 1.24)
    if (!selected && Math.abs(v.z - 1) < 0.055) v.z = 1
    return v
  }
  fit(selected = false) {
    if (selected && !this.selection.size) return this.hooks.notify('Select an object to zoom to it')
    this.animateView(this.fitted(selected), 190, !selected)
  }
  zoomTo(z: number) {
    this.animateView({ ...this.cam, z: clamp(z, 0.05, 16) }, 150)
  }
  zoomBy(factor: number) {
    this.zoomTo((this.transition?.to.z ?? this.cam.z) * factor)
  }
  animateView(to: Camera, duration: number, autoFit = false) {
    const from = this.cam
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        (from.x === to.x && from.y === to.y && from.z === to.z)) {
      this.setCam(to, autoFit)
      return
    }
    this.transition = { from, to, start: performance.now(), duration, autoFit }
    this.render()
  }
  advanceView(t: number) {
    const { from, to, start, duration, autoFit } = this.transition!
    const progress = clamp((t - start) / duration, 0, 1)
    if (progress === 1) {
      this.transition = undefined
      this.updateView(to, autoFit)
      return
    }
    const f = 1 - (1 - progress) ** 3
    const z = from.z + (to.z - from.z) * f
    const pan = (to.z * f) / z
    this.updateView({
      x: from.x + (to.x - from.x) * pan,
      y: from.y + (to.y - from.y) * pan,
      z,
    })
  }
  setCam(c: Camera, fitOnResize = false) {
    this.transition = undefined
    this.updateView(c, fitOnResize)
    this.render()
  }
  private updateView(c: Camera, fitOnResize = false) {
    this.cam = c
    this.page.camera = fitOnResize ? undefined : c
    this.positionEditor()
    this.hooks.view()
  }
  world(p: Pt) {
    return pos((p.x - this.w / 2) / this.cam.z + this.cam.x, (p.y - this.h / 2) / this.cam.z + this.cam.y)
  }
  screen(p: Pt) {
    return pos((p.x - this.cam.x) * this.cam.z + this.w / 2, (p.y - this.cam.y) * this.cam.z + this.h / 2)
  }
  point(e: MouseEvent) {
    const b = this.overlay.getBoundingClientRect()
    return pos(e.clientX - b.x, e.clientY - b.y)
  }
  zoom(z: number, p = pos(this.w / 2, this.h / 2)) {
    const a = this.world(p)
    z = clamp(z, 0.05, 16)
    this.setCam({ x: a.x - (p.x - this.w / 2) / z, y: a.y - (p.y - this.h / 2) / z, z })
  }
  wheel(e: WheelEvent) {
    e.preventDefault()
    if (this.drag) return
    const scale = e.deltaMode === 1 ? 16 : 1
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      (!e.deltaX && Math.abs(e.deltaY) >= 80 && Number.isInteger(e.deltaY))
    )
      this.zoom(this.cam.z * Math.exp(-e.deltaY * scale * (e.ctrlKey ? 0.009 : 0.0017)), this.point(e))
    else
      this.setCam({
        x: this.cam.x + ((e.shiftKey ? e.deltaY : e.deltaX) * scale) / this.cam.z,
        y: this.cam.y + ((e.shiftKey ? 0 : e.deltaY) * scale) / this.cam.z,
        z: this.cam.z,
      })
  }
  render(all = true) {
    this.dirty ||= all
    if (!this.frameId) this.frameId = requestAnimationFrame((t) => this.paint(t))
  }
  context(canvas: HTMLCanvasElement) {
    const width = Math.round(this.w * this.dpr)
    const height = Math.round(this.h * this.dpr)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const c = canvas.getContext('2d')
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    if (canvas === this.overlay) c.clearRect(0, 0, this.w, this.h)
    return c
  }
  transform(c: CanvasRenderingContext2D) {
    const v = this.cam
    c.translate(this.w / 2, this.h / 2)
    c.scale(v.z, v.z)
    c.translate(-v.x, -v.y)
  }
  paint(t: number) {
    this.frameId = 0
    const time = performance.now()
    if (this.transition) this.advanceView(t)
    if (this.drag?.pending) this.updateTransform(this.drag)
    const v = this.cam,
      z = v.z
    if (this.dirty) {
      const c = this.context(this.main)
      background(c, this.page, v, this.w, this.h, this.dark)
      this.transform(c)
      let viewScene = this.tablePreview ?? this.scene
      if (this.tablePreview) this.reflow = undefined
      if (this.reflow) {
        const { target, view, moves, start } = this.reflow
        const remaining = (1 - clamp((t - start) / 180, 0, 1)) ** 3
        if (!remaining || target !== this.scene || this.drag || this.editing) this.reflow = undefined
        else {
          viewScene = view
          for (const { node, from, to } of moves) {
            node.x = to.x + (from.x - to.x) * remaining
            node.y = to.y + (from.y - to.y) * remaining
          }
        }
      }
      this.seen = viewScene.paint(
        new Paint(c, this.darkPaper, () => this.render()),
        { ...this.world(pos(0, 0)), w: this.w / z, h: this.h / z },
        this.editing?.id,
        z,
        this.editor?.value,
      )
      this.dirty = false
      if (this.reflow || this.transition) this.render()
    }
    const c = this.context(this.overlay)
    this.transform(c)
    const p = new Paint(c, this.darkPaper),
      d = this.drag
    if (d?.points) {
      c.globalAlpha = this.brush.alpha
      drawStroke(
        p,
        d.points,
        p.dark && ['#293550', '#434857'].includes(this.brush.color)
          ? { ...this.brush, color: '#dbe4fe' }
          : this.brush,
      )
      c.globalAlpha = 1
    }
    if (d?.draft) {
      const draft = d.draft.kind === 'frame' ? { ...d.draft, alpha: 0.55, color: blue, sw: 1.5 / z } : d.draft
      drawItem(p, draft, this.scene.map, false, this.page.typography)
    }
    const line = (b: Box, r = 0, fill = false) => {
      c.save()
      const q = center(b)
      c.translate(q.x, q.y)
      c.rotate((r * Math.PI) / 180)
      c.lineWidth = 1.35 / z
      c.strokeStyle = blue
      c.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h)
      if (fill) {
        c.fillStyle = '#416aff17'
        c.fillRect(-b.w / 2, -b.h / 2, b.w, b.h)
      }
      c.restore()
    }
    const dot = (a: Pt, r = 4, fill = '#ffffff', edge = blue) => {
      c.beginPath()
      c.arc(a.x, a.y, r / z, 0, Math.PI * 2)
      c.fillStyle = fill
      c.fill()
      c.strokeStyle = edge
      c.lineWidth = 1.4 / z
      c.stroke()
    }
    if (d?.drop) {
      const { target, line: y } = d.drop
      const a = turn(pos(target.x + 12, y), center(target), target.r)
      const b = turn(pos(target.x + target.w - 12, y), center(target), target.r)
      line(target, target.r)
      p.line('M' + a.x + ' ' + a.y + 'L' + b.x + ' ' + b.y, blue, 3 / z)
      dot(a, 3, blue)
      dot(b, 3, blue)
    }
    if (d?.mode === 'marquee' && d.moved) line(box(d.start, d.now), 0, true)
    if (d?.mode === 'move' && d.moved && d.item.kind !== 'frame' && !d.item.a) {
      const target = frameAt(
        d.frames,
        this.scene.map.get(d.item.id),
        this.scene.map,
      )
      if (target) line(target, target.r)
    }
    if (this.connecting || d?.mode === 'endpoint') {
      for (const o of this.seen)
        if (!o.a && o.kind !== 'frame')
          for (const a of anchors(o)) {
            if (o.fields && !a.field && (a.side === 'left' || a.side === 'right')) continue
            dot(a, a.field ? 3.4 : 4, this.hover?.id === o.id ? blue : '#ffffff')
          }
    }
    if (this.tool === 'select' && !d && this.hover && !this.selection.has(this.hover.id) && !this.hover.a)
      line(expand(this.hover, 2 / z), this.hover.r)
    if (this.highlight) {
      const { id, until, still } = this.highlight
      const item = this.scene.map.get(id)
      if (t >= until || !item || !this.selection.has(id) || this.drag || this.editing) this.highlight = undefined
      else {
        const strength = still ? 1 : clamp((until - t) / 450, 0, 1)
        c.save()
        c.globalAlpha = strength
        line(expand(item, (7 + (1 - strength) * 6) / z), item.r, true)
        c.restore()
        const wait = until - t - (still ? 0 : 450)
        if (wait <= 0) this.render(false)
        else if (!this.highlightTimer) {
          this.highlightTimer = setTimeout(() => {
            this.highlightTimer = undefined
            this.render(false)
          }, wait)
        }
      }
    }
    this.paintFlow(c)
    const bar = this.selectionControls
    if (bar) {
      const item = this.selected[0]
      bar.hidden = !item || this.selection.size !== 1 || item.lock || !!this.editing || !!d?.moved || this.tool !== 'select'
      if (!bar.hidden) {
        const b = this.scene.extents.get(item.id)
        const mid = this.screen(center(b))
        const bw = bar.offsetWidth, bh = bar.offsetHeight
        const gap = item.a ? 16 : 46
        const dx = b.w * z / 2 + bw / 2 + gap, dy = b.h * z / 2 + bh / 2 + gap
        // Try nearby clear positions before letting the toolbar cover a neighboring shape.
        const choices = [0, 40, 80].flatMap(extra => [
          pos(dx + extra, 0), pos(0, -dy - extra), pos(0, dy + extra), pos(-dx - extra, 0)
        ])
          .sort((a,b) => dist(a, pos(0,0)) - dist(b, pos(0,0)))
          .map(q => pos(mid.x + q.x - bw / 2, mid.y + q.y - bh / 2))
        const visible = choices.filter(q => q.x > 5 && q.y > 5 && q.x + bw + 6 < this.w && q.y + bh + 6 < this.h)
        const clear = visible.find(q => {
          const area = { ...this.world(q), w: bw / z, h: bh / z }
          return !this.scene.candidates(area).some(o => !o.a && o.kind !== 'frame' && intersects(area, this.scene.extents.get(o.id)))
        })
        const { x, y } = clear ?? visible[0] ?? choices[0]
        bar.style.transform = 'translate(' + clamp(x, 6, this.w - bw - 6) + 'px,' + clamp(y, 6, this.h - bh - 6) + 'px)'
      }
    }
    if (this.selection.size && !this.editing && !this.tablePreview) {
      const list = d?.copySelection ? d.copySelection.map((id: string) => this.scene.map.get(id)) : this.selected
      if (list.length > 1 && list.length < 200) for (const o of list) if (!o.a) line(o, o.r)
      const o = list[0]
      if (list.length === 1 && o.a) {
        p.typography = o.typography ?? this.scene.typography
        c.save()
        c.globalAlpha *= .18
        wireLine(p, o, this.scene.map, blue, o.sw + 4 / z, false)
        c.restore()
        if (!o.lock) {
          const styles = tips(o)
          ends(o, this.scene.map).forEach((e, i) => {
            const attached = (i ? o.b : o.a).id
            const centered = markers[styles[i]]?.offset
            const edge = attached ? '#168859' : blue
            dot(e, 7, centered ? 'transparent' : attached ? '#cffae2' : '#ffffff', edge)
            dot(e, centered ? 2 : 3, edge, centered ? '#ffffff' : 'transparent')
          })
          for (const h of this.wireGrips(o)) dot(h.point, 4.5, '#719dffbb', blue)
        }
      } else if (list.length) {
        const b = list.length === 1 ? o : this.scene.area(list),
          r = list.length === 1 ? o.r : 0
        line(b, r)
        if (!list.some((o) => o.lock || isBoardItem(o))) {
          const corner = list.length === 1 && (isSymbol(o.kind) || o.kind === 'frame')
          const pts = this.handles(b, r, corner)
          const stem = pts[corner ? 2 : 1]
          p.line('M' + stem.x + ' ' + stem.y + ' L' + pts[8].x + ' ' + pts[8].y, blue, 1 / z)
          pts.forEach((a, i) => {
            if (i === 8) {
              dot(a, 4.4)
              return
            }
            if (i % 2 && Math.min(b.w, b.h) * z < 42) return
            c.fillStyle = 'white'
            c.strokeStyle = blue
            c.lineWidth = 1.3 / z
            c.fillRect(a.x - 3.7 / z, a.y - 3.7 / z, 7.4 / z, 7.4 / z)
            c.strokeRect(a.x - 3.7 / z, a.y - 3.7 / z, 7.4 / z, 7.4 / z)
          })
        }
      }
    }
    for (const a of ['x', 'y']) {
      const n = this.guides[a]
      if (n !== undefined) {
        const b = this.world(pos(0, 0))
        p.line(
          a === 'x' ? 'M' + n + ' ' + b.y + 'v' + this.h / z : 'M' + b.x + ' ' + n + 'h' + this.w / z,
          '#ea5596',
          1 / z,
        )
      }
    }
    if (d?.topicTarget) {
      const target = d.topicTarget
      const b = expand(rotated(target), 4 / z)
      line(b, 0, true)
      const name = target.label.trim().replace(/\s+/g, ' ')
      const label = 'Move under ' + (name.length > 22 ? name.slice(0, 21) + '…' : name || 'topic')
      c.save()
      c.scale(1 / z, 1 / z)
      c.font = '550 13px system-ui, sans-serif'
      const w = Math.ceil(c.measureText(label).width) + 20
      const x = clamp(center(b).x * z - w / 2, this.cam.x * z - this.w / 2 + 4, this.cam.x * z + this.w / 2 - w - 4)
      const y = this.screen(b).y < 36 ? (b.y + b.h) * z + 6 : b.y * z - 32
      c.fillStyle = '#3459d6'
      c.beginPath()
      c.roundRect(x, y, w, 26, 7)
      c.fill()
      c.fillStyle = '#fff'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(label, x + w / 2, y + 13)
      c.restore()
    }
    if (this.laser.paint(c, t, z, this.dpr)) this.render(false)
    while (this.times.length && this.times[0] <= t - 1000) this.times.shift()
    this.times.push(t)
    this.stats = {
      frames: this.stats.frames + 1,
      visible: this.seen.length,
      fps: this.times.length,
      ms: performance.now() - time,
    }
  }
  get flowSource() {
    if (this.tool !== 'select' || this.selection.size !== 1 || this.editing || this.drag || this.space) return
    const o = this.selected[0]
    if (o && !o.lock && isSymbol(o.kind)) return o
  }
  previewStep(side?: FlowSide, kind?: SymbolKind) {
    const source = this.flowSource
    if (side && this.preview?.side === side && this.preview.source === source &&
        this.preview.next.kind === (kind ?? source.kind)) return
    this.preview = source && side ? flowStep(this.scene, source, side, kind) : undefined
    if (this.preview) Object.assign(this.preview.next, this.toolDefaults?.get(this.preview.next.kind))
    this.render(false)
  }
  addStep(side: FlowSide, kind?: SymbolKind, editLabel = false) {
    const source = this.flowSource
    if (!source) return
    const step =
      this.preview?.source === source && this.preview.side === side && this.preview.next.kind === (kind ?? source.kind)
        ? this.preview
        : flowStep(this.scene, source, side, kind)
    if (!step) return
    Object.assign(step.next, this.toolDefaults?.get(step.next.kind))
    Object.assign(step.link, this.connectorDefaults)
    const previous = this.screen(center(source))
    this.overlay.focus({ preventScroll: true })
    this.commit([...this.page.items, step.link, step.next], [step.next.id])
    const b = rotated(step.next)
    const z = this.cam.z
    const p = this.screen(center(b))
    const adjust = (at: number, size: number, viewport: number, advance: number) => {
      const margin = (distance: number) =>
        Math.min(viewport / 2, (size * z) / 2 + Math.max(44, distance * z + 16))
      return (at - clamp(at, margin(-advance), viewport - margin(advance))) / z
    }
    const dx = adjust(p.x, b.w, this.w, step.offset.x),
      dy = adjust(p.y, b.h, this.h, step.offset.y)
    if (dx || dy) {
      this.setCam({ x: this.cam.x + dx, y: this.cam.y + dy, z })
      if (dist(previous, this.screen(center(b))) < 15 && this.flowControls?.matches(':hover'))
        this.previewStep(side)
    }
    if (editLabel) this.editText(this.scene.map.get(step.next.id), -1, true)
  }
  paintFlow(c: CanvasRenderingContext2D) {
    const source = this.flowSource,
      controls = this.flowControls
    if (controls && controls.hidden !== !source) controls.hidden = !source
    if (!source) {
      this.preview = undefined
      return
    }
    const z = this.cam.z
    if (controls) {
      const p = this.screen(source)
      controls.style.width = source.w * z + 'px'
      controls.style.height = source.h * z + 'px'
      controls.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) rotate(' + source.r + 'deg)'
    }
    if (this.preview?.source !== source) return
    const o = this.preview.next,
      mid = center(o)
    c.save()
    const color = this.dark ? '#85a9ff' : blue
    const map = new Map([[source.id, source], [o.id, o]])
    drawItem(new Paint(c, this.dark), { ...this.preview.link, color, sw: 1.5 / z, alpha: 0.85, ...this.connectorDefaults }, map)
    c.translate(mid.x, mid.y)
    c.rotate((o.r * Math.PI) / 180)
    c.translate(-o.w / 2, -o.h / 2)
    c.setLineDash([6 / z, 4 / z])
    c.strokeStyle = this.dark ? '#85a9ff' : blue
    c.lineWidth = 1.65 / z
    c.stroke(path(outline(o)))
    c.restore()
  }
  handles(b: Box, r: number, corner = false) {
    const z = this.cam.z
    const rotation = corner ? pos(b.x + b.w + 18 / z, b.y - 18 / z) : pos(b.x + b.w / 2, b.y - 25 / z)
    return [...scaleHandles(b), rotation].map((p) => turn(p, center(b), r))
  }
  wireGrips(o: Item) {
    const handles = grips(o, this.scene.map, this.cam.z)
    if (!o.label) return handles
    const b = expand(labelBounds(o, this.scene.map, this.scene.typography), 8 / this.cam.z)
    return handles.map(h => {
      if (!inside(h.point, b)) return h
      const [a, end] = ends(o, this.scene.map)
      const horizontal = Math.abs(a.x - end.x) >= Math.abs(a.y - end.y)
      return { ...h, point: horizontal ? pos(h.point.x, b.y + b.h) : pos(b.x + b.w, h.point.y) }
    })
  }
  handle(p: Pt) {
    const list = this.selected
    if (!list.length || list.some((o) => o.lock || isBoardItem(o))) return -1
    if (list.length === 1 && list[0].a)
      return [...ends(list[0], this.scene.map), ...this.wireGrips(list[0]).map(h => h.point)].findIndex((a) => dist(a, p) < 10 / this.cam.z)
    const b = list.length === 1 ? list[0] : this.scene.area(list)
    return this.handles(
      b,
      list.length === 1 ? list[0].r : 0,
      list.length === 1 && (isSymbol(list[0].kind) || list[0].kind === 'frame'),
    ).findIndex((a, i) => !(i % 2 && Math.min(b.w, b.h) * this.cam.z < 42) && dist(a, p) < 8 / this.cam.z)
  }
  hit(p: Pt, attach = false) {
    const n = 6 / this.cam.z
    const candidates = this.scene.candidates({ x: p.x - n, y: p.y - n, w: n * 2, h: n * 2 })
    let frameHit: Item, stackHit: Item
    let onTitle = false
    for (let i = candidates.length - 1; i >= 0; i--) {
      const o = candidates[i]
      if (!inside(p, expand(this.scene.extents.get(o.id), n + o.sw))) continue
      if (o.a) {
        if (attach) continue
        if (o.label && inside(p, labelBounds(o, this.scene.map, this.scene.typography))) return o
        if (!o.sw || o.color === 'none' || !o.alpha) continue
        const route = routeGeometry(o, this.scene.map)
        const tolerance = 3 / this.cam.z
        test.lineWidth = 2 * tolerance + o.sw
        if (test.isPointInStroke(path(route.path), p.x, p.y)) return o
        if (!isRelation(o, this.scene.map)) {
          const styles = tips(o)
          for (const i of [0,1]) {
            const marker = markers[styles[i]]
            if (!marker?.path) continue
            const scale = ((i ? o.endSize : o.startSize) ?? 100) / 100
            const pts = i ? route.pts.slice().reverse() : route.pts
            const a = pts[0]
            const b = pts.find(q => q.x !== a.x || q.y !== a.y) ?? a
            const q = turn(p, a, -Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI)
            const x = (q.x-a.x)/scale + marker.offset, y = (q.y-a.y)/scale
            test.lineWidth = Math.min(2.2,o.sw) + 2*tolerance/scale
            const shape = path(marker.path)
            if ((marker.fill !== 'none' && test.isPointInPath(shape,x,y)) ||
                test.isPointInStroke(shape,x,y) ||
                (marker.detail && test.isPointInStroke(path(marker.detail),x,y))) return o
          }
        }
        continue
      }
      const a = turn(p, center(o), -o.r)
      if (o.kind === 'stack') {
        if (!stackHit && inside(a, o)) stackHit = o
        continue
      }
      if (o.kind === 'card') {
        if (inside(a, o)) return o
        continue
      }
      if (o.kind === 'frame') {
        if (attach) continue
        const title = inside(a, frameTitle(o, this.page.typography))
        const border = inside(a, expand(o, n)) && !inside(a, expand(o, -n))
        const body = inside(a, o) && this.tool === 'select'
        if (
          (title || border || body) &&
          (!frameHit || (title && !onTitle) || (title === onTitle && o.w * o.h < frameHit.w * frameHit.h))
        ) {
          frameHit = o
          onTitle = title
        }
        continue
      }
      if (o.points) {
        test.lineWidth = o.sw + 2 * n
        if (
          test.isPointInStroke(
            path(o.points.map((v, i) => (i ? 'L' : 'M') + v[0] * o.w + ' ' + v[1] * o.h).join('')),
            a.x - o.x,
            a.y - o.y,
          ) ||
          o.points.length === 1
        )
          return o
      } else if (
        inside(a, o) &&
        (o.kind === 'mind' || test.isPointInPath(path(outline(o)), a.x - o.x, a.y - o.y))
      )
        return o
    }
    return stackHit ?? frameHit
  }
  fieldIndex(o: Item, p: Pt) {
    const y = turn(p, center(o), -o.r).y - o.y
    const row = Math.floor(((y * tableHeight(o.fields.length)) / o.h - tableHeader) / rowHeight)
    return o.fields[row] ? row : -1
  }
  endpoint(p: Pt): End {
    let closest: End,
      near = 12 / this.cam.z
    for (const o of this.seen)
      if (!o.a && o.kind !== 'frame' && inside(p, expand(this.scene.extents.get(o.id), near)))
        for (const e of anchors(o)) {
          const d = dist(p, e)
          if (o.fields && !e.field && (e.side === 'left' || e.side === 'right')) continue
          if (d < near) {
            near = d
            closest = e
          }
        }
    if (closest) return closest
    const o = this.hit(p, true)
    if (o?.fields) {
      const i = this.fieldIndex(o, p)
      if (o.fields[i]) return { ...p, id: o.id, field: o.fields[i].id }
    }
    return { ...p, id: o?.id }
  }
  select(ids: string[]) {
    this.preview = undefined
    this.selection = new Set(ids.filter((id) => this.scene.map.has(id)))
    this.render(false)
    this.hooks.sync()
  }
  setTool(t: string) {
    this.editor?.blur()
    this.cancel()
    if (t !== 'laser') this.laser.clear()
    this.tool = t
    this.hover = undefined
    if (t !== 'select') this.selection.clear()
    this.cursor()
    this.render(false)
    this.hooks.sync()
  }
  frameInterior(o: Item, p: Pt) {
    return (
      o?.kind === 'frame' &&
      !this.selection.has(o.id) &&
      inside(turn(p, center(o), -o.r), expand(o, -6 / this.cam.z))
    )
  }
  cursor(p?: Pt) {
    let pointer =
      this.space || this.tool === 'hand'
        ? this.drag
          ? 'grabbing'
          : 'grab'
        : this.tool === 'select'
          ? 'default'
          : this.tool === 'text'
            ? 'text'
            : this.tool === 'eraser'
              ? 'cell'
              : 'crosshair'
    if (this.tool === 'select' && !this.space && p) {
      const i = this.handle(p)
      if (i !== -1) pointer = this.selected[0]?.a || i === 8 ? 'grab' : ['nwse', 'ns', 'nesw', 'ew'][i % 4] + '-resize'
      else if (this.hover && !this.frameInterior(this.hover, p))
        pointer = this.hover.lock ? 'not-allowed' : this.noteAt(this.hover, p) || stackAction(this.hover, p) ? 'pointer' : 'move'
    }
    this.overlay.classList.toggle('laser', this.tool === 'laser' && !this.space && this.drag?.mode !== 'pan')
    if (this.overlay.style.cursor !== pointer) this.overlay.style.cursor = pointer
  }
  apply(items: Item[], ids: string[]) {
    // Compare selected objects across edits, including undo/redo. Merely selecting,
    // moving or importing a connector must not replace the last style.
    const previous = this.scene.map
    this.page.camera ??= { ...this.cam }
    this.page.items = items
    this.scene = this.buildScene(items)
    const updated = new Set<string>()
    for (const id of ids) {
      const o = this.scene.map.get(id), before = previous.get(id)
      if (!o || !before || o === before || o.kind !== before.kind || updated.has(o.kind)) continue
      if (o.points && o.brush && !updated.has(o.brush)) {
        const changes = brushKeys.filter(key => o[key] !== before[key])
        if (changes.length) {
          this.updateBrush(Object.fromEntries(changes.map(key => [key,o[key]])), o.brush)
          updated.add(o.brush)
        }
        continue
      }
      if (styleTools.has(o.kind)) {
        const style = toolStyle(o, this.page.typography)
        const old = toolStyle(before, this.page.typography)
        if (Object.keys({...old,...style}).some(k => style[k] !== old[k])) {
          this.toolDefaults ??= new Map()
          this.toolDefaults.set(o.kind, style)
          updated.add(o.kind)
        }
        continue
      }
      if (!o.a || !before.a || isRelation(o, this.scene.map)) continue
      const style = connectorStyle(o), old = connectorStyle(before)
      const route = o.route !== before.route ? o.route : undefined
      if (!route && !Object.keys(style).some(k => style[k] !== old[k])) continue
      this.connectorDefaults = style
      this.hooks.saveConnectorStyle?.(style, route)
      updated.add(o.kind)
    }
    if (updated.size && this.toolDefaults?.size) this.hooks.saveToolStyles?.(this.toolDefaults)
    this.hover = undefined
    this.select(ids)
    this.render()
    this.hooks.edit()
  }
  commit(items: Item[], ids = [...this.selection], capture?: Set<string>, session?: symbol) {
    items = updatePreviews(items, this.page.id, this.hooks.pages())
    items = arrangeCards(items, width)
    if (equal(this.page.items, items)) {
      this.scene = this.buildScene(items)
      this.render()
      return
    }
    items = resolveFrames(items, this.page.items, capture)
    const h = this.history
    const last = h.undo.at(-1)
    if (session && last?.session === session && last.after === this.page.items) {
      last.after = items
      last.next = ids
    } else
      h.undo.push({ before: this.page.items, after: items, ids: [...this.selection], next: ids, session })
    while (h.undo.length > (items.length > 3000 ? 15 : 80)) h.undo.shift()
    h.redo = []
    this.apply(items, ids)
  }
  undo(redo = false) {
    this.cancel()
    const h = this.history,
      a = redo ? h.redo : h.undo,
      b = redo ? h.undo : h.redo,
      entry = a.pop()
    if (entry) {
      b.push(entry)
      const items = redo ? entry.after : entry.before
      const current = updatePreviews(items, this.page.id, this.hooks.pages())
      const ids = redo ? entry.next : entry.ids
      const mode = this.scene.modes.get(ids[0])
      this.apply(arrangeCards(current, width), ids)
      if (mode && this.scene.modes.has(ids[0]) && mode !== this.scene.modes.get(ids[0])) {
        const g = { byId: this.scene.map, children: this.scene.children }
        this.fitMap(family(ancestor(this.scene.map.get(ids[0]), g).id, g))
      }
    }
  }
  swapMarkers() {
    this.commit(this.page.items.map(o =>
      this.selection.has(o.id) && o.a && !o.lock && !isRelation(o, this.scene.map)
        ? { ...o, ...swappedMarkers(o) } : o))
  }
  patch(data: Partial<Item>, session?: symbol) {
    const first = this.selected[0]
    if (!first) return
    const resizeMind = ['label', 'font', 'weight', 'typography', 'topicNote', 'boxStyle'].some(k => k in data)
    const changedMaps = new Set<string>()
    const movingFrame =
      first.kind === 'frame' &&
      !first.lock &&
      this.selection.size === 1 &&
      ('x' in data || 'y' in data || 'r' in data)
    const moving = movingFrame ? this.expanded() : undefined
    let items = this.page.items.map((o) => {
      if (moving?.has(o.id) && o.id !== first.id && !o.lock) {
        const rotated = 'r' in data ? rotateItem(o, center(first), data.r - first.r) : o
        return move(rotated, (data.x ?? first.x) - first.x, (data.y ?? first.y) - first.y)
      }
      if (data.tone && o.customCardTone && this.selection.has(o.stackId) && !this.scene.map.get(o.stackId)?.lock)
        return { ...o, customCardTone: undefined }
      if (!this.selection.has(o.id) || (o.lock && !('lock' in data))) return o
      const next = { ...o, ...data }
      if ((next.listStyle || o.kind === 'text') && (resizeMind || 'listStyle' in data || 'w' in data)) {
        return fitCanvasText({ ...next, label: o.label }, next.label, this.page.typography, !('w' in data))
      }
      if (o.kind === 'mind' && resizeMind) {
        changedMaps.add(ancestor(o, { byId: this.scene.map, children: this.scene.children }).id)
        return sizeTopic(next, this.page.typography)
      }
      if (isBoardItem(o)) {
        if ('fill' in data) next.customBoardFill = true
        else if (data.tone) next.customBoardFill = undefined
      }
      if (data.tone && o.kind === 'card' && o.stackId) next.customCardTone = true
      if (o.a && data.route && data.route !== o.route) {
        next.bend = undefined
        next.tracks = undefined
      }
      if (isBoardItem(o) && 'label' in data)
        next.label = data.label.trim() || (o.kind === 'card' ? 'Untitled card' : 'New stack')
      if (o.kind === 'frame' && 'label' in data) next.label = frameName(data.label)
      if (
        o.kind === 'note' &&
        ('label' in data || 'font' in data || 'typography' in data || 'weight' in data)
      )
        next.h = noteLayout(next, next.label, this.page.typography).h
      if (
        data.customInk === false ||
        (data.fill && !data.ink && !o.customInk &&
          ['#202942', '#262b38', '#ffffff', '#000000'].includes(o.ink.toLowerCase()))
      ) {
        next.ink = readable(next.fill)
      }
      if (data.color && data.color !== 'none' && !o.sw && data.sw === undefined) next.sw = 1
      return next
    })
    if (data.fields && first?.fields)
      items = normalizeLinks(
        items,
        items.find((item) => item.id === first.id),
      )
    if ('fold' in data || 'layout' in data) changedMaps.add(first.id)
    if (changedMaps.size) items = layoutMaps(items, changedMaps)
    this.commit(items, undefined, undefined, session)
  }
  expanded(ids = this.selection, copying = false) {
    const { map, children } = this.scene
    const set = new Set<string>(ids)
    const containers = [...ids].some(id => ['frame', 'stack'].includes(map.get(id)?.kind))
    if (containers && copying) includeContents(this.page.items, set, true)
    for (const id of set) {
      const o = map.get(id)
      if (o?.kind !== 'mind' || (o.lock && ids.has(id))) continue
      for (const child of children.get(id) || []) set.add(child.id)
    }
    if (containers && !copying) includeContents(this.page.items, set)
    return set
  }
  frameSelection() {
    const list = this.collection()
    if (!list.length) return
    const b = expand(this.scene.area(list), 28)
    const section = this.create('frame', { ...b, w: Math.max(132, b.w), h: Math.max(84, b.h) })
    this.setTool('select')
    this.commit([...this.page.items, section], [section.id], new Set(blockRoots(list)))
    this.reveal(section)
  }
  collection(ids = this.selection) {
    const set = this.expanded(ids, true)
    return this.page.items
      .filter((o) => set.has(o.id) || (o.a && set.has(o.a.id) && set.has(o.b.id)))
      .map((o) => {
        if (!o.a) return o
        const [a, b] = ends(o, this.scene.map)
        return { ...o, a: { ...o.a, ...a }, b: { ...o.b, ...b } }
      })
  }
  remove(ids = this.selection) {
    const items = removeItems(this.page.items, ids)
    const before = this.scene
    this.commit(items, [])
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const moves: { node: Item; from: Item; to: Item }[] = []
    const preview = items.map((to) => {
      const from = before.map.get(to.id)
      if (!from || from === to || to.kind !== 'mind') return to
      const node = { ...to }
      moves.push({ node, from, to })
      return node
    })
    if (moves.length)
      this.reflow = {
        target: this.scene,
        view: new Scene(preview, this.page.typography, before),
        moves,
        start: performance.now(),
      }
  }
  arrange(axis: 'x' | 'y', action: Arrangement) {
    const units = arrangementUnits(this.selected, this.scene.map)
    const items = arrange(this.page.items, units, axis, action)
    if (items !== this.page.items) this.commit(items)
  }
  order(forward: boolean) {
    const list = this.page.items.slice()
    const step = forward ? 1 : -1
    for (let i = forward ? list.length - 2 : 1; i >= 0 && i < list.length; i -= step) {
      if (!list[i].lock && this.selection.has(list[i].id) && !this.selection.has(list[i + step].id))
        [list[i + step], list[i]] = [list[i], list[i + step]]
    }
    this.commit(list)
  }
  add(items: Item[]) {
    this.setTool('select')
    this.commit(
      [...this.page.items, ...items],
      items.map((i) => i.id),
    )
  }
  copy() {
    this.clip = this.collection()
    this.clipPage = this.page.id
    return this.clip
  }
  get copiedTopics() {
    return this.clip.some(o => o.kind === 'mind') && this.clip.every(o => o.kind === 'mind' || o.a)
  }
  private attachTopics(branch: Item[], parent: Item, moving: boolean, side?: number) {
    if (parent.lock) return
    const members = new Map(branch.map(o => [o.id, o]))
    if (members.has(parent.id)) return
    const children = (this.scene.children.get(parent.id) || []).filter(o => !members.has(o.id))
    let balance = children.reduce((n, o) => n + (o.side || 1), 0)
    const graph = { byId: this.scene.map, children: this.scene.children }
    const main = ancestor(parent, graph)
    const maps = new Set([main.id])
    const selected: string[] = []
    const colors = new Map<string, string>()
    const colorOf = (o: Item): string => {
      if (o.sw && o.color !== 'none') return o.color
      if (colors.has(o.id)) return colors.get(o.id)
      const owner = members.get(o.parent)
      const color = owner ? colorOf(owner) : parent.parent
        ? parent.color === 'none' ? parent.branchColor : parent.color
        : o.branchColor ?? o.color
      colors.set(o.id, color)
      return color
    }
    const nodes = branch.map(o => {
      if (o.kind !== 'mind') return o
      const color = colorOf(o)
      if (color && color !== 'none' && (!o.sw || o.color === 'none'))
        o = { ...o, branchColor: color, color: o.color === 'none' ? 'none' : color }
      if (members.has(o.parent)) return o
      if (moving) maps.add(o.parent)
      selected.push(o.id)
      const direction = parent.parent ? parent.side : side ?? (balance >= 0 ? -1 : 1)
      balance += direction
      return sizeTopic({
        ...o,
        parent: parent.id,
        layout: undefined,
        side: direction,
        leaf: !!parent.parent,
        boxStyle: o.boxStyle ?? main.childStyle,
      }, this.page.typography)
    })
    if (!selected.length) return
    const items = moving ? this.page.items.filter(o => !members.has(o.id)) : this.page.items.slice()
    if (parent.fold) {
      const index = items.findIndex(o => o.id === parent.id)
      items[index] = { ...parent, fold: false }
    }
    this.commit(layoutMaps(items.concat(nodes), maps), selected)
    this.reveal(this.selected[0])
  }
  duplicate() {
    const [o] = this.selected
    if (this.selection.size === 1 && o?.kind === 'mind' && o.parent) {
      const parent = this.scene.map.get(o.parent)
      if (!parent || parent.lock || o.lock) return
      const copies = cloneItems(this.collection(), 0, 0, this.page.id)
      return this.attachTopics(copies, parent, false, o.side)
    }
    this.paste(this.collection())
  }
  paste(items = this.clip, at?: Pt, fromPage = items === this.clip ? this.clipPage : this.page.id) {
    if (!items.length) return
    if (items === this.clip && this.copiedTopics) {
      const target = at ? this.hit(at) : this.selection.size === 1 ? this.selected[0] : undefined
      if (target?.kind === 'mind') {
        if (target.lock) return this.hooks.notify('Unlock this topic to paste a branch')
        this.setTool('select')
        return this.attachTopics(cloneItems(items, 0, 0, fromPage, this.page.id), target, false)
      }
    }
    const scene = this.buildScene(items),
      c = center(scene.area())
    const dest =
      at ||
      (!inside(this.screen(c), { x: 0, y: 0, w: this.w, h: this.h }) ? this.cam : pos(c.x + 24, c.y + 24))
    const copies = cloneItems(resolveFrames(items), dest.x - c.x, dest.y - c.y, fromPage, this.page.id)
    this.setTool('select')
    const owner =
      !at && items.length === 1 && items[0].stackId ? this.scene.map.get(items[0].stackId) : undefined
    const all = [...this.page.items, ...copies]
    const insert = owner && !owner.lock && !copies[0].lock
    this.commit(insert ? placeCard(all, copies[0].id, owner, items[0].rank + 1) : all, blockRoots(copies))
    if (items === this.clip) {
      this.clip = insert ? [this.selected[0]] : copies
      this.clipPage = this.page.id
    }
  }

  create(kind: string, b: Box) {
    const item = this.createBase(kind, b)
    const style = this.toolDefaults?.get(kind)
    if (!style) return kind === 'text' ? fitCanvasText(item, item.label, this.page.typography) : item
    Object.assign(item, style)
    if (kind === 'mind') return sizeTopic(item, style.typography)
    return kind === 'text' ? fitCanvasText(item, item.label, style.typography) : item
  }
  private createBase(kind: string, b: Box) {
    const { x, y, w, h } = b
    if (isSymbol(kind)) return make(kind, x, y, w, h, symbols[kind].label, symbolStyle(kind))
    if (kind === 'card') return card(x, y)
    if (kind === 'stack') return stack(x, y)
    if (kind === 'note') return { ...sticky(x, y, 'Add a note'), w, h }
    if (kind === 'text') return text(x, y, w, h, 'Text', 22)
    if (kind === 'mind') return sizeTopic(root('Central topic', x + 107, y + 39), this.page.typography)
    if (kind === 'entity')
      return table(
        nextName(
          'table',
          this.page.items.filter((i) => i.fields).map((i) => i.label),
        ),
        x,
        y,
      )
    if (kind === 'frame') {
      const names = new Set(this.page.items.filter((o) => o.kind === 'frame').map((o) => o.label))
      let number = 1
      while (names.has('Frame ' + number)) number++
      const section = frame(x, y, w, h, 'Frame ' + number)
      if (this.darkPaper) {
        section.fill = '#343944'
        section.ink = '#ffffff'
      }
      return section
    }
    return make(kind, x, y, w, h)
  }
  drawBox(a: Pt, b: Pt, shift = false) {
    let d = box(a, b)
    const font = this.toolDefaults?.get('text')
    const textWidth = this.tool === 'text'
      ? Math.ceil(width('Text', font?.font ?? 22, font?.weight ?? 500, font?.typography ?? this.page.typography)) + 4
      : 0
    const symbol = isSymbol(this.tool) ? symbols[this.tool] : undefined
    const [w, h] = symbol
      ? [symbol.w, symbol.h]
      : (
          {
            card: [cardWidth, 54],
            stack: [stackWidth, stackHeader + stackFoot],
            note: [188, 180],
            text: [textWidth, 42],
            frame: [360, 250],
            mind: [214, 78],
            entity: [252, tableHeight(1)],
          } as Record<string, number[]>
        )[this.tool] || [150, 100]
    if (['card', 'stack'].includes(this.tool)) return { x: b.x - w / 2, y: b.y - h / 2, w, h }
    if (dist(a, b) * this.cam.z < 5 || ['entity', 'mind'].includes(this.tool))
      return { x: a.x - w / 2, y: a.y - h / 2, w, h }
    if (shift || this.tool === 'junction') {
      const side = Math.max(8, d.w, d.h)
      d = { x: b.x < a.x ? a.x - side : a.x, y: b.y < a.y ? a.y - side : a.y, w: side, h: side }
    }
    return {
      ...d,
      w: Math.max(this.tool === 'text' ? 65 : this.tool === 'frame' ? 96 : 8, d.w),
      h: Math.max(this.tool === 'text' ? 42 : this.tool === 'frame' ? 64 : 8, d.h),
    }
  }
  addCard(owner: Item, index = Infinity) {
    if (!owner || owner.lock || owner.kind !== 'stack') return
    this.setTool('select')
    const item = this.create('card', {x:owner.x + 12, y:owner.y + stackHeader, w:cardWidth, h:54})
    this.commit(placeCard([...this.page.items, item], item.id, owner, index), [item.id])
    this.reveal(this.selected[0])
    this.editText(this.selected[0])
  }
  moveCard(o: Item, step: number) {
    const s = this.scene.map.get(o.stackId)
    if (!s || s.lock || o.lock) return
    if (!step) {
      const detached = detachPosition(this.scene.visible, o, s)
      this.commit(
        placeCard(
          this.page.items.map((v) => (v === o ? detached : v)),
          o.id,
        ),
      )
    } else {
      this.commit(placeCard(this.page.items, o.id, s, o.rank + step))
    }
    this.reveal(this.selected[0])
  }
  changeLayout(value: string) {
    const selected = this.selected[0]
    if (selected?.kind !== 'mind' || selected.lock) return
    const graph = { byId: this.scene.map, children: this.scene.children }
    const main = ancestor(selected, graph)
    const ids = family(main.id, graph)
    let index = 0
    const nodes = this.page.items.map(o => {
      if (!ids.has(o.id)) return o
      const node = sizeTopic(o, this.page.typography)
      if (o === main) node.layout = value
      else if (value === 'Balanced' && o.parent === main.id) node.side = index++ % 2 ? 1 : -1
      return node
    })
    this.commit(layout(nodes, main.id))
    this.fitMap(ids)
  }
  fitMap(ids: Set<string>) {
    const visible = this.scene.visible.filter(o => ids.has(o.id))
    const area = this.scene.area(visible)
    const target = fit(area, this.w, this.h, Math.min(54, this.w / 10, this.h / 10), 1.15)
    this.animateView(target, 180)
  }
  changeBox(style: TopicBox) {
    const o = this.selected[0]
    if (o?.kind !== 'mind' || o.lock) return
    if (o.parent) return this.patch({ boxStyle: style })
    const ids = family(o.id, { byId: this.scene.map, children: this.scene.children })
    const items = this.page.items.map(item => {
      if (item.id === o.id) return { ...item, childStyle: style }
      if (!ids.has(item.id) || item.lock) return item
      return sizeTopic({ ...item, boxStyle: style }, this.page.typography)
    })
    this.commit(layout(items, o.id))
  }
  openTopicNote() {
    const o = this.selected[0]
    if (o?.kind === 'mind' && this.selection.size === 1 && !o.lock) this.hooks.topicNote(o)
  }
  noteAt(o: Item, p: Pt) {
    if (o.kind !== 'mind' || !o.topicNote || o.lock) return false
    const local = turn(p, center(o), -o.r)
    return Math.abs(local.x - (o.x + o.w - 21)) <= 11 && Math.abs(local.y - (o.y + o.h / 2)) <= 12
  }
  addTopic(sibling = false) {
    const o = this.selected[0],
      g = { byId: this.scene.map, children: this.scene.children }
    if (o?.kind !== 'mind' || o.lock) return
    const parent = sibling && o.parent ? this.scene.map.get(o.parent) : o
    if (!parent || parent.lock) return
    const kids = g.children.get(parent.id) || []
    const child = sizeTopic({
      ...topic(parent, 'New topic', kids.length),
      ...this.toolDefaults?.get('mind'),
      boxStyle: ancestor(parent, g).childStyle,
    }, this.page.typography)
    if (sibling && o.parent) child.side = o.side
    else if (!parent.parent)
      child.side =
        kids.filter((k) => k.side === 1).length >= kids.filter((k) => k.side === -1).length ? -1 : 1
    const items = this.page.items.map((i) => (i.id === parent.id ? { ...i, fold: false } : i))
    items.splice(sibling && o.parent ? items.findIndex((i) => i.id === o.id) + 1 : items.length, 0, child)
    this.commit(layout(items, parent.id), [child.id])
    this.reveal(this.selected[0])
    this.editText(this.selected[0], -1, true)
  }
  locate(id: string, restore?: Camera) {
    this.setTool('select')
    const target = this.scene.map.get(id)
    if (!target) return
    const folded = new Set<string>()
    let parent = this.scene.map.get(target.stackId || target.parent)
    while (parent) {
      if (parent.fold) folded.add(parent.id)
      parent = this.scene.map.get(parent.parent)
    }
    if (folded.size) {
      const items = this.page.items.map(o => folded.has(o.id) ? { ...o, fold: false } : o)
      this.commit(target.parent ? layout(items, id) : items, [id])
    } else this.select([id])
    this.transition = undefined
    this.reflow = undefined
    this.highlight = undefined
    if (restore) {
      this.setCam(restore)
      return
    }
    clearTimeout(this.highlightTimer)
    this.highlightTimer = undefined
    this.highlight = { id, until: performance.now() + 1350, still: matchMedia('(prefers-reduced-motion: reduce)').matches }
    this.fit(true)
  }
  reveal(o: Item) {
    const c = center(o),
      p = this.screen(c),
      z = this.cam.z
    if (o.kind === 'mind') {
      const shift = (at: number, size: number, extent: number) => {
        const margin = Math.min(extent / 2, size * z / 2 + 20)
        return (at - clamp(at, margin, extent - margin)) / z
      }
      const dx = shift(p.x, o.w, this.w), dy = shift(p.y, o.h, this.h)
      if (Math.abs(dx) + Math.abs(dy) > 0.01)
        this.setCam({ x: this.cam.x + dx, y: this.cam.y + dy, z })
      return
    }
    if (
      p.x - (o.w * z) / 2 < 12 ||
      p.x + (o.w * z) / 2 > this.w - 10 ||
      p.y - (o.h * z) / 2 < 12 ||
      p.y + (o.h * z) / 2 > this.h - 12
    )
      this.setCam({ ...c, z })
  }
  nudge(dx: number, dy: number, large = false) {
    const o = this.selected[0]
    if (o?.stackId && this.selection.size === 1) {
      if (dy) this.moveCard(o, dy)
      return
    }
    if (o?.kind === 'mind' && !large && this.selection.size === 1) {
      const mode = this.scene.modes.get(o.id)
      if (mode === 'Timeline' || mode === 'Tree chart' || mode === 'Tree table') {
        const graph = { byId: this.scene.map, children: this.scene.children }
        const root = ancestor(o, graph)
        const origin = center(o)
        let best = Infinity, next: Item
        for (const id of family(root.id, graph)) {
          if (!this.scene.extents.has(id) || id === o.id) continue
          const node = this.scene.map.get(id), candidate = center(node)
          const x = candidate.x - origin.x, y = candidate.y - origin.y
          const forward = dx * x + dy * y
          const cross = Math.abs(dx * y - dy * x)
          const score = forward + 2 * cross
          if (forward > 0.1 && score < best) {
            best = score
            next = node
          }
        }
        if (next) {
          this.select([next.id])
          this.reveal(next)
        }
        return
      }
      const vertical = mode === 'Org chart'
      const along = vertical ? dy : dx,
        cross = vertical ? dx : dy
      let target: Item
      const siblings = this.scene.children.get(o.parent)?.filter((n) => n.side === o.side) || []
      if (cross)
        target =
          siblings[siblings.indexOf(o) + cross] ||
          (!o.parent ? this.scene.children.get(o.id)?.find((n) => n.side === cross) : undefined)
      else if (o.parent && along !== o.side) target = this.scene.map.get(o.parent)
      else if (!o.fold) target = this.scene.children.get(o.id)?.find((n) => n.side === along)
      if (target) {
        this.select([target.id])
        this.reveal(target)
      }
      return
    }
    const ids = this.expanded()
    this.commit(
      this.page.items.map((o) =>
        ids.has(o.id) && !o.lock ? move(o, dx * (large ? 10 : 1), dy * (large ? 10 : 1)) : o,
      ),
    )
  }
  previewTable(items?: Item[], id?: string, field?: string) {
    this.tablePreview = items ? this.buildScene(items) : undefined
    if (this.tablePreview) this.tablePreview.focus = { id, field }
    this.render()
  }
  editTable(table: Item, row = -1, relationship?: string) {
    if (!table.fields || table.lock) return
    this.setTool('select')
    this.hooks.database({ table, row, relationship })
  }
  openCard(o: Item) {
    if (o?.kind !== 'card' || o.lock) return
    this.setTool('select')
    this.select([o.id])
    this.hooks.card(this.scene.map.get(o.id))
  }
  editText(o: Item, row = -1, created = false) {
    if (!o || o.lock || o.kind === 'image' || o.points) return
    this.editor?.blur()
    this.select([o.id])
    if (o.fields) return this.editTable(o, row)
    if (o.a) {
      const from = this.scene.map.get(o.a.id),
        to = this.scene.map.get(o.b.id)
      if (from?.fields && to?.fields && (!from.lock || !to.lock))
        return this.editTable(from.lock ? to : from, -1, o.id)
    }
    const singleLine = o.kind === 'frame' || isBoardItem(o)
    const e = singleLine ? document.createElement('input') : document.createElement('textarea')
    this.editor = e
    this.editing = o
    const shape = shapes.includes(o.kind) || isSymbol(o.kind)
    e.className = shape ? 'inline-edit mind-edit shape-edit' : o.kind === 'mind' ? 'inline-edit mind-edit' : 'inline-edit'
    if (o.kind === 'text') e.className = 'inline-edit canvas-text-edit'
    if (o.a) {
      e.className = 'inline-edit canvas-text-edit wire-text-edit'
      e.setAttribute('wrap', 'off')
      e.oninput = () => {
        this.positionEditor()
        this.render()
      }
    }
    if (created && o.kind === 'mind') e.classList.add('topic-created')
    e.setAttribute(
      'aria-label',
      o.kind === 'card'
        ? 'Edit card title'
        : o.kind === 'stack'
          ? 'Edit stack title'
          : singleLine
            ? 'Rename frame'
            : 'Edit text',
    )
    if (singleLine) {
      e.className = o.kind === 'frame' ? 'inline-edit frame-edit title-edit' : 'inline-edit frame-edit'
      e.autocomplete = 'off'
      e.oninput = () => this.positionEditor()
    }
    if (o.kind === 'note') {
      e.className = 'inline-edit mind-edit note-edit'
      e.oninput = () => {
        this.positionEditor()
        this.render()
      }
    }
    if (o.kind === 'mind' || shapes.includes(o.kind) || isSymbol(o.kind))
      e.oninput = () => {
        this.positionEditor(true)
        if (o.icon || o.kind === 'mind') this.render()
      }
    if (o.kind === 'text' || o.listStyle)
      e.oninput = () => {
        this.positionEditor()
        if (o.listStyle) this.render()
      }
    e.value = o.label
    this.overlay.parentElement.appendChild(e)
    this.positionEditor(true)
    e.focus()
    e.select()
    this.render()
    let discard = false
    e.onkeydown = (evt) => {
      evt.stopPropagation()
      if (evt.key === 'Escape') {
        if (evt.isComposing) return
        evt.preventDefault()
        discard = !shape && o.kind !== 'text'
        e.blur()
        return
      }
      if (created && isSymbol(o.kind) && evt.key === 'Enter' && !evt.shiftKey && !evt.isComposing) {
        evt.preventDefault()
        if (!evt.repeat) {
          e.blur()
          this.overlay.focus({ preventScroll: true })
        }
        return
      }
      if (o.listStyle && evt.key === 'Enter' && !evt.shiftKey && !evt.ctrlKey && !evt.metaKey &&
          !evt.isComposing && !(e.selectionStart === e.value.length && e.value.endsWith('\n'))) return
      if (evt.key === 'Enter' && (!evt.shiftKey || singleLine) && !evt.isComposing) {
        evt.preventDefault()
        e.blur()
        if (evt.shiftKey && (o.stackId || o.kind === 'stack'))
          this.addCard(this.scene.map.get(o.stackId || o.id), o.stackId ? o.rank + 1 : Infinity)
      }
      if (evt.key === 'Tab' && o.kind === 'mind') {
        evt.preventDefault()
        e.blur()
        this.addTopic()
      }
    }
    e.onblur = () => {
      e.remove()
      this.editor = undefined
      this.editing = undefined
      if (!discard && o.label !== e.value) {
        const label = singleLine ? e.value.trim() || o.label : e.value.trim(),
          patch: Partial<Item> = { label }
        this.patch(patch)
        if (o.kind === 'mind') this.reveal(this.selected[0])
      }
      this.render()
    }
  }
  positionEditor(follow = false) {
    if (!this.editor) return
    const o = this.editing.kind === 'mind'
      ? editingTopic(this.editing, this.editor.value, this.page.typography, this.scene.modes.get(this.editing.id))
      : this.editing
    if (follow && o.kind === 'mind') this.reveal(o)
    const z = this.cam.z,
      p = this.screen(o.a ? labelPoint(o, this.scene.map) : center(o))
    if (isBoardItem(o)) {
      const s = o.kind === 'stack'
      const anchor = this.screen(turn(pos(o.x + (s ? 28 : 10), o.y + (s ? 23 : 26)), center(o), o.r))
      const size = clamp(o.font * z, 13, 44)
      const w = clamp((s ? o.w - 74 : o.w - 20) * z, 140, Math.max(140, this.w - 12))
      const h = Math.max(30, size * 1.4 + 6)
      Object.assign(this.editor.style, {
        left: clamp(anchor.x, 6, this.w - w - 6) + 'px',
        top: clamp(anchor.y - h / 2, 6, this.h - h - 6) + 'px',
        width: w + 'px',
        height: h + 'px',
        fontSize: size + 'px',
        fontWeight: o.weight,
        fontFamily: fontStack(o.typography ?? 'Sans-serif'),
        textAlign: 'left',
        transformOrigin: 'left center',
        transform: 'rotate(' + o.r + 'deg)',
      })
      return
    }
    if (o.kind === 'frame') {
      const m = this.editor
      const title = frameTitle(o, this.page.typography)
      const style = o.typography ?? this.page.typography
      const size = clamp(o.font * z, 13, 44)
      const anchor = this.screen(turn(pos(title.x, title.y + title.h / 2), center(o), o.r))
      const w = Math.min(
        Math.max(140, width(m.value, size, o.weight, style) + 32),
        Math.max(140, this.w - 24),
      )
      const h = Math.max(30, Math.ceil(size * 1.3) + 8)
      Object.assign(m.style, {
        left: clamp(anchor.x, 6, this.w - w - 6) + 'px',
        top: clamp(anchor.y - h / 2, 6, this.h - h - 6) + 'px',
        width: w + 'px',
        height: h + 'px',
        fontFamily: fontStack(style),
        fontSize: size + 'px',
        fontWeight: o.weight,
        textAlign: 'left',
        background: 'transparent',
        color: surfaceDark(o, this.scene.map, this.darkPaper) ? '#eef0f7' : '#202942',
        transformOrigin: 'left center',
        transform: 'rotate(' + o.r + 'deg)',
      })
      return
    }
    if (o.kind === 'text' || o.listStyle) {
      const style = o.typography ?? this.page.typography
      const next = fitCanvasText(o, this.editor.value, style)
      const { top, pad, spacing, gutter } = canvasTextLayout(next, next.label, style)
      const origin = this.screen(next)
      Object.assign(this.editor.style, {
        left: origin.x + 'px',
        top: origin.y + 'px',
        width: next.w * z + 'px',
        height: next.h * z + 'px',
        fontFamily: fontStack(style),
        fontSize: o.font * z + 'px',
        fontWeight: o.weight,
        lineHeight: spacing * z + 'px',
        textAlign: o.align,
        padding: Math.max(0, top * z) + 'px ' + pad * z + 'px 0 ' + (pad + gutter) * z + 'px',
        color: labelInk(o, surfaceDark(o, this.scene.map, this.darkPaper)),
        opacity: o.alpha,
        transform: 'rotate(' + o.r + 'deg)',
      })
      return
    }
    if (o.kind === 'note') {
      const m = this.editor
      const style = o.typography ?? this.page.typography
      const { h, pad } = noteLayout(o, m.value, style)
      const top = Math.min(26, Math.max(12, h * 0.15))
      const origin = this.screen(o)
      Object.assign(m.style, {
        left: origin.x + 'px',
        top: origin.y + 'px',
        width: o.w * z + 'px',
        height: h * z + 'px',
        fontFamily: fontStack(style),
        fontSize: o.font * z + 'px',
        fontWeight: o.weight,
        lineHeight: 1.3,
        padding: top * z + 'px ' + pad * z + 'px 0',
        textAlign: o.align,
        color: labelInk(o, surfaceDark(o, this.scene.map, this.darkPaper)),
        opacity: o.alpha,
        transform: 'rotate(' + o.r + 'deg)',
        borderRadius: o.radius * z + 'px',
      })
      return
    }
    if (o.kind === 'mind' || shapes.includes(o.kind) || isSymbol(o.kind)) {
      const geometry = isSymbol(o.kind) ? symbolText(o.kind, o.w, o.h) : undefined
      const m = this.editor
      const style = o.typography ?? this.page.typography
      const mind = o.kind === 'mind'
      const { pad, icon, note } = mind ? topicPadding(o) : { pad: geometry?.pad ?? 8, icon: 0, note: 0 }
      const available = Math.max(12, o.w - pad * 2 - icon - note)
      const lines = mind ? topicLines(o, available, style) : wrap(m.value, available, o.font, o.weight, style)
      const len = Math.min(available, Math.max(...lines.map((line) => width(line, o.font, o.weight, style))))
      const left = !o.parent && icon && o.align === 'center' ? (o.w - note - icon - len) / 2 : pad
      Object.assign(m.style, {
        left: p.x - (o.w * z) / 2 + 'px',
        top: p.y - (o.h * z) / 2 + 'px',
        width: o.w * z + 'px',
        height: o.h * z + 'px',
        borderRadius: (mind ? topicRadius(o) : o.radius) * z + 'px',
        fontFamily: fontStack(style),
        fontSize: o.font * z + 'px',
        fontWeight: o.weight,
        textAlign: !o.parent && icon && o.align === 'center' ? 'left' : o.align,
        opacity: o.alpha,
        color: labelInk(o, surfaceDark(o, this.scene.map, this.darkPaper)),
        padding:
          Math.max(0, ((geometry?.mid ?? o.h * (o.kind === 'triangle' ? 0.63 : 0.5)) - lines.length * o.font * 0.62) * z) +
          'px ' +
          (pad + note) * z +
          'px 0 ' +
          (left + icon) * z +
          'px',
        transform: 'rotate(' + o.r + 'deg)',
      })
      return
    }
    if (o.a) {
      const style = o.typography ?? this.page.typography
      const lines = this.editor.value.split('\n')
      const size = o.font * z, spacing = size * 1.2
      const w = Math.max(36, ...lines.map(line => width(line, o.font, o.weight, style) * z + 16))
      const h = spacing * lines.length + 6
      Object.assign(this.editor.style, {
        left: p.x - w / 2 + 'px', top: p.y - h / 2 + 'px',
        width: w + 'px', height: h + 'px', padding: '3px 0',
        fontFamily: fontStack(style), fontSize: size + 'px', fontWeight: o.weight,
        lineHeight: spacing + 'px', textAlign: 'center', opacity: o.alpha,
        color: labelInk(o, surfaceDark(o, this.scene.map, this.darkPaper)),
      })
      return
    }
    const w = Math.max(115, o.w * z), h = Math.max(40, o.h * z)
    const size = Math.max(12, o.font * z)
    Object.assign(this.editor.style, {
      left: p.x - w / 2 + 'px',
      top: p.y - h / 2 + 'px',
      width: w + 'px',
      height: h + 'px',
      fontFamily: fontStack(o.typography ?? this.page.typography),
      fontSize: size + 'px',
      fontWeight: o.weight,
      textAlign: o.align,
      paddingTop: Math.max(3, (h - size * 1.25 * o.label.split('\n').length) / 2 - 3) + 'px',
      transform: 'rotate(' + o.r + 'deg)',
    })
  }
  cancel() {
    if (!this.drag) return
    const base = this.drag.base
    this.drag = null
    this.guides = {}
    this.scene = base?.items === this.page.items ? base : this.buildScene()
    this.render()
    this.cursor()
  }
  down(e: PointerEvent) {
    if (e.button === 2) return
    this.editor?.blur()
    this.overlay.focus({ preventScroll: true })
    this.transition = undefined
    const q = this.point(e),
      p = this.world(q)
    this.overlay.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, q)
    if (this.pointers.size > 1) {
      this.cancel()
      const [a, b] = Array.from(this.pointers.values())
      this.drag = {
        mode: 'pinch',
        start: this.world(center(box(a, b))),
        distance: Math.max(1, dist(a, b)),
        z: this.cam.z,
      }
      return
    }
    const d: any = (this.drag = {
      start: p,
      now: p,
      q,
      base: this.scene,
      mode: 'pan',
      cam: this.cam,
      pointer: e.pointerId,
    })
    if (this.flowControls && !this.flowControls.hidden) this.render(false)
    if (this.space || this.tool === 'hand' || e.button === 1) {
      this.cursor()
      return
    }
    if (this.tool === 'select') {
      const i = this.handle(p),
        list = this.selected
      if (i !== -1 && !e.altKey) {
        d.list = list
        if (i === 8 && list.some((o) => o.kind === 'frame')) d.ids = this.expanded()
        d.b = list.length === 1 ? list[0] : this.scene.area(list)
        d.i = i
        d.r = list.length === 1 ? list[0].r : 0
        if (list.length === 1 && list[0].a) {
          d.mode = i < 2 ? 'endpoint' : 'bend'
          if (i >= 2) d.segment = this.wireGrips(list[0])[i - 2].index
        } else d.mode = i === 8 ? 'rotate' : 'resize'
        return
      }
      const o = i !== -1 ? list[0] : this.hit(p)
      if (o && !e.altKey && this.noteAt(o, p)) {
        this.drag = null
        this.select([o.id])
        this.openTopicNote()
        return
      }
      const action = o && stackAction(o, p)
      if (action && !e.shiftKey && !e.altKey) {
        d.mode = 'stackAction'
        d.action = action
        d.item = o
        return
      }
      const inner = !e.altKey && this.frameInterior(o, p)
      if (!o || (inner && e.pointerType !== 'touch' && !e.shiftKey)) {
        if (e.pointerType === 'touch') return
        d.frame = inner ? o : undefined
        if (!e.shiftKey) this.select([])
        d.mode = 'marquee'
        d.initial = [...this.selection]
        return
      }
      if (!e.altKey && o.kind === 'mind' && o.fold && dist(p, pos(o.x + (o.side === -1 ? 0 : o.w), o.y + o.h / 2)) < 12) {
        this.select([o.id])
        this.patch({ fold: false })
        this.drag = null
        return
      }
      const ids = o.group ? this.page.items.filter((i) => i.group === o.group).map((i) => i.id) : [o.id]
      if (e.shiftKey) {
        const set = new Set(this.selection)
        for (const id of ids)
          if (set.has(id)) set.delete(id)
          else set.add(id)
        this.select([...set])
        if (!this.selection.has(o.id)) {
          this.drag = null
          return
        }
      } else if (!this.selection.has(o.id)) this.select(ids)
      if (o.lock) {
        this.drag = null
        return
      }
      if (o.a && o.label && !e.shiftKey && !e.altKey && inside(p, labelBounds(o, this.scene.map, this.scene.typography))) {
        d.mode = 'label'
        d.list = [o]
        d.origin = labelPoint(o, this.scene.map)
        return
      }
      d.mode = 'move'
      d.ids = this.expanded()
      d.item = o
      if (o.kind === 'mind' && o.parent && this.selected.every(n => n.parent && !n.lock))
        d.branchIds = d.ids
      d.copy = e.altKey
      d.frames = this.scene.visible.filter((item) => item.kind === 'frame' && !d.ids.has(item.id))
      d.b =
        this.selection.size === 1
          ? o.kind === 'frame'
            ? rotated(o)
            : this.scene.extents.get(o.id)
          : this.scene.area(this.selected)
      return
    }
    if (this.tool === 'laser') {
      d.mode = 'laser'
      this.laser.add(p, performance.now(), true)
    } else if (this.brush) {
      d.mode = 'draw'
      d.points = [[p.x, p.y, press(e)]]
    } else if (this.tool === 'eraser') {
      d.mode = 'erase'
      d.ids = new Set()
      const o = this.hit(p)
      if (o && !o.lock) d.ids.add(o.id)
    } else if (this.connecting) {
      d.mode = 'wire'
      d.draft = wire(this.endpoint(p), p, { ...this.connectorDefaults, route: routes.get(this.tool) ?? 'Elbow' })
    } else {
      d.mode = 'create'
      d.draft = this.create(this.tool, this.drawBox(p, p))
      if (this.tool === 'card') d.drop = stackDrop(this.page.items, p)
    }
    this.render(false)
  }
  snap(d: any, p: Pt) {
    const b = d.b,
      z = this.cam.z,
      out = pos(p.x - d.start.x, p.y - d.start.y)
    this.guides = {}
    for (const axis of ['x', 'y'] as const) {
      const edge = axis === 'x' ? 'w' : 'h'
      if (this.gridSnap)
        out[axis] = Math.round((b[axis] + out[axis]) / this.page.gap) * this.page.gap - b[axis]
      if (!this.objectSnap) continue
      let best = 5 / z,
        delta = 0
      const near = d.base.candidates(expand({ ...b, x: b.x + out.x, y: b.y + out.y }, 240 / z))
      for (const o of near) {
        if (d.ids.has(o.id) || o.a) continue
        for (const n of [0, 0.5, 1])
          for (const m of [0, 0.5, 1]) {
            const target = o[axis] + o[edge] * m,
              diff = target - (b[axis] + out[axis] + b[edge] * n)
            if (Math.abs(diff) < best) {
              best = Math.abs(diff)
              delta = diff
              this.guides[axis] = target
            }
          }
      }
      out[axis] += delta
    }
    return out
  }
  transformItems(d: any, p: Pt, shift: boolean) {
    const b = d.b,
      c = center(b),
      i = d.i
    if (d.mode === 'rotate') {
      const delta = angle(p, c) - angle(d.start, c)
      const a = shift ? Math.round(delta / 15) * 15 : delta
      return d.sources.map((o: Item) => {
        if (o.lock) return o
        return rotateItem(o, c, a)
      })
    }
    const v = turn(p, c, -d.r),
      a = turn(d.start, c, -d.r),
      dx = v.x - a.x,
      dy = v.y - a.y
    let x = b.x,
      y = b.y,
      w = b.w,
      h = b.h
    if ([0, 6, 7].includes(i)) {
      w = Math.max(4, b.w - dx)
      x += b.w - w
    }
    if ([2, 3, 4].includes(i)) w = Math.max(4, w + dx)
    if ([0, 1, 2].includes(i)) {
      h = Math.max(4, b.h - dy)
      y += b.h - h
    }
    if ([4, 5, 6].includes(i)) h = Math.max(4, h + dy)
    if (shift && b.w && b.h) {
      h = (w * b.h) / b.w
      if (i <= 2) y = b.y + b.h - h
    }
    const nc = turn(pos(x + w / 2, y + h / 2), c, d.r)
    const scale = (a: Pt) => pos(nc.x + ((a.x - c.x) * w) / (b.w || 1), nc.y + ((a.y - c.y) * h) / (b.h || 1))
    return d.sources.map((o: Item) => {
      if (o.lock) return o
      if (o.a) return { ...o, a: { ...o.a, ...scale(o.a) }, b: { ...o.b, ...scale(o.b) } }
      return { ...o, ...scale(o), w: Math.max(1, (o.w * w) / b.w), h: Math.max(1, (o.h * h) / b.h) }
    })
  }
  motion(e: PointerEvent) {
    const q = this.point(e),
      p = this.world(q),
      d = this.drag
    this.last = p
    this.hooks.pointerMoved?.()
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, q)
    if (!d) {
      if (this.tool === 'select' || this.connecting) {
        const hit = this.hit(p)
        if (hit !== this.hover) {
          this.hover = hit
          this.render(false)
        }
        this.cursor(p)
      }
      return
    }
    if (d.mode === 'pinch') {
      const [a, b] = Array.from(this.pointers.values())
      if (!b) return
      const mid = center(box(a, b)),
        z = clamp((d.z * dist(a, b)) / d.distance, 0.05, 16)
      this.setCam({ x: d.start.x - (mid.x - this.w / 2) / z, y: d.start.y - (mid.y - this.h / 2) / z, z })
      return
    }
    if (e.pointerId !== d.pointer) return
    d.now = p
    if (d.mode === 'stackAction') return
    if (dist(q, d.q) > 2) d.moved = true
    if (d.mode === 'pan') {
      this.setCam({ x: d.cam.x + (d.q.x - q.x) / d.cam.z, y: d.cam.y + (d.q.y - q.y) / d.cam.z, z: d.cam.z })
      return
    }
    if (d.mode === 'laser') {
      this.laser.add(p, performance.now())
    } else if (d.mode === 'draw') {
      const samples = e.getCoalescedEvents?.() || []
      for (const sample of samples.length ? samples : [e]) {
        const a = sample === e ? p : this.world(pos(q.x + sample.clientX - e.clientX, q.y + sample.clientY - e.clientY)),
          v = d.points.at(-1)
        if (Math.hypot(a.x - v[0], a.y - v[1]) * this.cam.z < 0.6) continue
        const f = 1 - this.brush.smooth * 0.72
        d.points.push([v[0] + (a.x - v[0]) * f, v[1] + (a.y - v[1]) * f, press(sample)])
      }
    } else if (d.mode === 'create') {
      if (d.draft.kind !== 'mind') Object.assign(d.draft, this.drawBox(d.start, p, e.shiftKey))
      if (d.draft.kind === 'text')
        d.draft = fitCanvasText(d.draft, d.draft.label, d.draft.typography ?? this.page.typography)
      if (this.tool === 'card') d.drop = stackDrop(this.page.items, p)
    } else if (d.mode === 'wire') {
      d.draft.b = this.endpoint(p)
      const relation = this.scene.map.get(d.draft.a.id)?.fields && this.scene.map.get(d.draft.b.id)?.fields
      d.draft.corner = relation ? 'Sharp' : (this.connectorDefaults?.corner ?? 'Rounded')
      d.draft.arrow = relation ? 'One to many' : 'Arrow'
      d.draft.route = routes.get(this.tool) ?? 'Elbow'
    } else if (d.mode === 'erase') {
      const o = this.hit(p)
      if (o && !o.lock) {
        d.ids.add(o.id)
        this.scene = this.buildScene(this.page.items.filter((o) => !d.ids.has(o.id)))
        this.render()
      }
    } else if (d.moved && d.mode !== 'marquee') {
      d.pending = true
      if (d.mode === 'move' && e.altKey) d.copy = true
      d.shift = e.shiftKey
      this.render()
      return
    }
    this.render(false)
  }
  updateTransform(d: any) {
    d.pending = false
    const p = d.now
    if (d.copy && !d.copySelection) {
      this.scene = d.base
      const ids = new Set(this.selected.filter(o => !o.lock).map(o => o.id))
      const originals = this.collection(ids)
      const copies = cloneItems(originals, 0, 0, this.page.id)
      prepareTableCopies(copies, this.page.items)
      d.item = copies[originals.findIndex(o => o.id === d.item.id)]
      d.sources = copies
      d.copySelection = copies.filter((_, i) => ids.has(originals[i].id)).map(o => o.id)
      d.ids = new Set(copies.map(o => o.id))
      d.view = this.buildScene([...this.page.items, ...copies]).transformPreview(d.ids)
      this.overlay.style.cursor = 'copy'
    }
    if (!d.view) {
      const ids: Set<string> = d.ids ?? this.selection
      d.sources = this.page.items.filter((o) => ids.has(o.id))
      const front = d.mode === 'move' && d.item.kind === 'card' && ids.size === 1
      const base = front
        ? this.buildScene([...this.page.items.filter(o => o.id !== d.item.id), d.item])
        : d.base
      d.view = base.transformPreview(ids)
    }
    let list: Item[]
    if (d.mode === 'move') {
      const { x, y } = this.snap(d, p)
      list = d.sources.map((o: Item) => d.copy || !o.lock || d.ids.has(o.stackId) ? move(o, x, y) : o)
      if (d.branchIds) {
        const near: Item[] = d.base.candidates({ ...p, w: 0, h: 0 })
        d.topicTarget = undefined
        for (let i = near.length - 1; i >= 0; i--) {
          const o = near[i]
          if (o.kind !== 'mind' || d.branchIds.has(o.id) || !inside(o.r ? turn(p, center(o), -o.r) : p, o)) continue
          if (!o.lock) d.topicTarget = o
          break
        }
      }
      if (d.item.kind === 'card' && d.ids.size === 1)
        d.drop = stackDrop(this.page.items, p, d.item.id)
    } else if (d.mode === 'bend' || d.mode === 'endpoint' || d.mode === 'label') {
      const item = d.list[0]
      const next = { ...item }
      const delta = pos(p.x - d.start.x, p.y - d.start.y)
      if (d.mode === 'label') {
        Object.assign(next, placeLabel(item, d.base.map, pos(d.origin.x + delta.x, d.origin.y + delta.y), this.cam.z))
      } else if (d.mode === 'bend' && d.segment >= 0) {
        next.bend = undefined
        next.tracks = slideTrack(item, d.base.map, d.segment, delta, this.cam.z)
      } else if (d.mode === 'bend') {
        const [a, b] = ends(item, d.base.map)
        const start = linkHandle(item, d.base.map)
        next.bend = pos(start.x + p.x - d.start.x - (a.x + b.x) / 2, start.y + p.y - d.start.y - (a.y + b.y) / 2)
      } else {
        next[d.i === 0 ? 'a' : 'b'] = this.endpoint(p)
        next.arrow = connectorEnd(next, d.base.map)
      }
      list = [next]
    } else list = this.transformItems(d, p, d.shift)
    this.scene = d.view
    this.scene.updateGeometry(list)
  }
  up(e: PointerEvent) {
    const d = this.drag
    this.pointers.delete(e.pointerId)
    if (!d) return
    if (d.mode === 'pinch') {
      if (!this.pointers.size) {
        this.drag = null
        this.render(false)
      }
      return
    }
    if (e.pointerId !== d.pointer) return
    if (d.mode === 'move' && d.moved) {
      const end = this.world(this.point(e))
      if (e.altKey && !d.copy) {
        d.copy = true
        d.pending = true
      }
      if (end.x !== d.now.x || end.y !== d.now.y) {
        d.now = end
        d.pending = true
      }
    }
    if (d.pending) this.updateTransform(d)
    this.drag = null
    this.guides = {}
    this.cursor()
    if (d.mode === 'stackAction') {
      if (stackAction(d.item, this.world(this.point(e))) !== d.action) return
      if (d.action === 'add') this.addCard(d.item)
      else {
        this.select([d.item.id])
        this.patch({ fold: !d.item.fold })
      }
      return
    }
    if (d.mode === 'marquee') {
      const b = box(d.start, d.now)
      if (!d.moved) this.select(d.frame ? [d.frame.id] : d.initial)
      else {
        const list = this.scene.visible.filter((o) => {
          if (o.lock) return false
          if (o.a) {
            if (!intersects(b, expand(this.scene.extents.get(o.id),o.sw/2))) return false
            return (o.label && intersects(b,labelBounds(o,this.scene.map,this.scene.typography))) ||
              crossesMarquee(o,this.scene.map,b)
          }
          if (o.kind !== 'frame' && o.kind !== 'stack') return intersects(b, this.scene.extents.get(o.id))
          const r = rotated(o)
          return inside(r, b) && inside(pos(r.x + r.w, r.y + r.h), b)
        })
        this.select([...d.initial, ...blockRoots(list)])
      }
    } else if (d.mode === 'erase') {
      this.remove(d.ids)
    } else if (d.mode === 'draw') {
      this.commit([...this.page.items, stroke(d.points, { ...this.brush, brush: this.tool })], [])
    } else if (d.mode === 'wire' || d.mode === 'create') {
      const o = d.draft
      if (o.a && (!d.moved || (o.a.id && o.a.id === o.b.id && !o.a.field && !o.b.field))) {
        this.render(false)
        return
      }
      if (o.fields) return this.editTable(o)
      if (o.kind === 'card' && d.drop) return this.addCard(d.drop.target, d.drop.index)
      if (isRelation(o, this.scene.map)) {
        delete o.startTip
        delete o.endTip
        delete o.startSize
        delete o.endSize
      }
      if (o.a?.field && o.b?.field && o.arrow === 'One to many') {
        const column = (end: End) => this.scene.map.get(end.id)?.fields?.find((f) => f.id === end.field)
        const source = column(o.a),
          target = column(o.b)
        if (source && target && (target.pk || (target.unique && !source.unique)) && !source.pk) {
          const first = o.a
          o.a = o.b
          o.b = first
        }
      }
      this.add([o])
      if (['text', 'note', 'mind', 'card', 'stack'].includes(o.kind)) this.editText(this.selected[0], -1, true)
    } else if (d.moved && ['move', 'rotate', 'resize', 'endpoint', 'bend', 'label'].includes(d.mode)) {
      if (d.topicTarget) {
        const target = d.topicTarget
        const side = d.now.x < center(target).x ? -1 : 1
        return this.attachTopics(d.sources, target, !d.copy, side)
      }
      let items = this.scene.items
      if (d.mode === 'move' && d.item.kind === 'card' && d.ids.size === 1) {
        items = placeCard(items, d.item.id, d.drop?.target, d.drop?.index)
      } else if (d.mode === 'move') {
        items = items.map((o) =>
          o.stackId && d.ids.has(o.id) && !d.ids.has(o.stackId)
            ? { ...o, stackId: undefined, rank: undefined }
            : o,
        )
      }
      if (d.mode === 'move' && d.item.parent && this.selection.size === 1) {
        const o = this.scene.map.get(d.item.id),
          g = { byId: this.scene.map, children: this.scene.children },
          root = ancestor(o, g)
        const side = center(o).x < center(root).x ? -1 : 1
        if (layoutName(root.layout) === 'Balanced' && o.side !== side && root.id === o.parent) {
          items = layout(
            items.map((n) => (n.id === o.id ? { ...o, side } : n)),
            root.id,
          )
        }
      }
      this.commit(items, d.copySelection)
    } else if (d.mode === 'pan' && !d.moved && e.pointerType === 'touch' && this.tool === 'select')
      this.select([])
    this.render(false)
  }
}
