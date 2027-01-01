<script lang="ts">
  import { patterns, patternName, patternValue } from './lineStyles'
  import { ArrowLeftRight } from '@lucide/svelte'
  import LabelToggle from './LabelToggle.svelte'
  import Dropdown from './Dropdown.svelte'
  import {
    AlignStartVertical, AlignCenterVertical, AlignEndVertical,
    AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal,
    AlignHorizontalSpaceBetween, AlignVerticalSpaceBetween, List, ListOrdered,
  } from '@lucide/svelte'
  import { arrangementUnits } from './arrange'
  import { layoutName, topicBoxes } from './mind'
  import { gridDivisions, paperColor, gridColor } from './grid'
  import { cardColors, cardTone, stackCards, isBoardItem, parseLabels, linkedPreview } from './cards'
  import { tableLinks, cardinalities } from './database'
  import { selectValues } from './selectValues'
  import { palette, shades } from './colors'
  import { labelInk, surfaceDark } from './render'
  import ColorPicker from './ColorPicker.svelte'
  import Swatches from './Swatches.svelte'
  import { isSymbol, symbolKeys, symbols } from './flowchart'
  import Icon from './Icon.svelte'
  import { tools, titleCase } from './ui'
  import {
    type Typography,
    fontStack,
    typefaces,
    shapes,
    tips,
    tipStyles,
    isRelation,
    connectorEnd,
    layouts,
    backgrounds,
    uid,
    ancestor,
    type Item,
  } from './model'
  import type { Engine } from './engine'
  export let engine: Engine
  export let change: () => void
  export let saveTemplate: () => void
  $: list = engine?.selected || []
  const alignment = [
    ['x', 'start', 'Align left', AlignStartVertical],
    ['x', 'center', 'Align horizontal centers', AlignCenterVertical],
    ['x', 'end', 'Align right', AlignEndVertical],
    ['y', 'start', 'Align top', AlignStartHorizontal],
    ['y', 'center', 'Align vertical centers', AlignCenterHorizontal],
    ['y', 'end', 'Align bottom', AlignEndHorizontal],
  ] as const
  const distribution = [
    ['x', 'Distribute horizontal spacing', AlignHorizontalSpaceBetween],
    ['y', 'Distribute vertical spacing', AlignVerticalSpaceBetween],
  ] as const
  const lists = [['bullet', 'Bulleted list', List], ['number', 'Numbered list', ListOrdered]] as const
  $: arrangeCount = list.length > 1 ? arrangementUnits(list, engine.scene.map).length : 0
  $: canList = list.every(item => !item.icon && (item.kind === 'text' || item.kind === 'note' ||
    shapes.includes(item.kind) || isSymbol(item.kind)))
  $: o = list[0]
  $: p = engine.page
  $: pageStyle = p.typography ?? 'Sans-serif'
  $: textStyle = o?.typography ?? pageStyle
  function setPageStyle(style: string) {
    engine.setTypography(style as Typography)
    engine = engine
  }
  $: brush = engine.brush
  $: root =
    o?.kind === 'mind' ? ancestor(o, { byId: engine.scene.map, children: engine.scene.children }) : null
  function finishField(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      e.stopPropagation()
      ;(e.currentTarget as HTMLInputElement).blur()
      engine.overlay.focus({ preventScroll: true })
    }
  }
  const num = (e: Event) => Number((e.target as HTMLInputElement).value)
  const val = (e: Event) => (e.target as HTMLInputElement).value
  const patch = (v: Partial<Item>) => engine.patch(v)
  function color(key: string, v: string, session?: symbol) {
    if (brush) {
      engine.updateBrush({color:v})
    } else engine.patch({ [key]: v }, session)
  }
  const layoutIcons = {
    Balanced: 'M10 9H6V4H1 M6 9V15H1 M16 9H20V4H25 M20 9V15H25 M10 7H16V11H10Z',
    'Right tree': 'M1 7H8V11H1Z M8 9H14V3H24 M14 9H24 M14 9V15H24',
    'Left tree': 'M17 7H24V11H17Z M17 9H11V3H1 M11 9H1 M11 9V15H1',
    'Org chart': 'M9 1H17V5H9Z M13 5V9H3V13 M13 9H23V13 M13 9V13 M1 15H5 M11 15H15 M21 15H25',
    'Tree chart': 'M1 2H13 M4 2V9H17 M9 9V16H23',
    Timeline: 'M1 9H25 M5 9V3H10 M13 9V15H18 M21 9V3H25',
    'Tree table': 'M1 2H25V16H1Z M8 2V16 M16 2V16 M8 9H25 M16 5.5H25 M16 12.5H25',
  }
