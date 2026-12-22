<script lang="ts">
  import { onMount } from 'svelte'
  import type { Editor } from '@tiptap/core'
  import type { Node as DocNode } from '@tiptap/pm/model'
  import { dropTarget, moveBlock } from './cardBlocks'
  import Icon from './Icon.svelte'

  export let editor: Editor
  export let host: HTMLDivElement
  export let page: HTMLDivElement
  export let bar: HTMLDivElement
  export let hideMenu: () => void

  let index = -1
  let top = 0
  let menu = false
  let handle: HTMLButtonElement
  let line: number
  let frame = 0
  let positionFrame = 0
  let drag: { pointer: number; start: number; y: number; doc: DocNode; to: number; moved: boolean }
  let announcement = ''

  function show(i: number) {
    if (drag || menu) return
    const doc = editor.state.doc
    if (i < 0 || i >= doc.childCount || doc.childCount < 2) {
      index = -1
      return
    }
    const element = editor.view.nodeDOM(doc.resolve(0).posAtIndex(i))
    if (!(element instanceof HTMLElement)) return
    const rect = element.getBoundingClientRect()
    top = rect.top - host.getBoundingClientRect().top + Math.min(5, (rect.height - 26) / 2)
    index = i
  }

  function hover(e: PointerEvent) {
    if (drag || menu || e.buttons || e.pointerType === 'touch') return
    const dom = editor.view.dom
    const element = e.target as Element
    if (!dom.contains(element) || element === dom) return
    let block = element
    while (block.parentElement !== dom) block = block.parentElement
    const pos = editor.view.posAtDOM(dom, Array.prototype.indexOf.call(dom.childNodes, block))
    const i = editor.state.doc.resolve(pos).index()
    if (i !== index) show(i)
  }

  function current() {
    cancelAnimationFrame(positionFrame)
    positionFrame = requestAnimationFrame(() => {
      if (!editor.isDestroyed && !menu && !drag)
        show(editor.isFocused && editor.state.selection.empty ? editor.state.selection.$from.index(0) : -1)
    })
  }

  function move(from: number, to: number) {
    menu = false
    const transaction = moveBlock(editor.state, from, to)
    if (!transaction) return
    editor.view.dispatch(transaction.scrollIntoView())
    editor.view.focus()
    hideMenu()
    announcement = 'Moved block to position ' + (to + 1) + ' of ' + editor.state.doc.childCount
    show(to)
  }

  function mark(final = false) {
    if (!drag || !drag.moved) return
    cancelAnimationFrame(frame)
    if (drag.doc !== editor.state.doc) return cancel()
    const y = drag.y
    const bottom = page.getBoundingClientRect().bottom
    const start = bar.getBoundingClientRect().bottom
    const delta =
      y < start + 32
        ? Math.max(-16, (y - start - 32) / 3)
        : y > bottom - 32
          ? Math.min(16, (y - bottom + 32) / 3)
          : 0
    const scroll = page.scrollTop
    if (delta && !final) page.scrollTop += delta
    if (page.scrollTop !== scroll) frame = requestAnimationFrame(() => mark())
    const positions: DOMRect[] = []
    drag.doc.forEach((node, offset) => {
      const element = editor.view.nodeDOM(offset)
      if (element instanceof HTMLElement) positions.push(element.getBoundingClientRect())
    })
    if (positions.length !== drag.doc.childCount) return cancel()
    const result = dropTarget(positions, index, y)
    drag.to = result.to
    line = result.line - host.getBoundingClientRect().top
  }

  function startDrag(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary || drag) return
    hideMenu()
    handle.setPointerCapture(e.pointerId)
    drag = {
      pointer: e.pointerId,
      start: e.clientY,
      y: e.clientY,
      to: index,
      doc: editor.state.doc,
      moved: false,
    }
  }

  function updateDrag(e: PointerEvent) {
    if (drag?.pointer !== e.pointerId) return
    drag.y = e.clientY
    if (!drag.moved && Math.abs(drag.start - e.clientY) > 4) {
      drag.moved = true
      menu = false
    }
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => mark())
  }

  function cancel() {
    cancelAnimationFrame(frame)
    const id = drag?.pointer
    drag = undefined
    menu = false
    if (id !== undefined && handle?.hasPointerCapture(id)) handle.releasePointerCapture(id)
  }

  function endDrag(e: PointerEvent) {
    if (drag?.pointer !== e.pointerId) return
    if (!drag.moved) {
      drag = undefined
      menu = !menu
      return
    }
    drag.y = e.clientY
    mark(true)
    if (!drag) return
    const { to, doc } = drag
    cancel()
    const rect = page.getBoundingClientRect()
    if (
      doc === editor.state.doc &&
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    )
      move(index, to)
  }

  export function keyboard(e: KeyboardEvent) {
    if (e.key === 'Escape' && (menu || drag)) {
      cancel()
      editor.view.focus()
      return true
    }
    if (menu && e.target !== handle && host.contains(e.target as Node)) menu = false
    if (
      e.altKey &&
      e.shiftKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      ['ArrowUp', 'ArrowDown'].includes(e.key) &&
      host.contains(e.target as Node)
    ) {
      const from = editor.state.selection.$from.index(0)
      move(from, from + (e.key === 'ArrowUp' ? -1 : 1))
      return true
    }
    return false
  }

  onMount(() => {
    const area = host.parentElement
    const leave = () => {
      if (!drag && !menu && !handle?.matches(':focus-visible')) show(-1)
    }
    const outside = (event: PointerEvent) => {
      if (menu && !(event.target as HTMLElement).closest('.block-control')) menu = false
    }
    const instance = editor
    area.addEventListener('pointermove', hover)
    area.addEventListener('pointerleave', leave)
    document.addEventListener('pointerdown', outside, true)
    instance.on('transaction', current)
    const observer = new ResizeObserver(current)
    observer.observe(host)
    current()
    return () => {
      cancel()
      cancelAnimationFrame(positionFrame)
      area.removeEventListener('pointermove', hover)
      area.removeEventListener('pointerleave', leave)
      document.removeEventListener('pointerdown', outside, true)
      instance.off('transaction', current)
      observer.disconnect()
    }
  })
</script>

{#if index >= 0}
  <div class="block-control" style:top={top + 'px'}>
    <button
      class="block-handle"
      class:moving={drag?.moved}
      bind:this={handle}
      title="Drag to reorder or click for options · Alt + Shift + ↑ / ↓"
      aria-label="Move block"
      aria-expanded={menu}
      on:pointerdown|preventDefault={startDrag}
      on:pointermove={updateDrag}
      on:pointerup={endDrag}
      on:pointercancel={cancel}
      on:lostpointercapture={() => {
        if (drag) cancel()
      }}
      on:click={(e) => {
        if (!e.detail) menu = !menu
      }}
    >
      <Icon name="grip" size={17} />
    </button>
    {#if menu}
      <div class="block-actions" role="group" aria-label="Reorder block">
        <button disabled={index === 0} on:click={() => move(index, index - 1)}>Move up</button>
        <button disabled={index === editor.state.doc.childCount - 1} on:click={() => move(index, index + 1)}
          >Move down</button
        >
      </div>
    {/if}
  </div>
{/if}
{#if drag?.moved && drag.to !== index}
  <div class="block-drop" style:top={line + 'px'}></div>
{/if}
<span class="action-name" role="status">{announcement}</span>
