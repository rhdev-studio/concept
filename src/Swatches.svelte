<script lang="ts">
  import { palette, shades, paperColors, parseHex } from './colors'
  import ColorPicker from './ColorPicker.svelte'
  import Icon from './Icon.svelte'
  export let label: string
  export let value: string
  export let change: (hex: string, session?: symbol) => void
  export let shade = 500
  export let paper = false
  export let paired = false
  export let removable = true
  let expanded = false
  $: current = value.toLowerCase()
  $: hex = current === 'none' ? '' : current.toUpperCase()
  function apply(input: HTMLInputElement) {
    const v = parseHex(input.value)
    input.value = v?.toUpperCase() ?? hex
    if (v) change(v)
  }
</script>

<div class="swatch-field" class:paired role="group" aria-label={label}>
  <div class="row color-head">
    <label for={'hex-' + label}>{label}</label><span class="spacer"></span>
    <input
      class="hex"
      id={'hex-' + label}
      aria-label={label + ' HEX'}
      placeholder="None"
      maxlength="7"
      value={hex}
      on:change={(e) => apply(e.currentTarget)}
      on:keydown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
    />
    {#if label === 'Color'}
      <input type="color" aria-label="Brush color" value={current} on:change={(e) => change(e.currentTarget.value)} />
    {:else}
      <ColorPicker {label} value={current} {change} {removable} />
    {/if}
    <button
      type="button"
      class="expand-colors"
      aria-expanded={expanded}
      aria-label={'More ' + label.toLowerCase() + ' shades'}
      title="All shades"
      on:click={() => (expanded = !expanded)}
    >
      <Icon name={expanded ? 'up' : 'down'} size={14} />
    </button>
  </div>
  {#if !paired || expanded}
    <div class="swatches">
      {#if paper}
        {#each paperColors as [name, v]}
          <button
            type="button"
            style:background={v}
            title={name + ' · ' + v.toUpperCase()}
            aria-label={label + ' ' + name}
            aria-pressed={current === v}
            on:click={() => change(v)}
          ></button>
        {/each}
      {/if}
      {#each expanded ? shades : paper ? [] : [shade] as level}
        {#each palette as hue}
          {@const v = hue.tones[shades.indexOf(level)]}
          <button
            type="button"
            style:background={v}
            title={hue.name + ' ' + level + ' · ' + v.toUpperCase()}
            aria-label={label + ' ' + hue.name + ' ' + level}
            aria-pressed={current === v}
            on:click={() => change(v)}
          ></button>
        {/each}
      {/each}
    </div>
  {/if}
  {#if expanded}
    <div class="row color-extras">
      {#each ['#ffffff', '#000000'] as v}
        <button
          type="button"
          style:background={v}
          aria-label={label + (v === '#ffffff' ? ' white' : ' black')}
          aria-pressed={current === v}
          on:click={() => change(v)}
        ></button>
      {/each}
      {#if removable}<button
          type="button"
          class="clear-color"
          aria-label={'Remove ' + label.toLowerCase()}
          on:click={() => change('none')}>Transparent</button
        >{/if}
    </div>
  {/if}
</div>
