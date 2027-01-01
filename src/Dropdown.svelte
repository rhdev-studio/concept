<script lang="ts">
  import { markers } from './lineStyles'
  import Icon from './Icon.svelte'
  export let label: string
  export let value: string
  export let options: string[]
  export let choose: (option: string) => void
  export let compact = false
  export let size = 100
  export let resizeMarker: ((size:number) => void) | undefined = undefined
  let pendingSize = 100
  $: pendingSize = size
  import { flushSync } from 'svelte'
  import { fontStack, type Typography } from './model'
  export let display: (v:string) => string = v => v
  export let icon: ((v:string) => string) | undefined = undefined
  export let disabled: (v:string) => boolean = () => false
  export let family: Typography = "Sans-serif"
  export let preview = ''
  export let drawings: Record<string,string> | undefined = undefined
  export let editable = false
  export let enter = () => {}
  export let leave = () => {}
  let hover = ''
  $: grid = preview === 'markers'
  let filter = ''
  let trigger: HTMLButtonElement | HTMLInputElement
  let wasOpen = false
  $: shown = filter ? options.filter(v => v.toLowerCase().includes(filter.toLowerCase())) : options
  const paper = {
    Blank: 'M4 3H20V21H4Z',
    Dots: 'M5 5h.3M12 5h.3M19 5h.3M5 12h.3M12 12h.3M19 12h.3M5 19h.3M12 19h.3M19 19h.3',
    Squares: 'M8 2V22M16 2V22M2 8H22M2 16H22',
    Ruled: 'M3 5H21M3 12H21M3 19H21',
    Isometric: 'M3 7L12 2L21 7V17L12 22L3 17ZM3 7L12 12L21 7M12 12V22'
  }
  const weightLabels = {400:'Regular',450:'Book',500:'Medium',600:'Semibold',650:'Demi',700:'Bold'}
  let panel: HTMLDivElement
  let open = false
  const paths: Record<string, string> = {
    Straight: 'M3 17L21 7', Curve: 'M2 18C15 18 9 6 22 6', Elbow: 'M2 18H12V6H22',
    Sharp: 'M4 20V4H20', Rounded: 'M4 20V11Q4 4 11 4H20', Curved: 'M4 20Q4 4 20 4',
    'One to one': 'M1 12H23M5 6V18M19 6V18',
    'One to many': 'M1 12H23M5 6V18M22 6L15 12L22 18',
    'Many to many': 'M1 12H23M2 6L9 12L2 18M22 6L15 12L22 18',
    'Zero or one': 'M1 12H6M12 12H23M19 6V18M12 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
    'Zero or many': 'M1 12H5M11 12H23M22 6L14 12L22 18M11 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  }
  function close() {
    panel.hidePopover()
    open = false
  }
  function show(focus = true) {
    if (!trigger.isConnected) return
    hover = ''
    flushSync(() => open = true)
    const b = trigger.getBoundingClientRect()
    if (!panel.matches(':popover-open')) panel.showPopover()
    const below = innerHeight - b.bottom - 14
    const above = b.top - 14
    panel.style.maxHeight = Math.min(360, Math.max(above, below)) + 'px'
    const h = panel.offsetHeight
    const x = compact ? b.left + (b.width-panel.offsetWidth)/2 : b.right-panel.offsetWidth
    const y = below >= h || below >= above ? b.bottom + 6 : b.top - h - 6
    panel.style.left = Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,x))+'px'
    panel.style.top = Math.max(8,y)+'px'
    panel.scrollTop = 0
    if (focus) {
      const row = panel.querySelector<HTMLButtonElement>('[aria-selected=true]:enabled') || panel.querySelector<HTMLButtonElement>('button:enabled')
      row?.focus({preventScroll:true})
      if (row) panel.scrollTop = Math.max(0,row.offsetTop - panel.clientHeight/2)
    }
  }
  function keys(e: KeyboardEvent) {
    if (e.key === 'Tab') {
      const slider = panel.querySelector('input')
      if (slider && !e.shiftKey && e.target !== slider) { e.preventDefault(); slider.focus(); return }
      if (slider && e.shiftKey && e.target === slider) { e.preventDefault(); panel.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus(); return }
      close(); trigger.focus(); return
    }
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); close(); trigger.focus(); return }
    if (e.target instanceof HTMLInputElement) return
    const rows = Array.from(panel.querySelectorAll<HTMLButtonElement>('button:enabled'))
    const i = rows.indexOf(document.activeElement as HTMLButtonElement)
    const n = rows.length
    const step = grid ? 6 : 1
    const target = {ArrowDown:(i+step)%n, ArrowUp:(i+n-step)%n, Home:0, End:n-1,
      ArrowLeft:grid ? (i+n-1)%n : undefined, ArrowRight:grid ? (i+1)%n : undefined}[e.key]
    if (target != null) { e.preventDefault(); rows[target]?.focus() }
    else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey) {
      const next = [...rows.slice(i+1),...rows.slice(0,i+1)].find(r => r.title.toLowerCase().startsWith(e.key.toLowerCase()))
      if (next) { e.preventDefault(); next.focus() }
    }
  }
  function trackPanel() {
    const node = panel
    function dismiss(e: Event) {
      if (!(e.target instanceof Node) || !node.contains(e.target)) close()
    }
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return {destroy() {
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }}
  }
