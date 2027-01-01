import { topicBoxes } from './mind.ts'
import { columnType } from './database.ts'
import {
  type Item,
  type Page,
  type Doc,
  type Template,
  uid,
  backgrounds,
  arrows,
  tipStyles,
  typefaces,
  tabIcons,
} from './model.ts'
import { raster, picture, vector } from './render.ts'
export type Library = { docs: Doc[]; folders: string[]; colors?: Record<string,string>; templates: Template[] }
let db: IDBDatabase
export async function load(): Promise<Library | null> {
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('concept-local', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('documents', { keyPath: 'id' })
      req.result.createObjectStore('workspace')
    }
    req.onsuccess = () => resolve(req.result)
    req.onblocked = req.onerror = () => reject(req.error || new Error('Database unavailable'))
  })
  const read = (r: IDBRequest) =>
    new Promise<any>((resolve, reject) => {
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
  const tx = db.transaction(['documents', 'workspace'], 'readonly')
  const [docs, meta] = await Promise.all([
    read(tx.objectStore('documents').getAll()),
    read(tx.objectStore('workspace').get('data')),
  ])
  if (!meta && !docs.length) return null
  return { docs, ...(meta?.colors ? { colors: meta.colors } : {}), folders: meta?.folders || [], templates: meta?.templates || [] }
}
export function save(lib: Library, docs: Doc[], meta = true) {
  return new Promise<void>((resolve, reject) => {
    if (!db) return reject(new Error('Storage unavailable'))
    const tx = db.transaction(['documents', 'workspace'], 'readwrite')
    if (meta) tx.objectStore('workspace').put({ colors: lib.colors, folders: lib.folders, templates: lib.templates }, 'data')
    const store = tx.objectStore('documents')
    for (const d of docs) store.put(d)
    tx.oncomplete = () => resolve()
    tx.onabort = tx.onerror = () => reject(tx.error)
  })
}
export function download(file: string, data: Blob | string, type = 'application/json') {
  const a = document.createElement('a')
  a.download = file.replace(/[\\/:*?"<>|]/g, '_')
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
const backupName = 'Concept backup.concept'
const backupData = (lib: Library) => JSON.stringify({ format: 'concept-library', version: 1, ...lib })
export function backup(lib: Library) {
  download(backupName, backupData(lib))
}
type SavePicker = (options: { suggestedName: string; id: string }) => Promise<FileSystemFileHandle>
export async function saveBackupAs(lib: Library) {
  const picker = window as Window & { showSaveFilePicker?: SavePicker }
  const handle = await picker.showSaveFilePicker({ suggestedName: backupName, id: 'concept-backup' })
  const data = backupData(lib)
  const stream = await handle.createWritable()
  try {
    await stream.write(data)
    await stream.close()
  } catch (error) {
    await stream.abort().catch(() => {})
    throw error
  }
}
export { sql } from './sql.ts'
export async function exportPage(format: string, doc: Doc, p: Page) {
  const name = doc.name + ' - ' + p.name
  if (format === 'concept')
    download(doc.name + '.concept', JSON.stringify({ format: 'concept', version: 1, document: doc }))
  if (format === 'json') download(name + '.json', JSON.stringify({ version: 1, page: p }))
  if (format === 'svg') {
    const { embeddedFonts } = await import('./fonts')
    download(name + '.svg', vector(p, embeddedFonts(p)), 'image/svg+xml')
  }
  if (format === 'png') {
    await Promise.all(p.items.filter((o) => o.src).map((o) => picture(o.src).decode()))
    const blob = await new Promise<Blob>((resolve) => raster(p).toBlob(resolve))
    if (!blob) throw Error('Image too large')
    download(name + '.png', blob)
  }
}
const validImage = (src: string) => /^data:image\/(png|jpeg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(src)
function validatePage(p: Page) {
  if (
    !p ||
    !Array.isArray(p.items) ||
    typeof p.name !== 'string' ||
    typeof p.id !== 'string' ||
    !backgrounds.includes(p.bg) ||
    (p.iconColor !== undefined &&
      (typeof p.iconColor !== 'string' || !/^#[a-f0-9]{6}$/i.test(p.iconColor))) ||
    (p.tabIcon !== undefined && (typeof p.tabIcon !== 'string' || !Object.hasOwn(tabIcons, p.tabIcon))) ||
    (p.typography !== undefined && !typefaces.includes(p.typography)) ||
    (p.gridColor !== undefined && (typeof p.gridColor !== 'string' || !/^#[a-f0-9]{6}$/i.test(p.gridColor))) ||
    (p.divisions !== undefined && (!Number.isInteger(p.divisions) || p.divisions < 1 || p.divisions > 20)) ||
    !(p.gap >= 4 && p.gap <= 500)
  )
    throw Error()
  const finite = (v: number) => Number.isFinite(v) && Math.abs(v) < 1e12
  const pt = (v: any) => v && finite(v.x) && finite(v.y)
  if (p.camera && (!pt(p.camera) || !(p.camera.z >= 0.05 && p.camera.z <= 16))) throw Error()
  const ids = new Map<string, Item>()
  for (const o of p.items) {
    if (
      !o ||
      typeof o.id !== 'string' ||
      ids.has(o.id) ||
      !pt(o) ||
      ![o.w, o.h, o.r, o.font, o.sw, o.alpha, o.radius].every(finite) ||
      o.w <= 0 ||
      o.h <= 0 ||
      (o.sides !== undefined && (!Number.isInteger(o.sides) || o.sides < 3 || o.sides > 12)) ||
      (o.typography !== undefined && !typefaces.includes(o.typography)) ||
      (o.stackId !== undefined && (o.kind !== 'card' || typeof o.stackId !== 'string')) ||
      (o.rank !== undefined && !Number.isInteger(o.rank)) ||
      (o.description !== undefined && typeof o.description !== 'string') ||
      (o.listStyle !== undefined && !['bullet', 'number'].includes(o.listStyle)) ||
      (o.topicNote !== undefined && typeof o.topicNote !== 'string') ||
      (o.boxStyle !== undefined && !topicBoxes.includes(o.boxStyle)) ||
      (o.childStyle !== undefined && !topicBoxes.includes(o.childStyle)) ||
      (o.cellSize !== undefined && (!finite(o.cellSize?.w) || !finite(o.cellSize?.h) || o.cellSize.w <= 0 || o.cellSize.h <= 0)) ||
      (o.labels !== undefined && (!Array.isArray(o.labels) || o.labels.some((t) => typeof t !== 'string'))) ||
      (o.frameId != null && typeof o.frameId !== 'string') ||
      typeof o.label !== 'string' ||
      typeof o.kind !== 'string'
    )
      throw Error()
    if (o.kind === 'connector' || o.a) {
      if (o.dash != null && typeof o.dash !== 'boolean' && o.dash !== 'dotted') throw Error()
      if ([o.startSize, o.endSize].some(n => n != null && (!finite(n) || n < 25 || n > 300))) throw Error()
      if (o.labelPill != null && typeof o.labelPill !== 'boolean') throw Error()
      if (o.labelAt != null && (!finite(o.labelAt) || o.labelAt < 0 || o.labelAt > 1)) throw Error()
      if (o.labelOffset != null && !pt(o.labelOffset)) throw Error()
      if ([o.startTip, o.endTip].some(tip => tip != null && !tipStyles.includes(tip))) throw Error()
      if (o.tracks != null && (!Array.isArray(o.tracks) || !o.tracks.every(t => ['x', 'y'].includes(t.axis) && finite(t.offset)))) throw Error()
      if (!pt(o.a) || !pt(o.b) || !arrows.includes(o.arrow) || (o.bend != null && !pt(o.bend))) throw Error()
    }
    if (o.kind === 'image' && !validImage(o.src)) throw Error()
    if (
      o.kind === 'stroke' &&
      (!Array.isArray(o.points) || !o.points.every((a) => Array.isArray(a) && a.every(finite)))
    )
      throw Error()
    if (
      (o.fields || o.kind === 'entity') &&
      (!Array.isArray(o.fields) ||
        !o.fields.every(
          (f) =>
            f &&
            typeof f.name === 'string' &&
            typeof f.type === 'string' &&
            !!f.type &&
            columnType(f.type) === f.type,
        ))
    )
      throw Error()
    ids.set(o.id, o)
  }
  for (const item of p.items) {
    if (item.stackId && ids.get(item.stackId)?.kind !== 'stack') throw Error()
    let o = item,
      i = 0
    while (o?.parent) {
      if (++i > 256) throw Error()
      o = ids.get(o.parent)
    }
  }
}
export async function importData(file: File): Promise<Library> {
  const data = JSON.parse(await file.text())
  if (data.version !== 1) throw Error()
  const lib: Library =
    data.format === 'concept-library' ? data : { docs: [data.document], folders: [], templates: [] }
  if (!lib.folders.every((f) => typeof f === 'string')) throw Error()
  for (const t of lib.templates) {
    if (!t.pages?.length || typeof t.name !== 'string') throw Error()
    t.id = uid()
    t.pages.forEach(validatePage)
  }
  for (const d of lib.docs) {
    if (!d.pages?.length || typeof d.name !== 'string' || typeof d.folder !== 'string') throw Error()
    d.pages.forEach(validatePage)
    if (new Set(d.pages.map((p) => p.id)).size !== d.pages.length) throw Error()
    if (!d.pages.some((p) => p.id === d.current)) d.current = d.pages[0].id
    d.id = uid()
    d.thumb = undefined
    if (data.format !== 'concept-library') {
      d.trash = false
      d.folder = ''
      d.opened = Date.now()
    }
  }
  return lib
}
