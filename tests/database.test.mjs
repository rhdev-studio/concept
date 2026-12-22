import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  columnType,
  includesStarterKey,
  parseColumns,
  saveTable,
  tableItems,
  mergeLinks,
  tableLinks,
  relationProblem,
  nextName,
} from '../src/database.ts'
import { connect, ends, field, table, graph, linkPoints, extent } from '../src/model.ts'
import { sql } from '../src/sql.ts'
test('Quick input keeps the starter id unless the schema supplies its own id column', () => {
  const users = table('users', 0, 0)
  for (const text of ['account_id uuid\nemail text', 'email text\nID bigint pk', 'id uuid pk\nemail text']) {
    const result = parseColumns(text, users, [], includesStarterKey(text))
    assert.deepEqual(result.errors, [])
    assert.equal(result.fields.filter((f) => f.name.toLowerCase() === 'id').length, 1)
    assert.equal(result.fields.find((f) => f.pk)?.id, users.fields[0].id)
  }
})
test('Pasted columns preserve types, constraints and field IDs', () => {
  const t = table('Accounts', 0, 0)
  const batch = parseColumns(
    'id uuid pk\nname varchar(100)\nemail varchar(255) unique\npassword_hash text\ncreated_at timestamp\nbalance decimal(10, 2) null\nis_active bool',
    t,
    [],
    true,
  )
  assert.deepEqual(batch.errors, [])
  assert.equal(batch.fields[0].pk, true)
  assert.equal(batch.fields[0].id, t.fields[0].id)
  assert.equal(batch.fields[2].unique, true)
  assert.equal(batch.fields[5].nullable, true)
  assert.equal(batch.fields[6].type, 'BOOLEAN')
  const result = saveTable([], t, { ...t, fields: batch.fields }, [])
  assert.equal(result[0].h, 40 + 26 * 7)
  assert.equal(t.fields.length, 1)
  const { code, warnings } = sql(result)
  assert.deepEqual(warnings, [])
  assert.match(code, /"name" VARCHAR\(100\) NOT NULL/)
  assert.match(code, /"email" VARCHAR\(255\) UNIQUE/)
  assert.match(code, /"balance" DECIMAL\(10,2\),/)
})
test('Invalid input reports line numbers and rejects unsafe or unsupported types', () => {
  const t = table('Items', 0, 0)
  const result = parseColumns(
    'id uuid pk\nbad string\nitem int [unknown]\nuser_id uuid [ref: > missing.id]\namount decimal(4,9)',
    t,
    [],
    false,
  )
  assert.equal(result.errors.length, 5)
  for (let i = 1; i <= 5; i++) assert.ok(result.errors.some((s) => s.startsWith('Line ' + i + ' ·')))
  assert.equal(result.links.length, 0)
  for (const type of [
    'VARCHAR(0)',
    'VARCHAR(-1)',
    'VARCHAR(100,1)',
    'TEXT; DROP TABLE t',
    'INT(1)',
    'DECIMAL(1001,0)',
    'UUID)',
  ])
    assert.equal(columnType(type), '')
  assert.equal(nextName('item', ['item', 'item_2']), 'item_3')
  assert.throws(() => saveTable([t], t, { ...t, fields: [field('x'), field('X')] }, []), /Duplicate/)
  assert.throws(() => saveTable([t], t, { ...t, fields: [field('x', 'broken')] }, []), /supported type/)
  assert.throws(() => saveTable([t], t, { ...t, fields: [] }, []), /at least/)
})
test('References survive rename and reorder and deleting a field detaches the anchor safely', () => {
  const a = table('Users', 0, 0),
    b = table('Orders', 420, 0)
  const { fields, links, errors } = parseColumns('id uuid pk\nuser_id uuid [ref: > users.id]', b, [a], true)
  assert.deepEqual(errors, [])
  assert.equal(links[0].a.id, a.id)
  assert.equal(links[0].b.id, b.id)
  assert.equal(fields[1].fk, true)
  const items = saveTable([a], b, { ...b, fields }, links)
  assert.deepEqual(sql(items).warnings, [])
  const prev = items[1]
  const changed = saveTable(
    items,
    prev,
    { ...prev, label: 'Invoices', fields: [{ ...fields[1], name: 'owner_id' }, fields[0]] },
    links,
  )
  assert.match(
    sql(changed).code,
    /ALTER TABLE "invoices" ADD FOREIGN KEY \("owner_id"\) REFERENCES "users" \("id"\)/,
  )
  assert.equal(ends(changed[2], graph(changed).byId)[1].y, 49)
  assert.equal(tableLinks(changed, a).length, 1)
  assert.equal(tableLinks(changed, changed[1]).length, 1)
  const detached = saveTable(changed, changed[1], { ...changed[1], fields: [fields[0]] }, links)
  assert.equal(detached[2].b.field, undefined)
  assert.equal(detached[2].b.id, b.id)
  assert.ok(sql(detached).warnings.length)
  assert.equal(saveTable(changed, changed[1], changed[1], []).length, 2)
  assert.equal(links[0].b.field, fields[1].id)
})
test('Cardinality, key selection and SQL export agree', () => {
  const a = table('accounts', 0, 0),
    b = table('details', 400, 0, [field('account_id')])
  const link = connect(a, b, { arrow: 'One to one' }, 'id', 'account_id')
  const tables = [a, b]
  assert.equal(relationProblem(link, tables), '')
  assert.match(sql([...tables, link]).code, /ADD UNIQUE \("account_id"\)/)
  const many = { ...link, arrow: 'Many to many' }
  assert.match(relationProblem(many, tables), /join table/)
  assert.doesNotMatch(sql([...tables, many]).code, /FOREIGN KEY/)
  assert.match(relationProblem({ ...link, a: link.b, b: link.a }, tables), /primary or unique/)
  assert.match(relationProblem(connect(a, b), tables), /Table-level/)
  const wrong = table('wrong', 200, 200, [field('owner', 'TEXT')])
  assert.match(relationProblem(connect(a, wrong, {}, 'id', 'owner'), [a, wrong]), /match/)
})

