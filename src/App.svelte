<script lang="ts">
  import Dropdown from './Dropdown.svelte'
  import { onMount, tick } from 'svelte'
  import type { Reference, ReadingPosition } from './references'
  import { isBoardItem } from './cards'
  import { panelGrip, tabEdges } from './panel'
  import { palette as iconPalette } from './colors'
  import Icon from './Icon.svelte'
  import Library from './Library.svelte'
  import TableEditor from './TableEditor.svelte'
  import type { TableEdit } from './database'
  import Inspector from './Inspector.svelte'
  import { Engine } from './engine'
  import { picture, width as textWidth } from './render'
  import {
    type Camera,
    type Page,
    type TabIcon,
    tabIcons,
    pageIcon,
    type Doc,
    type Template,
    type Item,
    documentOf,
    page,
    copyPage,
    copyPages,
    make,
    uid,
    cloneItems,
    shapes,
    backgrounds,
  } from './model'
  import { getPref, pref, tools, shortcuts, mod, titleCase } from './ui'
  import { groups, rail, preferredTool, groupFor, toolShortcut, routes } from './toolkit'
  import SelectionControls from './SelectionControls.svelte'
  import ColorPicker from './ColorPicker.svelte'
  import BrushControls from './BrushControls.svelte'
  import { loadBrushes } from './brushStyle'
  import { loadToolStyles } from './toolStyle'
  import { loadConnectorStyle } from './connectorStyle'
  import { isRelation } from './model'
  import FlowControls from './FlowControls.svelte'
  import { isSymbol, symbolKeys } from './flowchart'
  import { holdMenu } from './hold'
  import { gallery } from './templates'
  import { preview } from './previews'
  import { load, type Library as Workspace, save, download, backup, saveBackupAs, importData, exportPage, sql } from './storage'
  type Row = [string, string, () => void, string?, boolean?, boolean?]
  let lib: Workspace = { docs: [], folders: [], templates: [] }
  let doc: Doc,
    p: Page,
    starting = false,
    ready = false,
    section = 'All documents',
    mode = getPref('theme', 'system'),
    system = matchMedia('(prefers-color-scheme: dark)')
  let dark = mode === 'dark' || (mode === 'system' && system.matches),
    focus = false,
    inspector = getPref('inspector') === 'true'
  let main: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    flowControls: FlowControls,
    engine: Engine,
    files: HTMLInputElement,
    pictures: HTMLInputElement,
    tabs: HTMLElement,
    dragPage = ''
  let tool = 'select',
    status = 'Saved locally',
    error = false
  let selected: Item[], active: Item
  let tableEdit: TableEdit
  let cardEdit: Item
  let CardEditor: typeof import('./CardEditor.svelte').default
  type CardVisit = Reference & { camera: Camera; position: ReadingPosition }
  let visits: CardVisit[] = []
  let resume: ReadingPosition
  $: previous = visits.at(-1)
  function followReference(target: Reference, position: ReadingPosition) {
    const destination = doc.pages.find(page => page.id === target.pageId)
    const source = engine.selected[0]
    if (!destination?.items.some(o => o.id === target.itemId) || !source) {
      notify('This object is no longer on the canvas')
      return
    }
    visits = [...visits.slice(-31), {
      pageId: p.id, itemId: source.id, label: source.label, camera: { ...engine.cam }, position,
    }]
    if (inspector && matchMedia('(max-width: 700px)').matches) inspector = false
    if (destination !== p) switchPage(destination)
    engine.locate(target.itemId)
  }
  function returnToCard() {
    const visit = previous
    visits = visits.slice(0, -1)
    const source = doc.pages.find(page => page.id === visit.pageId)
    const card = source?.items.find(o => o.id === visit.itemId && o.kind === 'card')
    if (!card) return notify('The original card is no longer available')
    if (source !== p) switchPage(source)
    if (card.lock) {
      engine.locate(card.id)
      return notify('Unlock the card to open it')
    }
    engine.locate(card.id, visit.camera)
    resume = visit.position
    engine.openCard(engine.scene.map.get(card.id))
  }
  function closeCard() {
    resume = undefined
    cardEdit = undefined
    tick().then(() => overlay?.focus({ preventScroll: true }))
  }
  async function showCard(item: Item) {
    hide()
    cardEdit = item
    try {
      if (!CardEditor) CardEditor = (await import('./CardEditor.svelte')).default
    } catch {
      closeCard()
      notify('Could not load the card editor. Reconnect and reload to retry.')
    }
  }
  let toast = '',
    toastTimer,
    saveTimer,
    revision = 0,
    lastZoom = 100,
    cx = 0,
    cy = 0,
    diag = false,
    stats = { frames: 0, ms: 0, fps: 0, visible: 0 },
    appReady = false
  let copied: Item[] = []
  let copiedPage: string
  let scheduled = false
  let dirty = new Set<Doc>(),
    dirtyMeta = false
  let menu: Row[] = [],
    mx = 0,
    my = 0,
    menuTitle = '',
    dialog = '',
    query = '',
    category = 'All',
    index = 0,
    textValue = '',
    promptTitle = '',
    acceptLabel = '',
    resolve: (s: string) => void
  let templateChoice: HTMLButtonElement
  let input: HTMLInputElement, palette: HTMLElement, popover: HTMLElement, menuTarget: HTMLElement
  function modalFocus(node: HTMLElement) {
    const previous = document.activeElement as HTMLElement
    node.focus({ preventScroll: true })
    function cycle(e: KeyboardEvent) {
      if (e.key !== 'Tab') return
      const elements = Array.from(
        node.querySelectorAll<HTMLElement>(
          'input:enabled, select:enabled, textarea:enabled, button:enabled, summary, a[href], [tabindex="0"]',
        ),
      ).filter((el) => el.getClientRects().length)
      const first = elements[0],
        last = elements.at(-1)
      if (!first) return
      if (e.shiftKey && (document.activeElement === first || document.activeElement === node)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    node.addEventListener('keydown', cycle)
    return {
      destroy() {
        node.removeEventListener('keydown', cycle)
        if (previous?.isConnected && !dialog && !engine?.editor) previous.focus({ preventScroll: true })
      },
    }
  }
  let templates: Template[] = [],
    useTemplate = 'page',
    toExport = 'page',
    result = { warnings: [], code: '' }
  const tabChoices = Object.keys(tabIcons) as TabIcon[]
  const white = '#ffffff'
  const iconColors = [
    { name: 'White', color: white },
    ...iconPalette.map((hue) => ({ name: hue.name, color: hue.tones[5] })),
  ]
  let iconPage: Page,
    draftIcon: TabIcon | undefined,
    draftColor = white
  $: previewIcon = pageIcon({ name: textValue.trim(), tabIcon: draftIcon })
  let scopePage: Page,
    commands: Row[] = []
  const names = ['light', 'dark', 'system']
  const helpLabel = mod + ' K'
  $: selected = engine?.selected || []
  $: active = selected[0]
  $: tool = engine?.tool || 'select'
  const lastTool: Record<string, string> = Object.fromEntries(
    Object.keys(groups).map((slot) => [slot, preferredTool(slot, getPref('tool.' + slot))]),
  )
  function railTool(slot: string, current: string, preferences: Record<string, string>) {
    if (slot === 'cursor' && current === 'select') return 'select'
    return preferences[slot] ?? slot
  }
  $: allTemplates = [...lib.templates, ...templates]
  $: available = allTemplates.filter(
    (t) =>
      (category === 'All' || t.cat === category) &&
      [t.name, t.cat, t.desc].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  $: matches = commands.filter((a) => a[1].toLowerCase().includes(query.toLowerCase()))
  $: filteredKeys = shortcuts.filter((a) => a.join(' ').toLowerCase().includes(query.toLowerCase()))
  $: if (engine) {
    engine.dark = dark
  }
  $: document.title = doc ? doc.name + ' · Concept' : 'Concept'
  function notify(msg: string) {
    toast = msg
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (toast = ''), 3200)
  }
  function sync() {
    engine = engine
    lastZoom = Math.round((engine?.cam.z || 1) * 100)
  }
  function prefs() {
    pref('grid', String(engine.gridSnap))
    pref('object', String(engine.objectSnap))
    sync()
    engine.render()
    mark()
  }
  function setInspector(v: boolean) {
    inspector = v
    pref('inspector', String(v))
    if (v) focus = false
    scrollTab()
  }
  function setMode(v: string) {
    mode = v
    dark = v === 'dark' || (v === 'system' && system.matches)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121419' : '#e2e6ed')
    pref('theme', mode)
    if (engine) {
      engine.dark = dark
      engine.render()
    }
  }
  function mark(d = doc, edit = true, metadata = false) {
    if (d) {
      dirty.add(d)
      if (edit) {
        d.modified = Date.now()
        d.thumb = undefined
      }
    }
    dirtyMeta ||= metadata
    revision++
    lib = lib
    doc = doc
    p = p
    status = 'Saving'
    clearTimeout(saveTimer)
    if (!scheduled) {
      scheduled = true
      queueMicrotask(() => {
        scheduled = false
        if (dirty.size || dirtyMeta) flush()
      })
    }
  }
  let coordinatesTimer: ReturnType<typeof setTimeout> | undefined
  function pointerMoved() {
    if (coordinatesTimer !== undefined || focus) return
    coordinatesTimer = setTimeout(() => {
      coordinatesTimer = undefined
      if (!engine) return
      cx = Math.round(engine.last.x)
      cy = Math.round(engine.last.y)
    }, 65)
  }
  function diagnostics() {
    const timer = setInterval(() => {
      if (!engine) return
      const cutoff = performance.now() - 1000
      stats = { ...engine.stats, fps: engine.times.filter(t => t > cutoff).length }
    }, 160)
    return { destroy: () => clearInterval(timer) }
  }
  function changeView() {
    lastZoom = Math.round(engine.cam.z * 100)
    revision++
    dirty.add(doc)
    clearTimeout(saveTimer)
    saveTimer = setTimeout(flush, 400)
  }
  async function flush() {
    clearTimeout(saveTimer)
    const rev = revision,
      docs = [...dirty],
      meta = dirtyMeta
    if (!docs.length && !meta) return
    status = 'Saving'
    try {
      await save(lib, docs, meta)
      if (rev === revision) {
        dirty.clear()
        dirtyMeta = false
        status = 'Saved locally'
        error = false
      }
    } catch {
      status = 'Save failed'
      error = true
    }
  }
  async function openDoc(d: Doc) {
    visits = []
    hide()
    engine?.destroy()
    engine = undefined
    doc = d
    p = d.pages.find((v) => v.id === d.current) || d.pages[0]
    d.opened = Date.now()
    pref('open', doc.id)
    mark(d, false)
    focus = false
    await tick()
    if (!main || !overlay) return
    engine = new Engine(main, overlay, p, {
      saveBrush: (name, style) => pref('brush.' + name, JSON.stringify(style)),
      saveToolStyles: styles => pref('toolStyles', JSON.stringify(Object.fromEntries(styles))),
      saveConnectorStyle: (style, route) => {
        pref('connectorStyle', JSON.stringify(style))
        if (route && routes.has(route.toLowerCase())) {
          lastTool.paths = route.toLowerCase()
          pref('tool.paths', lastTool.paths)
        }
      },
      sync,
      edit: () => mark(),
      view: changeView,
      pointerMoved,
      resized: (zoom) => (lastZoom = Math.round(zoom * 100)),
      card: showCard,
      topicNote: showTopicNote,
      pages: () => doc.pages,
      database: (edit) => {
        hide()
        tableEdit = edit
      },
      menu: context,
      notify,
    })
    engine.dark = dark
    engine.brushes = loadBrushes(name => getPref('brush.' + name))
    engine.toolDefaults = loadToolStyles(getPref('toolStyles'))
    engine.connectorDefaults = loadConnectorStyle(getPref('connectorStyle'))
    engine.clip = copied
    engine.clipPage = copiedPage
    engine.gridSnap = getPref('grid') === 'true'
    engine.objectSnap = getPref('object') !== 'false'
    sync()
    scrollTab()
  }
  function library() {
    visits = []
    hide()
    engine?.destroy()
    engine = undefined
    pref('open', 'library')
    flush()
    doc = null
    p = null
    focus = diag = false
    section = 'All documents'
  }
  type InstallEvent = Event & { prompt: () => Promise<unknown> }
  let installEvent: InstallEvent | undefined
  let showInstallHelp = false
  let installed =
    matchMedia('(display-mode: standalone)').matches ||
    !!(navigator as Navigator & { standalone?: boolean }).standalone
  let offlineStatus = 'Checking offline availability…'
  const appleMobile =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const installHelp = appleMobile
    ? 'In Safari, tap Share → Add to Home Screen.'
    : /Android/.test(navigator.userAgent)
      ? 'In Chrome, open the menu → Add to Home screen → Install.'
      : /Mac/.test(navigator.platform)
        ? 'In Safari, choose File → Add to Dock. In Chrome, use the install icon in the address bar.'
        : 'In Chrome or Edge, use the install icon in the address bar or the browser menu.'
  async function installApp() {
    const event = installEvent
    installEvent = undefined
    try {
      await event?.prompt()
    } catch {
      notify('Use your browser menu to install Concept.')
    }
  }
  onMount(() => {
    const offer = (event: Event) => {
      event.preventDefault()
      installEvent = event as InstallEvent
    }
    const complete = () => {
      installed = true
      installEvent = undefined
      notify('Concept installed')
    }
    window.addEventListener('beforeinstallprompt', offer)
    window.addEventListener('appinstalled', complete)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', offlineCheck)
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then(() => navigator.serviceWorker.ready)
        .then(offlineCheck)
        .catch(() => {
          offlineStatus = 'Offline setup failed. Reload while online to retry.'
        })
    } else offlineStatus = 'Offline mode is unavailable in this browser session.'

    setMode(mode)
    const refresh = () => setMode(mode)
    system.addEventListener('change', refresh)
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        engine?.editor?.blur()
        flush()
      }
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)
    const fonts = import('./fonts')
      .then(({ loadFonts }) => loadFonts())
      .catch(() => notify('Some fonts could not load. Using system fonts.'))
    Promise.all([load(), fonts])
      .then(([saved]) => {
        if (saved) lib = saved
        else starting = true
      })
      .catch(() => {
        starting = true
        error = true
        status = 'Save failed'
        notify('Storage unavailable. Export a copy before leaving.')
      })
      .finally(() => {
        ready = true
        if (starting) return show('welcome')
        const last = getPref('open'),
          d = last ? lib.docs.find((v) => v.id === last && !v.trash) : lib.docs.find((v) => !v.trash)
        if (d) openDoc(d)
      })
    return () => {
      window.removeEventListener('beforeinstallprompt', offer)
      window.removeEventListener('appinstalled', complete)
      navigator.serviceWorker?.removeEventListener('controllerchange', offlineCheck)
      clearTimeout(coordinatesTimer)
      engine?.destroy()
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHide)
      system.removeEventListener('change', refresh)
    }
  })
  async function scrollTab() {
    await tick()
    tabs?.querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function switchPage(v: Page) {
    if (!v) return
    engine.editor?.blur()
    p = v
    doc.current = v.id
    engine.open(v)
    sync()
    mark(doc, false)
    scrollTab()
  }
  function navigatePages(event: KeyboardEvent, current: Page) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    const i = doc.pages.indexOf(current)
    const target = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: doc.pages.length - 1 }[event.key]
    if (target === undefined) return
    event.preventDefault()
    event.stopPropagation()
    const nextPage = doc.pages[target]
    if (!nextPage) return
    switchPage(nextPage)
    tick().then(() =>
      tabs?.querySelector<HTMLButtonElement>('.current .tab-name')?.focus({ preventScroll: true }),
    )
  }
  function addPage(v = page('Page ' + (doc.pages.length + 1))) {
    doc.pages = [...doc.pages, v]
    switchPage(v)
    mark()
  }
  function rearrange(id: string, where: string) {
    const list = doc.pages.slice(),
      i = list.findIndex((v) => v.id === id),
      j = list.findIndex((v) => v.id === where)
    if (i < 0 || j < 0) return
    list.splice(j, 0, list.splice(i, 1)[0])
    doc.pages = list
    dragPage = ''
    mark()
  }
  function ask(title: string, value: string, done: (s: string) => void, button = 'Save') {
    promptTitle = title
    textValue = value
    resolve = done
    acceptLabel = button
    show('prompt')
  }
  let confirmMessage = '', colorKey = ''
  function confirmDelete(title: string, done: () => void, message = 'This page and its editing history will be removed.') {
    confirmMessage = message
    promptTitle = title
    resolve = done
    show('confirm')
  }
  let noteTopic: Item
  let noteDraft = ''
  let noteInput: HTMLTextAreaElement
  function showTopicNote(o: Item) {
    noteTopic = o
    noteDraft = o.topicNote ?? ''
    show('topicNote')
    tick().then(() => {
      if (!noteInput) return
      noteInput.focus()
      noteInput.setSelectionRange(noteDraft.length, noteDraft.length)
    })
  }
  function saveTopicNote(remove = false) {
    const value = remove ? undefined : noteDraft.trim() || undefined
    if (active?.id === noteTopic.id && value !== noteTopic.topicNote) {
      engine.patch({ topicNote: value })
      engine.reveal(engine.selected[0])
    }
    hide()
    tick().then(() => overlay?.focus({ preventScroll: true }))
  }
  function startDocument(template?: Template) {
    if (!starting) return
    starting = false
    const first = documentOf(template?.name ?? 'Untitled document', template ? copyPages(template.pages) : undefined)
    lib.docs = [first]
    openDoc(first).then(() => overlay?.focus({ preventScroll: true }))
  }
  function dismissDialog() {
    if (!starting) return hide()
    if (dialog === 'templates') {
      show('welcome')
      tick().then(() => templateChoice?.focus({ preventScroll: true }))
    } else startDocument()
  }
  function hide() {
    menu = []
    dialog = ''
    query = ''
    index = 0
  }
  function show(name: string) {
    showInstallHelp = false
    hide()
    dialog = name
    if (name === 'templates') {
      category = 'All'
      if (!templates.length) templates = gallery(textWidth)
      useTemplate = doc ? 'page' : 'document'
    }
    if (name === 'export') toExport = 'page'
    if (name === 'settings') offlineCheck()
    tick().then(() => {
      input?.focus()
      input?.select()
    })
  }
  async function offlineCheck() {
    appReady = false
    try {
      const r = await navigator.serviceWorker?.getRegistration()
      appReady = !!r?.active && !!(await caches.match('/index.html'))
      if (!appReady && r?.installing) {
        offlineStatus = 'Preparing offline files…'
        const worker = r.installing
        worker.addEventListener(
          'statechange',
          () => {
            if (worker.state === 'redundant')
              offlineStatus = 'Offline setup failed. Reload while online to retry.'
          },
          { once: true },
        )
      } else if (!appReady && r) offlineStatus = 'Offline files unavailable. Reload while online to retry.'
    } catch {}
  }
  function pop(e: MouseEvent, rows: Row[], title = '', placement = 'below') {
    const target = (e.currentTarget || e.target) as HTMLElement,
      anchor = target?.closest('.toolwrap') || target,
      b = anchor?.getBoundingClientRect()
    let x = b?.x || e.clientX,
      y = b?.bottom + 6 || e.clientY
    if (placement === 'beside') {
      x = b.right + 12
      y = b.y
    }
    if (placement === 'point') {
      x = e.clientX
      y = e.clientY
    }
    if (placement === 'end') x = b.right - 238
    mx = Math.max(8, Math.min(x, innerWidth - 246))
    my = Math.max(8, y)
    menuTitle = title
    menu = rows
    menuTarget = target || overlay
    tick().then(() => {
      if (!popover) return
      const height = popover.offsetHeight
      my = Math.max(8, Math.min(placement === 'above' ? b.y - height - 6 : y, innerHeight - height - 8))
      popover.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true })
    })
  }
  function invoke(row: Row) {
    if (row[4]) return
    if (menu.length) menuTarget?.focus?.({ preventScroll: true })
    hide()
    row[2]()
  }
  function newDoc(folder = '', pages?: Page[], name = 'Untitled document') {
    ask(
      'New document',
      name,
      (s) => {
        const d = documentOf(s, pages, folder)
        lib.docs = [d, ...lib.docs]
        mark(d)
        openDoc(d)
      },
      'Create',
    )
  }
  function restore(d: Doc) {
    d.trash = false
    mark(d)
    notify('Restored ' + d.name)
    section = 'All documents'
  }
  function star(d: Doc) {
    d.star = !d.star
    mark(d, false)
  }
  function docMenu(e: MouseEvent, d: Doc) {
    const rows: Row[] = d.trash
      ? [['restore', 'Restore', () => restore(d)]]
      : [
          [
            'pen',
            'Rename',
            () =>
              ask('Rename document', d.name, (s) => {
                d.name = s
                mark(d)
              }),
          ],
          [
            'copy',
            'Duplicate',
            () => {
              const v = { ...documentOf(d.name + ' copy', copyPages(d.pages), d.folder) }
              lib.docs = [v, ...lib.docs]
              mark(v)
              if (doc) openDoc(v)
              else notify('Document duplicated')
            },
          ],
          [
            'move',
            'Move to folder',
            () => {
              moving = d
              show('move')
            },
          ],
          ['star', d.star ? 'Remove from favorites' : 'Add to favorites', () => star(d)],
          ['download', 'Export document', () => exportPage('concept', d, d.pages[0])],
          [
            'trash',
            'Move to trash',
            () => {
              d.trash = true
              mark(d)
              if (doc) library()
              notify('Moved to trash')
            },
            '',
            false,
            true,
          ],
        ]
    if (doc) rows.unshift(['library', 'Document library', library])
    pop(e, rows, '', e.type === 'contextmenu' ? 'point' : 'below')
  }
  function updateFolder(f: string, next: string) {
    const key = 'folder:' + f
    const colors = {...lib.colors}
    if (next && colors[key]) colors['folder:' + next] = colors[key]
    delete colors[key]
    lib.colors = colors
    lib.folders = next ? lib.folders.map(v => v === f ? next : v) : lib.folders.filter(v => v !== f)
    for (const d of lib.docs) {
      if (d.folder !== f) continue
      d.folder = next
      if (!next) d.trash = true
      mark(d, false)
    }
    if (section === key) section = next ? 'folder:' + next : 'All documents'
    mark(null, false, true)
  }
  function folderMenu(e: MouseEvent, f: string) {
    const count = lib.docs.filter(d => d.folder === f && !d.trash).length
    pop(e, [
      ['pen', 'Rename', () => ask('Rename folder', f, next => {
        if (next === f) return
        if (lib.folders.includes(next)) return notify('A folder with that name already exists.')
        updateFolder(f, next)
      }, 'Rename')],
      ['folder', 'Change color', () => {
        colorKey = 'folder:' + f
        show('folderColor')
      }],
      ['trash', 'Delete folder', () => confirmDelete('Delete “' + f + '”?', () => updateFolder(f, ''),
        count ? 'The folder will be removed. ' + count + (count === 1 ? ' document' : ' documents') + ' will move to Trash, where you can restore them.' : 'This empty folder will be removed.'), '', false, true]
    ], '', e.type === 'contextmenu' ? 'point' : 'below')
  }
  let moving: Doc
  function libraryAction(name: string, d?: any, event?: MouseEvent) {
    if (name === 'new') newDoc(d)
    if (name === 'dropDocument') {
      d.doc.folder = d.folder
      mark(d.doc)
      notify('Moved to ' + d.folder)
    }
    if (name === 'folderMenu') folderMenu(event, d)
    if (name === 'folder')
      ask(
        'New folder',
        'Untitled folder',
        (s) => {
          if (!lib.folders.includes(s)) {
            lib.folders = [...lib.folders, s]
            mark(null, false, true)
          }
          section = 'folder:' + s
        },
        'Create',
      )
    if (name === 'open') openDoc(d)
    if (name === 'menu') docMenu(event, d)
    if (name === 'star') star(d)
    if (name === 'restore') restore(d)
    if (name === 'templates' || name === 'settings') show(name)
    if (name === 'import') files.click()
  }
  function editPage(v: Page) {
    iconPage = v
    textValue = v.name
    draftIcon = v.tabIcon
    draftColor = v.iconColor ?? white
    show('page')
  }
  function savePage() {
    const name = textValue.trim()
    if (!name) return
    if (
      iconPage.name !== name ||
      iconPage.tabIcon !== draftIcon ||
      (iconPage.iconColor ?? white) !== draftColor
    ) {
      Object.assign(iconPage, { name, tabIcon: draftIcon, iconColor: draftColor })
      mark()
      scrollTab()
    }
    hide()
  }
  function pagesMenu(e: MouseEvent, v: Page) {
    const i = doc.pages.indexOf(v)
    pop(
      e,
      [
        ['pen', 'Edit page', () => editPage(v)],
        ['copy', 'Duplicate page', () => addPage({ ...copyPage(v), name: v.name + ' copy' })],
        ['previous', 'Move left', () => rearrange(v.id, doc.pages[i - 1].id), '', !i],
        ['insert', 'Move right', () => rearrange(v.id, doc.pages[i + 1].id), '', i === doc.pages.length - 1],
        ['templates', 'New from template', () => show('templates')],
        [
          'trash',
          'Delete page',
          () =>
            confirmDelete('Delete “' + v.name + '”?', () => {
              doc.pages = doc.pages.filter((o) => o !== v)
              engine.histories.delete(v.id)
              if (p === v) switchPage(doc.pages[Math.max(0, i - 1)])
              mark()
            }),
          '',
          doc.pages.length === 1,
          true,
        ],
      ],
      '',
      e.type === 'contextmenu' ? 'point' : 'below',
    )
  }
  function connectTable() {
    choose('connector')
    notify('Drag from a key to its matching column. Double-click the line to edit.')
  }
  function choose(t: string) {
    if (t === 'templates') {
      show(t)
      return
    }
    if (t === 'image') {
      pictures.click()
      return
    }
    if (t === 'connector') t = lastTool.paths
    const slot = groupFor(t)
    if (slot) {
      lastTool[slot] = t
      pref('tool.' + slot, t)
    }
    engine.setTool(t)
    overlay.focus({ preventScroll: true })
  }
  function toolMenu(e: MouseEvent, slot: string) {
    const group = groups[slot]
    const rows: Row[] = group.options.map((k) => [k, tools[k][0], () => choose(k), tools[k][1]])
    pop(e, rows, group.title, innerWidth <= 700 ? 'above' : 'beside')
  }
  function context(x: number, y: number) {
    const at = engine.world(engine.point({ clientX: x, clientY: y } as MouseEvent))
    const target = engine.copiedTopics ? engine.hit(at) : undefined
    const asChild = target?.kind === 'mind'
    const rows: Row[] = [
      [
        'paste',
        asChild ? 'Paste as child' : 'Paste',
        () => engine.paste(engine.clip, at),
        mod + ' V',
        !engine.clip.length || (asChild && target.lock),
      ],
      ['fit', 'Fit all content', () => engine.fit(), 'Shift 1'],
      ['templates', 'Templates', () => show('templates')],
    ]
    if (active) {
      const o = active
      rows.unshift(
        ['copy', 'Copy', copy, mod + ' C'],
        ['duplicate', 'Duplicate', duplicate, mod + ' D'],
        ['front', 'Bring forward', () => engine.order(true)],
        ['back', 'Send backward', () => engine.order(false)],
        [o.lock ? 'unlock' : 'lock', o.lock ? 'Unlock' : 'Lock', () => engine.patch({ lock: !o.lock })],
        [
          'trash',
          o.kind === 'frame' && selected.length === 1 ? 'Remove frame only' : 'Delete',
          () => engine.remove(),
          'Del',
          !!o.lock,
          true,
        ],
      )
      if (selected.length > 1) rows.unshift(['frame', 'Frame selection', () => engine.frameSelection()])
      if (o.kind === 'frame' && !o.lock && selected.length === 1)
        rows.unshift(['pencil', 'Rename frame', () => engine.editText(o), 'Enter'])
      else if (isBoardItem(o) && !o.lock) {
        rows.unshift([
          'pencil',
          'Rename ' + o.kind,
          () => engine.editText(o),
          o.kind === 'stack' ? 'Enter' : 'Space',
        ])
        if (o.kind === 'card') rows.unshift(['file', 'Open document', () => engine.openCard(o), 'Enter'])
        if (o.kind === 'stack')
          rows.unshift(
            ['card', 'Add card', () => engine.addCard(o), 'Shift Enter'],
            ['stack', o.fold ? 'Expand stack' : 'Collapse stack', () => engine.patch({ fold: !o.fold })],
          )
        else if (o.stackId) rows.unshift(['card', 'Detach from stack', () => engine.moveCard(o, 0)])
      } else if (o.fields && !o.lock)
        rows.unshift(
          ['entity', 'Edit table', () => engine.editText(o), 'Enter'],
          ['connector', 'Connect columns', connectTable, 'C'],
        )
      else if (o.kind === 'mind')
        rows.unshift(
          ['text', 'Edit topic', () => engine.editText(o), 'Space', selected.length !== 1 || !!o.lock],
          ['plus', 'Child topic', () => engine.addTopic(), 'Tab', !!o.lock],
          ['note', o.topicNote ? 'Edit note' : 'Add note', () => engine.openTopicNote(), 'Shift N', selected.length !== 1 || !!o.lock],
          [
            'branch',
            o.fold ? 'Expand' : 'Collapse',
            () => engine.patch({ fold: !o.fold }),
            '',
            !engine.scene.children.has(o.id),
          ],
        )
      else if (selected.length > 1)
        rows.unshift(['group', o.group ? 'Ungroup' : 'Group', () => group(!!o.group)])
    }
    pop({ clientX: x, clientY: y } as MouseEvent, rows, '', 'point')
  }
  function appearance(e: MouseEvent) {
    pop(
      e,
      [
        ...names.map((v) => [v === mode ? 'check' : v, titleCase(v), () => setMode(v)] as Row),
        ['settings', 'Settings', () => show('settings')],
      ],
      'Appearance',
      'end',
    )
  }
  function gridMenu(e: MouseEvent) {
    pop(
      e,
      [
        ...backgrounds.map(
          (v) =>
            [
              p.bg === v ? 'check' : 'blank',
              v,
              () => {
                p.bg = v
                prefs()
              },
            ] as Row,
        ),
        [
          engine.gridSnap ? 'check' : 'grid',
          'Snap to grid',
          () => {
            engine.gridSnap = !engine.gridSnap
            prefs()
          },
        ],
      ],
      'Canvas background',
      'above',
    )
  }
  function zoomMenu(e: MouseEvent) {
    pop(
      e,
      [
        ['fit', 'Fit all content', () => engine.fit(), 'Shift 1'],
        ['zoomsel', 'Zoom to selection', () => engine.fit(true), 'Shift 2', !selected.length],
        ...[25, 50, 75, 100, 150, 200, 400].map(
          (n) => ['zoomin', n + '%', () => engine.zoomTo(n / 100)] as Row,
        ),
      ],
      '',
      'above',
    )
  }
  function saveTemplate() {
    const list = engine.collection(),
      s = list.length > 0
    ask(s ? 'Save object template' : 'Save page template', s ? 'My selection' : p.name, (name) => {
      const v = {
        name,
        cat: 'My templates',
        id: uid(),
        desc: s ? 'Saved object collection' : 'Saved page',
        pages: [copyPage({ ...p, camera: undefined, items: s ? cloneItems(list, 0, 0, p.id) : p.items })],
      }
      lib.templates = [v, ...lib.templates]
      mark(null, false, true)
      notify('Template saved')
    })
  }
  function insert(t: Template) {
    if (starting) return startDocument(t)
    hide()
    const pages = copyPages(t.pages)
    if (!doc || useTemplate === 'document') {
      newDoc(section.startsWith('folder:') ? section.slice(7) : '', pages, t.name)
      return
    }
    if (useTemplate === 'page') {
      doc.pages = [...doc.pages, ...pages]
      switchPage(pages[0])
      mark()
    } else {
      const items = pages[0].items
      if (items.length) {
        engine.paste(items, engine.cam, pages[0].id)
        engine.fit(true)
      } else {
        p.bg = pages[0].bg
        prefs()
      }
    }
  }
  let backupMessage = ''
  let writingBackup = false
  const canChooseBackup = 'showSaveFilePicker' in window
  async function chooseBackup() {
    backupMessage = ''
    writingBackup = true
    try {
      await saveBackupAs(lib)
      backupMessage = 'Backup saved to the selected file.'
    } catch (err) {
      if (err.name !== 'AbortError') backupMessage = 'Could not save to that folder. Use Back up library to download a copy.'
    } finally {
      writingBackup = false
    }
  }
  async function readFile() {
    const f = files.files?.[0]
    files.value = ''
    if (!f) return
    try {
      const data = await importData(f)
      lib.docs = [...data.docs, ...lib.docs]
      lib.folders = [...new Set([...lib.folders, ...data.folders])]
      lib.templates = [...data.templates, ...lib.templates]
      for (const d of data.docs) dirty.add(d)
      mark(null, false, true)
      await flush()
      section = 'All documents'
      if (data.docs.length === 1 && !data.docs[0].trash) openDoc(data.docs[0])
      notify(data.docs.length + ' document(s) imported')
    } catch {
      notify('Import failed. Choose a valid Concept v1 file.')
    }
  }
  async function importImage(f: File) {
    if (!f || !/^image\/(png|jpeg|webp|gif|avif)$/.test(f.type))
      return notify('Choose a PNG, JPEG, WebP, GIF or AVIF image')
    const pageId = p.id
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const src = String(reader.result),
          i = picture(src)
        await i.decode()
        if (p?.id !== pageId) return
        const scale = Math.min(1, 480 / i.width, 480 / i.height),
          w = i.width * scale,
          h = i.height * scale
        engine.add([make('image', engine.cam.x - w / 2, engine.cam.y - h / 2, w, h, '', { src })])
      } catch {
        notify('Cannot read this image')
      }
    }
    reader.readAsDataURL(f)
  }
  async function exportNow(format: string) {
    const items = toExport === 'selection' ? cloneItems(engine.collection(), 0, 0, p.id) : p.items
    scopePage = { ...p, items }
    hide()
    if (format === 'sql') {
      result = sql(items)
      show('sql')
      return
    }
    try {
      await exportPage(format, doc, scopePage)
    } catch {
      notify('Export failed. Try a smaller selection.')
    }
  }
  function copy() {
    copied = engine.copy()
    copiedPage = engine.clipPage
    if (engine.clip.length) notify('Copied to Concept clipboard')
  }
  function duplicate() {
    engine.duplicate()
  }
  function group(undo = false) {
    if (undo || selected.length > 1) engine.patch({ group: undo ? undefined : uid() })
  }
  function stress(count: number) {
    const n = Math.ceil(Math.sqrt(count))
    const items = Array.from({ length: count }, (_, i) =>
      make('rounded', (i % n) * 124, Math.floor(i / n) * 84, 108, 68, String(i + 1), {
        fill: ['#e4edff', '#e4f7e9', '#fff1ca', '#eee2ff'][i % 4],
        sw: 1,
      }),
    )
    addPage(page(count.toLocaleString('en-US') + ' objects', items))
    engine.zoom(1)
    diag = true
  }
  function command() {
    if (!templates.length) templates = gallery(textWidth)
    commands = [
      ['fit', 'Fit all content', () => engine.fit(), 'Shift 1'],
      ['zoomsel', 'Zoom to selection', () => engine.fit(true), 'Shift 2', !selected.length],
      ['new', 'New page', () => addPage()],
      ['templates', 'Browse templates', () => show('templates')],
      ['focus', 'Toggle focus mode', () => (focus = !focus)],
      ['keys', 'Keyboard shortcuts', () => show('keys'), '?'],
      ['library', 'Document library', library],
      ['undo', 'Undo', () => engine.undo(), mod + ' Z'],
      ['redo', 'Redo', () => engine.undo(true), mod + ' Shift Z'],
      ['export', 'Export document or page', () => show('export')],
      [
        'save',
        'Save locally',
        () => {
          mark(doc, false)
        },
        mod + ' S',
      ],
      ['settings', 'Settings', () => show('settings')],
      ['activity', 'Performance diagnostics', () => (diag = !diag)],
      ['templates', 'Save as template', saveTemplate],
      ['duplicate', 'Duplicate selection', duplicate, mod + ' D'],
      ['frame', 'Frame selection', () => engine.frameSelection(), '', !selected.length],
      ['group', 'Group selection', () => group()],
      ['ungroup', 'Ungroup selection', () => group(true)],
      ...Object.entries(tools)
        .filter(([k]) => k !== 'templates')
        .map(
          ([k, [v, s]]) =>
            [
              k,
              routes.has(k) ? 'Connector · ' + v : symbolKeys.some((id) => id === k) ? 'Flowchart · ' + v : v,
              () => choose(k),
              s,
            ] as Row,
        ),
      ...[...shapes, ...symbolKeys, 'text', 'note', 'card', 'stack', 'mind', 'entity', 'frame'].map(
        (k) =>
          [
            k,
            'Create · ' + tools[k][0],
            () => {
              choose(k)
              const box = engine.drawBox(engine.cam, engine.cam)
              const item = engine.create(k, box)
              if (item.fields) return engine.editTable(item)
              engine.add([item])
              if (['text', 'note', 'card', 'stack', 'mind'].includes(k)) engine.editText(engine.selected[0], -1, true)
            },
          ] as Row,
      ),
      ...names.map((n) => [n, 'Appearance · ' + titleCase(n), () => setMode(n)] as Row),
      ...doc.pages.map((v) => [pageIcon(v), 'Page · ' + v.name, () => switchPage(v)] as Row),
      ...lib.docs
        .filter((d) => !d.trash)
        .map((d) => ['file', 'Document · ' + d.name, () => openDoc(d)] as Row),
      ...allTemplates.concat(templates.filter((t) => !allTemplates.includes(t))).map(
        (t) =>
          [
            'templates',
            'Insert · ' + t.name,
            () => {
              useTemplate = 'insert'
              insert(t)
            },
          ] as Row,
      ),
      ...['concept', 'png', 'svg', 'json', 'sql'].map(
        (v) =>
          [
            'download',
            'Export ' + v.toUpperCase(),
            () => {
              toExport = 'page'
              exportNow(v)
            },
          ] as Row,
      ),
    ]
    show('command')
  }
  function keydown(e: KeyboardEvent) {
    if (cardEdit || tableEdit) {
      if (cardEdit && !CardEditor && e.key === 'Escape') closeCard()
      return
    }
    const k = e.key.toLowerCase(),
      cmd = e.ctrlKey || e.metaKey
    if (dialog === 'topicNote' && cmd && k === 'enter' && !e.isComposing) {
      e.preventDefault()
      if (!e.repeat && noteDraft.trim()) saveTopicNote()
      return
    }
    if (menu.length && popover) {
      const items = Array.from(popover.querySelectorAll<HTMLButtonElement>('button:enabled'))
      const current = items.indexOf(document.activeElement as HTMLButtonElement)
      if (k === 'escape' || k === 'tab') {
        if (k === 'escape') e.preventDefault()
        menu = []
        menuTarget?.focus?.({ preventScroll: true })
      } else if (['arrowdown', 'arrowup', 'home', 'end'].includes(k)) {
        e.preventDefault()
        const next = k === 'home' ? 0 : k === 'end' ? items.length - 1 : current + (k === 'arrowup' ? -1 : 1)
        items[(next + items.length) % items.length]?.focus()
      }
      return
    }
    if (dialog === 'command' && e.target === input && ['arrowdown', 'arrowup', 'enter'].includes(k)) {
      e.preventDefault()
      if (k === 'enter') {
        if (matches[index]) invoke(matches[index])
        return
      }
      const direction = k === 'arrowdown' ? 1 : -1
      for (let n = 1; n <= matches.length; n++) {
        const candidate = (index + direction * n + matches.length) % matches.length
        if (!matches[candidate][4]) {
          index = candidate
          break
        }
      }
      tick().then(() => palette?.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' }))
      return
    }
    if (k === 'escape' && e.target instanceof HTMLElement && e.target.closest('.board-fields')) {
      e.target.blur()
      overlay?.focus({ preventScroll: true })
      return
    }
    if (k === 'escape') {
      if (dialog || menu.length) {
        dismissDialog()
        return
      }
      if (engine) {
        if (focus && tool === 'select') focus = false
        else {
          choose('select')
          engine.select([])
        }
      }
      return
    }
    if (
      dialog ||
      !engine ||
      e.isComposing ||
      (e.target instanceof HTMLElement && e.target.isContentEditable) ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement ||
      e.altKey
    )
      return
    if (
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible') &&
      !(e.shiftKey && k === 'enter' && (active?.stackId || active?.kind === 'stack')) &&
      (k === ' ' || k === 'enter' || k === 'tab' || k.startsWith('arrow'))
    )
      return
    let task: () => void
    if (cmd) {
      task = {
        enter:
          active?.fields && selected.length === 1 && !active.lock
            ? () => engine.editTable(active, active.fields.length)
            : undefined,
        z: () => engine.undo(e.shiftKey),
        y: () => engine.undo(true),
        c: copy,
        v: engine.clip.length ? () => engine.paste() : undefined,
        d: duplicate,
        g: () => group(e.shiftKey),
        a: () => {
          engine.setTool('select')
          engine.select(engine.scene.visible.map((o) => o.id))
        },
        s: () => {
          mark(doc, false)
        },
        k: command,
      }[k]
    } else if (e.shiftKey && e.code === 'Digit1') task = () => engine.fit()
    else if (e.shiftKey && e.code === 'Digit2') task = () => engine.fit(true)
    else if (e.shiftKey && k === 'n' && selected.length === 1 && active?.kind === 'mind')
      task = () => engine.openTopicNote()
    else if (k === '?') task = () => show('keys')
    else if (
      k === ' ' && !e.shiftKey && (active?.kind === 'card' || active?.kind === 'mind') && selected.length === 1 &&
      !active.lock && !engine.drag && !engine.space && !(e.target instanceof HTMLButtonElement)
    ) {
      e.preventDefault()
      if (!e.repeat) engine.editText(active)
      return
    } else if (k === ' ') {
      task = () => {
        engine.space = true
        engine.render(false)
        engine.cursor()
      }
    } else if (
      (k === 'tab' || k === 'enter') &&
      active?.kind === 'mind' &&
      !e.shiftKey &&
      !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
    )
      task = () => engine.addTopic(k === 'enter')
    else if (
      k === 'enter' &&
      e.shiftKey &&
      selected.length === 1 &&
      (active?.kind === 'stack' || active?.stackId)
    )
      task = () =>
        engine.addCard(
          active.stackId ? engine.scene.map.get(active.stackId) : active,
          active.stackId ? active.rank + 1 : Infinity,
        )
    else if (k === 'delete' || k === 'backspace') task = () => engine.remove()
    else if (e.shiftKey && k.startsWith('arrow') && engine.flowSource)
      task = () => { if (!e.repeat) flowControls?.extend(e.key) }
    else if (k.startsWith('arrow') && active)
      task = () =>
        engine.nudge(
          +(k === 'arrowright') - +(k === 'arrowleft'),
          +(k === 'arrowdown') - +(k === 'arrowup'),
          e.shiftKey,
        )
    else if (k === 'enter' && !e.repeat && active && active.kind !== 'mind' && !(e.target instanceof HTMLButtonElement))
      task = () => (active.kind === 'card' ? engine.openCard(active) : engine.editText(active))
    else {
      const found = toolShortcut(k, e.shiftKey)
      if (found && !e.repeat) task = () => choose(found)
    }
    if (task) {
      e.preventDefault()
      menu = []
      if (!engine.drag || k === ' ') task()
    }
  }
  function pasted(e: ClipboardEvent) {
    if (!engine || dialog || engine.editor || tableEdit || cardEdit) return
    const file = e.clipboardData?.files?.[0]
    if (file?.type?.startsWith('image/')) {
      e.preventDefault()
      importImage(file)
    }
  }
</script>

<svelte:window
  on:keydown={keydown}
  on:keyup={(e) => {
    if (e.code === 'Space' && engine) {
      engine.space = false
      engine.render(false)
      engine.cursor()
    }
  }}
  on:paste={pasted}
  on:pointerdown={(e) => {
    if (!(e.target as HTMLElement).closest('.popover')) menu = []
  }}
/>
<div class="app" class:dark class:focus>
  <input hidden type="file" accept=".concept,application/json" bind:this={files} on:change={readFile} />
  <input
    hidden
    type="file"
    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
    bind:this={pictures}
    on:change={() => {
      importImage(pictures.files[0])
      pictures.value = ''
    }}
  />
  {#if ready && doc}
    {#if !focus}
      <header class="top row">
        <button
          class="brand"
          on:click={library}
          title="Document library"
          aria-label="Concept document library"><img src="/concept.svg" alt="" /><span>Concept</span></button
        >
        <span class="divider" aria-hidden="true"></span>
        <button class="icon return" title="Back to library" aria-label="Back to library" on:click={library}
          ><Icon name="library" size={19} /></button
        >
        <button
          class="docname"
          aria-haspopup="menu"
          on:dblclick={() => {
            hide()
            ask('Rename document', doc.name, (s) => {
              doc.name = s
              mark()
            })
          }}
          on:click={(e) => docMenu(e, doc)}
          ><span class="ellipsis">{doc.name}</span><Icon name="down" size={15} /></button
        >
        <button
          class="icon fav"
          aria-pressed={!!doc.star}
          class:gold={doc.star}
          title={doc.star ? 'Remove from favorites' : 'Add to favorites'}
          on:click={() => star(doc)}
          ><Icon name="star" fill={doc.star ? 'currentColor' : 'none'} size={17} /></button
        >
        <i class="divider undo-rule"></i>
        <button
          class="icon"
          title={'Undo  ' + mod + ' Z'}
          aria-label="Undo"
          disabled={!engine?.history.undo.length}
          on:click={() => engine.undo()}><Icon name="undo" size={19} /></button
        >
        <button
          class="icon redo"
          title={'Redo  ' + mod + ' Shift Z'}
          aria-label="Redo"
          disabled={!engine?.history.redo.length}
          on:click={() => engine.undo(true)}><Icon name="redo" size={19} /></button
        >
        <button
          class="icon storage-top"
          class:danger={error}
          title={status}
          aria-label={'Storage · ' + status}
          on:click={() => show('settings')}
          ><Icon name={error ? 'failed' : status === 'Saving' ? 'saving' : 'saved'} size={17} /></button
        >
        <span class="spacer"></span>
        <button
          class="search-command row"
          aria-haspopup="dialog"
          on:click={command}
          title="Command palette"
          aria-label="Command palette"
          ><Icon name="search" size={15} /><span>Search commands</span><kbd>{helpLabel}</kbd></button
        >
        <button
          class="icon ap"
          aria-haspopup="menu"
          title="Appearance"
          aria-label="Appearance"
          on:click={appearance}><Icon name={dark ? 'dark' : 'light'} size={19} /></button
        >
        <button class="icon foc" title="Focus mode" aria-label="Focus mode" on:click={() => (focus = true)}
          ><Icon name="focus" size={18} /></button
        >
        <i class="divider export-rule"></i>
        <button
          class="btn primary export"
          aria-haspopup="dialog"
          on:click={() => show('export')}
          aria-label="Export"><Icon name="download" size={16} weight={2} /><span>Export</span></button
        >
      </header>
    {/if}
    <div class="work" class:has-inspector={inspector && !focus}>
      {#if !focus}
        <div class="toolbar" role="toolbar" aria-label="Canvas tools">
          {#each rail as group, i}
            {#if i}<div
                class="tool-divider"
                class:rail-space={i === rail.length - 1}
                aria-hidden="true"
              ></div>{/if}
            {#each group as slot}
              {@const variants = groups[slot]}
              {@const t = railTool(slot, tool, lastTool)}
              {@const name =
                t === 'flow'
                  ? 'Flowchart'
                  : slot === 'paths' && routes.has(t)
                    ? 'Connector · ' + tools[t][0]
                    : tools[t][0]}
              {@const shortcut = slot === 'paths' ? 'C' : tools[t]?.[1]}
              <div class="toolwrap">
                <button
                  class="tool"
                  class:active={tool === t}
                  aria-label={variants ? variants.title : name}
                  aria-keyshortcuts={shortcut || undefined}
                  aria-pressed={['templates', 'image', 'flow'].includes(t) ? undefined : tool === t}
                  aria-haspopup={variants ? 'menu' : undefined}
                  aria-expanded={variants ? menu.length > 0 && menuTitle === variants.title : undefined}
                  use:holdMenu={variants ? (event) => toolMenu(event, slot) : undefined}
                  on:click={(e) => {
                    if (variants) toolMenu(e, slot)
                    else choose(t)
                  }}
                  on:contextmenu|preventDefault={(e) => {
                    if (variants) toolMenu(e, slot)
                  }}
                >
                  <Icon
                    name={t}
                    size={19}
                    weight={1.8}
                    fill={t === 'select' && tool === t ? 'currentColor' : 'none'}
                  />
                </button>
                {#if variants}
                  <span class="toolvariant" aria-hidden="true"
                    ><Icon name="down" size={10} weight={2.6} /></span
                  >
                {/if}
                <div class="tip">
                  {name}{#if shortcut}<kbd>{shortcut}</kbd>{/if}
                </div>
              </div>
            {/each}
          {/each}
        </div>
      {/if}
      <div class="editor">
        {#if !focus}
          <div class="pages row">
            <nav
              class="page-scroll row"
              aria-label="Document pages"
              bind:this={tabs}
              use:tabEdges
              on:wheel={(e) => {
                if (e.deltaY && !e.deltaX) tabs.scrollLeft += e.deltaY
              }}
            >
              {#each doc.pages as v (v.id)}
                <div
                  role="presentation"
                  class="tab row"
                  data-kind={pageIcon(v)}
                  style:--tab-color={v.iconColor ?? white}
                  class:white-icon={(v.iconColor ?? white) === white}
                  class:current={v.id === p.id}
                  draggable="true"
                  on:dragstart={(ev) => {
                    dragPage = v.id
                    ev.dataTransfer.setData('text/plain', v.id)
                  }}
                  on:dragover|preventDefault
                  on:drop|preventDefault={() => rearrange(dragPage, v.id)}
                  on:contextmenu|preventDefault={(e) => pagesMenu(e, v)}
                >
                  <button
                    class="tab-name"
                    aria-current={v === p ? 'page' : undefined}
                    title={v.name}
                    on:keydown={(event) => navigatePages(event, v)}
                    on:click={() => {
                      if (v !== p) switchPage(v)
                    }}
                    on:dblclick={() => editPage(v)}
                    ><Icon name={pageIcon(v)} size={15} /><span class="ellipsis">{v.name}</span></button
                  >
                  {#if v === p}<button
                      class="tab-caret"
                      title="Page options"
                      on:click={(e) => pagesMenu(e, v)}><Icon name="down" size={13} /></button
                    >{/if}
                </div>
              {/each}
            </nav>
            <button
              class="icon addpage"
              title="Add page"
              aria-label="Add page"
              on:click={() => addPage()}
              on:contextmenu|preventDefault={(e) =>
                pop(e, [
                  ['plus', 'Blank page', () => addPage()],
                  ['templates', 'From template', () => show('templates')],
                ])}><Icon name="plus" size={18} /></button
            >
          </div>
        {/if}
        <div
          role="presentation"
          class="stage"
          on:dragover|preventDefault
          on:drop|preventDefault={(e) => {
            if (e.dataTransfer.files.length) importImage(e.dataTransfer.files[0])
          }}
        >
          <canvas class="main" bind:this={main}></canvas>
          {#if previous}
            <div class="card-return row">
              <button class="return-link" title={'Back to ' + previous.label} on:click={returnToCard}>
                <Icon name="returnCard" size={16} />
                <span class="ellipsis">Back to {previous.label}</span>
              </button>
              <button class="icon" title="Dismiss" aria-label="Dismiss return to card" on:click={() => (visits = [])}>
                <Icon name="x" size={14} />
              </button>
            </div>
          {/if}
          <canvas tabindex="0" class="canvas" aria-label="Infinite canvas" bind:this={overlay}></canvas>
          <FlowControls bind:this={flowControls} {engine} />
          {#if !focus && selected.length === 1 && active && !active.lock && (active.a ? !isRelation(active, engine.scene.map) : shapes.includes(active.kind) || isSymbol(active.kind) || ['note', 'frame', 'entity', 'text'].includes(active.kind))}
            {#key active.id}<SelectionControls {engine} item={active} />{/key}
          {/if}
          {#if !focus}
            {#if engine?.brush}
              <BrushControls brush={engine.brushes[tool]} update={patch => engine.updateBrush(patch, tool)} />
            {:else if active && tool === 'select' && !inspector}
              <div class="quick row">
                {#if active.kind === 'mind'}
                  <button title="Add child (Tab)" disabled={active.lock} on:click={() => engine.addTopic()}
                    ><Icon name="plus" size={16} />Child</button
                  >
                  {#if selected.length === 1}
                    <button title={active.topicNote ? 'Edit note (Shift N)' : 'Add note (Shift N)'}
                      aria-keyshortcuts="Shift+N" disabled={active.lock} on:click={() => engine.openTopicNote()}>
                      <Icon name="note" size={16} />Note
                    </button>
                  {/if}
                  {#if engine.scene.children.has(active.id)}<button
                      title="Collapse or expand branch"
                      on:click={() => engine.patch({ fold: !active.fold })}
                      >{active.fold ? 'Expand' : 'Collapse'}</button
                    >{/if}
                {:else if active.kind === 'stack' && !active.lock && selected.length === 1}
                  <button on:click={() => engine.addCard(active)}
                    ><Icon name="plus" size={15} />Add card</button
                  >
                  <button on:click={() => engine.patch({ fold: !active.fold })}
                    >{active.fold ? 'Expand' : 'Collapse'}</button
                  >
                {:else if active.kind === 'card' && !active.lock && selected.length === 1}
                  <button on:click={() => engine.openCard(active)}
                    ><Icon name="file" size={15} />Open document</button
                  >
                  {#if active.stackId}<button on:click={() => engine.moveCard(active, 0)}>Detach</button>{/if}
                {:else if active.kind === 'frame' && !active.lock && selected.length === 1}
                  <button on:click={() => engine.editText(active)}>Rename</button>
                {:else if active.fields && !active.lock && selected.length === 1}
                  <button on:click={() => engine.editText(active)}
                    ><Icon name="entity" size={15} />Edit table</button
                  >
                  <button on:click={connectTable}><Icon name="connector" size={15} />Connect</button>
                {:else if active.a}
                  <Dropdown label="Connector style" value={active.route || 'Straight'} options={['Straight','Elbow','Curve']} choose={route => engine.patch({route})} />
                {:else if selected.length > 1}
                  <button on:click={() => group(!!active.group)}>{active.group ? 'Ungroup' : 'Group'}</button>
                {/if}
                {#if active.kind !== 'image' && !isBoardItem(active) && !active.lock}
                  {@const key =
                    active.points || active.a
                      ? 'color'
                      : active.kind === 'text' || active.leaf
                        ? 'ink'
                        : 'fill'}
                  <ColorPicker label="Object" value={active[key]} removable={false}
                    change={(value, session) => engine.patch(key === 'ink' ? {ink:value, customInk:true} : {[key]:value}, session)} />
                {/if}
                {#if active.lock}<button on:click={() => engine.patch({ lock: false })}
                    ><Icon name="unlock" size={15} />Unlock</button
                  >{/if}
                <button class="icon" title="Duplicate" on:click={duplicate}
                  ><Icon name="copy" size={16} /></button
                >
                <button
                  class="icon"
                  disabled={active.lock}
                  title={active.kind === 'stack' && selected.length === 1
                    ? 'Remove stack only'
                    : active.kind === 'frame' && selected.length === 1
                      ? 'Remove frame only'
                      : 'Delete'}
                  on:click={() => engine.remove()}><Icon name="trash" size={16} /></button
                >
              </div>
            {/if}
          {:else}
            <button class="icon exitfocus" title="Exit focus mode (Esc)" on:click={() => (focus = false)}
              ><Icon name="exit" /></button
            >
          {/if}
          {#if diag}
            <div class="diagnostics" use:diagnostics>
              <div class="row">
                <strong>Performance</strong><span class="spacer"></span><button
                  class="icon"
                  title="Close diagnostics"
                  on:click={() => (diag = false)}><Icon name="x" size={15} /></button
                >
              </div>
              <dl>
                {#each [['FPS', stats.fps], ['Render time', stats.ms.toFixed(2) + ' ms'], ['Objects', p.items.length], ['Visible', stats.visible], ['Zoom', lastZoom + '%'], ['Render count', stats.frames]] as [key, value]}<dt
                  >
                    {key}
                  </dt>
                  <dd>{value}</dd>{/each}
              </dl>
              <small>Generate a test page</small>
              <div class="row">
                {#each [100, 1000, 10000] as n}<button class="btn" on:click={() => stress(n)}
                    >{n.toLocaleString('en-US')}</button
                  >{/each}
              </div>
            </div>
          {/if}
        </div>
      </div>
      {#if !focus}
        <button
          class="icon toggle"
          class:active={inspector}
          aria-expanded={inspector}
          aria-controls={inspector ? 'properties' : undefined}
          on:click={() => setInspector(!inspector)}
          title={inspector ? 'Hide properties' : 'Show properties'}
          aria-label="Toggle properties"><Icon name="panel" size={19} /></button
        >
        {#if inspector && engine}
          <div
            class="panel-grip"
            role="separator"
            aria-label="Properties width"
            aria-orientation="vertical"
            aria-controls="properties"
            aria-valuemin="240"
            aria-valuenow="260"
            title="Drag to resize · Double-click to reset"
            use:panelGrip={() => engine.keepView()}
          ></div>
          <Inspector {engine} change={prefs} {saveTemplate} />
        {/if}
      {/if}
    </div>
    {#if !focus}
      <footer class="row">
        <button
          class="icon"
          aria-label="Zoom out"
          title="Zoom out"
          on:click={() => engine.zoomBy(1 / 1.2)}><Icon name="minus" size={17} /></button
        >
        <button class="zoom" on:click={zoomMenu} title="Zoom options"
          >{lastZoom}% <Icon name="down" size={13} /></button
        >
        <button
          class="icon"
          aria-label="Zoom in"
          title="Zoom in"
          on:click={() => engine.zoomBy(1.2)}><Icon name="plus" size={17} /></button
        >
        <span class="divider" aria-hidden="true"></span>
        <button class="icon" title="Fit all content (Shift 1)" on:click={() => engine.fit()}
          ><Icon name="fit" size={18} /></button
        >
        <span class="divider" aria-hidden="true"></span>
        <button class="gridbtn" title="Grid settings" on:click={gridMenu}
          ><Icon name={p.bg === 'Dots' ? 'dots' : 'grid'} size={18} /><Icon name="down" size={12} /></button
        >
        <button
          class="icon"
          class:blue={engine?.objectSnap}
          title="Snap to objects"
          aria-pressed={engine?.objectSnap}
          on:click={() => {
            engine.objectSnap = !engine.objectSnap
            prefs()
          }}><Icon name="snap" size={17} /></button
        >
        <span class="spacer"></span>
        <div class="coords"><span>X <b>{cx}</b></span><span>Y <b>{cy}</b></span></div>
        <i class="divider coords"></i>
        <button
          class="save"
          aria-label={status}
          class:danger={error}
          title="Local storage and backups"
          on:click={() => show('settings')}
          ><Icon name={error ? 'failed' : status === 'Saving' ? 'saving' : 'saved'} size={17} /><span
            >{status}</span
          ></button
        >
        <span class="divider" aria-hidden="true"></span>
        <button
          class="icon"
          title="Help and shortcuts"
          on:click={(e) =>
            pop(
              e,
              [
                ['keys', 'Keyboard shortcuts', () => show('keys'), '?'],
                ['command', 'Command palette', command, helpLabel],
                ['activity', 'Performance', () => (diag = !diag)],
                ['settings', 'Settings', () => show('settings')],
              ],
              '',
              'above',
            )}><Icon name="help" size={18} /></button
        >
      </footer>
    {/if}
  {:else if ready && !starting}
    <Library {lib} bind:section action={libraryAction} />
  {/if}
  {#if menu.length}
    <div
      class="popover"
      role="menu"
      aria-label={menuTitle || 'Options'}
      bind:this={popover}
      style:left={mx + 'px'}
      style:top={my + 'px'}
    >
      {#if menuTitle}<h4>{menuTitle}</h4>{/if}
      {#each menu as row}
        <button
          role="menuitem"
          tabindex="-1"
          on:click={() => invoke(row)}
          disabled={row[4]}
          class:danger={row[5]}
          class:variant-choice={groupFor(row[0]) &&
            groups[groupFor(row[0])].title === menuTitle &&
            (row[0] === tool || (row[0] === 'straight' && tool === 'connector'))}
          ><Icon name={row[0]} size={16} />{row[1]}{#if row[3]}<kbd>{row[3]}</kbd>{/if}</button
        >
      {/each}
    </div>
  {/if}
  {#if cardEdit}
    {#if CardEditor}
      <svelte:component this={CardEditor} {engine} card={cardEdit} {doc} {status} {resume} navigate={followReference} close={closeCard} />
    {:else}
      <div class="shade" role="status">Opening document…</div>
    {/if}
  {/if}
  {#if tableEdit}
    <TableEditor
      {engine}
      edit={tableEdit}
      connect={connectTable}
      close={() => {
        tableEdit = undefined
        tick().then(() => overlay?.focus({ preventScroll: true }))
      }}
    />
  {/if}
  {#if dialog}
    <div
      class="shade"
      class:starting
      class:palette-open={dialog === 'command'}
      role="presentation"
      on:pointerdown={(e) => {
        if (e.target === e.currentTarget) dismissDialog()
      }}
    >
      <div
        class="modal"
        use:modalFocus
        role="dialog"
        tabindex="-1"
        aria-modal="true"
        aria-label={dialog === 'welcome' ? 'Welcome to Concept' : dialog === 'page' ? 'Edit page' : dialog === 'topicNote' ? 'Topic note' : dialog}
        class:settings={dialog === 'settings'}
        class:welcome={dialog === 'welcome'}
        class:icon-picker={dialog === 'page'}
        class:wide={dialog === 'templates'}
        class:medium={['keys', 'command', 'sql'].includes(dialog)}
      >
        {#if dialog !== 'command' && dialog !== 'welcome'}
          <div class="modal-head row">
            <h2>
              {{
                page: 'Edit page',
                topicNote: 'Topic note',
                prompt: promptTitle,
                confirm: promptTitle,
                folderColor: 'Change folder color',
                keys: 'Keyboard shortcuts',
                templates: starting ? 'Choose a template' : 'Templates',
                settings: 'Settings',
                export: 'Export',
                sql: 'PostgreSQL',
                move: 'Move to folder',
              }[dialog]}
            </h2>
            <span class="spacer"></span>
            {#if starting}
              <button class="btn" on:click={() => startDocument()}><Icon name="plus" size={16} />Start blank</button>
            {/if}
            <button class="icon" aria-label={starting ? 'Back to welcome' : 'Close'} on:click={dismissDialog}>
              <Icon name="x" />
            </button>
          </div>
        {/if}
        {#if dialog === 'welcome'}
          <div class="welcome-heading row">
            <img src="/concept.svg" alt="" width="32" height="32" />
            <h2>Welcome to Concept</h2>
            <span class="spacer"></span>
            <button class="icon" aria-label="Close and start blank" title="Start blank (Esc)" on:click={dismissDialog}>
              <Icon name="x" />
            </button>
          </div>
          <div class="start-options">
            <button on:click={() => startDocument()}>
              <span class="start-preview">
                <svg class="blank-art" viewBox="0 0 200 116" aria-hidden="true">
                  <g transform="rotate(-7 100 58)">
                    <rect class="sheet" x="57" y="15" width="86" height="90" rx="8" fill="#a3bcff" />
                  </g>
                  <g class="sheet">
                    <rect x="61" y="11" width="84" height="91" rx="8" fill="#fff" stroke="#93adfc" stroke-width="1.4"/>
                    <path class="sketch" pathLength="1" d="M74 78 Q95 62 86 78 T112 76 Q119 72 121 77 T132 76"
                      fill="none" stroke="#678bf0" stroke-width="2.4" stroke-linecap="round"/>
                    <path class="pop" d="M92 46h22m-11-11v22" stroke="#4266e5" stroke-linecap="round" stroke-width="3.5"/>
                  </g>
                  <path class="pen-tip" d="M0 0l3-12 31-31q4-4 8 0l2 2q4 4 0 8L13-3Z" fill="#4569e8" stroke="#294fbd" stroke-width="1.2" stroke-linejoin="round"/>
                </svg>
              </span>
              <span class="start-copy"><strong>Start blank</strong><small>Draw, write, or sketch on an infinite canvas.</small></span>
            </button>
            <button bind:this={templateChoice} on:click={() => show('templates')}>
              <span class="start-preview">
                <svg class="map-art" viewBox="0 0 200 116" aria-hidden="true">
                  <path class="sketch" pathLength="1" d="M68 58h9c23 0 9-34 35-34h9M68 58h53M68 58h9c23 0 9 34 35 34h9"
                    stroke="#93a0cb" stroke-width="2.5" fill="none" />
                  <rect class="pop" x="19" y="42" width="56" height="32" rx="8" fill="#486be5" />
                  <rect class="pop" x="115" y="12" width="57" height="24" rx="6" fill="#d9caff" stroke="#ab89f1" />
                  <rect class="pop" x="115" y="46" width="67" height="24" rx="6" fill="#b8eddc" stroke="#68c6aa" />
                  <rect class="pop" x="115" y="80" width="48" height="24" rx="6" fill="#ffdda7" stroke="#edb868" />
                </svg>
              </span>
              <span class="start-copy"><strong>Choose a template</strong><small>Explore mind maps, diagrams, and boards.</small></span>
            </button>
          </div>
          <div class="row start-storage">
            <Icon name="local" size={16} />
            {error ? 'Storage unavailable. Export your work before leaving.' : 'Your work is saved in this browser.'}
          </div>
        {:else if dialog === 'topicNote'}
          <form class="topic-note" on:submit|preventDefault={() => saveTopicNote()}>
            <label for="topic-note-body"><Icon name="mind" size={16} />
              <span class="ellipsis">{noteTopic.label || 'Untitled topic'}</span>
            </label>
            <textarea id="topic-note-body" aria-label="Topic note" rows="6" placeholder="Write a note…"
              bind:this={noteInput} bind:value={noteDraft}></textarea>
            <div class="actions row">
              {#if noteTopic.topicNote}
                <button type="button" class="icon danger" title="Remove note" aria-label="Remove note"
                  on:click={() => saveTopicNote(true)}><Icon name="trash" size={16} /></button>
              {/if}
              <span class="spacer"></span>
              <button type="button" class="btn" on:click={hide}>Cancel</button>
              <button class="btn primary" type="submit" disabled={!noteDraft.trim()}
                title={'Save note (' + mod + ' Enter)'}>Save note</button>
            </div>
          </form>
        {:else if dialog === 'page'}
          <form
            class:white-icon={draftColor === white}
            style:--tab-color={draftColor}
            on:submit|preventDefault={savePage}
          >
            <div class="row edit-name">
              <span><Icon name={previewIcon} size={22} /></span>
              <input
                class="full"
                aria-label="Page name"
                maxlength="140"
                bind:this={input}
                bind:value={textValue}
                required
              />
            </div>
            <div class="row edit-heading"><h4>Icon color</h4></div>
            <div class="swatches" role="group" aria-label="Icon color">
              {#each iconColors as hue}
                <button
                  type="button"
                  title={hue.name}
                  aria-label={hue.name}
                  aria-pressed={draftColor === hue.color}
                  style:background={hue.color}
                  on:click={() => (draftColor = hue.color)}
                ></button>
              {/each}
            </div>
            <div class="row edit-heading">
              <h4>Page icon</h4>
              <span class="spacer"></span>
              <button
                type="button"
                class="plain"
                aria-pressed={!draftIcon}
                on:click={() => {
                  draftIcon = undefined
                }}>Automatic</button
              >
            </div>
            <div class="icon-choices" role="group" aria-label="Page icon">
              {#each tabChoices as key}
                <button
                  type="button"
                  aria-label={tabIcons[key]}
                  aria-pressed={previewIcon === key}
                  title={tabIcons[key]}
                  class:active={previewIcon === key}
                  on:click={() => (draftIcon = key)}><Icon name={key} size={20} /></button
                >
              {/each}
            </div>
            <div class="actions row">
              <button type="button" class="btn" on:click={hide}>Cancel</button>
              <button type="submit" class="btn primary" disabled={!textValue.trim()}>Save</button>
            </div>
          </form>
        {:else if dialog === 'prompt' || dialog === 'confirm'}
          <form
            on:submit|preventDefault={() => {
              const s = textValue.trim()
              if (s || dialog === 'confirm') {
                hide()
                resolve(s)
              }
            }}
          >
            {#if dialog === 'prompt'}<input
                class="full"
                aria-label={promptTitle}
                bind:this={input}
                bind:value={textValue}
                maxlength="140"
                required
              />{:else}<p>{confirmMessage}</p>{/if}
            <div class="actions row">
              <button type="button" class="btn" on:click={hide}>Cancel</button><button
                class="btn primary"
                class:delete={dialog === 'confirm'}
                disabled={dialog === 'prompt' && !textValue.trim()}
                >{dialog === 'prompt' ? acceptLabel : 'Delete'}</button
              >
            </div>
          </form>
        {:else if dialog === 'folderColor'}
          <div class="choices">
            {#each [['Default',''],['Blue','#508aff'],['Purple','#a478f5'],['Pink','#e668a0'],['Red','#ed5961'],['Orange','#ea9135'],['Green','#30ad79'],['Teal','#22abbc']] as [label,color]}
              <button aria-pressed={(lib.colors?.[colorKey] || '') === color} on:click={() => {
                lib.colors = {...lib.colors, [colorKey]: color}
                mark(null, false, true)
                hide()
              }}>
                <span class="folderSample" style:color={color || 'var(--muted)'}><Icon name="folder"/></span>{label}
                {#if (lib.colors?.[colorKey] || '') === color}✓{/if}
              </button>
            {/each}
          </div>
        {:else if dialog === 'move'}
          <div class="choices">
            {#each ['', ...lib.folders] as f}<button
                on:click={() => {
                  moving.folder = f
                  mark(moving)
                  hide()
                }}><Icon name={f === moving.folder ? 'check' : 'folder'} />{f || 'All documents'}</button
              >{/each}
          </div>
        {:else if dialog === 'settings'}
          <div class="setting-row">
            <strong>Appearance</strong>
            <div class="row theme" role="group" aria-label="Appearance">
              {#each names as v}
                <button class="btn" aria-pressed={v === mode} class:active={v === mode} on:click={() => setMode(v)}>
                  <Icon name={v} size={16} />{titleCase(v)}
                </button>
              {/each}
            </div>
          </div>
          <div class="settings-section">
            <div class="setting-row">
              <div class="row app-status">
                <img src="/concept.svg" alt="" width="32" height="32" />
                <div>
                  <strong>Concept v1.0.2 (2027.1.2)</strong>
                  <small role="status" class:ready={appReady}>{installed ? 'Installed · ' : ''}{appReady ? 'Ready offline' : offlineStatus}</small>
                </div>
              </div>
              {#if !installed}
                {#if installEvent}
                  <button class="btn" on:click={installApp}><Icon name="download" size={16} />Install Concept</button>
                {:else}
                  <button class="btn" aria-expanded={showInstallHelp} on:click={() => (showInstallHelp = !showInstallHelp)}>
                    How to install<Icon name={showInstallHelp ? 'up' : 'down'} size={15} />
                  </button>
                {/if}
              {/if}
            </div>
            {#if !installed && !installEvent && showInstallHelp}
              <small class="install-help">{installHelp}</small>
            {/if}
          </div>
          <section class="settings-section">
            <h3>Storage &amp; backup</h3>
            {#if error}
              <p role="alert"><Icon name="warning" size={15} />Local saving failed. Export a backup now.</p>
            {:else}
              <p>Documents are saved in this browser. Clearing site data removes them.</p>
            {/if}
            <div class="backup-actions">
              <button class="btn" on:click={() => backup(lib)}>
                <Icon name="download" size={16} />Back up library
              </button>
              <button
                class="btn"
                title="Import document or restore backup"
                on:click={() => {
                  hide()
                  files.click()
                }}><Icon name="restore" size={16} />Import or restore</button
              >
            </div>
            <small>Restoring adds copies and keeps your existing documents.</small>
            <details class="drive-backup" on:toggle={() => (backupMessage = '')}>
              <summary class="settings-link">
                <Icon name="saving" size={17} />Cloud drive backup<Icon name="down" size={16} />
              </summary>
              <div>
                <small>
                  {#if canChooseBackup}
                    Save a copy of your library in a synced Google Drive, iCloud Drive, Dropbox or OneDrive folder.
                  {:else}
                    Choose Back up library and move the downloaded .concept file to your cloud drive.
                  {/if}
                  On another device, use Import or restore to open the copy. Later edits stay local until your next backup.
                </small>
                {#if canChooseBackup}
                  <button class="btn" disabled={writingBackup} on:click={chooseBackup}>
                    <Icon name="folder" size={16} />{writingBackup ? 'Saving backup…' : 'Save backup as…'}
                  </button>
                  <small role="status">{backupMessage}</small>
                {/if}
              </div>
            </details>
            {#if doc}
              <button
                class="settings-link"
                on:click={() => {
                  hide()
                  diag = true
                }}><Icon name="activity" size={17} />Performance diagnostics<Icon name="right" size={16} /></button
              >
            {/if}
          </section>
          <div class="settings-section support">
            <strong>Happy with this app?</strong>
            <a class="kofi" href="https://ko-fi.com/X2Q02CTWP9" target="_blank" rel="noopener noreferrer">
              <svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true">
                <path fill="white" d="M1 3h17a5.5 5.5 0 0 1 0 11h-1a5 5 0 0 1-5 4H6a5 5 0 0 1-5-5Z"/>
                <path fill="#f07f28" d="M17 6h1a2.5 2.5 0 0 1 0 5h-1Z"/>
                <path fill="#ee3650" d="M9 15 4.8 10.6C2 7.3 6.3 4.1 9 7.2c2.7-3.1 7 .1 4.2 3.4Z"/>
              </svg>
              Support me on Ko-fi
            </a>
          </div>
        {:else if dialog === 'export'}
          <div class="choices">
            <button on:click={() => exportNow('concept')}
              ><Icon name="file" />Concept document <kbd>.concept</kbd></button
            >
          </div>
          <div class="row export-target">
            <h4>Export content</h4>
            <span class="spacer"></span><Dropdown label="Export scope" value={toExport} options={['page','selection']} display={v => v === 'page' ? 'Current page' : 'Selection'}
              disabled={v => v === 'selection' && !selected.length} icon={v => v === 'page' ? 'file' : 'select'} choose={v => toExport = v} />
          </div>
          <div class="choices">
            {#each [['png', 'PNG image', 'png'], ['svg', 'SVG vector', 'svg'], ['json', 'Page JSON', 'json'], ['entity', 'PostgreSQL tables', 'sql']] as f}
              <button on:click={() => exportNow(f[2])}><Icon name={f[0]} />{f[1]} <kbd>.{f[2]}</kbd></button>
            {/each}
          </div>
        {:else if dialog === 'sql'}
          {#if result.warnings.length}<div class="notice">
              {#each result.warnings as w}<p>{w}</p>{/each}
            </div>{/if}
          {#if result.code.trim()}<pre>{result.code}</pre>
            <button
              class="btn primary full"
              on:click={() => {
                download(doc.name + ' - ' + p.name + '.sql', result.code, 'application/sql')
                hide()
              }}>Download SQL</button
            >{/if}
        {:else}
          <div class="row">
            <div class="row searchbox full">
              <Icon name="search" /><input
                bind:this={input}
                bind:value={query}
                on:input={() => (index = 0)}
                aria-label={dialog === 'command'
                  ? 'Search commands'
                  : dialog === 'keys'
                    ? 'Search shortcuts'
                    : 'Search templates'}
                placeholder={dialog === 'command'
                  ? 'Search commands, tools, pages and documents'
                  : 'Search ' + (dialog === 'keys' ? 'shortcuts' : 'templates')}
              />{#if dialog === 'command'}<kbd>Esc</kbd>{/if}
            </div>
            {#if dialog === 'templates' && doc}<Dropdown label="Insert template as" value={useTemplate} options={['page','insert','document']}
                display={v => v === 'page' ? 'New page' : v === 'insert' ? 'On this canvas' : 'New document'}
                icon={v => v === 'page' ? 'file' : v === 'insert' ? 'frame' : 'new'} choose={v => useTemplate = v} />{/if}
          </div>
          {#if dialog === 'templates'}
            <div class="categories row">
              {#each ['All', ...new Set(allTemplates.map((t) => t.cat))] as v}<button
                  aria-pressed={v === category}
                  class:active={v === category}
                  on:click={() => (category = v)}>{v}</button
                >{/each}
            </div>
            <div class="template-grid">
              {#each available as t}
                <button
                  class="template"
                  on:click={() => insert(t)}
                  disabled={useTemplate === 'insert' && t.pages.length > 1}
                >
                  <img use:preview={t.pages[0]} alt="" /><strong>{t.name}</strong><small>{t.desc}</small>
                </button>
              {:else}<p>No matching templates.</p>{/each}
            </div>
          {:else if dialog === 'command'}
            <div class="choices command-list" bind:this={palette}>
              {#each matches as row, i}
                <button disabled={row[4]} class:chosen={index === i} on:click={() => invoke(row)}
                  ><Icon name={row[0]} size={16} /><span class="ellipsis">{row[1]}</span><kbd
                    >{row[3] || ''}</kbd
                  ></button
                >
              {:else}<p>No commands found.</p>{/each}
            </div>
          {:else}
            <div class="key-list">
              {#each filteredKeys as row}<div class="row">{row[0]}<kbd>{row[1]}</kbd></div>{:else}<p>
                  No shortcuts found.
                </p>{/each}
            </div>
          {/if}
        {/if}
      </div>
    </div>
  {/if}
  {#if toast}<div class="toast" role="status">{toast}</div>{/if}
</div>
