<script lang="ts">
  export let compact = false
  export let rounded: boolean
  export let toggle: () => void
</script>

<button type="button" class:compact aria-pressed={rounded} aria-label="Rounded label background"
  title={rounded ? 'Switch to plain label' : 'Switch to rounded label'} on:click={toggle}>
  <svg viewBox="0 0 28 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M1 11H5M23 11H27M10 15L14 6L18 15M12 12H16"/>
    {#if rounded}<rect x="4.5" y="2.5" width="19" height="17" rx="8.5" stroke-width="1.4"/>{/if}
  </svg>
  {#if !compact}{rounded ? 'Rounded' : 'Plain'}{/if}
</button>

<style>
  button { width:145px; height:var(--field-height); background:var(--sub); gap:7px; justify-content:flex-start; padding:0 var(--field-padding); border-radius:var(--radius); font-weight:400 }
  button.compact { width:33px; height:31px; background:transparent; justify-content:center; padding:0 }
  button:hover { background:var(--hover) }
  button.compact[aria-pressed=true] { background:var(--on); color:var(--accent) }
  svg { width:21px; height:20px }
</style>