</script>

{#snippet glyph(option: string)}
  {#if grid}
    {@const mark = markers[option] || markers.None}
    <svg class="marker" viewBox="0 0 34 20" aria-hidden="true" class:reverse={label === 'End'}>
      <g transform="translate(2 10)">
        <path d={'M' + mark.join + ' 0H30'} fill="none"/>
        <path d={mark.path} fill={mark.fill === 'solid' ? 'currentColor' : 'none'} />
        {#if mark.detail}<path d={mark.detail} fill="none"/>{/if}
      </g>
    </svg>
  {:else if preview === 'pattern' || preview === 'width'}
    <svg aria-hidden="true" viewBox="0 0 28 20" class="sample-line">
      <path d="M3 10H25" stroke-width={preview === 'width' ? Math.min(9,+option) : 2.2}
        stroke-dasharray={option === 'Dotted' ? '0 5.5' : option === 'Dashed' ? '5 3.5' : undefined}/>
    </svg>
  {:else if preview === 'font' || preview === 'weight' || preview === 'heading'}
    <b aria-hidden="true" style:font-family={preview === 'font' ? fontStack(option as Typography) : preview === 'weight' ? fontStack(family) : undefined}
      style:font-weight={preview === 'weight' ? option : '600'}>{preview === 'heading' ? (option === '0' ? '¶' : 'H'+option) : 'Aa'}</b>
  {:else if icon}
    <Icon name={icon(option)} size={17}/>
  {:else}
    <svg aria-hidden="true" viewBox={drawings ? '0 0 26 18' : '0 0 24 24'} class:reverse={label === 'Start'}>
      <path d={drawings?.[option] || (preview === 'paper' ? paper[option] : paths[option])}
        fill={['Triangle','Diamond','Dot'].includes(option) ? 'currentColor' : 'none'}/>
    </svg>
  {/if}
{/snippet}

{#snippet caption(option:string, inList:boolean)}
  <span class="caption" style:font-family={preview === 'font' ? fontStack(option as Typography) : preview === 'weight' ? fontStack(family) : undefined}
    style:font-weight={preview === 'weight' ? option : preview === 'heading' && option !== '0' ? '650' : undefined}
    style:font-size={inList && preview === 'heading' && +option ? (20 - +option) + 'px' : undefined}>
    {display(option)}{#if inList && preview === 'weight'} · {weightLabels[option]}{/if}
  </span>
{/snippet}

{#if editable}
  <div class="type-field">
    <input class="data-type" bind:this={trigger} aria-label={label} role="combobox" aria-expanded={open}
      aria-controls={'type-' + label.replaceAll(' ','-')} placeholder="Search types" autocomplete="off" spellcheck="false"
      {value} on:focus={e => {enter(); e.currentTarget.select()}}
      on:click={() => {filter=''; show(false)}}
      on:input={e => {filter=e.currentTarget.value; choose(filter); show(false)}}
      on:blur={e => {if (!(e.relatedTarget instanceof Node) || !panel.contains(e.relatedTarget)) {close(); leave()}}}
      on:keydown={e => {
        if (e.key === 'Escape' && open) {e.preventDefault(); e.stopPropagation(); close()}
        if (e.key === 'ArrowDown' && !e.altKey) {e.preventDefault(); e.stopPropagation(); if (!open || !shown.length) filter=''; show()}
      }}/>
    <span class="caret"><Icon name="down" size={13}/></span>
  </div>
{:else}
  <button type="button" class="dropdown-trigger" class:compact class:width-control={compact && preview === 'width'} bind:this={trigger}
    title={label + ' · ' + display(value)} aria-label={label + ', ' + display(value)} aria-haspopup={resizeMarker ? "dialog" : "listbox"} aria-expanded={open}
    on:pointerdown={() => wasOpen = open}
    on:keydown={e => {
      if (['ArrowDown','ArrowUp','Enter',' '].includes(e.key)) {
        e.stopPropagation()
        e.preventDefault()
        show()
      }
    }} on:click={e => e.detail && wasOpen ? close() : show()}>
    {@render glyph(value)}
    {#if compact && preview === 'width'}<span class="width-value">{value}</span>{/if}
    {#if !compact}{@render caption(value,false)}<span class="tail"><Icon name="down" size={14}/></span>{/if}
  </button>
{/if}
<div popover="auto" role={resizeMarker ? "dialog" : "listbox"} aria-label={label} id={editable ? 'type-' + label.replaceAll(' ','-') : undefined}
  tabindex="-1" class="popover dropdown-list" class:grid bind:this={panel} on:keydown={keys}
  on:toggle={() => open = panel.matches(':popover-open')}>
  {#if open}
    <h4 use:trackPanel>{grid ? label + ' point' : label}{#if grid}<span>{hover || value}</span>{/if}</h4>
    <div class:tiles={grid} on:mouseleave={() => hover = ''} role={resizeMarker ? "listbox" : "presentation"} aria-label={resizeMarker ? label : undefined}>
    {#each shown as option}
      <button type="button" role="option" aria-label={display(option)} tabindex="-1" title={display(option)} disabled={disabled(option)}
        aria-selected={option === value} on:mousedown|preventDefault
        on:mouseenter={() => {if (grid) hover = option}} on:focus={() => {if (grid) hover = option}}
        on:click={() => { close(); trigger.focus({preventScroll:true}); choose(option) }}>
        {@render glyph(option)}{#if !grid}{@render caption(option,true)}{/if}
        {#if !grid && option === value}<span class="tail"><Icon name="check" size={16}/></span>{/if}
      </button>
    {:else}
      <small>Custom type</small>
    {/each}
    </div>
    {#if resizeMarker}
      <label class="marker-size">Size
        <input type="range" min="25" max="300" step="5" aria-label={label + ' marker size (%)'}
          bind:value={pendingSize} on:change={e => resizeMarker(e.currentTarget.valueAsNumber)}/>
        <output>{pendingSize}%</output>
      </label>
    {/if}
  {/if}
</div>

<style>
  .dropdown-trigger { background:var(--sub); border-radius:var(--radius); height:var(--field-height); min-width:0; max-width:100%; padding:0 var(--field-padding); gap:7px; justify-content:flex-start; font-weight:400; font-size:14px; color:var(--ink) }
  :global(.inspector) .dropdown-trigger { width:145px }
  :global(.inspector) .dropdown-trigger:has(b) { width:150px; gap:5px }
  .dropdown-trigger.compact { width:33px; height:31px; background:transparent; justify-content:center; padding:0; color:inherit; border-radius:6px }
  .dropdown-trigger:hover,.dropdown-list button:enabled:hover { background:var(--hover) }
  .dropdown-trigger[aria-expanded=true], .dropdown-list button[aria-selected=true] { color:var(--accent); background:var(--on) }
  .dropdown-list { margin:0; inset:auto; border:0; color:var(--ink); width:222px; text-align:left; max-height:min(360px,calc(100dvh - 16px)); white-space:normal }
  .dropdown-list button { height:35px; font-size:14px; color:var(--ink); gap:10px; padding:0 10px; justify-content:flex-start }
  .dropdown-list button:disabled { opacity:.45 }
  .dropdown-list button:focus-visible { outline:2px solid var(--accent); outline-offset:-2px }
  .dropdown-trigger svg,.dropdown-list button svg { width:21px; height:20px; stroke:currentColor; stroke-width:1.7; stroke-linejoin:round; stroke-linecap:round; color:inherit }
  .reverse { transform:scaleX(-1) }
  .tail { margin-left:auto; color:var(--muted) }
  .dropdown-list .tail :global(svg) { color:var(--accent) }
  .caption { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:left; min-width:0 }
  b { flex:none; font-size:15px; line-height:1.3 }
  .dropdown-list b { width:24px; font-size:16px }
  .type-field { position:relative; min-width:0 }
  :global(.db-editor .column-row) .type-field input.data-type { padding-right:19px }
  .caret { position:absolute; top:50%; right:4px; translate:0 -50%; pointer-events:none; color:var(--muted) }
  small { display:block; padding:8px }
  .dropdown-list.grid { width:306px; padding:7px }
  .grid h4 { display:flex; justify-content:space-between; align-items:center; padding:6px 8px 9px; font-size:13px; color:var(--ink) }
  .grid h4 span { font-weight:450; color:var(--muted) }
  .tiles { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:3px }
  .tiles button { padding:0; justify-content:center; height:39px; border-radius:7px; color:var(--icon) }
  .tiles button svg.marker { width:32px; height:22px; stroke-width:2.1 }
  .dropdown-trigger svg.marker, .dropdown-trigger svg.sample-line { width:23px; height:19px; stroke-width:2.1 }
  .dropdown-list button svg.sample-line { width:32px }
  .dropdown-trigger.width-control { width:48px; gap:4px }
  .width-control svg.sample-line { width:18px }
  .width-value { font-size:12px; font-variant-numeric:tabular-nums; max-width:25px; overflow:hidden }
  .marker-size { display:flex; align-items:center; gap:12px; color:var(--ink); font-size:14px; margin-top:6px; padding:9px 8px 4px; border-top:1px solid var(--separator) }
  .marker-size input { flex:1; min-width:0; accent-color:var(--accent) }
  output { min-width:42px; text-align:right; font-variant-numeric:tabular-nums }
</style>