test('A self reference loops outside the table and exports the local key', () => {
  const t = table('categories', 30, 20)
  const { fields, links, errors } = parseColumns(
    'id uuid pk\nparent_id uuid [ref: > categories.id, null]',
    t,
    [],
    true,
  )
  assert.deepEqual(errors, [])
  const items = saveTable([], t, { ...t, fields }, links)
  const map = graph(items).byId
  const [a, c, d, b] = linkPoints(links[0], map)
  assert.ok(c.x > a.x && d.x > b.x)
  assert.equal(a.x, t.x + t.w)
  assert.ok(extent(links[0], map).w >= c.x - a.x)
  assert.match(sql(items).code, /FOREIGN KEY \("parent_id"\) REFERENCES "categories" \("id"\)/)
})

test('Table previews agree with saving, preserve custom sizing and do not multiply pasted links', () => {
  const users = table('users', 0, 0)
  const orders = table('orders', 390, 0)
  const schema = 'id uuid pk\nuser_id uuid [ref: > users.id]\namount decimal(10,2)'
  const { fields, links } = parseColumns(schema, orders, [users], true)
  const draft = { ...orders, fields }
  const preview = tableItems([users], orders, draft, links)
  assert.deepEqual(preview, saveTable([users], orders, draft, links))
  assert.equal(orders.fields.length, 1)
  assert.equal(orders.fields[0].pk, true)
  assert.equal(orders.fields[0].name, 'id')
  const custom = { ...preview[1], h: 251 }
  const items = [users, custom, preview[2]]
  const again = parseColumns(schema, custom, [users], true)
  const combined = mergeLinks(links, again.links)
  assert.deepEqual(combined, links)
  const updated = saveTable(items, custom, { ...custom, fields: again.fields }, combined)
  assert.equal(updated[1].h, 251)
  assert.equal(tableLinks(updated, users).length, 1)
  assert.equal(sql(updated).warnings.length, 0)
})
