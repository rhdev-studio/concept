<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import Icon from './Icon.svelte'
  import { fromHSV, toHSV, parseHex, palette, colorPairs } from './colors'

  export let presets = false
  let quick = false
  export let value: string
  export let label: string
  export let removable: boolean
  export let change: (hex: string, session?: symbol) => void

  let trigger: HTMLButtonElement
  let panel: HTMLDialogElement
  let field: HTMLInputElement
  let h = 0, s = 0, v = 1
  let mode = 'Swatches'
  let session: symbol
  let feedback = ''
  let timer: ReturnType<typeof setTimeout>
  $: hex = value === 'none' ? '' : value.toUpperCase()
  const clamp = (n: number) => Math.min(1, Math.max(0, n))
  onDestroy(() => clearTimeout(timer))

  function position() {
    if (!panel?.open) return
    const anchor = trigger.getBoundingClientRect()
    const aside = trigger.closest('aside')
    if (!aside) {
      const left = anchor.left + (anchor.width - panel.offsetWidth) / 2
      const top = anchor.bottom + panel.offsetHeight + 14 < innerHeight ? anchor.bottom + 8 : anchor.top - panel.offsetHeight - 8
      panel.style.left = Math.max(8, Math.min(left, innerWidth - panel.offsetWidth - 8)) + 'px'
      panel.style.top = Math.max(8, top) + 'px'
      return
    }
    const edge = aside.getBoundingClientRect().left
    const x = edge - panel.offsetWidth - 8
    const y = anchor.top - panel.offsetHeight / 2 + anchor.height / 2
    panel.style.left = (x > 8 ? x : (innerWidth - panel.offsetWidth) / 2) + 'px'
    panel.style.top = Math.max(8, Math.min(y, innerHeight - panel.offsetHeight - 8)) + 'px'
  }

  async function custom() {
    quick = false
    await tick()
    position()
    field.focus({preventScroll:true})
    field.select()
  }
  async function open() {
    quick = presets
    await tick()
    mode = 'Swatches'
    feedback = ''
    setColor(value)
    panel.showModal()
    position()
  }

  function setColor(color: string) {
    const parsed = parseHex(color)
    ;({ h, s, v } = toHSV(parsed ?? '#ffffff', h))
    field.value = parsed?.toUpperCase() ?? ''
    if (color !== value) change(color)
  }

  function apply() {
    const color = parseHex(field.value)
    if (color) setColor(color)
    else field.value = hex
  }

  function update() {
    feedback = ''
    const color = fromHSV(h, s, v)
    if (color !== value) change(color, session)
  }

  function point(e: PointerEvent & { currentTarget: HTMLElement }) {
    const pad = e.currentTarget
    if (e.type === 'pointerdown') {
      if (!e.isPrimary || e.button !== 0) return
      pad.focus({ preventScroll: true })
      pad.setPointerCapture(e.pointerId)
      session = Symbol()
    } else if (!pad.hasPointerCapture(e.pointerId)) return
    const box = pad.getBoundingClientRect()
    s = clamp((e.clientX - box.left) / box.width)
    v = clamp(1 - (e.clientY - box.top) / box.height)
    update()
  }

  function adjust(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.1 : 0.01
    if (e.key === 'ArrowLeft') s = clamp(s - step)
    else if (e.key === 'ArrowRight') s = clamp(s + step)
    else if (e.key === 'ArrowUp') v = clamp(v + step)
    else if (e.key === 'ArrowDown') v = clamp(v - step)
    else return
    e.preventDefault()
    if (!e.repeat) session = Symbol()
    update()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(hex)
      feedback = 'Copied'
    } catch {
      field.focus()
      field.select()
      feedback = 'Copy manually'
    }
    clearTimeout(timer)
    timer = setTimeout(() => feedback = '', 1600)
  }
</script>

<svelte:window on:resize={position} />
<button type="button" class="sample" class:transparent={!hex} bind:this={trigger}
  style:background-color={hex || 'var(--sub)'} aria-label={label + ' color'}
  title={'Pick ' + label.toLowerCase() + ' color'} aria-haspopup="dialog" on:click={open}></button>
