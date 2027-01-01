<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import type { Engine } from './engine'
  import { center, rotated, intersects } from './model'
  import { flowSideForKey, flowSides, type FlowSide } from './flowSteps'
  import { symbols, symbolKeys, type SymbolKind } from './flowchart'
  import Icon from './Icon.svelte'

  export let engine: Engine
  let controls: HTMLDivElement
  let side: FlowSide
  let anchor: HTMLButtonElement
  let chooser: HTMLDivElement
  let closeTimer: ReturnType<typeof setTimeout>
  let sourceId: string
  let x = 0, y = 0
  let placement = ''
  $: if (controls && engine && engine.flowControls !== controls) {
    engine.flowControls = controls
    engine.render(false)
  }
  $: if (side && engine?.flowSource?.id !== sourceId) close()
  onDestroy(() => clearTimeout(closeTimer))

  function close() {
    clearTimeout(closeTimer)
    side = undefined
    if (engine?.preview) engine.previewStep()
  }
  export async function extend(key: string) {
    const source = engine.flowSource
    if (!source) return
    const direction = flowSideForKey(key, source.r)
    if (!direction) return
    const button = controls.querySelector<HTMLButtonElement>('.' + direction)
    if (!button) return
    await open(direction, button)
    if (side !== direction || !chooser) return
    const selected = symbolKeys.findIndex(kind => kind === source.kind)
    chooser.querySelectorAll('button')[selected]?.focus({preventScroll:true})
  }
  function leave() {
    clearTimeout(closeTimer)
    closeTimer = setTimeout(() => {
      if (!chooser?.contains(document.activeElement)) close()
    }, 200)
  }
  async function open(direction: FlowSide, button: HTMLButtonElement) {
    const source = engine?.flowSource
    if (!source) return
    clearTimeout(closeTimer)
    sourceId = source.id
    side = direction
    anchor = button
    engine.previewStep(direction)
    await tick()
    if (!chooser || side !== direction || !engine.preview) return
    const stage = controls.parentElement.getBoundingClientRect()
    const rect = button.getBoundingClientRect()
    const ax = rect.left + rect.width / 2 - stage.left
    const ay = rect.top + rect.height / 2 - stage.top
    const w = chooser.offsetWidth, h = chooser.offsetHeight
    const mid = engine.screen(center(source))
    const horizontal = Math.abs(ax - mid.x) > Math.abs(ay - mid.y)
    const preferred = horizontal ? (ax > mid.x ? 'east' : 'west') : (ay > mid.y ? 'south' : 'north')
    const offsetX = Math.sign(ax - mid.x) * (w / 2 - 16)
    const offsetY = Math.sign(ay - mid.y) * (h / 2 - 16)
    const options = {
      east: [ax + 42, ay - h / 2 + (horizontal ? 0 : offsetY)],
      west: [ax - 42 - w, ay - h / 2 + (horizontal ? 0 : offsetY)],
      north: [ax - w / 2 + (horizontal ? offsetX : 0), ay - 42 - h],
      south: [ax - w / 2 + (horizontal ? offsetX : 0), ay + 42],
    }
    const order = horizontal ? ['south', 'north'] : ['east', 'west']
    const ghost = rotated(engine.preview.next)
    const target = { ...engine.screen(ghost), w: ghost.w * engine.cam.z, h: ghost.h * engine.cam.z }
    const candidates = [preferred, ...order].map(key => {
      const [left, top] = options[key]
      const x = Math.max(6, Math.min(left, stage.width - w - 6))
      const y = Math.max(6, Math.min(top, stage.height - h - 6))
      const fits = key === 'east' || key === 'west' ? x === left : y === top
      return { x, y, key, fits, overlaps: intersects(target, { x, y, w, h }) }
    })
    const choice = candidates.find(c => c.fits && !c.overlaps) ?? candidates.find(c => c.fits) ?? candidates[0]
    placement = choice.key
    x = choice.x
    y = choice.y
  }
  function add(direction: FlowSide, kind?: SymbolKind) {
    engine.addStep(direction, kind)
    close()
  }
  function keys(e: KeyboardEvent) {
    if (e.key === 'Escape' && side) {
      e.preventDefault()
      e.stopPropagation()
      engine.overlay.focus({ preventScroll: true })
      close()
    }
  }
