import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const shell = ['/index.html', '/offline.html', '/manifest.webmanifest', '/mahsr-rail-192.png', '/mahsr-rail-512.png', '/rail-hero.webp']
const assets = (await readdir('dist/assets')).sort().map(name => `/assets/${name}`)
const files = [...shell, ...assets]
const hash = createHash('sha256')
for (const file of files) hash.update(await readFile(`dist${file}`))
const source = await readFile('scripts/service-worker.js', 'utf8')
await writeFile('dist/sw.js', source
  .replace("'__CACHE_NAME__'", JSON.stringify(`mahsr-shell-${hash.digest('hex').slice(0, 16)}`))
  .replace("'__STATIC_FILES__'", JSON.stringify(files)))
