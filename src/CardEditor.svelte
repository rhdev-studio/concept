<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { Editor } from '@tiptap/core'
  import {
    AtSign,
    Heading,
    Pilcrow,
    RemoveFormatting,
    Bold,
    Italic,
    Strikethrough,
    Code,
    SquareCode,
    List,
    ListOrdered,
    ListChecks,
    TextQuote,
    Info,
    Lightbulb,
    TriangleAlert,
    OctagonAlert,
    MessageSquareText,
    ChevronDown,
    Minus,
    Link2,
    Table2,
    Image,
    Tags,
    FileCode2,
    PenLine,
  } from '@lucide/svelte'
  import type { Item, Doc } from './model'
  import type { Engine } from './engine'
  import { cardTone, labelTone, parseLabels } from './cards'
  import { callouts, type CalloutKind, extensions, hasMarkdown, markdown, readMarkdown, webAddress, slashQuery } from './cardDocument'
  import Icon from './Icon.svelte'
  import CardBlockHandle from './CardBlockHandle.svelte'
  import { languages } from './codeColors'
  import { canvasIndex, CanvasReference, referenceQuery, type Target } from './cardReferences'
  import type { ReadingPosition } from './references'
  import { afterBlock, unwrapCallout } from './cardBlocks'
  import './card-editor.css'

  export let engine: Engine
  export let card: Item
  export let doc: Doc
  export let close: () => void
  export let status: string
  export let navigate: (target: Target, position: ReadingPosition) => void
  export let resume: ReadingPosition | undefined = undefined
  const catalog = canvasIndex(doc.pages, engine.page.id, card.id)
  let mention: ReturnType<typeof referenceQuery>
  let dismissedAt: number | undefined
  let results: Target[] = []
  let shown = 30

  const session = Symbol()
  const owner = engine.scene.map.get(card.stackId)
  const tone = cardTone(card, owner)
  const tint = engine.dark ? tone.bright : tone.accent
  let root: HTMLDialogElement
  let host: HTMLDivElement
  let titleBox: HTMLTextAreaElement
  let rawBox: HTMLTextAreaElement
  let addressBox: HTMLInputElement
  let labelBox: HTMLInputElement
  let editor: Editor
  let title = card.label
  let source = card.description || ''
  let labels = [...(card.labels || [])]
  let timer: ReturnType<typeof setTimeout>
  let pending = false
  let richChanged = false
  let rawChanged = false
  let raw = false
  let empty = true
  let expanded = false
  let adding = false
  let query = ''
  let address = ''
  let insert = ''
  let issue = ''
  let level = 0
  let blockHandle: CardBlockHandle
  let language = ''

  const tools = [
    { name: 'Bold', icon: Bold, type: 'bold', act: () => editor.chain().focus().toggleBold().run() },
    { name: 'Italic', icon: Italic, type: 'italic', act: () => editor.chain().focus().toggleItalic().run() },
    {
      name: 'Strikethrough',
      icon: Strikethrough,
      type: 'strike',
      act: () => editor.chain().focus().toggleStrike().run(),
    },
    { name: 'Inline code', icon: Code, type: 'code', act: () => editor.chain().focus().toggleCode().run() },
    { name: 'Link', icon: Link2, type: 'link', act: () => openInsert('Link') },
  ]
  const clearMarks = {
    name: 'Clear formatting',
    icon: RemoveFormatting,
    type: '',
    act: () => editor.chain().focus().unsetAllMarks().run(),
  }
  const inlineTools = [...tools, clearMarks]
  type Chain = ReturnType<Editor['chain']>
  const calloutIcons = { note: Info, tip: Lightbulb, warning: TriangleAlert, danger: OctagonAlert }
  const calloutCommands = (Object.keys(callouts) as CalloutKind[]).map(kind => ({
    kind,
    name: callouts[kind].name + ' callout',
    icon: calloutIcons[kind],
    hint: '[!' + kind.toUpperCase() + ']',
    keys: ['callout ' + kind],
    run: (chain: Chain) => editor.isActive('blockquote')
      ? chain.updateAttributes('blockquote', { callout: kind })
      : chain.wrapIn('blockquote', { callout: kind }),
  }))
  let callout: CalloutKind | null = null
  async function toggleCallouts(event: MouseEvent) {
    hideMenu()
    insert = insert === 'Callout' ? '' : 'Callout'
    if (!insert) focusWriting()
    else if (!event.detail) {
      await tick()
      const choices = bar.querySelector('.callout-options')
      const active = choices?.querySelector<HTMLButtonElement>('[aria-pressed=true]') ?? choices?.querySelector('button')
      active?.focus()
    }
  }
  function removeCallout() {
    const tr = unwrapCallout(editor.state)
    if (tr) editor.view.dispatch(tr.scrollIntoView())
    insert = ''
    focusWriting()
  }
  const headings = ([1, 2, 3, 4, 5, 6] as const).map((n) => ({
    name: 'Heading ' + n,
    icon: Heading,
    keys: ['h' + n],
    hint: '#'.repeat(n),
    run: (chain: Chain) => chain.setHeading({ level: n }),
  }))
  const blocks = [
    {
      name: 'Bulleted list',
      icon: List,
      type: 'bulletList',
      hint: '- ',
      keys: ['ul', 'unordered'],
      run: (chain: Chain) => chain.toggleBulletList(),
    },
    {
      name: 'Numbered list',
      icon: ListOrdered,
      type: 'orderedList',
      hint: '1.',
      keys: ['ol', 'ordered'],
      run: (chain: Chain) => chain.toggleOrderedList(),
    },
    {
      name: 'Checklist',
      icon: ListChecks,
      type: 'taskList',
      hint: '[]',
      keys: ['todo', 'task', 'to-do'],
      run: (chain: Chain) => chain.toggleTaskList(),
    },
    {
      name: 'Quote',
      icon: TextQuote,
      type: 'blockquote',
      hint: '>',
      keys: ['blockquote'],
      run: (chain: Chain) => callout ? chain.updateAttributes('blockquote', { callout: null }) : chain.toggleBlockquote(),
    },
    {
      name: 'Code block',
      icon: SquareCode,
      type: 'codeBlock',
      hint: '\x60\x60\x60',
      keys: ['pre'],
      run: (chain: Chain) => chain.toggleCodeBlock(),
    },
    {
      name: 'Image',
      icon: Image,
      type: 'image',
      hint: '',
      keys: ['photo', 'picture'],
      run: (chain: Chain) => chain,
    },
    {
      name: 'Table',
      icon: Table2,
      type: 'table',
      hint: '',
      keys: ['grid'],
      run: (chain: Chain) => chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    },
    {
      name: 'Divider',
      icon: Minus,
      type: 'horizontalRule',
      hint: '---',
      keys: ['hr', 'line', 'rule'],
      run: (chain: Chain) => chain.setHorizontalRule(),
    },
  ]
  const commands = [
    {
      name: 'Text',
      icon: Pilcrow,
      hint: '',
      keys: ['paragraph', 'plain'],
      run: (chain: Chain) => chain.setParagraph(),
    },
    ...headings.slice(0, 3),
    ...blocks,
    ...calloutCommands,
    { name: 'Link', icon: Link2, hint: '', keys: ['url', 'href'], run: (chain: Chain) => chain },
    { name: 'Canvas reference', icon: AtSign, hint: '@', keys: ['mention', 'object'], run: (chain: Chain) => chain },
    ...headings.slice(3),
  ]
  function applyBlock(command: (typeof commands)[number], fromMenu = false) {
    const chain = editor.chain()
    const address = command.name === 'Image' || command.name === 'Link'
    if (!address) {
      insert = ''
      chain.focus()
    }
    if (fromMenu) {
      const selection = editor.state.selection
      if (slashQuery(selection) === undefined) return
      chain.deleteRange({ from: selection.$from.start(), to: selection.from })
    }
    hideMenu()
    if (command.name === 'Canvas reference') {
      chain.run()
      startReference()
      return
    }
    command.run(chain).run()
    if (address) openInsert(command.name)
  }
  const blockTools = blocks.map((block) => ({ ...block, act: () => applyBlock(block) }))
  const referenceTool = { name: 'Canvas reference (@)', icon: AtSign, type: '', act: startReference }
  const toolbar = [...tools.slice(0, 4), ...blockTools.slice(0, 5), tools[4], referenceTool, ...blockTools.slice(5)]
  function startReference() {
    if (editor.isActive('codeBlock') || editor.isActive('code')) return
    editor.view.focus()
    const { $from } = editor.state.selection
    const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 1), $from.parentOffset, '', '\ufffc')
    editor.chain().unsetLink().insertContent(before && !/\s/.test(before) ? ' @' : '@').run()
  }
  function insertReference(target: Target) {
    if (!target || !mention) return
    const { pageId, itemId, label } = target
    const { from, to } = mention
    const next = editor.state.selection.$from.nodeAfter?.text || ''
    const content = [{ type: 'canvasReference', attrs: { pageId, itemId, label } }]
    hideMenu()
    editor.chain().focus().insertContentAt({ from, to },
      /^[\s.,!?;:)]/.test(next) ? content : [...content, { type: 'text', text: ' ' }],
    ).run()
  }
  function follow(element: HTMLElement) {
    const target = catalog.resolve(element.dataset.conceptPage, element.dataset.conceptItem)
    if (!target) {
      issue = 'This object is no longer on the canvas. Replace the reference by typing @.'
      return
    }
    const position = { caret: editor.state.selection.from, scroll: page.scrollTop, expanded }
    finish()
    navigate(target, position)
  }
  let page: HTMLDivElement
  let bar: HTMLDivElement
  let popup: HTMLDivElement
  let matches: typeof commands = []
  $: choiceCount = mention ? results.length : matches.length
  let chosen = 0
  let bubble = false
  let reposition = 0
  $: if (editor && !editor.isDestroyed) {
    const field = editor.view.dom
    if (choiceCount) {
      const id = mention ? 'card-reference-' : 'card-block-'
      field.setAttribute('aria-controls', id + 'list')
      field.setAttribute('aria-activedescendant', id + chosen)
    } else if (field.hasAttribute('aria-controls')) {
      field.removeAttribute('aria-controls')
      field.removeAttribute('aria-activedescendant')
    }
  }
  function hideMenu() {
    mention = undefined
    results = []
    matches = []
    bubble = false
    chosen = 0
  }
  function place() {
    cancelAnimationFrame(reposition)
    if (!bubble && !matches.length && !mention) return
    reposition = requestAnimationFrame(() => {
      if (!popup || !editor?.isFocused) return
      const dialog = root.getBoundingClientRect()
      const bounds = page.getBoundingClientRect()
      const top = bar.getBoundingClientRect().bottom
      const selection = editor.state.selection
      const start = editor.view.coordsAtPos(selection.from)
      const end = editor.view.coordsAtPos(selection.to)
      const left =
        bubble && Math.abs(start.top - end.top) < 4
          ? (start.left + end.right - popup.offsetWidth) / 2
          : start.left
      const above = start.top - top - 8
      const below = bounds.bottom - end.bottom - 8
      const height = Math.min(272, popup.scrollHeight)
      const useAbove = bubble ? above >= height : below < height && above > below
      popup.style.maxHeight = Math.min(height, Math.max(46, useAbove ? above : below)) + 'px'
      popup.style.left =
        Math.max(6, Math.min(left - dialog.left, dialog.width - popup.offsetWidth - 6)) + 'px'
      const y = useAbove ? start.top - 8 - popup.offsetHeight : end.bottom + 8
      popup.style.top = Math.max(top, Math.min(y, bounds.bottom - popup.offsetHeight)) - dialog.top + 'px'
      popup.style.visibility = end.bottom < top || start.top > bounds.bottom ? 'hidden' : 'visible'
    })
  }
  function trackMenu(instance: Editor, typing: boolean) {
    if (!instance.isFocused || raw || insert || adding) return hideMenu()
    const selection = instance.state.selection
    mention = typing ? referenceQuery(instance) : undefined
    if (mention && mention.from === dismissedAt && mention.query) mention = undefined
    else dismissedAt = undefined
    results = mention ? catalog.find(mention.query) : []
    shown = 30
    const term = typing && !mention ? slashQuery(selection) : undefined
    bubble =
      !selection.empty &&
      !instance.isActive('codeBlock') &&
      !!instance.state.doc.textBetween(selection.from, selection.to, ' ').trim()
    matches =
      term === undefined
        ? []
        : commands.filter((c) => [c.name, ...c.keys].some((name) => name.toLowerCase().includes(term)))
    chosen = 0
    if (popup && popup.scrollTop) popup.scrollTop = 0
    place()
  }
  function moveChoice(delta: number) {
    chosen = (chosen + delta + choiceCount) % choiceCount
    if (mention && delta < 0 && chosen >= shown) chosen = shown - 1
    if (mention && chosen >= shown) shown = chosen + 30
    tick().then(() => popup?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }))
  }
  const key = (name: string) => name.trim().toLowerCase()
  const known = new Map<string, string>()
  for (const page of doc.pages)
    for (const item of page.items) for (const t of item.labels || []) known.set(key(t), t)
  $: available = Array.from(known.values())
    .filter((t) => !labels.some((v) => key(v) === key(t)) && key(t).includes(key(query)))
    .slice(0, 6)
  $: canAdd = query.trim() && !known.has(key(query)) && !labels.some((t) => key(t) === key(query))

  function change() {
    pending = true
    clearTimeout(timer)
    timer = setTimeout(save, 350)
  }
  function serialize() {
    if (!richChanged) return
    source = markdown.serialize(editor.getJSON())
    richChanged = false
  }
  function save() {
    clearTimeout(timer)
    if (!pending) return
    serialize()
    const current = engine.scene.map.get(card.id)
    if (!current || current.lock || engine.selected.length !== 1 || engine.selected[0].id !== card.id) return
    const label = title.trim() || 'Untitled card'
    if (
      label !== current.label ||
      source !== (current.description || '') ||
      JSON.stringify(labels) !== JSON.stringify(current.labels || [])
    ) {
      engine.patch({ label, description: source, labels }, session)
    }
    pending = false
  }
  function finish() {
    save()
    root.close()
    close()
  }
  function dismiss() {
    if (mention || matches.length || bubble) {
      dismissedAt = mention?.from
      hideMenu()
    } else if (adding) {
      adding = false
      query = ''
      focusWriting()
    } else if (insert) {
      insert = ''
      focusWriting()
    } else finish()
  }
  function resize() {
    titleBox.style.height = 'auto'
    titleBox.style.height = titleBox.scrollHeight + 'px'
  }
  function focusWriting() {
    if (raw) rawBox.focus()
    else editor.view.focus()
  }
  function loadSource(initial = false) {
    try {
      const chain = editor.chain()
      if (initial) chain.setMeta('addToHistory', false)
      chain
        .setContent(readMarkdown(source), { emitUpdate: false, errorOnInvalidContent: true })
        .setTextSelection(1)
        .run()
      rawChanged = false
      issue = ''
      return true
    } catch {
      issue = 'This section cannot be formatted. Your Markdown is saved as written.'
      return false
    }
  }
  async function switchView() {
    hideMenu()
    insert = ''
    if (raw) {
      if (rawChanged && !loadSource()) return
    } else serialize()
    raw = !raw
    await tick()
    focusWriting()
  }
  function format(value: number) {
    if (value)
      editor
        .chain()
        .focus()
        .setHeading({ level: value as 1 | 2 | 3 | 4 | 5 | 6 })
        .run()
    else editor.chain().focus().setParagraph().run()
  }
  async function openInsert(name: string) {
    hideMenu()
    if (insert === name) {
      insert = ''
      focusWriting()
      return
    }
    insert = name
    address = name === 'Link' ? editor.getAttributes('link').href || '' : ''
    await tick()
    addressBox.focus()
    addressBox.select()
  }
  function insertAddress() {
    const href = webAddress(address)
    if (!href) return
    const chain = editor.chain().focus()
    if (insert === 'Image') {
      const { from, to } = editor.state.selection
      chain.setImage({ src: href, alt: editor.state.doc.textBetween(from, to) }).run()
    } else if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run()
    } else chain.extendMarkRange('link').setLink({ href }).run()
    insert = ''
  }
  async function openLabels() {
    insert = ''
    adding = true
    query = ''
    await tick()
    labelBox.focus()
  }
  function addLabel(value: string) {
    const next = [...labels]
    for (const t of parseLabels(value)) {
      if (next.some((v) => key(v) === key(t))) continue
      if (!known.has(key(t))) known.set(key(t), t)
      next.push(known.get(key(t)))
    }
    if (next.length !== labels.length) {
      labels = next
      change()
    }
    query = ''
    adding = false
    tick().then(() => addButton?.focus())
  }
  let addButton: HTMLButtonElement
  function leaveBlock(type: 'table' | 'blockquote') {
    const tr = afterBlock(editor.state, type)
    insert = ''
    if (!tr) return
    editor.view.dispatch(tr.scrollIntoView())
    editor.view.focus()
  }
  function keyboard(event: KeyboardEvent) {
    if (event.isComposing) return
    const reference = event.target instanceof HTMLElement && event.target.closest<HTMLElement>('.canvas-reference')
    if (reference && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      event.stopPropagation()
      follow(reference)
      return
    }
    if (blockHandle?.keyboard(event)) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (
      choiceCount &&
      host.contains(event.target as Node) &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      ['ArrowDown', 'ArrowUp', 'Tab', 'Enter'].includes(event.key)
    ) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') moveChoice(event.key === 'ArrowDown' ? 1 : -1)
      else if (mention) insertReference(results[chosen])
      else applyBlock(matches[chosen], true)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) dismiss()
      return
    }
    const mod = event.metaKey || event.ctrlKey
    if (
      mod &&
      event.key === 'Enter' &&
      !raw &&
      host.contains(event.target as Node) &&
      (editor.isActive('table') || (callout && !editor.isActive('codeBlock')))
    ) {
      event.preventDefault()
      leaveBlock(editor.isActive('table') ? 'table' : 'blockquote')
      return
    }
    if (mod && event.key.toLowerCase() === 's') {
      event.preventDefault()
      save()
    }
    if (mod && event.key.toLowerCase() === 'k' && !raw && host.contains(event.target as Node)) {
      event.preventDefault()
      openInsert('Link')
    }
  }
  onMount(() => {
    root.showModal()
    editor = new Editor({
      element: host,
      extensions: extensions.map(ext => ext === CanvasReference ? CanvasReference.configure({ resolve: catalog.resolve }) : ext),
      editorProps: {
        handleDOMEvents: {
          mousedown: (_, event) => {
            if (!(event.target as HTMLElement)?.closest('.canvas-reference')) return false
            event.preventDefault()
            return true
          },
          click: (_, event) => {
            const element = (event.target as HTMLElement)?.closest<HTMLElement>('.canvas-reference')
            if (!element) return false
            event.preventDefault()
            follow(element)
            return true
          },
        },
        attributes: {
          role: 'textbox',
          'aria-label': 'Description',
          'aria-multiline': 'true',
          spellcheck: 'true',
        },
        handleClick(view, position, event) {
          const anchor = (event.target as HTMLElement)?.closest('a')
          if (!anchor || !(event.ctrlKey || event.metaKey)) return false
          event.preventDefault()
          const url = webAddress(anchor.getAttribute('href'))
          if (url) window.open(url, '_blank', 'noopener,noreferrer')
          return true
        },
        handlePaste(view, event) {
          const data = event.clipboardData
          const text = data?.getData('text/plain')
          if (!text || data.getData('text/html') || editor.isActive('codeBlock') || !hasMarkdown(text))
            return false
          try {
            const parsed = readMarkdown(text)
            view.state.schema.nodeFromJSON(parsed).check()
            const blocks = parsed.content
            const inline = blocks.length === 1 && blocks[0].type === 'paragraph' && blocks[0].content?.length
            return editor.chain().insertContent(inline ? blocks[0].content : blocks).run()
          } catch {
            return false
          }
        },
      },
      onUpdate: () => {
        issue = ''
        richChanged = true
        change()
      },
      onBlur: hideMenu,
      onTransaction: ({ editor: instance, transaction }) => {
        if (transaction.docChanged || transaction.selectionSet) trackMenu(instance, transaction.docChanged)

        editor = instance
        callout = instance.getAttributes('blockquote').callout ?? null
        level = instance.getAttributes('heading').level || 0
        language = instance.getAttributes('codeBlock').language || ''
        const content = instance.state.doc
        empty =
          content.childCount === 1 &&
          content.firstChild.type.name === 'paragraph' &&
          !content.firstChild.content.size
      },
    })
    if (source && !loadSource(true)) {
      raw = true
      rawChanged = true
    }
    const observer = new ResizeObserver(() => {
      resize()
      place()
    })
    observer.observe(page)
    observer.observe(titleBox.parentElement)
    resize()
    tick().then(() => {
      if (!root?.open) return
      if (resume && !raw) {
        expanded = resume.expanded
        editor.commands.setTextSelection(Math.min(resume.caret, editor.state.doc.content.size))
      }
      focusWriting()
      if (resume) tick().then(() => { if (page) page.scrollTop = resume.scroll })
    })
    const saveHidden = () => {
      if (document.hidden) save()
    }
    window.addEventListener('pagehide', save, true)
    document.addEventListener('visibilitychange', saveHidden, true)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(reposition)
      observer.disconnect()
      window.removeEventListener('pagehide', save, true)
      document.removeEventListener('visibilitychange', saveHidden, true)
      editor.destroy()
    }
  })
