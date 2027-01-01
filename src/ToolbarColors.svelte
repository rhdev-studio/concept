<script lang="ts">
  import { palette, shades } from './colors'
  export let shade: number
  export let value: string
  export let label: string
  export let change: (color: string) => void
</script>

<div class="swatches" role="group" aria-label={label}>
  {#each palette as hue}
    {@const color = hue.tones[shades.indexOf(shade)]}
    <button type="button" style:background={color} title={hue.name + ' · ' + color.toUpperCase()}
      aria-label={label + ' ' + hue.name + ' ' + shade} aria-pressed={value.toLowerCase() === color}
      on:click={() => change(color)}></button>
  {/each}
</div>

<style>
  .swatches { width:232px; max-width:100%; margin:5px; gap:4px }
  .swatches button { height:auto; aspect-ratio:1; padding:0; border-radius:50% }
</style>
