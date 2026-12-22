import { readdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const paths = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name !== 'sw.js' && !e.name.endsWith('-LICENSE.txt'))
  .map((e) => e.parentPath.slice(4) + '/' + e.name)
const key =
  'concept-' +
  createHash('sha256')
    .update(paths.map((p) => readFileSync('dist' + p)).join(''))
    .digest('hex')
    .slice(0, 14)
writeFileSync(
  'dist/sw.js',
  `
const version=${JSON.stringify(key)}
const files=${JSON.stringify(paths)}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version)
 await Promise.all(files.map(async url=>{
  const result=await fetch(url==='/index.html'?'/':url,{cache:'reload'})
  if(!result.ok||result.redirected||(/text\\/html/.test(result.headers.get('content-type'))&&!url.endsWith('html')))throw Error('Cache unavailable')
  await cache.put(url,result)
 }))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('concept-')&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const path=new URL(event.request.url)
 if(path.origin!==location.origin||event.request.method!=='GET')return
 const key=path.pathname==='/'?'/index.html':path.pathname
 if(files.includes(key))event.respondWith(caches.open(version).then(cache=>cache.match(key)).then(entry=>entry||fetch(event.request)))
})
`,
)