</script>

<svelte:window on:keydown|capture={keyboard} />
<dialog
  bind:this={root}
  class="card-document"
  class:expanded
  aria-label="Card document"
  on:cancel|preventDefault={dismiss}
  on:pointerdown={(e) => {
    if (!popup?.contains(e.target as Node)) hideMenu()
    if (e.target === root) {
      const r = root.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) finish()
    }
    if (!(e.target as HTMLElement).closest('.label-area')) {
      adding = false
      query = ''
    }
    if (!(e.target as HTMLElement).closest('.doc-tools')) insert = ''
  }}
>
  <div class="doc-head row">
    <span class="doc-symbol" style:color={tint}><Icon name="file" size={17} /></span>
    {#if owner}<span class="ellipsis">{owner.label}</span><span class="crumb">/</span>{/if}
    <span class="doc-kind">Card</span>
    <span class="spacer"></span>
    <span class="doc-status row" class:failure={status === 'Save failed'}
      >{#if status === 'Saved locally' && !pending}<Icon name="saved" size={15} />{/if}{pending
        ? 'Saving'
        : status}</span
    >
    <button
      class="icon"
      title={expanded ? 'Restore size' : 'Expand document'}
      aria-label={expanded ? 'Restore size' : 'Expand document'}
      on:click={() => (expanded = !expanded)}><Icon name={expanded ? 'exit' : 'focus'} size={16} /></button
    >
    <button class="icon" title="Close (Esc)" aria-label="Close document" on:click={finish}
      ><Icon name="x" size={18} /></button
    >
  </div>
  <div class="doc-page" bind:this={page} on:scroll={place}>
    <div class="doc-title-wrap">
      <textarea
        bind:this={titleBox}
        class="doc-title"
        rows="1"
        aria-label="Title"
        placeholder="Untitled card"
        value={title}
        on:input={(e) => {
          title = e.currentTarget.value.replace(/\r?\n/g, ' ')
          e.currentTarget.value = title
          resize()
          change()
        }}
        on:keydown={(e) => {
          if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault()
            focusWriting()
          }
        }}
      ></textarea>
    </div>
    <div class="doc-tools" bind:this={bar}>
      <div class="description-heading row">
        <span>Description</span>
        <span class="spacer"></span>
        <div class="doc-mode row">
          <button aria-pressed={!raw} on:click={() => raw && switchView()}><PenLine size={13} />Write</button>
          <button aria-pressed={raw} on:click={() => !raw && switchView()}
            ><FileCode2 size={14} />Markdown</button
          >
        </div>
      </div>
      {#if !raw}
        <div class="format-bar row" role="group" aria-label="Text formatting">
          <select aria-label="Text style" value={level} on:change={(e) => format(+e.currentTarget.value)}>
            <option value={0}>Text</option>
            {#each [1, 2, 3, 4, 5, 6] as n}<option value={n}>Heading {n}</option>{/each}
          </select>
          {#each toolbar as tool, i}
            {#if [0, 4, 9].includes(i)}<span class="format-split"></span>{/if}
            {#if tool.name === 'Code block'}
              <button class="icon callout-toggle" aria-label="Callout" title="Callout"
                data-callout={callout} aria-expanded={insert === 'Callout'}
                aria-pressed={!!callout} on:mousedown|preventDefault on:click={toggleCallouts}>
                <svelte:component this={callout ? calloutIcons[callout] : MessageSquareText} size={16} />
                <ChevronDown size={12} />
              </button>
            {/if}
            <button
              class="icon"
              title={tool.name}
              aria-label={tool.name}
              disabled={tool === referenceTool && (editor?.isActive('codeBlock') || editor?.isActive('code'))}
              aria-pressed={tool.type ? !!editor?.isActive(tool.type) && !(tool.type === 'blockquote' && callout) : undefined}
              on:mousedown|preventDefault
              on:click={() => {
                if (!['Image', 'Link'].includes(tool.name)) insert = ''
                tool.act()
              }}
            >
              <svelte:component this={tool.icon} size={16} strokeWidth={1.9} />
            </button>
          {/each}
        </div>
        {#if insert === 'Callout'}
          <div class="doc-inline callout-options row" role="group" aria-label="Callout style">
            {#each calloutCommands as option}
              <button class="btn" data-callout={option.kind} aria-pressed={callout === option.kind}
                on:mousedown|preventDefault on:click={() => applyBlock(option)}>
                <svelte:component this={option.icon} size={15} />
                {callouts[option.kind].name}
              </button>
            {/each}
            {#if callout}
              <span class="spacer"></span>
              <button class="btn" on:mousedown|preventDefault on:click={removeCallout}>Remove callout</button>
              <button class="btn" on:mousedown|preventDefault on:click={() => leaveBlock('blockquote')}>Exit callout</button>
            {/if}
          </div>
        {:else if insert}
          <form class="doc-inline row" on:submit|preventDefault={insertAddress}>
            <input
              bind:this={addressBox}
              type="url"
              placeholder={insert === 'Link' ? 'Paste a link…' : 'Paste an image URL…'}
              aria-label={insert + ' URL'}
              bind:value={address}
            />
            {#if insert === 'Link' && editor?.isActive('link')}
              {#if webAddress(address)}<a
                  class="doc-visit"
                  href={webAddress(address)}
                  target="_blank"
                  rel="noopener noreferrer">Open</a
                >{/if}
              <button
                type="button"
                class="btn"
                on:click={() => {
                  editor.chain().focus().extendMarkRange('link').unsetLink().run()
                  insert = ''
                }}>Remove link</button
              >
            {/if}
            <button class="btn primary" disabled={!webAddress(address)}>Apply</button>
            <button
              type="button"
              class="icon"
              aria-label="Cancel"
              on:click={() => {
                insert = ''
                focusWriting()
              }}><Icon name="x" size={15} /></button
            >
          </form>
        {:else if editor?.isActive('codeBlock')}
          <div class="doc-inline code-options row">
            <select
              aria-label="Code language"
              value={language}
              on:change={(e) =>
                editor
                  .chain()
                  .focus()
                  .updateAttributes('codeBlock', { language: e.currentTarget.value || null })
                  .run()}
            >
              <option value="">Plain text</option>
              {#if language && !Object.hasOwn(languages, language)}<option value={language}>{language}</option
                >{/if}
              {#each Object.entries(languages) as [id, name]}<option value={id}>{name}</option>{/each}
            </select>
            <span class="spacer"></span>
            <button class="btn" on:click={() => editor.chain().focus().exitCode().run()}>Exit code</button>
          </div>
        {:else if editor?.isActive('table')}
          <div class="doc-inline row">
            <button class="btn" on:click={() => leaveBlock('table')}>Exit table</button>
            <button class="btn" on:click={() => editor.chain().focus().addRowAfter().run()}>+ Row</button>
            <button class="btn" on:click={() => editor.chain().focus().addColumnAfter().run()}
              >+ Column</button
            >
            <button class="btn" on:click={() => editor.chain().focus().deleteRow().run()}>Delete row</button>
            <button class="btn" on:click={() => editor.chain().focus().deleteColumn().run()}
              >Delete column</button
            >
            <button class="btn" on:click={() => editor.chain().focus().deleteTable().run()}
              >Delete table</button
            >
          </div>
        {/if}
      {/if}
    </div>
    {#if issue}<div role="alert" class="doc-issue">{issue}</div>{/if}
    <div class="block-area" hidden={raw}>
      <div class="writing-surface" class:blank-description={empty} bind:this={host}></div>
      {#if editor && !raw}
        <CardBlockHandle {editor} {host} {bar} {page} {hideMenu} bind:this={blockHandle} />
      {/if}
    </div>
    {#if raw}
      <textarea
        class="markdown-source"
        bind:this={rawBox}
        value={source}
        aria-label="Markdown source"
        spellcheck="false"
        placeholder="Write Markdown…"
        on:input={(e) => {
          source = e.currentTarget.value
          rawChanged = true
          issue = ''
          change()
        }}
      ></textarea>
    {/if}
  </div>
  {#if mention}
    <div
      class="writing-popup block-choices reference-choices"
      id="card-reference-list"
      role="listbox"
      aria-label="Canvas references"
      bind:this={popup}
      on:scroll={(e) => {
        const node = e.currentTarget
        if (node.scrollTop + node.clientHeight >= node.scrollHeight - 80 && shown < results.length) shown += 30
      }}
    >
      <div class="reference-heading row">
        <span>Canvas references</span>
        <span class="spacer"></span>
        <span>{results.length}</span>
      </div>
      {#each results.slice(0, shown) as target, i}
        <button
          role="option"
          id={'card-reference-' + i}
          tabindex="-1"
          aria-selected={i === chosen}
          title={target.label + ' · ' + target.location}
          on:mousedown|preventDefault
          on:click={() => insertReference(target)}
          on:mousemove={() => (chosen = i)}
        >
          <Icon name={target.icon} size={17} />
          <span class="reference-info">
            <strong class="ellipsis">{target.label}</strong>
            <small class="ellipsis">{target.kind} · {target.location}</small>
          </span>
        </button>
      {:else}
        <div class="reference-empty" role="status">{mention.query.trim() ? 'No matching objects' : 'No other objects to reference yet'}</div>
      {/each}
    </div>
  {:else if matches.length}
    <div
      class="writing-popup block-choices"
      id="card-block-list"
      role="listbox"
      aria-label="Insert block"
      bind:this={popup}
    >
      {#each matches as command, i}
        <button
          role="option"
          id={'card-block-' + i}
          tabindex="-1"
          aria-selected={i === chosen}
          on:mousedown|preventDefault
          on:click={() => applyBlock(command, true)}
          on:mousemove={() => (chosen = i)}
        >
          <svelte:component this={command.icon} size={16} />{command.name}
          <span class="spacer"></span><kbd>{command.hint}</kbd>
        </button>
      {/each}
    </div>
  {:else if bubble}
    <div
      class="writing-popup selection-tools row"
      role="group"
      aria-label="Format selection"
      bind:this={popup}
    >
      {#each inlineTools as tool}
        <button
          class="icon"
          title={tool.name}
          aria-label={tool.name}
          aria-pressed={tool.type ? editor.isActive(tool.type) : undefined}
          on:mousedown|preventDefault
          on:click={() => tool.act()}
        >
          <svelte:component this={tool.icon} size={16} />
        </button>
      {/each}
    </div>
  {/if}
  <div class="label-area">
    <div class="doc-labels row">
      <span class="label-heading row"><Tags size={15} />Labels</span>
      {#each labels as label}
        {@const color = engine.dark ? labelTone(label).bright : labelTone(label).accent}
        <button
          class="doc-label"
          style:--label-color={color}
          aria-label={'Remove label ' + label}
          title={'Remove ' + label}
          on:click={() => {
            labels = labels.filter((t) => t !== label)
            change()
          }}
        >
          <span class="label-dot"></span><span class="ellipsis">{label}</span><Icon name="x" size={12} />
        </button>
      {/each}
      <button
        class="new-label"
        aria-expanded={adding}
        bind:this={addButton}
        on:click={() => (adding ? (adding = false) : openLabels())}
        ><Icon name="plus" size={14} />Add label</button
      >
    </div>
    {#if adding}
      <div class="label-picker">
        <input
          type="text"
          bind:this={labelBox}
          aria-label="Find or create label"
          placeholder="Find or create label…"
          bind:value={query}
          on:keydown={(e) => {
            if (e.isComposing) return
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              if (query.trim() || available.length) addLabel(query.trim() || available[0])
            }
          }}
        />
        {#if canAdd}<button on:click={() => addLabel(query)}
            ><Icon name="plus" size={14} />Create <span class="ellipsis">{query.trim()}</span></button
          >{/if}
        {#each available as label}
          <button on:click={() => addLabel(label)}
            ><span
              class="label-dot"
              style:--label-color={engine.dark ? labelTone(label).bright : labelTone(label).accent}
            ></span><span class="ellipsis">{label}</span></button
          >
        {/each}
        {#if !available.length && !canAdd}<span
            >{query.trim() ? 'Already added' : 'Press Enter to create a label'}</span
          >{/if}
      </div>
    {/if}
  </div>
</dialog>
