import { Selection, TextSelection, type EditorState } from '@tiptap/pm/state'
import { closeHistory } from '@tiptap/pm/history'

export function moveBlock(state: EditorState, from: number, to: number) {
  const { doc, selection } = state
  if (from === to || Math.min(from, to) < 0 || Math.max(from, to) >= doc.childCount) return
  const block = doc.child(from)
  const start = doc.resolve(0).posAtIndex(from)
  const end = start + block.nodeSize
  const tr = closeHistory(state.tr).delete(start, end)
  const target = tr.doc.resolve(0).posAtIndex(to)
  tr.insert(target, block)
  if (selection instanceof TextSelection && selection.from > start && selection.to < end) {
    const offset = target - start
    tr.setSelection(TextSelection.create(tr.doc, selection.anchor + offset, selection.head + offset))
  } else tr.setSelection(Selection.near(tr.doc.resolve(target)))
  return tr
}

export function dropTarget(positions: { top: number; bottom: number }[], from: number, y: number) {
  const index = positions.findIndex((p) => y < (p.top + p.bottom) / 2)
  const gap = index < 0 ? positions.length : index
  const to = gap > from ? gap - 1 : gap
  const line =
    gap === 0
      ? positions[0].top - 4
      : gap === positions.length
        ? positions.at(-1).bottom + 4
        : (positions[gap - 1].bottom + positions[gap].top) / 2
  return { to, line }
}

export function afterBlock(state: EditorState, type: 'table' | 'blockquote') {
  const { $from } = state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name !== type) continue
    const target = $from.after(depth)
    const tr = state.tr
    const next = tr.doc.nodeAt(target)
    if (next?.type.name !== 'paragraph') tr.insert(target, state.schema.nodes.paragraph.create())
    return tr.setSelection(TextSelection.create(tr.doc, target + 1))
  }
}

export function unwrapCallout(state: EditorState) {
  const { $from } = state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name !== 'blockquote' || !node.attrs.callout) continue
    const range = state.doc.resolve($from.start(depth)).blockRange(state.doc.resolve($from.end(depth)))
    if (range && $from.node(depth - 1).canReplace($from.index(depth - 1), $from.index(depth - 1) + 1, node.content))
      return closeHistory(state.tr).lift(range, depth - 1)
  }
}