</script>

<svelte:window on:blur={close} on:resize={close} on:keydown|capture={keys} />
<div class="flow-controls" role="group" aria-label="Extend flowchart" hidden bind:this={controls}>
  {#each flowSides as direction}
    <button
      class={direction}
      aria-label={'Add connected shape · ' + direction}
      aria-expanded={side === direction}
      on:pointerenter={(e) => open(direction, e.currentTarget)}
      on:pointerleave={leave}
      on:focus={(e) => open(direction, e.currentTarget)}
      on:blur={leave}
      on:keydown={(e) => {
        if ((e.key === 'Tab' && !e.shiftKey || e.key === 'ArrowDown') && side === direction && chooser) {
          e.preventDefault()
          e.stopPropagation()
          chooser.querySelector('button')?.focus()
        }
      }}
      on:wheel|nonpassive={(e) => { close(); engine.wheel(e) }}
      on:click={() => add(direction)}><Icon name="up" size={15} weight={2.5} /></button>
  {/each}
</div>
{#if side}
  <div class={'flow-choices ' + placement} role="group" aria-label="Choose connected shape"
    style:left={x + 'px'} style:top={y + 'px'} bind:this={chooser}
    on:pointerenter={() => clearTimeout(closeTimer)}
    on:pointerleave={leave}
    on:focusin={() => clearTimeout(closeTimer)}
    on:focusout={leave}
    on:wheel|nonpassive={(e) => { close(); engine.wheel(e) }}>
    {#each symbolKeys as kind, index}
      <button class="icon" title={symbols[kind].name} aria-label={'Connect ' + symbols[kind].name}
        on:pointerenter={(e) => {
          if (chooser.contains(document.activeElement)) e.currentTarget.focus({preventScroll:true})
          engine.previewStep(side, kind)
        }}
        on:focus={() => engine.previewStep(side, kind)}
        on:keydown={(e) => {
          if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault()
            e.stopPropagation()
            if (!e.repeat) {
              engine.addStep(side, kind, true)
              close()
            }
            return
          }
          const move = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4}[e.key]
          if (move) {
            e.preventDefault()
            e.stopPropagation()
            const buttons = chooser.querySelectorAll('button')
            buttons[(index + move + buttons.length) % buttons.length].focus()
          } else if (e.key === 'Tab' && e.shiftKey && index === 0) {
            e.preventDefault()
            anchor.focus()
          }
        }}
        on:click={() => add(side, kind)}>
        <Icon name={kind} size={20} />
      </button>
    {/each}
  </div>
{/if}

<style>
  .flow-controls[hidden] + .flow-choices { display: none }
  .flow-choices {
    position: absolute;
    z-index: 5;
    display: grid;
    grid-template-columns: repeat(4, 32px);
    gap: 2px;
    padding: 5px;
    color: var(--ink);
    background: color-mix(in srgb, var(--bg) 84%, transparent);
    backdrop-filter: blur(6px);
    box-shadow: 0 0 0 1px var(--separator), var(--pop);
    border-radius: var(--island);
  }
  .flow-choices::before {
    content: '';
    position: absolute;
  }
  .east::before { inset: 0 100% 0 -30px }
  .west::before { inset: 0 -30px 0 100% }
  .south::before { inset: -30px 0 100% 0 }
  .north::before { inset: 100% 0 -30px 0 }
  .flow-choices button { width: 32px; height: 32px }
  .flow-choices button:is(:hover, :focus-visible) {
    color: var(--accent);
    background: var(--on);
  }
</style>
