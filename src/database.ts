import { type Field, type Item, type End, field, wire, arrows, types, center, tableHeight } from './model.ts'
export type TableEdit = { table: Item; row?: number; relationship?: string }
export const cardinalities = arrows.slice(3)
export const flags = [
  ['pk', 'PK', 'Primary key'],
  ['fk', 'FK', 'Foreign key'],
  ['unique', 'UQ', 'Unique'],
  ['nullable', 'Null', 'Nullable'],
] as const
export const normalized = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '_')
export function columnType(text: string) {
  const type = text
    .trim()
    .toUpperCase()
    .replace(/\s*([(),])\s*/g, '$1')
    .replace(/^INT$/, 'INTEGER')
    .replace(/^BOOL$/, 'BOOLEAN')
    .replace(/^NUMERIC\b/, 'DECIMAL')
  if (types.includes(type)) return type
  const args = /^(VARCHAR|DECIMAL)\(([1-9]\d{0,7})(?:,(\d{1,4}))?\)$/.exec(type)
  if (!args) return ''
  const [, base, n, s] = args
  if (base === 'VARCHAR') return !s && +n <= 10485760 ? type : ''
  return +n <= 1000 && (!s || +s <= +n) ? type : ''
}
export function includesStarterKey(input: string) {
  return /^\s*id\s+/im.test(input)
}
function availableName(base: string, taken: Set<string>) {
  let name = base,
    n = 2
  while (taken.has(normalized(name))) name = base + '_' + n++
  return name
}
export function nextName(base: string, names: string[]) {
  return availableName(base, new Set(names.map(normalized)))
}
export function prepareTableCopies(copies: Item[], items: Item[]) {
  let taken: Set<string>
  for (const copy of copies) {
    if (!copy.fields) continue
    taken ??= new Set(items.filter(o => o.fields).map(o => normalized(o.label)))
    copy.label = availableName(copy.label, taken)
    taken.add(normalized(copy.label))
    copy.fields = copy.fields.map(field => ({ ...field }))
  }
}
export const endpoint = (t: Item, f?: Field): End => ({ ...center(t), id: t.id, field: f?.id })
export function tableLinks(items: Item[], t: Item) {
  const ids = new Set(items.filter((i) => i.fields).map((i) => i.id))
  return items.filter(
    (i) => i.a && ((i.a.id === t.id && ids.has(i.b.id)) || (i.b.id === t.id && ids.has(i.a.id))),
  )
}
export function relationProblem(link: Item, tables: Item[]) {
  const source = tables.find((t) => t.id === link.a.id),
    target = tables.find((t) => t.id === link.b.id)
  const a = source?.fields.find((f) => f.id === link.a.field),
    b = target?.fields.find((f) => f.id === link.b.field)
  if (link.arrow === 'Many to many') return 'Many-to-many links need a join table for SQL export.'
  if (!a || !b) return 'Table-level link. Choose both columns to export a foreign key.'
  if (source === target && a === b) return 'Choose two different columns.'
  if (!(a.unique || (a.pk && source.fields.filter((f) => f.pk).length === 1)))
    return 'Choose a primary or unique source key.'
  if (a.type !== b.type) return 'The two column types must match for SQL export.'
  return ''
}
export function normalizeLinks(items: Item[], table: Item) {
  const valid = new Set(table.fields.map((f) => f.id))
  const end = (e: End) => (e.id === table.id && e.field && !valid.has(e.field) ? endpoint(table) : e)
  return items.map((i) => {
    if (!i.a) return i
    const a = end(i.a),
      b = end(i.b)
    return a === i.a && b === i.b ? i : { ...i, a, b }
  })
}
export function saveTable(items: Item[], original: Item, draft: Item, links: Item[]) {
  const fields = draft.fields.map((f) => ({ ...f, name: f.name.trim(), type: columnType(f.type) }))
  const label = draft.label.trim()
  if (!label) throw Error('Name your table.')
  if (items.some((t) => t.fields && t.id !== draft.id && normalized(t.label) === normalized(label)))
    throw Error('This page already has a table with that name.')
  if (!fields.length) throw Error('Add at least one column.')
  const names = new Set<string>()
  for (const [i, f] of fields.entries()) {
    const key = normalized(f.name)
    if (!key) throw Error('Column ' + (i + 1) + ' needs a name.')
    if (names.has(key)) throw Error('Duplicate column “' + f.name + '”.')
    if (!f.type) throw Error('Choose a supported type for “' + f.name + '”.')
    if (f.pk && f.nullable) throw Error('A primary key cannot be nullable.')
    names.add(key)
  }
  return tableItems(items, original, { ...draft, label, fields }, links)
}
export function tableItems(items: Item[], original: Item, draft: Item, links: Item[]) {
  const table = {
    ...draft,
    h: original.fields.length === draft.fields.length ? original.h : tableHeight(draft.fields.length),
  }
  const old = new Set(tableLinks(items, original).map((l) => l.id))
  const edits = new Map(links.map((l) => [l.id, l]))
  const result: Item[] = []
  for (const item of items) {
    if (item.id === original.id) result.push(table)
    else if (!old.has(item.id)) result.push(item)
    else if (edits.has(item.id)) result.push(edits.get(item.id))
  }
  if (!items.some((i) => i.id === original.id)) result.push(table)
  for (const link of links) if (!old.has(link.id)) result.push(link)
  return normalizeLinks(result, table)
}
export function mergeLinks(links: Item[], incoming: Item[]) {
  const result = links.slice()
  for (const next of incoming) {
    if (
      !result.some(
        (l) =>
          l.a.id === next.a.id &&
          l.a.field === next.a.field &&
          l.b.id === next.b.id &&
          l.b.field === next.b.field,
      )
    )
      result.push(next)
  }
  return result
}
type Ref = { table: string; column: string; operator: string }
function parseLine(line: string) {
  const match = /^([\p{L}_][\p{L}\p{N}_$]*)\s+([a-z]+(?:\s*\([^()]*\))?)(?:\s+|(?=\[)|$)(.*)$/iu.exec(line)
  if (!match) throw Error('Use a column name followed by its type.')
  const [, name, spec, rest] = match
  const type = columnType(spec)
  if (!type) throw Error('Unsupported type “' + spec + '”.')
  const item = field(name, type)
  let ref: Ref
  if (/[\[\]]/.test(rest) && !/^\[[^\[\]]*\]$/.test(rest))
    throw Error('Check the brackets around the column options.')
  const options = rest
    .replace(/[\[\]]/g, ' ')
    .replace(/\bref\s*:\s*([><-])\s*([\w$]+)\.([\w$]+)/i, (_, operator, table, column) => {
      ref = { operator, table, column }
      return ' '
    })
    .toLowerCase()
    .replace(/primary\s+key/g, 'pk')
    .replace(/foreign\s+key/g, 'fk')
    .replace(/not\s+null/g, 'required')
    .split(/[\s,]+/)
    .filter(Boolean)
  for (const flag of options) {
    if (flag === 'pk' || flag === 'fk' || flag === 'unique' || flag === 'nullable') item[flag] = true
    else if (flag === 'uq') item.unique = true
    else if (flag === 'null' || flag === '?') item.nullable = true
    else if (flag !== 'required' && flag !== 'nn') throw Error('Unknown option “' + flag + '”.')
  }
  if (item.nullable && (item.pk || options.includes('required') || options.includes('nn')))
    throw Error('Conflicting nullability options.')
  if (ref && ref.operator !== '<') item.fk = true
  return { item, ref }
}
export function parseColumns(text: string, draft: Item, tables: Item[], replace: boolean) {
  const fields: Field[] = replace ? [] : draft.fields.slice()
  const refs: { item: Field; ref: Ref; line: number }[] = [],
    errors: string[] = [],
    links: Item[] = []
  const names = new Set(fields.map((f) => normalized(f.name)))
  const existing = new Map(draft.fields.map((f) => [normalized(f.name), f.id]))
  let count = 0
  text.split(/\r?\n/).forEach((row, index) => {
    const line = row.trim().replace(/,$/, '').trim()
    if (!line) return
    try {
      const { item, ref } = parseLine(line)
      const name = normalized(item.name)
      if (names.has(name)) throw Error('Duplicate column “' + item.name + '”.')
      if (existing.has(name)) item.id = existing.get(name)
      names.add(name)
      fields.push(item)
      count++
      if (ref) refs.push({ item, ref, line: index + 1 })
    } catch (e) {
      errors.push('Line ' + (index + 1) + ' · ' + e.message)
    }
  })
  const local = { ...draft, fields }
  for (const { item, ref, line } of refs) {
    const matches = [local, ...tables.filter((t) => t.id !== local.id)].filter(
      (t) => normalized(t.label) === normalized(ref.table),
    )
    const other = matches[0],
      key = other?.fields.find((f) => normalized(f.name) === normalized(ref.column))
    if (matches.length !== 1 || !key || (local.id === other.id && item.id === key.id)) {
      errors.push('Line ' + line + ' · Check the reference to ' + ref.table + '.' + ref.column + '.')
      continue
    }
    const ends = [endpoint(other, key), endpoint(local, item)]
    if (ref.operator === '<') ends.reverse()
    links.push(wire(ends[0], ends[1], { arrow: ref.operator === '-' ? 'One to one' : 'One to many' }))
  }
  return { fields, links, count, errors }
}
