<script lang="ts">
  import { selectValues } from './selectValues'
  import { colorPairs } from './colors'
  import ToolbarColors from './ToolbarColors.svelte'
  import ColorPicker from './ColorPicker.svelte'
  import { patterns, patternName, patternValue, widths } from './lineStyles'
  import { ArrowLeftRight } from '@lucide/svelte'
  import LabelToggle from './LabelToggle.svelte'
  import Dropdown from './Dropdown.svelte'
  import { onDestroy } from 'svelte'
  import { labelInk, surfaceDark } from './render'
  import { tipStyles, tips, type Item, typefaces, type Typography } from './model'
  import type { Engine } from './engine'
  export let engine: Engine
  export let item: Item
  let bar: HTMLDivElement
  function confirmNumber(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.isComposing || !(e.target instanceof HTMLInputElement) || e.target.type !== 'number') return
    e.preventDefault()
    e.stopPropagation()
    e.target.blur()
    engine.overlay.focus({preventScroll:true})
  }
  $: if (bar && engine.selectionControls !== bar) {
    engine.selectionControls = bar
    engine.render(false)
  }
  onDestroy(() => {
    if (engine?.selectionControls === bar) engine.selectionControls = undefined
  })
  $: shape = item.route === 'Curve' ? 'Curved' : item.corner || 'Sharp'
</script>

<div class="wire-bar" role="toolbar" aria-label={item.a ? 'Connector options' : ({text:'Text options', note:'Sticky note options', frame:'Frame options', entity:'Table options'}[item.kind] ?? 'Shape options')} bind:this={bar} on:keydown={confirmNumber} use:selectValues hidden>
  {#if item.kind === 'text'}
    {@const family = item.typography ?? engine.page.typography ?? 'Sans-serif'}
    <Dropdown label="Typography" value={family} options={typefaces} preview="font"
      choose={v => engine.patch({typography:v === engine.page.typography ? undefined : v as Typography})} />
    <label title="Font size">
      <input aria-label="Font size" type="number" min="6" max="300" value={item.font}
        on:change={e => engine.patch({font:Math.min(300,Math.max(6,Number(e.currentTarget.value)))})} />
    </label>
    <Dropdown label="Weight" value={String(item.weight)} options={['400','450','500','600','650','700']}
      preview="weight" {family} choose={v => engine.patch({weight:Number(v)})} />
    <i></i>
    <ColorPicker presets label="Text" removable={false}
      value={labelInk(item, surfaceDark(item, engine.scene.map, engine.darkPaper))}
      change={(ink, session) => engine.patch({ink, customInk:true}, session)} />
  {:else if item.kind === 'note'}
    <ToolbarColors shade={200} label="Sticky note fill" value={item.fill}
      change={fill => engine.patch({fill, color:'none', sw:0})} />
  {:else if !item.a}
    <div class="swatches color-pairs" role="group" aria-label="Fill and stroke">
      {#each colorPairs as pair}
        <button
          type="button"
          style:--preset-fill={pair.fill}
          style:--preset-stroke={pair.color}
          title={pair.name + ' · Fill ' + pair.fill.toUpperCase() + ' · Stroke ' + pair.color.toUpperCase()}
          aria-label={pair.name + ' fill and stroke'}
          aria-pressed={item.fill === pair.fill && item.color === pair.color && !!item.sw}
          on:click={() => engine.patch({ fill: pair.fill, color: pair.color })}
        ></button>
      {/each}
    </div>
    <i></i>
    <label title="Stroke width">
      <svg viewBox="0 0 24 24"><path d="M3 5H21M3 11H21M3 12H21M3 17H21M3 18H21M3 19H21"/></svg>
      <input aria-label="Stroke width" type="number" min="0" step=".5" value={item.sw}
        on:change={e => engine.patch({sw:Math.max(0,Number(e.currentTarget.value))})} />
    </label>
    {#if ['rect', 'rounded', 'frame', 'entity'].includes(item.kind)}
      <i></i>
      <label title="Corner radius">
        <svg viewBox="0 0 24 24"><path d="M4 20V12Q4 4 12 4H20"/></svg>
        <input aria-label="Corner radius" type="number" min="0" value={item.radius}
          on:change={e => engine.patch({radius:Math.max(0,Number(e.currentTarget.value))})} />
      </label>
    {/if}
  {:else}
  <ColorPicker presets label="Connector stroke" value={item.color} removable={false}
    change={(color, session) => engine.patch({color}, session)} />
  <Dropdown compact label="Stroke width" preview="width" value={String(item.sw)}
    options={widths.includes(String(item.sw)) ? widths : [...widths, String(item.sw)].sort((a,b) => +a - +b)}
    display={v => v + ' px'} choose={v => engine.patch({sw:+v})} />
  <Dropdown compact label="Line style" preview="pattern" value={patternName(item.dash)} options={patterns}
    choose={v => engine.patch({dash:patternValue(v)})} />
  <i></i>
  {#each ['Start', 'End'] as name, i}
    {@const tip = tips(item)[i]}
    {#if i === 1}
      <button title="Swap start and end markers" aria-label="Swap start and end markers" on:click={() => engine.swapMarkers()}><ArrowLeftRight size={16}/></button>
    {/if}
    <Dropdown compact preview="markers" size={i ? item.endSize : item.startSize}
      resizeMarker={size => engine.patch({[i ? 'endSize' : 'startSize']:size})} label={name} value={tip} options={tipStyles}
      choose={v => engine.patch({ [i ? 'endTip' : 'startTip']: v })}/>
  {/each}
  <Dropdown compact label="Corners" value={shape} options={['Sharp','Rounded','Curved']}
    choose={v => engine.patch({ route: 'Elbow', corner: v })}/>
  <i></i>
  <LabelToggle compact rounded={!!item.labelPill} toggle={() => engine.patch({labelPill:!item.labelPill})}/>
  <button title="Edit label" aria-label="Edit label" on:click={() => engine.editText(item)}>
    <svg viewBox="0 0 24 24"><path d="M4 7V4H20V7M12 4V20M8 20H16"/></svg>
  </button>
  {/if}
</div>

<style>
  .wire-bar:not([hidden]) {
    display: flex;
    align-items: center;
    max-width: calc(100% - 12px);
    flex-wrap: wrap;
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
  .wire-bar > :global(.dropdown-trigger:not(.compact)) { height:30px; padding:0 7px; gap:5px; font-size:12px }
  .wire-bar .color-pairs { width:246px; max-width:100%; margin:0 3px; gap:3px }
  .color-pairs button { padding:0; width:100%; height:30px }
  label { display:flex; align-items:center; gap:4px; padding:0 3px; height:31px }
  label input { width:48px; padding:4px; border-radius:5px; background:var(--sub); color:var(--ink); font-size:12px }
  i { height:18px; width:1px; margin:0 4px; background:var(--separator) }
  .wire-bar :global(.sample) { width:20px; height:20px; margin:0 7px; border-radius:50%; box-shadow:0 0 0 1px var(--separator), inset 0 0 0 1px #8884 }
  .wire-bar > button {
    position: relative;
    display: grid;
    place-items: center;
    width: 33px;
    height: 31px;
    border-radius: 6px;
  }
  .wire-bar > button:hover { background: var(--hover) }
  .wire-bar > button[aria-pressed=true] { background: var(--on); color: var(--accent) }
  svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round }
</style>
