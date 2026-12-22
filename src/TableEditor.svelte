<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { SmilePlus } from '@lucide/svelte'
  import Icon from './Icon.svelte'
  import { icons, tableIcons } from './render'
  import { mod } from './ui'
  import { field, types, clamp } from './model'
  import {
    type TableEdit,
    columnType,
    includesStarterKey,
    flags,
    nextName,
    parseColumns,
    tableLinks,
    saveTable,
    tableItems,
    mergeLinks,
    endpoint,
    relationProblem,
    cardinalities,
  } from './database'
  import type { Engine } from './engine'
  export let engine: Engine
  export let edit: TableEdit
  export let close: () => void
  export let connect: () => void
  let picking = false
  const original = edit.table
  const items = engine.page.items
  const creating = !items.some((t) => t.id === original.id)
  const others = items.filter((t) => t.fields && t.id !== original.id)
  let draft = structuredClone(original)
  let links = structuredClone(tableLinks(items, original)).map(link =>
    cardinalities.includes(link.arrow) ? link : { ...link, arrow: 'One to many' }
  )
  let section = edit.relationship ? 'relationships' : 'columns'
  let pasted = '',
    allowStarterReplacement = false,
    pasteMode: 'append' | 'replace' | undefined,
    error = '',
    openRow = '',
    dragging = '',
    over = ''
  let root: HTMLDialogElement, title: HTMLInputElement, bulk: HTMLTextAreaElement, grid: HTMLDivElement
  let current = -1
  const pending = new Set<string>()
  const onlyNamed = (fields: typeof original.fields) =>
    fields.filter((f) => f.name.trim() || !pending.has(f.id))
  const example = 'id uuid pk\nname varchar(100)\nemail varchar(255) unique\ncreated_at timestamp'
  $: tables = [draft, ...others]
  $: replace = pasteMode ? pasteMode === 'replace' : allowStarterReplacement && includesStarterKey(pasted)
  $: parsed =
    section === 'paste'
      ? parseColumns(pasted, { ...draft, fields: onlyNamed(draft.fields) }, others, replace)
      : null
  $: if (root) {
    const preview = parsed?.count && !parsed.errors.length
    const data = preview ? { ...draft, fields: parsed.fields } : draft
    const connections = preview ? mergeLinks(links, parsed.links) : links
    engine.previewTable(
      tableItems(items, original, data, connections),
      draft.id,
      section === 'columns' ? draft.fields[current]?.id : undefined,
    )
  }
  $: detached = links.filter((l) =>
    [l.a, l.b].some((e) => e.id === draft.id && e.field && !draft.fields.some((f) => f.id === e.field)),
  )
  function position() {
    const stage = engine.overlay.getBoundingClientRect()
    const p = engine.screen(original)
    const w = root.offsetWidth,
      h = root.offsetHeight
    const x = stage.left + p.x,
      y = stage.top + p.y
    const right = x + original.w * engine.cam.z + 14,
      left = x - w - 14
    const edge = innerWidth - w - 8
    const below = y + original.h * engine.cam.z + 12
    const side =
      right + w <= stage.right - 8
        ? right
        : left >= stage.left + 8
          ? left
          : right <= edge
            ? right
            : left >= 8
              ? left
              : null
    root.style.left = clamp(side ?? x, 8, edge) + 'px'
    const near = side !== null ? y : below + h <= innerHeight - 8 ? below : y - h - 12 >= 8 ? y - h - 12 : y
    root.style.top = clamp(near, stage.height >= h + 16 ? stage.top + 8 : 8, innerHeight - h - 8) + 'px'
  }
  onMount(() => {
    const panel = root
    panel.showModal()
    position()
    const observer = new ResizeObserver(position)
    observer.observe(panel)
    observer.observe(engine.overlay)
    if (edit.relationship) {
      const i = links.findIndex((l) => l.id === edit.relationship)
      if (i >= 0) panel.querySelectorAll<HTMLElement>('.relation')[i]?.scrollIntoView({ block: 'nearest' })
    } else if (edit.row === draft.fields.length) insert(draft.fields.length - 1)
    else focusCell(edit.row ?? -1)
    return () => {
      engine.previewTable()
      observer.disconnect()
      panel.close()
    }
  })
  async function focusCell(i: number, type = false) {
    await tick()
    const input =
      i < 0 ? title : grid?.querySelectorAll<HTMLInputElement>(type ? '.data-type' : '.column-name')[i]
    if (!input) return
    current = i
    input.focus({ preventScroll: true })
    input.select()
    input.scrollIntoView({ block: 'nearest' })
  }
  function change(name: string) {
    error = ''
    openRow = ''
    section = name
    if (name === 'columns') focusCell(current)
  }
  function insert(i: number, duplicate = false) {
    const src = draft.fields[i]
    if (!duplicate && src && pending.has(src.id) && !src.name.trim()) return focusCell(i)
    const name = nextName(
      duplicate ? src.name + '_copy' : 'column',
      draft.fields.map((f) => f.name),
    )
    const row = duplicate
      ? field(name, src.type, { unique: src.unique, nullable: src.nullable })
      : field('', 'TEXT')
    if (!duplicate) pending.add(row.id)
    draft.fields.splice(i + 1, 0, row)
    draft.fields = draft.fields
    openRow = ''
    focusCell(i + 1)
  }
  function remove(i: number) {
    draft.fields = draft.fields.filter((_, j) => i !== j)
    openRow = ''
    focusCell(Math.min(i, draft.fields.length - 1))
  }
  function reorder(i: number, to: number) {
    if (i < 0 || to < 0 || to >= draft.fields.length || i === to) return
    draft.fields.splice(to, 0, draft.fields.splice(i, 1)[0])
    draft.fields = draft.fields
    openRow = ''
    focusCell(to)
  }
  function flag(i: number, key: (typeof flags)[number][0]) {
    const f = draft.fields[i]
    f[key] = !f[key]
    if (key === 'pk' && f.pk) f.nullable = false
    if (key === 'nullable' && f.nullable) f.pk = false
    draft.fields = draft.fields
  }
  function complete(i: number) {
    if (!draft.fields[i]) return
    const s = draft.fields[i].type.trim().toUpperCase()
    const match = types.filter((t) => t.startsWith(s))
    draft.fields[i].type = columnType(s) || (match.length === 1 ? match[0] : s)
  }
  function expandInput(i: number) {
    const f = draft.fields[i]
    if (!f || !pending.has(f.id) || !/\S+\s+\S+/.test(f.name.trim())) return true
    const result = parseColumns(
      f.name,
      { ...draft, fields: draft.fields.filter((row) => row.id !== f.id) },
      others,
      false,
    )
    if (result.errors.length) {
      error = result.errors[0]
      focusCell(i)
      return false
    }
    const parsedRow = result.fields.at(-1)
    for (const l of result.links)
      for (const end of [l.a, l.b]) if (end.field === parsedRow.id) end.field = f.id
    draft.fields[i] = { ...parsedRow, id: f.id }
    links = mergeLinks(links, result.links)
    return true
  }
  const signature = () => JSON.stringify([{ ...draft, fields: onlyNamed(draft.fields) }, links])
  let saved = creating ? '' : signature()
  function checkpoint() {
    for (let i = 0; i < draft.fields.length; i++)
      if (!expandInput(i)) {
        section = 'columns'
        return
      }
    if (section === 'columns') complete(current)
    try {
      const state = signature()
      if (state === saved) return true
      const updated = saveTable(
        items,
        original,
        structuredClone({ ...draft, fields: onlyNamed(draft.fields) }),
        structuredClone(links),
      )
      const selected = updated.find((i) => i.id === edit.relationship) || draft
      engine.commit(updated, [selected.id])
      saved = state
      error = ''
      return true
    } catch (e) {
      error = e.message
    }
  }
  function finish(draw = false) {
    if (section === 'paste' && pasted.trim()) {
      if (!parsed?.count || parsed.errors.length) return
      applyPaste()
    }
    if (!checkpoint()) return
    close()
    if (draw) tick().then(connect)
  }
  function key(e: KeyboardEvent) {
    if (e.isComposing || e.defaultPrevented) return
    const cmd = e.ctrlKey || e.metaKey
    const target = e.target as HTMLElement
    if (e.key === 'Escape') {
      e.preventDefault()
      finish()
      return
    }
    if (cmd && (e.key === 'Enter' || e.key.toLowerCase() === 's')) {
      e.preventDefault()
      if (section === 'paste') applyPaste()
      else finish()
      return
    }
    if (section !== 'columns') return
    if (cmd && e.key.toLowerCase() === 'd' && draft.fields[current]) {
      e.preventDefault()
      insert(current, true)
      return
    }
    if (!(target instanceof HTMLInputElement)) return
    const isType = target.classList.contains('data-type')
    const i = target === title ? -1 : current
    if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault()
      reorder(i, i + (e.key === 'ArrowUp' ? -1 : 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (isType) complete(i)
      if (!isType && !expandInput(i)) return
      if (!checkpoint()) return
      if (i === -1) insert(draft.fields.length - 1)
      else insert(i)
    } else if (e.key === 'Tab') {
      if (!isType && !expandInput(i)) {
        e.preventDefault()
        return
      }
      const index = i < 0 ? -1 : i * 2 + Number(isType)
      const next = index + (e.shiftKey ? -1 : 1)
      if (next >= -1 && next < draft.fields.length * 2) {
        e.preventDefault()
        if (isType) complete(i)
        focusCell(Math.floor(next / 2), next % 2 === 1)
      } else if (next === draft.fields.length * 2 && !e.shiftKey) {
        e.preventDefault()
        root.querySelector<HTMLButtonElement>('.add-column')?.focus()
      }
    }
  }
  async function showPaste(value = '') {
    change('paste')
    pasted = value
    pasteMode = undefined
    allowStarterReplacement =
      creating && JSON.stringify(onlyNamed(draft.fields)) === JSON.stringify(original.fields)
    await tick()
    bulk.focus()
  }
  function paste(e: ClipboardEvent) {
    if (section !== 'columns') return
    const content = e.clipboardData?.getData('text/plain')?.trim()
    if (!content || !/[\n\r\t]/.test(content)) return
    e.preventDefault()
    showPaste(content)
  }
  function applyPaste() {
    if (!parsed?.count || parsed.errors.length) return
    const start = replace ? 0 : onlyNamed(draft.fields).length
    draft.fields = parsed.fields
    links = mergeLinks(links, parsed.links)
    pasted = ''
    current = start
    change('columns')
    checkpoint()
  }
  function swap(i: number) {
    const l = links[i]
    links[i] = { ...l, a: l.b, b: l.a }
  }
  function setTable(i: number, end: 'a' | 'b', id: string) {
    const t = tables.find((t) => t.id === id)
    links[i][end] = endpoint(t, end === 'a' ? t.fields.find((f) => f.pk) : undefined)
  }
  function setColumn(i: number, end: 'a' | 'b', id: string) {
    links[i][end] = { ...links[i][end], field: id || undefined, side: undefined }
  }
  const ends = ['a', 'b'] as const
  const caption = { a: 'Source', b: 'Target' }
</script>

<svelte:window on:keydown={key} on:paste={paste} />
<dialog
  bind:this={root}
  class="db-editor"
  aria-label={creating ? 'Create table' : 'Edit table'}
  on:cancel|preventDefault={() => finish()}
  on:input={() => (error = '')}
>
  <div class="db-header row">
    {#if !Object.hasOwn(tableIcons, draft.icon)}
      <button
        class="icon db-icon"
        aria-label="Add table icon"
        title="Add table icon"
        aria-expanded={picking}
        on:click={() => (picking = !picking)}
      ><SmilePlus size={17} strokeWidth={1.9} /></button>
    {/if}
    {#if Object.hasOwn(tableIcons, draft.icon)}
      <button
        class="icon db-icon"
        title="Change table icon"
        aria-expanded={picking}
        on:click={() => (picking = !picking)}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"
          ><path d={icons[draft.icon]} /></svg
        >
      </button>
    {/if}
    <input
      bind:this={title}
      aria-label="Table name"
      placeholder="Table name"
      autocomplete="off"
      spellcheck="false"
      bind:value={draft.label}
      on:focus={(e) => {
        current = -1
        e.currentTarget.select()
      }}
    />
    {#if section === 'paste'}
      <button class="btn primary" disabled={!parsed.count || !!parsed.errors.length} on:click={applyPaste}
        >Apply</button
      >
    {/if}
    <button class="icon" aria-label="Close table editor" title="Close (Esc)" on:click={() => finish()}
      ><Icon name="x" size={17} /></button
    >
  </div>
  {#if picking}
    <div class="db-presets" role="group" aria-label="Table icon">
      <button
        class="icon"
        title="No icon"
        aria-pressed={!draft.icon}
        on:click={() => {
          draft.icon = undefined
          picking = false
        }}><Icon name="x" size={15} /></button
      >
      {#each Object.entries(tableIcons) as [id, name]}
        <button
          class="icon"
          title={name}
          aria-label={name + ' icon'}
          aria-pressed={draft.icon === id}
          on:click={() => {
            draft.icon = id
            picking = false
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linejoin="round"
            stroke-linecap="round"><path d={icons[id]} /></svg
          >
        </button>
      {/each}
    </div>
  {/if}
  {#if section === 'columns'}
    <div class="db-scroll" bind:this={grid}>
      <div class="column-grid column-head" aria-hidden="true">
        <span></span><span>Column</span><span>Type</span><span>Null</span><span>Key</span>
      </div>
      <datalist id="db-types"
        >{#each [...types, 'VARCHAR(255)', 'DECIMAL(10,2)'] as type}<option value={type}
          ></option>{/each}</datalist
      >
      {#each draft.fields as f, i (f.id)}
        {@const badges = flags
          .slice(0, 3)
          .filter(([key]) => f[key])
          .map(([, short]) => short)}
        <div
          class="column-grid column-row"
          class:focused={i === current}
          class:drop={over === f.id && dragging !== f.id}
          role="group"
          aria-label={'Column ' + (i + 1)}
          on:dragover|preventDefault={() => {
            if (dragging) over = f.id
          }}
          on:drop|preventDefault={() => {
            reorder(
              draft.fields.findIndex((row) => row.id === dragging),
              i,
            )
            over = dragging = ''
          }}
        >
          <button
            class="grip"
            draggable="true"
            title="Drag to reorder · Alt + ↑ / ↓"
            aria-label={'Move ' + f.name}
            on:dragstart={(e) => {
              dragging = f.id
              e.dataTransfer.setData('text/plain', f.id)
              e.dataTransfer.effectAllowed = 'move'
            }}
            on:dragend={() => (over = dragging = '')}
            on:click={() => {
              current = i
              openRow = openRow === f.id ? '' : f.id
            }}><Icon name="grip" size={14} /></button
          >
          <input
            class="column-name"
            aria-label={'Column name ' + (i + 1)}
            placeholder={pending.has(f.id) ? 'Name or name type' : 'Column name'}
            title={pending.has(f.id)
              ? 'Enter a name or a definition such as email varchar(255) unique'
              : 'Column name'}
            bind:value={f.name}
            autocomplete="off"
            spellcheck="false"
            on:focus={(e) => {
              current = i
              e.currentTarget.select()
            }}
          />
          <input
            class="data-type"
            aria-label={'Data type ' + (i + 1)}
            list="db-types"
            placeholder="Search types"
            bind:value={f.type}
            spellcheck="false"
            autocomplete="off"
            on:focus={(e) => {
              current = i
              e.currentTarget.select()
            }}
            on:blur={() => complete(i)}
          />
          <button
            class="nullable"
            class:active={f.nullable}
            aria-pressed={!!f.nullable}
            title="Allow null"
            aria-label={'Nullable · ' + (f.name || i + 1)}
            on:click={() => {
              current = i
              flag(i, 'nullable')
            }}>N</button
          >
          <button
            class="key-kind"
            class:primary-key={f.pk}
            class:foreign-key={f.fk && !f.pk}
            class:unique-key={f.unique && !f.pk && !f.fk}
            aria-label={'Keys for ' + (f.name || i + 1)}
            title={badges.join(' · ') || 'Set key'}
            aria-expanded={openRow === f.id}
            on:click={() => {
              current = i
              openRow = openRow === f.id ? '' : f.id
            }}
          >
            {#if badges.length}{badges[0]}{badges.length > 1 ? '+' : ''}{:else}<Icon
                name="key"
                size={14}
              />{/if}
          </button>
          <button
            class="row-actions"
            aria-expanded={openRow === f.id}
            aria-label={'Options for ' + f.name}
            on:click={() => {
              current = i
              openRow = openRow === f.id ? '' : f.id
            }}><Icon name="more" size={16} /></button
          >
        </div>
        {#if openRow === f.id}
          <div class="row row-menu">
            {#each flags.slice(0, 3) as [key, short, name]}
              <button
                title={name}
                aria-label={name + ' · ' + (f.name || i + 1)}
                aria-pressed={!!f[key]}
                class:active={f[key]}
                on:click={() => flag(i, key)}>{short}</button
              >
            {/each}
            <span class="spacer"></span>
            <button title="Move up" disabled={!i} on:click={() => reorder(i, i - 1)}
              ><Icon name="up" size={15} /><span class="action-name">Up</span></button
            >
            <button
              title="Move down"
              disabled={i === draft.fields.length - 1}
              on:click={() => reorder(i, i + 1)}
              ><Icon name="lower" size={15} /><span class="action-name">Down</span></button
            >
            <button title="Duplicate column" on:click={() => insert(i, true)}
              ><Icon name="duplicate" size={15} /><span class="action-name">Duplicate</span></button
            >
            <button title="Delete column" class="remove" on:click={() => remove(i)}
              ><Icon name="trash" size={15} /><span class="action-name">Delete</span></button
            >
          </div>
        {/if}
      {/each}
    </div>
    <div class="db-foot row">
      <button
        class="add-column"
        title="Add column (Enter)"
        on:click={() => checkpoint() && insert(draft.fields.length - 1)}
        ><Icon name="plus" size={15} />Add column</button
      >
      <span class="spacer"></span>
      <button title="Type or paste multiple columns" on:click={() => showPaste(pasted)}
        ><Icon name="paste" size={14} />Quick input</button
      >
      <button title="Draw a relationship between columns" on:click={() => finish(true)}
        ><Icon name="connector" size={15} />Connect</button
      >
    </div>
  {:else if section === 'paste'}
    <div class="db-scroll bulk">
      <label for="paste-fields">Quick input · One column per line</label>
      <textarea
        id="paste-fields"
        bind:this={bulk}
        spellcheck="false"
        placeholder={example}
        bind:value={pasted}
      ></textarea>
      <small
        >Use pk, fk, unique, null or a reference like <code>user_id uuid [ref: &gt; users.id]</code>.</small
      >
      <div class="row paste-options">
        <select
          aria-label="Paste mode"
          value={replace ? 'replace' : 'append'}
          on:change={(e) => (pasteMode = e.currentTarget.value === 'replace' ? 'replace' : 'append')}
        >
          <option value="append">Append columns</option>
          <option value="replace">Replace columns</option>
        </select>
        <span class="spacer"></span>
        {#if parsed.count}<strong
            >{parsed.count}
            {parsed.count === 1 ? 'column' : 'columns'}{parsed.links.length
              ? ' · ' + parsed.links.length + ' linked'
              : ''}</strong
          >{/if}
      </div>
      {#if parsed.errors.length}<div class="db-alert" role="alert">
          {parsed.errors.slice(0, 4).join('\n')}
        </div>{/if}
    </div>
  {:else}
    <div class="db-scroll">
      {#if !links.length}
        <div class="db-empty">
          <Icon name="connector" size={22} />
          <strong>No relationships yet</strong>
          <small>Connect a primary or unique key to a matching foreign key.</small>
        </div>
      {/if}
      {#each links as link, i (link.id)}
        {@const local = link.a.id === draft.id ? 'a' : 'b'}
        {@const problem = relationProblem(link, tables)}
        <fieldset class="relation" disabled={link.lock} class:highlight={edit.relationship === link.id}>
          <div class="row rel-title">
            <select aria-label={'Cardinality ' + (i + 1)} bind:value={link.arrow}>
              {#each cardinalities as arrow}<option
                  >{arrow}</option
                >{/each}
            </select>
            <span class="spacer"></span>
            <button
              title="Reverse direction"
              aria-label={'Reverse relationship ' + (i + 1)}
              on:click={() => swap(i)}><Icon name="previous" size={15} />Reverse</button
            >
            <button
              class="remove"
              aria-label={'Delete relationship ' + (i + 1)}
              title="Delete relationship"
              on:click={() => (links = links.filter((l) => l !== link))}
              ><Icon name="trash" size={15} /></button
            >
          </div>
          <div class="rel-grid">
            {#each ends as end}
              {@const table = tables.find((t) => t.id === link[end].id)}
              {#if end === 'b'}<span class="rel-arrow"><Icon name="right" size={19} /></span>{/if}
              <div>
                <small>{caption[end]}</small>
                {#if local === end}
                  <strong class="ellipsis">{draft.label || 'This table'}</strong>
                {:else}
                  <select
                    aria-label={caption[end] + ' table ' + (i + 1)}
                    value={table.id}
                    on:change={(e) => setTable(i, end, e.currentTarget.value)}
                  >
                    {#each tables as t}<option value={t.id}>{t.label}</option>{/each}
                  </select>
                {/if}
                <select
                  aria-label={caption[end] + ' column ' + (i + 1)}
                  value={table.fields.some((f) => f.id === link[end].field) ? link[end].field : ''}
                  on:change={(e) => setColumn(i, end, e.currentTarget.value)}
                >
                  <option value="">Entire table</option>
                  {#each table.fields as f}<option value={f.id}>{f.name} · {f.type}</option>{/each}
                </select>
              </div>
            {/each}
          </div>
          {#if problem}<small class="rel-warning"><Icon name="warning" size={14} />{problem}</small>{/if}
        </fieldset>
      {/each}
    </div>
  {/if}
  {#if detached.length}<div class="db-alert">
      Removed columns will reconnect {detached.length}
      {detached.length === 1 ? 'link' : 'links'} to the table. Review Relationships before saving.
    </div>{/if}
  {#if error}<div role="alert" class="db-alert">
      {error} <button on:click={close}>Discard unsaved edits</button>
    </div>{/if}
  {#if section !== 'columns'}
    <div class="row db-foot">
      <button on:click={() => change('columns')}
        ><Icon name="previous" size={15} />Columns {draft.fields.length}</button
      >
      <span class="spacer"></span>
      {#if section === 'relationships'}<button class="add-column" on:click={() => finish(true)}
          ><Icon name="connector" size={15} />Connect</button
        >
      {:else}<small>{mod} ↵ to apply</small>{/if}
    </div>
  {/if}
</dialog>
