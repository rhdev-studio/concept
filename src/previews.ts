import type { Page } from './model.ts'
import { picture, raster } from './render.ts'

const cache = new WeakMap<Page, Pick<Page, 'items' | 'paper' | 'typography'> & { blob: Blob }>()
const pending = new Set<() => void>()
let scheduled = false

function schedule() {
  if (scheduled || !pending.size) return
  scheduled = true
  const run = () => {
    scheduled = false
    const draw = pending.values().next().value
    if (!draw) return
    pending.delete(draw)
    draw()
    schedule()
  }
  if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 250 })
  else requestAnimationFrame(run)
}

export function preview(node: HTMLImageElement, page: Page) {
  let visible = false
  let url = ''
  let generation = 0
  function show(blob: Blob) {
    if (url) URL.revokeObjectURL(url)
    node.src = url = URL.createObjectURL(blob)
  }
  async function draw() {
    const id = ++generation
    const { items, paper, typography } = page
    const images = items.filter(item => item.src)
    if (images.length) {
      await Promise.allSettled(images.map(item => picture(item.src!).decode()))
      if (id !== generation || !visible) return
    }
    raster(page, true).toBlob(blob => {
      if (!blob || id !== generation) return
      cache.set(page, { items, paper, typography, blob })
      show(blob)
    }, 'image/webp', 0.82)
  }
  function load() {
    const cached = cache.get(page)
    if (cached && cached.items === page.items && cached.paper === page.paper && cached.typography === page.typography) {
      show(cached.blob)
    } else {
      pending.add(draw)
      schedule()
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (!visible) pending.delete(draw)
    else if (!url) load()
  }, { rootMargin: '160px' })
  observer.observe(node)
  return {
    update(next: Page) {
      if (next === page) return
      generation++
      page = next
      if (url) URL.revokeObjectURL(url)
      url = ''
      node.removeAttribute('src')
      if (visible) load()
    },
    destroy() {
      generation++
      observer.disconnect()
      pending.delete(draw)
      if (url) URL.revokeObjectURL(url)
    },
  }
}
