export function holdMenu(node: HTMLButtonElement, open: (event: PointerEvent) => void) {
  if (!open) return
  let timer: ReturnType<typeof setTimeout>,
    held = false,
    origin: PointerEvent
  const events = new AbortController()
  const options = { signal: events.signal }
  function cancel() {
    clearTimeout(timer)
    origin = undefined
  }
  node.addEventListener(
    'pointerdown',
    (e) => {
      cancel()
      held = false
      if (e.pointerType === 'mouse' || e.button !== 0) return
      origin = e
      timer = setTimeout(() => {
        held = true
        open(e)
      }, 430)
    },
    options,
  )
  node.addEventListener(
    'pointermove',
    (e) => {
      if (origin && Math.hypot(origin.clientX - e.clientX, origin.clientY - e.clientY) > 9) cancel()
    },
    options,
  )
  node.addEventListener('pointerup', cancel, options)
  node.addEventListener('pointercancel', cancel, options)
  node.addEventListener(
    'contextmenu',
    (e) => {
      cancel()
      if (held) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    { ...options, capture: true },
  )
  node.addEventListener(
    'click',
    (e) => {
      if (!held || !e.detail) return
      held = false
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    { ...options, capture: true },
  )
  return {
    destroy() {
      cancel()
      events.abort()
    },
  }
}
