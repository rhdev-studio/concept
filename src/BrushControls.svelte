<script lang="ts">
  import ColorPicker from './ColorPicker.svelte'
  import ToolbarColors from './ToolbarColors.svelte'
  import { brushStops, snapBrushWidth, type BrushStyle } from './brushStyle'

  export let brush: BrushStyle
  export let update: (patch: Partial<BrushStyle>) => void
  let keyboard = false
  function slide(input: HTMLInputElement) {
    const sw = keyboard ? input.valueAsNumber : snapBrushWidth(input.valueAsNumber)
    input.value = String(sw)
    update({sw})
  }
</script>

<div class="quick drawing" role="toolbar" aria-label="Drawing options">
  <div class="colors">
    <ToolbarColors shade={500} label="Brush color" value={brush.color} change={color => update({color})} />
    <ColorPicker label="Brush" value={brush.color} removable={false} change={color => update({color})} />
  </div>
  <div class="width">
    <div class="track">
      <input type="range" aria-label="Brush width" aria-valuetext={brush.sw + ' px'}
        min="1" max="56" step=".5" value={brush.sw}
        on:keydown={() => keyboard = true} on:pointerdown={() => keyboard = false}
        on:input={e => slide(e.currentTarget)} />
      <div class="marks">
        {#each brushStops as stop}
          <button style:left={(stop-1)/55*100 + '%'} aria-label={'Set width to ' + stop + ' px'}
            aria-pressed={brush.sw === stop} on:click={() => update({sw:stop})}>{stop}</button>
        {/each}
        <small>56</small>
      </div>
    </div>
    <output>{brush.sw} px</output>
  </div>
</div>

<style>
  .quick.drawing { display:flex; flex-wrap:wrap; align-items:center; justify-content:center;
    width:max-content; max-width:calc(100% - 12px); gap:6px; padding:5px 9px }
  .colors,.width { display:flex; align-items:center; gap:5px; max-width:100% }
  .width { padding-left:10px; border-left:1px solid var(--separator) }
  .track { width: min(250px, 58vw) }
  .track input { display:block; width:100%; margin:0; height:18px; accent-color:var(--accent) }
  .marks { position:relative; margin:0 8px; height:17px; color:var(--muted); font-size:10px }
  .marks button,.marks small { position:absolute; transform:translateX(-50%); font:inherit; color:inherit; padding:0; height:17px; min-width:17px; border-radius:4px; display:grid; place-items:center }
  .marks small { left:100% }
  .marks button:hover,.marks button[aria-pressed=true] { background:var(--on); color:var(--accent) }
  output { width:49px; text-align:center; font-size:12px; font-variant-numeric:tabular-nums }
</style>
