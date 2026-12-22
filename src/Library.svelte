<script lang="ts">
  import Icon from './Icon.svelte'
  import { getPref, pref } from './ui'
  import type { Template, Doc } from './model'
  import { preview } from './previews'
  export let lib: { docs: Doc[]; folders: string[]; templates: Template[] }
  export let action: (name: string, arg?: any, event?: MouseEvent) => void
  export let section: string
  let query = '',
    list = getPref('list') === 'yes',
    sort = getPref('sort', 'Last modified'),
    sidebar = false
  const nav = [
    ['all', 'All documents'],
    ['recent', 'Recent'],
    ['star', 'Favorites'],
    ['templates', 'Templates'],
  ]
  $: folder = section.startsWith('folder:') ? section.slice(7) : ''
  $: filtered = lib.docs.filter(
    (d) =>
      d.name.toLowerCase().includes(query.toLowerCase()) &&
      (section === 'Trash'
        ? d.trash
        : !d.trash && (!folder || d.folder === folder) && (section !== 'Favorites' || d.star)),
  )
  $: docs = filtered.sort((a, b) =>
    section === 'Recent'
      ? b.opened - a.opened
      : sort === 'Name'
        ? a.name.localeCompare(b.name)
        : sort === 'Date created'
          ? b.created - a.created
          : b.modified - a.modified,
  )
  const date = (ms: number) =>
    new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  function go(name: string) {
    sidebar = false
    query = ''
    if (name === 'Templates') action('templates')
    else section = name
  }
</script>

<div class="library">
  <aside class:open={sidebar} class="libside">
    <div class="brand"><img src="/concept.svg" alt="" />Concept</div>
    {#each nav as n}<button
        aria-current={section === n[1] ? 'page' : undefined}
        class:chosen={section === n[1]}
        on:click={() => go(n[1])}><Icon name={n[0]} />{n[1]}</button
      >{/each}
    <div class="row folder-label">
      Folders<span class="spacer"></span><button
        class="icon"
        title="New folder"
        on:click={() => action('folder')}><Icon name="plus" size={16} /></button
      >
    </div>
    {#each lib.folders as f}<button
        aria-current={folder === f ? 'page' : undefined}
        class:chosen={folder === f}
        on:click={() => go('folder:' + f)}><Icon name="folder" /><span class="ellipsis">{f}</span></button
      >{/each}
    <div class="spacer"></div>
    <button class:chosen={section === 'Trash'} on:click={() => go('Trash')}><Icon name="trash" />Trash</button
    >
    <button on:click={() => action('settings')}><Icon name="settings" />Settings</button>
  </aside>
  {#if sidebar}<button class="sidebar-shade" aria-label="Close sidebar" on:click={() => (sidebar = false)}
    ></button>{/if}
  <main class="libmain">
    <header class="row">
      <button class="icon smallonly" aria-label="Open sidebar" on:click={() => (sidebar = true)}
        ><Icon name="hamburger" /></button
      >
      <div class="searchbox row">
        <Icon name="search" /><input
          aria-label="Search documents"
          placeholder="Search documents"
          bind:value={query}
        />
      </div>
      <span class="spacer"></span>
      <button class="btn import" on:click={() => action('import')} title="Import document or backup"
        ><Icon name="upload" size={16} /><span>Import</span></button
      >
      <button class="btn primary" on:click={() => action('new', folder)}
        ><Icon name="plus" size={17} />New document</button
      >
    </header>
    <section class="libbody">
      <div class="row libheading">
        <h1>{folder || section}</h1>
        <span class="spacer"></span>
        {#if section !== 'Recent'}<select
            aria-label="Sort documents"
            bind:value={sort}
            on:change={(e) => pref('sort', e.currentTarget.value)}
            ><option>Last modified</option><option>Date created</option><option>Name</option></select
          >{/if}
        <div class="row segmented">
          {#each ['tiles', 'list'] as v}<button
              class="icon"
              title={v === 'list' ? 'List view' : 'Grid view'}
              aria-pressed={list === (v === 'list')}
              class:chosen={list === (v === 'list')}
              on:click={() => {
                list = v === 'list'
                pref('list', list ? 'yes' : 'no')
              }}><Icon name={v} size={16} /></button
            >{/each}
        </div>
      </div>
      {#if !docs.length}
        <div class="empty">
          <Icon name={query ? 'search' : section === 'Trash' ? 'trash' : 'folder'} size={38} />
          <h2>
            {query
              ? 'No matching documents'
              : section === 'Trash'
                ? 'Trash is empty'
                : section === 'Favorites'
                  ? 'No favorites yet'
                  : 'No documents here'}
          </h2>
          {#if section !== 'Trash' && !query}<button class="btn" on:click={() => action('templates')}
              ><Icon name="templates" />Browse templates</button
            >{/if}
        </div>
      {:else}
        <div class:rows={list} class="document-grid">
          {#each docs as doc (doc.id)}
            <article
              class="document"
              on:contextmenu={(e) => {
                e.preventDefault()
                action('menu', doc, e)
              }}
            >
              <button class="doclink" on:click={() => action(doc.trash ? 'restore' : 'open', doc)}>
                <div class="preview"><img alt="" use:preview={doc.pages[0]} /></div>
                <div class="docinfo">
                  <strong>{doc.name}</strong><small
                    >{doc.pages.length}
                    {doc.pages.length === 1 ? 'page' : 'pages'} <span>·</span>
                    {date(doc.modified)}</small
                  >
                </div>
              </button>
              <div class="row docactions">
                {#if doc.trash}<button class="icon" title="Restore" on:click={() => action('restore', doc)}
                    ><Icon name="restore" /></button
                  >
                {:else}<button
                    class="icon"
                    class:gold={doc.star}
                    aria-pressed={!!doc.star}
                    title="Favorite"
                    on:click={() => action('star', doc)}
                    ><Icon name="star" fill={doc.star ? 'currentColor' : 'none'} size={16} /></button
                  >{/if}
                <button class="icon" title="Document options" on:click={(e) => action('menu', doc, e)}
                  ><Icon name="more" /></button
                >
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </section>
  </main>
</div>