<dialog bind:this={panel} aria-label={label + ' color picker'}
  on:keydown|stopPropagation
  on:pointerdown={(e) => { if (e.target === panel) panel.close() }}>
  {#if quick}
    <div class="stroke-presets">
      <div class="swatches color-pairs" role="group" aria-label={label === 'Text' ? 'Text colors' : 'Stroke colors'}>
        {#each colorPairs as pair}
          <button type="button" style:--preset-fill={pair.fill} style:--preset-stroke={pair.color}
            title={pair.name + ' · ' + pair.color.toUpperCase()} aria-label={pair.name + (label === 'Text' ? ' text' : ' stroke')}
            aria-pressed={pair.color.toUpperCase() === hex}
            on:click={() => { change(pair.color); panel.close() }}></button>
        {/each}
      </div>
      <button type="button" class="custom" on:click={custom}><span></span>Custom color</button>
    </div>
  {/if}
  <div class="body" hidden={quick}>
    {#if mode === 'Picker'}
      <div class="pad" style:--hue={'hsl(' + h + ' 100% 50%)'}
        role="slider" tabindex="0" aria-label="Saturation and brightness"
        aria-valuenow={Math.round(s * 100)}
        aria-valuetext={Math.round(s * 100) + '% saturation, ' + Math.round(v * 100) + '% brightness'}
        title="Left / right for saturation, up / down for brightness"
        on:keydown={adjust} on:pointerdown={point} on:pointermove={point}>
        <span class="marker" style:left={s * 100 + '%'} style:top={(1-v) * 100 + '%'}></span>
      </div>
      <input type="range" class="hue" aria-label="Hue" min="0" max="360" step="1" value={h}
        style:--hue={'hsl(' + h + ' 100% 50%)'}
        on:pointerdown={() => session = Symbol()}
        on:keydown={(e) => { if (!e.repeat) session = Symbol() }}
        on:input={(e) => { h = e.currentTarget.valueAsNumber; update() }} />
    {:else}
      <div class="tones">
        {#each palette as hue}
          <div>
            {#each hue.tones as color}
              <button style:background={color} aria-label={color} title={color.toUpperCase()}
                aria-pressed={color === value} on:click={() => setColor(color)}></button>
            {/each}
          </div>
        {/each}
      </div>
    {/if}
    <div class="entry">
      <input type="text" bind:this={field} value={hex} placeholder="None" maxlength="7"
        aria-label={label + ' hex code'} spellcheck="false" on:change={apply}
        on:keydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); panel.close() } }} />
      <span class="sample" class:transparent={!hex} style:background-color={hex || 'var(--sub)'}></span>
    </div>
    <div class="row picker-actions">
      <div class="color-mode" role="group" aria-label="Color mode">
        {#each ['Swatches', 'Picker'] as option}
          <button type="button" aria-pressed={mode === option} on:click={() => mode = option}>
            <Icon name={option === 'Swatches' ? 'tiles' : 'pipette'} size={13} />{option}
          </button>
        {/each}
      </div>
      <span class="spacer"></span>
      <span class="feedback" aria-live="polite">{feedback}</span>
      {#if removable && !feedback}
        <button class="icon" title="Transparent" aria-label="Transparent" on:click={() => setColor('none')}>
          <span class="sample transparent"></span>
        </button>
      {/if}
      <button class="icon" title="Copy HEX" aria-label="Copy HEX" disabled={!hex} on:click={copy}>
        <Icon name={feedback === 'Copied' ? 'check' : 'copy'} size={16} />
      </button>
    </div>
  </div>
</dialog>

<style>
  .sample {
    display: block;
    width: 24px;
    height: 24px;
    border-radius: 6px;
    box-shadow: inset 0 0 0 1px #80809050;
    flex: none;
  }
  button.sample { margin: 0 3px }
  .sample.transparent { background: linear-gradient(135deg, transparent 46%, #ed5265 47% 53%, transparent 54%) }
  dialog {
    position: fixed;
    inset: auto;
    padding: 0;
    margin: 0;
    border: 0;
    border-radius: 12px;
    color: var(--ink);
    background: var(--bg);
    width: min(264px, calc(100vw - 16px));
    max-height: calc(100dvh - 16px);
    box-shadow: 0 0 0 1px var(--separator), var(--pop);
  }
  dialog::backdrop { background: transparent }
  .stroke-presets { padding: 10px }
  .stroke-presets .color-pairs { margin: 0 0 8px }
  .custom { display:flex; gap:9px; align-items:center; width:100%; padding:8px; border-radius:6px; color:var(--ink); background:var(--sub) }
  .custom:hover { background:var(--hover) }
  .custom span { width:16px; height:16px; border-radius:50%; background:conic-gradient(#ef5350,#ffd54f,#56c596,#42a5f5,#ab64ee,#ef5350) }
  .body { padding: 14px 14px 0 }
  .pad, .tones {
    height: 144px;
    border-radius: 8px;
    position: relative;
  }
  .pad {
    touch-action: none;
    cursor: crosshair;
    background: linear-gradient(transparent, black), linear-gradient(90deg, white, var(--hue));
    box-shadow: inset 0 0 0 1px #80809036;
  }
  .marker {
    position: absolute;
    pointer-events: none;
    transform: translate(-50%, -50%);
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 3px solid white;
    box-shadow: 0 1px 4px #0006, inset 0 0 0 1px #0002;
  }
  .pad:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px }
  input.hue {
    display: block;
    appearance: none;
    width: 100%;
    margin: 14px 0;
    height: 22px;
    background: linear-gradient(90deg, red, #ff0, lime, cyan, blue, #f0f, red);
    border-block: 6px solid var(--bg);
    border-radius: 5px / 11px;
    background-clip: padding-box;
  }
  input.hue::-webkit-slider-thumb {
    appearance: none;
    box-sizing: border-box;
    width: 19px;
    height: 19px;
    border: 4px solid white;
    background: var(--hue);
    border-radius: 50%;
    box-shadow: 0 1px 4px #0005;
  }
  input.hue::-moz-range-thumb {
    appearance: none;
    box-sizing: border-box;
    width: 19px;
    height: 19px;
    border: 4px solid white;
    background: var(--hue);
    border-radius: 50%;
    box-shadow: 0 1px 4px #0005;
  }
  .entry { position: relative }
  .entry input {
    width: 100%;
    height: 36px;
    background: transparent;
    border: 1px solid var(--separator);
    padding: 0 40px 0 10px;
    font: 14px ui-monospace, monospace;
  }
  .entry span { position: absolute; right: 6px; top: 6px; pointer-events: none }
  .color-mode { display:flex; padding:3px; background:var(--sub); border-radius:8px; gap:2px }
  .color-mode button { display:flex; align-items:center; gap:4px; padding:0 6px; height:26px; border-radius:5px; color:var(--muted); font-size:11px }
  .color-mode button:hover { color:var(--ink) }
  .color-mode button[aria-pressed=true] { background:var(--bg); color:var(--ink); box-shadow:0 1px 3px #0002 }
  .row.picker-actions { gap:2px; padding-inline:6px }
  .picker-actions {
    border-top: 1px solid var(--separator);
    margin: 14px -14px 0;
    padding: 6px 10px;
    font-size: 12px;
  }

  .feedback:not(:empty) { position:absolute; bottom:52px; right:15px; background:var(--bg); padding:3px 6px; border-radius:5px }
  .picker-actions .sample { width: 16px; height: 16px; border-radius: 4px }
  .tones { display: flex; gap: 3px; height: 194px; padding-bottom: 12px }
  .tones div { display: grid; flex: 1; gap: 2px }
  .tones button { border-radius: 3px }
  .tones button[aria-pressed=true] { outline: 2px solid var(--accent); outline-offset: 1px }
</style>
