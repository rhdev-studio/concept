<script lang="ts">
  import { isSymbol, symbolDetails, symbolOutline } from './flowchart'
  import { icons } from './ui'
  export let name: string
  export let size = 18
  export let fill = 'none'
  export let weight = 1.8
</script>

{#if isSymbol(name)}
  {@const h = name === 'junction' || name === 'database' || name === 'decision' ? 20 : 15}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    {fill}
    stroke="currentColor"
    stroke-width={weight}
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path
      transform={'translate(2 ' + (24 - h) / 2 + ')'}
      d={symbolOutline(name, 20, h) + symbolDetails(name, 20, h)}
    />
  </svg>
{:else}
  <svelte:component this={icons[name]} {size} strokeWidth={weight} {fill} aria-hidden="true" />
{/if}