</script>

<aside id="properties" class="inspector" aria-label="Properties" use:selectValues>
  <div class="inspector-title row">
    <strong
      >{o
        ? list.length > 1
          ? list.length + ' objects'
          : isBoardItem(o)
            ? titleCase(o.kind)
            : tools[o.kind]?.[0] || 'Stroke'
        : brush
          ? tools[engine.tool][0]
          : 'Page settings'}</strong
    >
  </div>
  <div class="inspector-body">
    {#if !o && !brush}
      <section>
        <h4>Canvas</h4>
        <label
          >Background<Dropdown label="Background" value={p.bg} options={backgrounds} preview="paper" choose={v => {p.bg = v; queueMicrotask(change)}} /></label
        >
        <div class="swatches color-pairs" role="group" aria-label="Page and grid colors">
          {#each palette as hue}
            {@const paper = hue.tones[shades.indexOf(900)]}
            {@const grid = hue.tones[shades.indexOf(400)]}
            <button type="button" style:--preset-fill={paper} style:--preset-stroke={grid}
              title={hue.name + ' · Page ' + paper.toUpperCase() + ' · Grid ' + grid.toUpperCase()}
              aria-label={hue.name + ' page and grid'} aria-pressed={p.paper === paper && p.gridColor === grid}
              on:click={() => { p.paper = paper; p.gridColor = grid; change() }}></button>
          {/each}
        </div>
        {#each ['Page', 'Grid'] as label}
          {@const isPage = label === 'Page'}
          {@const value = isPage ? paperColor(p, engine.dark) : gridColor(p, engine.dark)}
          <div class="row canvas-color">
            <span>{label} color</span><span class="spacer"></span>
            <ColorPicker {label} {value} removable={false}
              change={(hex) => {
                if (isPage) p.paper = hex
                else p.gridColor = hex
                change()
              }} />
            <button class="icon" title={'Reset ' + label.toLowerCase() + ' color'}
              on:click={() => {
                if (isPage) p.paper = 'auto'
                else p.gridColor = undefined
                change()
              }}><Icon name="reset" size={15} /></button>
          </div>
        {/each}
        <label
          >Grid spacing<input
            type="number"
            min="4"
            max="500"
            value={p.gap}
            on:change={(e) => {
              p.gap = Math.min(500, Math.max(4, num(e)))
              change()
            }}
          /></label
        >
        {#if p.bg !== 'Blank'}
          <label>
            Grid divisions
            <input
              type="number"
              min="1"
              max="20"
              step="1"
              aria-describedby="division-help"
              value={gridDivisions(p.divisions)}
              on:input={(e) => {
                const n = e.currentTarget.valueAsNumber
                if (!Number.isInteger(n) || n < 1 || n > 20) return
                p.divisions = n
                change()
              }}
              on:change={(e) => {
                const n = e.currentTarget.valueAsNumber
                const next = gridDivisions(Number.isFinite(n) ? n : p.divisions)
                e.currentTarget.value = String(next)
                if (p.divisions !== next) {
                  p.divisions = next
                  change()
                }
              }}
              on:keydown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          <small id="division-help">
            {#if p.bg === 'Dots'}Use Squares for blueprint lines.
            {:else}Use 5 for blueprints, 1 for a uniform grid.{/if}
          </small>
        {/if}
        <label
          >Typography
          <Dropdown label="Typography" value={pageStyle} options={typefaces} preview="font" choose={setPageStyle} />
        </label>
      </section>
      <section>
        <h4>Snapping</h4>
        <label
          >Snap to objects<input
            type="checkbox"
            bind:checked={engine.objectSnap}
            on:change={() => queueMicrotask(change)}
          /></label
        >
        <label
          >Snap to grid<input
            type="checkbox"
            bind:checked={engine.gridSnap}
            on:change={() => queueMicrotask(change)}
          /></label
        >
      </section>
      <section>
        <button class="btn full" on:click={saveTemplate}
          ><Icon name="templates" size={16} />Save page as template</button
        >
      </section>
    {:else if brush}
      <section>
        <h4>Drawing</h4>
        <label>Width<input type="range" min="1" max="56" step=".5" value={brush.sw} on:input={e => engine.updateBrush({sw:e.currentTarget.valueAsNumber})} />{brush.sw}</label>
        <label
          >Opacity<input type="range" min=".05" max="1" step=".05" value={brush.alpha} on:input={e => engine.updateBrush({alpha:e.currentTarget.valueAsNumber})} />{Math.round(
            brush.alpha * 100,
          )}%</label
        >
        <label>Smoothing<input type="range" min="0" max="1" step=".05" value={brush.smooth} on:input={e => engine.updateBrush({smooth:e.currentTarget.valueAsNumber})} /></label>
        <label>Pen pressure<input type="checkbox" checked={brush.pressure} on:change={e => engine.updateBrush({pressure:e.currentTarget.checked})} /></label>
        <Swatches paired label="Color" value={brush.color} change={(v, session) => color('color', v, session)} removable={false} />
      </section>
    {:else}
      {#if !o.lock}
        {#if list.length === 1 && isBoardItem(o)}
          {@const owner = engine.scene.map.get(o.stackId)}
          {@const palette = cardTone(o, owner)}
          {@const surface = o.kind === 'stack' ? (engine.dark ? palette.stackDark : palette.stackLight) : (engine.dark ? palette.dark : palette.light)}
          <section class="board-fields">
            <h4><label for="board-title">{o.kind === 'stack' ? 'Stack name' : 'Title'}</label></h4>
            <input
              id="board-title"
              class="full"
              type="text"
              value={o.label}
              on:keydown={finishField}
              on:change={(e) => {
                patch({ label: val(e) })
                e.currentTarget.value = engine.selected[0].label
              }}
            />
            {#if o.kind === 'card'}
              {@const linked = linkedPreview(o)}
              {#if linked !== undefined}
                <h4>Description</h4>
                <button class="linked-preview" title="Edit description in card" on:click={() => engine.openCard(o)}>
                  {linked}
                </button>
              {:else}
                <h4><label for="card-description">Description</label></h4>
                <textarea
                  rows="3"
                  id="card-description"
                  value={o.description ?? ''}
                  placeholder="Add a description…"
                  on:change={(e) => patch({ description: val(e) })}
                ></textarea>
              {/if}
              <button
                class="btn full open-card"
                aria-label="Open document"
                on:click={() => engine.openCard(o)}
                ><Icon name="file" size={15} />Open document<span class="spacer"></span><kbd>Enter</kbd
                ></button
              >
              <h4><label for="card-labels">Labels</label></h4>
              <input
                class="full"
                id="card-labels"
                type="text"
                value={(o.labels || []).join(', ')}
                placeholder="Separate with commas"
                on:keydown={finishField}
                on:change={(e) => {
                  const labels = parseLabels(val(e))
                  e.currentTarget.value = labels.join(', ')
                  patch({ labels })
                }}
              />
            {/if}
          </section>
          <section>
            <h4 class="row">
              {o.kind === 'card' ? 'Card color' : 'Stack color'}<span class="spacer"></span>{cardTone(o, owner).name}
            </h4>
            <div class="card-palette">
              {#each cardColors as tone}
                <button
                  style:background={engine.dark ? tone.bright : tone.accent}
                  style:color={engine.dark ? '#17202e' : '#fff'}
                  title={tone.name}
                  aria-label={(o.kind === 'card' ? 'Card color ' : 'Stack color ') + tone.name}
                  aria-pressed={cardTone(o, owner) === tone}
                  on:click={() => patch({ tone: tone.name })}
                >
                  {#if cardTone(o, owner) === tone}<Icon name="check" size={15} weight={2.6} />{/if}
                </button>
              {/each}
            </div>
          </section>
          <section>
            <h4>Appearance</h4>
            <Swatches label="Fill" shade={100} value={o.customBoardFill ? o.fill : surface} change={(v, session) => color('fill', v, session)} />
            <Swatches label="Stroke" shade={900} value={o.color} change={(v, session) => color('color', v, session)} />
            <label>Stroke width<input type="number" min="0" step=".5" value={o.sw} on:change={e => patch({sw:Math.max(0,num(e))})} /></label>
          </section>
          <section>
            <h4>Title</h4>
            <label>Typography<Dropdown label="Typography" value={o.typography ?? 'Sans-serif'} options={typefaces} preview="font" choose={v => patch({typography:v as Typography})} /></label>
            <label>Size<input type="number" min="6" max="32" value={o.font} on:change={e => patch({font:Math.min(32,Math.max(6,num(e)))})} /></label>
            <label>Weight<Dropdown label="Weight" value={String(o.weight)} options={['400','450','500','600','650','700']} preview="weight" family={o.typography ?? 'Sans-serif'} choose={v => patch({weight:+v})} /></label>
          </section>
          {#if o.kind === 'card'}
            {#if owner}
              <section>
                <h4 class="ellipsis">{owner.label} · {o.rank + 1} of {owner.count}</h4>
                <div class="row stack-actions">
                  <button
                    class="icon"
                    title="Move card up"
                    disabled={owner.lock || !o.rank}
                    on:click={() => engine.moveCard(o, -1)}><Icon name="up" size={16} /></button
                  >
                  <button
                    class="icon"
                    title="Move card down"
                    disabled={owner.lock || o.rank + 1 === owner.count}
                    on:click={() => engine.moveCard(o, 1)}><Icon name="lower" size={16} /></button
                  >
                  <span class="spacer"></span>
                  <button class="btn" disabled={owner.lock} on:click={() => engine.moveCard(o, 0)}
                    >Detach</button
                  >
                </div>
              </section>
            {/if}
          {:else}
            <section>
              <div class="row">
                <h4>Cards · {o.count || 0}</h4>
                <span class="spacer"></span>
                <button class="btn" on:click={() => patch({ fold: !o.fold })}
                  >{o.fold ? 'Expand' : 'Collapse'}</button
                >
              </div>
              {#each stackCards(p.items, o.id) as child}
                <button
                  class="stack-entry full"
                  on:click={() => {
                    if (o.fold) patch({ fold: false })
                    engine.select([child.id])
                    engine.reveal(engine.selected[0])
                  }}
                >
                  <span style:background={engine.dark ? cardTone(child, o).bright : cardTone(child, o).accent}
                  ></span>
                  <span class="ellipsis">{child.label}</span>
                </button>
              {/each}
              <button class="btn full" title="Add card (Shift + Enter)" on:click={() => engine.addCard(o)}
                ><Icon name="plus" size={15} />Add card</button
              >
            </section>
          {/if}
        {:else}
          {#if o.kind === 'frame' && list.length === 1}
            {@const contents = p.items.filter((item) => item.frameId === o.id)}
            <section class="fields">
              <h4><label for="frame-name">Frame name</label></h4>
              <input
                id="frame-name"
                class="full"
                value={o.label}
                on:change={(e) => patch({ label: val(e) || o.label })}
                on:keydown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
              <button
                class="btn full"
                disabled={!contents.length}
                on:click={() => engine.select(contents.map((item) => item.id))}
                >Select contents · {contents.length}</button
              >
            </section>
          {/if}
          {#if o.fields && list.length === 1}
            <section class="fields">
              <h4><label for="entity-name">Table name</label></h4>
              <input
                id="entity-name"
                class="full"
                value={o.label}
                aria-label="Entity name"
                on:change={(e) => patch({ label: val(e) })}
              />
              <div class="row edit-db">
                <button class="btn" on:click={() => engine.editText(o)}
                  ><Icon name="entity" size={15} />Edit table</button
                >
                <button class="btn" on:click={() => engine.editTable(o, -1, 'all')}
                  >Relationships · {tableLinks(p.items, o).length}</button
                >
              </div>
              <div class="table-list">
                {#each o.fields as f, i}
                  <button title={'Edit ' + f.name} on:click={() => engine.editTable(o, i)}>
                    <span class="column-mark"
                      >{#if f.pk || f.fk || f.unique}<Icon
                          name={f.pk ? 'key' : f.fk ? 'link' : 'diamond'}
                          size={13}
                        />{/if}</span
                    >
                    <span class="ellipsis">{f.name}{f.nullable ? '?' : ''}</span>
                    <small class="ellipsis">{f.type.toLowerCase()}</small>
                  </button>
                {/each}
              </div>
              <button class="btn full" on:click={() => engine.editTable(o, o.fields.length)}
                ><Icon name="plus" size={15} />Add column</button
              >
            </section>
          {/if}
          {#if root && list.length === 1}
            {@const mode = layoutName(root.layout)}
            {@const box = (o.parent ? o.boxStyle : root.childStyle) ?? 'Auto'}
            <section>
              <h4>Mind map</h4>
              <label>
                <span class="map-layout">
                  <svg viewBox="0 0 26 18" width="23" height="16" aria-hidden="true">
                    <path d={layoutIcons[mode]} stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                  Layout
                </span>
                <Dropdown label="Layout" value={mode} options={layouts} drawings={layoutIcons}
                  choose={v => {engine.changeLayout(v); engine.overlay.focus({preventScroll:true})}} />
              </label>
              <div class="box-caption row">
                <span>{o.parent ? 'Box style' : 'Child box style'}</span>
                <small>{box}</small>
              </div>
              <div class="topic-boxes" role="group" aria-label={o.parent ? 'Box style' : 'Child box style'}>
                {#each topicBoxes as style}
                  <button title={style} aria-label={style} aria-pressed={box === style}
                    on:click={() => engine.changeBox(style)}>
                    {#if style === 'Auto'}
                      <Icon name="reset" size={15} />
                    {:else}
                      <span data-box={style}>Aa</span>
                    {/if}
                  </button>
                {/each}
              </div>
              <button class="btn full" aria-keyshortcuts="Shift+N" on:click={() => engine.openTopicNote()}>
                <Icon name="note" size={15} />{o.topicNote ? 'Edit note' : 'Add note'} <kbd>Shift N</kbd>
              </button>
              <button class="btn full" on:click={() => engine.addTopic()}
                ><Icon name="plus" size={15} />Child topic <kbd>Tab</kbd></button
              >
              {#if engine.scene.children.has(o.id)}<button
                  class="btn full"
                  on:click={() => patch({ fold: !o.fold })}>{o.fold ? 'Expand' : 'Collapse'} branch</button
                >{/if}
            </section>
          {/if}
          {#if list.length === 1 && isSymbol(o.kind)}
            <section>
              <h4>Flowchart</h4>
              <label
                >Symbol<Dropdown label="Symbol" value={o.kind} options={symbolKeys} display={v => symbols[v].name} icon={v => v} choose={kind => patch({kind})} /></label
              >
            </section>
          {/if}
          {#if o.a}
            {@const relation = isRelation(o, engine.scene.map)}
            <section>
              <h4>Connection</h4>
              {#if list.length === 1 && relation}
                <button class="btn full" on:click={() => engine.editText(o)}>Edit relationship</button>
              {/if}
              <label>Path<Dropdown label="Path" value={o.route || 'Straight'} options={['Straight','Curve','Elbow']}
                choose={route => patch({route})}/></label>
              {#if o.route === 'Elbow'}
                <label>Corners<Dropdown label="Corners" value={o.corner ?? 'Sharp'} options={['Sharp','Rounded','Curved']}
                  choose={corner => patch({corner})}/></label>
              {/if}
              {#if list.every(item => item.a && isRelation(item, engine.scene.map) === relation)}
                {#if relation}
                  <label>Cardinality<Dropdown label="Cardinality" value={connectorEnd(o, engine.scene.map)} options={cardinalities}
                    choose={arrow => patch({arrow})}/></label>
                {:else}
                  {#each ['Start', 'End'] as name, i}
                    {@const size = (i ? o.endSize : o.startSize) ?? 100}
                    <label>{name}<Dropdown preview="markers" label={name} value={tips(o)[i]} options={tipStyles}
                      choose={v => patch({ [i ? 'endTip' : 'startTip']: v })}/></label>
                    <label>{name} size (%)<input type="number" min="25" max="300" step="5" value={size}
                      aria-label={name + ' marker size (%)'} on:change={e => {
                        const n = e.currentTarget.valueAsNumber
                        const next = Number.isFinite(n) ? Math.min(300,Math.max(25,n)) : size
                        e.currentTarget.value = String(next)
                        if (next !== size) patch({[i ? 'endSize' : 'startSize']: next})
                      }} /></label>
                  {/each}
                  <button class="btn full" title="Swap start and end markers" on:click={() => engine.swapMarkers()}>
                    <ArrowLeftRight size={16}/> Swap markers
                  </button>
                {/if}
              {/if}
              {#if o.bend || o.tracks}
                <button class="btn full" on:click={() => patch({ bend: undefined, tracks: undefined })}>Reset path</button>
              {/if}
              {#if o.label && o.labelAt != null}
                <button class="btn full" on:click={() => patch({ labelAt: undefined, labelOffset: undefined })}>Center label</button>
              {/if}
              <label>Line style<Dropdown label="Line style" preview="pattern" value={patternName(o.dash)}
                options={patterns} choose={v => patch({dash:patternValue(v)})}/></label>
              <label>Label style<LabelToggle rounded={!!o.labelPill} toggle={() => patch({labelPill:!o.labelPill})}/></label>
              {#each ['a', 'b'] as k}
                {#if engine.scene.map.get(o[k].id)?.fields}
                  {@const entity = engine.scene.map.get(o[k].id)}
                  <label
                    >{k === 'a' ? 'From' : 'To'}<Dropdown label={k === 'a' ? 'From' : 'To'} value={o[k].field || ''} options={['', ...entity.fields.map(f => f.id)]}
                      display={v => entity.fields.find(f => f.id === v)?.name || entity.label} icon={v => v ? 'list' : 'table'}
                      choose={v => patch({[k]: {...o[k], side:undefined, field:v || undefined}})} /></label
                  >
                {/if}
              {/each}
            </section>
          {:else if list.length === 1}
            <section>
              <h4>Transform</h4>
              <div class="transform">
                {#each [['x', 'X'], ['y', 'Y'], ['w', 'W'], ['h', 'H'], ['r', '°']] as a}
                  <label
                    >{a[1]}<input
                      type="number"
                      value={Math.round(o[a[0]] * 10) / 10}
                      on:change={(e) =>
                        patch({ [a[0]]: ['w', 'h'].includes(a[0]) ? Math.max(1, num(e)) : num(e) })}
                    /></label
                  >
                {/each}
              </div>
            </section>
          {/if}
          <section>
            <h4>Appearance</h4>
            <label
              >Opacity<input
                type="range"
                min=".05"
                max="1"
                step=".05"
                value={o.alpha}
                on:change={(e) => patch({ alpha: num(e) })}
              />{Math.round(o.alpha * 100)}%</label
            >
            {#if o.kind !== 'image'}
              {@const paired = !o.points && !o.a}
              {#if paired}
                <Swatches paired paper={o.kind === 'note'} label="Fill" shade={100} value={o.fill}
                  change={(v, session) => color('fill', v, session)} />
              {/if}
              <Swatches {paired} label="Stroke" shade={900} value={o.color}
                change={(v, session) => color('color', v, session)} />
              <label
                >Stroke width<input
                  type="number"
                  min="0"
                  step=".5"
                  value={o.sw}
                  on:change={(e) => patch({ sw: Math.max(0, num(e)) })}
                /></label
              >
              {#if o.kind === 'polygon' && list.length === 1}
                <label
                  >Sides<input
                    type="number"
                    min="3"
                    max="12"
                    step="1"
                    value={o.sides ?? 6}
                    on:change={(e) => {
                      const sides = Math.max(3, Math.min(12, Math.round(num(e) || 6)))
                      e.currentTarget.value = String(sides)
                      patch({ sides })
                    }}
                  /></label
                >
              {:else if !(root && (o.cellSize || (o.boxStyle && o.boxStyle !== 'Auto'))) && !o.points && !o.a && !isSymbol(o.kind) && !['ellipse', 'diamond', 'triangle', 'polygon'].includes(o.kind)}<label
                  >Corner radius<input
                    type="number"
                    min="0"
                    value={o.radius}
                    on:change={(e) => patch({ radius: Math.max(0, num(e)) })}
                  /></label
                >{/if}
            {/if}
          </section>
          {#if !o.points && o.kind !== 'image'}
            <section>
              {#if o.kind === 'frame' && list.length === 1}
                <h4>Frame label</h4>
              {:else if !o.fields && list.length === 1}
                <h4><label for="object-label">Text</label></h4>
                <textarea
                  id="object-label"
                  style:font-family={fontStack(textStyle)}
                  aria-label="Object label"
                  value={o.label}
                  on:change={(e) => patch({ label: val(e) })}
                ></textarea>
              {:else}<h4>Text</h4>{/if}
              <label
                >Typography
                <Dropdown label="Typography" value={textStyle} options={typefaces} preview="font"
                  choose={v => patch({typography:v === pageStyle ? undefined : v as Typography})} />
              </label>
              <label
                >Size<input
                  type="number"
                  min="6"
                  max="300"
                  value={o.font}
                  on:change={(e) => patch({ font: Math.min(300, Math.max(6, num(e))) })}
                /></label
              >
              <label
                >Weight<Dropdown label="Weight" value={String(o.weight)} options={['400','450','500','600','650','700']} preview="weight" family={textStyle} choose={v => patch({weight:+v})} /></label
              >
              <div class="row canvas-color">
                <span>Text color</span><span class="spacer"></span>
                <ColorPicker label="Text" removable={false}
                  value={labelInk(o, surfaceDark(o, engine.scene.map, engine.darkPaper))}
                  change={(ink, session) => engine.patch({ ink, customInk: true }, session)} />
                <button class="icon" title="Reset to automatic text color"
                  on:click={() => patch({ customInk: false })}><Icon name="reset" size={15} /></button>
              </div>
              {#if !o.fields && !o.a && o.kind !== 'frame'}<div class="row text-options">
                  {#each ['left', 'center', 'right'] as a}<button
                      class="icon"
                      title={'Align text ' + a}
                      aria-label={'Align text ' + a}
                      aria-pressed={o.align === a}
                      class:active={o.align === a}
                      on:click={() => patch({ align: a })}
                      ><Icon name={a === 'right' ? 'alignright' : a} /></button
                    >{/each}
                  {#if canList}
                    <span class="text-separator"></span>
                    {#each lists as [style, name, icon]}
                      {@const active = list.every(item => item.listStyle === style)}
                      <button class="icon" title={name} aria-label={name} aria-pressed={active} class:active
                        on:click={() => patch({ listStyle: active ? undefined : style })}>
                        <svelte:component this={icon} size={18} />
                      </button>
                    {/each}
                  {/if}
                </div>{/if}
            </section>
          {/if}
        {/if}
      {/if}
      <section>
        <h4>Arrange</h4>
        <div class="align-tools" role="group" aria-label="Align objects">
          {#each alignment as [axis, action, name, icon]}
            <button class="icon" title={arrangeCount < 2 ? name + ' · Select two or more objects' : name}
              aria-label={name} disabled={arrangeCount < 2} on:click={() => engine.arrange(axis, action)}>
              <svelte:component this={icon} size={17} />
            </button>
          {/each}
        </div>
        <div class="row distribute-tools">
          <span>Distribute spacing</span><span class="spacer"></span>
          {#each distribution as [axis, name, icon]}
            <button class="icon" title={arrangeCount < 3 ? name + ' · Select three or more objects' : name}
              aria-label={name} disabled={arrangeCount < 3} on:click={() => engine.arrange(axis, 'distribute')}>
              <svelte:component this={icon} size={17} />
            </button>
          {/each}
        </div>
        <div class="row">
          <button class="icon" title="Bring forward" on:click={() => engine.order(true)}
            ><Icon name="front" /></button
          >
          <button class="icon" title="Send backward" on:click={() => engine.order(false)}
            ><Icon name="back" /></button
          >
          <button class="icon" title={o.lock ? 'Unlock' : 'Lock'} on:click={() => patch({ lock: !o.lock })}
            ><Icon name={o.lock ? 'unlock' : 'lock'} /></button
          >
          <button
            class="icon"
            title={o.group ? 'Ungroup' : 'Group'}
            disabled={list.length < 2 && !o.group}
            on:click={() => patch({ group: o.group ? undefined : uid() })}
            ><Icon name={o.group ? 'ungroup' : 'group'} /></button
          >
          <button class="icon" title="Duplicate" on:click={() => engine.paste(engine.collection())}
            ><Icon name="copy" /></button
          >
          <button
            class="icon"
            title={o.kind === 'stack' && list.length === 1
              ? 'Remove stack only'
              : o.kind === 'frame' && list.length === 1
                ? 'Remove frame only'
                : 'Delete'}
            on:click={() => engine.remove()}><Icon name="trash" /></button
          >
        </div>
        {#if list.length > 1}
          <button class="btn full" on:click={() => engine.frameSelection()}
            ><Icon name="frame" size={16} />Frame selection</button
          >
        {/if}
        <button class="btn full" on:click={saveTemplate}>Save selection as template</button>
      </section>
    {/if}
  </div>
</aside>
