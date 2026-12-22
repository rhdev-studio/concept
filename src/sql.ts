import type { Item } from './model.ts'
import { normalized, columnType, relationProblem } from './database.ts'
const identifier = (s: string) => '"' + s.replaceAll('"', '""') + '"'
export function sql(items: Item[]) {
  const tables = items.filter((o) => o.fields),
    names = new Set<string>(),
    valid = new Map<string, string>(),
    warnings: string[] = [],
    lines: string[] = []
  for (const t of tables) {
    const name = normalized(t.label),
      cols = new Set<string>(),
      defs: string[] = [],
      keys: string[] = []
    if (
      name.includes('\0') ||
      !name ||
      names.has(name) ||
      !t.fields.length ||
      new TextEncoder().encode(name).length > 63
    ) {
      warnings.push('Skipped empty, duplicate or invalid table ' + name)
      continue
    }
    for (const f of t.fields) {
      const key = normalized(f.name)
      if (
        key.includes('\0') ||
        !key ||
        cols.has(key) ||
        columnType(f.type) !== f.type ||
        !f.type ||
        new TextEncoder().encode(key).length > 63
      ) {
        defs.length = 0
        break
      }
      cols.add(key)
      if (f.pk) keys.push(identifier(key))
      defs.push(
        '  ' +
          identifier(key) +
          ' ' +
          f.type +
          (f.unique ? ' UNIQUE' : '') +
          (!f.nullable || f.pk ? ' NOT NULL' : ''),
      )
    }
    if (!defs.length) {
      warnings.push('Skipped ' + name + ' due to empty, duplicate or invalid fields')
      continue
    }
    if (keys.length) defs.push('  PRIMARY KEY (' + keys.join(', ') + ')')
    names.add(name)
    valid.set(t.id, identifier(name))
    lines.push('CREATE TABLE ' + identifier(name) + ' (\n' + defs.join(',\n') + '\n);')
  }
  const connected = new Set<string>()
  for (const o of items.filter((o) => o.a)) {
    const a = tables.find((t) => t.id === o.a.id),
      b = tables.find((t) => t.id === o.b.id)
    if (!a && !b) continue
    const key = a?.fields.find((f) => f.id === o.a.field),
      ref = b?.fields.find((f) => f.id === o.b.field)
    const issue = relationProblem(o, tables)
    if (issue || !valid.has(a?.id) || !valid.has(b?.id)) {
      warnings.push(
        'Skipped ' +
          (a?.label || '?') +
          ' to ' +
          (b?.label || '?') +
          '. ' +
          (issue || 'Check both table definitions.'),
      )
      continue
    }
    if (
      ['One to one', 'Zero or one'].includes(o.arrow) &&
      !ref.unique &&
      !(ref.pk && b.fields.filter((f) => f.pk).length === 1)
    ) {
      const unique =
        'ALTER TABLE ' + valid.get(b.id) + ' ADD UNIQUE (' + identifier(normalized(ref.name)) + ');'
      if (!lines.includes(unique)) lines.push(unique)
    }
    const stmt =
      'ALTER TABLE ' +
      valid.get(b.id) +
      ' ADD FOREIGN KEY (' +
      identifier(normalized(ref.name)) +
      ') REFERENCES ' +
      valid.get(a.id) +
      ' (' +
      identifier(normalized(key.name)) +
      ');'
    if (!lines.includes(stmt)) lines.push(stmt)
    connected.add(b.id + ref.id)
  }
  for (const t of tables)
    for (const f of t.fields)
      if (f.fk && !connected.has(t.id + f.id))
        warnings.push('Unresolved foreign key ' + t.label + '.' + f.name)
  if (!valid.size) warnings.push('No complete tables to export.')
  return { warnings, code: lines.join('\n\n') + '\n' }
}
