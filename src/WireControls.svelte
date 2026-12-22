<script lang="ts">
  import { onDestroy } from 'svelte'
  import { tipStyles, tips, type Item } from './model'
  import type { Engine } from './engine'
  export let engine: Engine
  export let item: Item
  let bar: HTMLDivElement
  $: if (bar && engine.wireControls !== bar) {
    engine.wireControls = bar
    engine.render(false)
  }
  onDestroy(() => {
    if (engine?.wireControls === bar) engine.wireControls = undefined
  })
  const marks = {
    None: '', Arrow: 'M15 7L21 12L15 17', Triangle: 'M13 7L21 12L13 17Z',
    Circle: 'M21 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0', Dot: 'M21 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0',
    Bar: 'M21 6V18', Diamond: 'M11 12L16 7L21 12L16 17Z',
  }
  $: shape = item.route === 'Curve' ? 'Curved' : item.corner || 'Sharp'
</script>

<div class="wire-bar" role="toolbar" aria-label="Connector options" bind:this={bar} hidden>
  <button title="Dashed line" aria-label="Dashed line" aria-pressed={!!item.dash} on:click={() => engine.patch({ dash: !item.dash })}>
    <svg viewBox="0 0 24 24"><path d="M3 8H21M3 16H7M11 16H14M18 16H21"/></svg>
  </button>
  {#each ['Start', 'End'] as name, i}
    {@const tip = tips(item)[i]}
    <label title={name + ' point · ' + tip}>
      <svg viewBox="0 0 24 24" style:transform={i ? '' : 'scaleX(-1)'}>
        <path d={tip === 'Circle' || tip === 'Dot' ? 'M3 12H13' : 'M3 12H21'}/>
        <path d={marks[tip]} fill={['Dot','Triangle','Diamond'].includes(tip) ? 'currentColor' : 'none'}/>
      </svg>
      <select aria-label={name + ' point'} value={tip} on:change={e => engine.patch({ [i ? 'endTip' : 'startTip']: e.currentTarget.value })}>
        {#each tipStyles as option}<option>{option}</option>{/each}
      </select>
    </label>
  {/each}
  <label title={'Corners · ' + shape}>
    <svg viewBox="0 0 24 24"><path d={shape === 'Curved' ? 'M4 20Q4 4 20 4' : shape === 'Rounded' ? 'M4 20V10Q4 4 10 4H20' : 'M4 20V4H20'}/></svg>
    <select aria-label="Connector corners" value={shape} on:change={e => engine.patch({ route: 'Elbow', corner: e.currentTarget.value })}>
      <option>Sharp</option><option>Rounded</option><option>Curved</option>
    </select>
  </label>
  <button title="Edit label" aria-label="Edit label" on:click={() => engine.editText(item)}>
    <svg viewBox="0 0 24 24"><path d="M4 20L11 4H13L20 20M7 14H17"/></svg>
  </button>
</div>

<style>
  .wire-bar:not([hidden]) {
    display: flex;
    position: absolute;
    top: 0;
    left: 0;
    z-index: 4;
    padding: 4px;
    background: var(--bg);
    color: var(--icon);
    border-radius: var(--island);
    box-shadow: 0 0 0 1px var(--separator), var(--elevation);
  }
  label, button {
    position: relative;
    display: grid;
    place-items: center;
    width: 33px;
    height: 31px;
    border-radius: 6px;
  }
  label:hover, label:focus-within, button:hover { background: var(--hover) }
  button[aria-pressed=true] { background: var(--on); color: var(--accent) }
  select { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer }
  svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round }
</style>
