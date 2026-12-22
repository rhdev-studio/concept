import { clamp } from './model.ts'
import { getPref, pref } from './ui'

export function panelGrip(node: HTMLElement, lockView: () => void) {
  const work = node.parentElement!
  node.tabIndex = 0
  let preferred = Number(getPref('panelWidth')) || 260
  let width = 0,
    max = 0,
    start = 0,
    pointer: number | undefined,
    frame = 0
  function draw() {
    frame = 0
    max = Math.max(240, Math.floor(window.innerWidth / 2))
    width = clamp(preferred, 240, max)
    work.style.setProperty('--panel-width', width + 'px')
    node.setAttribute('aria-valuemax', String(max))
    node.setAttribute('aria-valuenow', String(width))
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function set(value: number) {
    lockView()
    preferred = clamp(Math.round(value), 240, max)
    schedule()
  }
  function save() {
    pref('panelWidth', String(preferred))
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || pointer !== undefined) return
    start = e.clientX + width
    pointer = e.pointerId
    node.setPointerCapture(pointer)
    node.classList.add('resizing')
  }
  function move(e: PointerEvent) {
    if (e.pointerId === pointer) set(start - e.clientX)
  }
  function end(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    pointer = undefined
    node.classList.remove('resizing')
    save()
  }
  function reset() {
    set(260)
    save()
  }
  function key(e: KeyboardEvent) {
    const step = e.shiftKey ? 40 : 8
    const next = { ArrowLeft: width + step, ArrowRight: width - step, Home: 240, End: max, Enter: 260 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    e.stopPropagation()
    set(next)
    save()
  }
  draw()
  const events = new AbortController()
  const options = { signal: events.signal }
  node.addEventListener('pointerdown', down, options)
  node.addEventListener('pointermove', move, options)
  node.addEventListener('lostpointercapture', end, options)
  node.addEventListener('dblclick', reset, options)
  node.addEventListener('keydown', key, options)
  window.addEventListener('resize', schedule, options)
  return {
    destroy() {
      events.abort()
      cancelAnimationFrame(frame)
      if (pointer !== undefined) save()
    },
  }
}

export function tabEdges(node: HTMLElement) {
  function update() {
    node.classList.toggle('fade-left', node.scrollLeft > 1)
    node.classList.toggle('fade-right', node.scrollWidth - node.clientWidth - node.scrollLeft > 1)
  }
  const sizes = new ResizeObserver(update)
  function observe() {
    sizes.disconnect()
    sizes.observe(node)
    for (const tab of node.children) sizes.observe(tab)
    update()
  }
  const list = new MutationObserver(observe)
  list.observe(node, { childList: true })
  node.addEventListener('scroll', update, { passive: true })
  observe()
  return {
    destroy() {
      sizes.disconnect()
      list.disconnect()
      node.removeEventListener('scroll', update)
    },
  }
}
