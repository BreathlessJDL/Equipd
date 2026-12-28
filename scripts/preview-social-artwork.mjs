import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { loadLocalEnv } from './lib/loadLocalEnv.mjs'
import { formats } from '../src/lib/socialArtwork.js'
import handler from '../api/social-artwork.js'

const [slug, price, photo, dir] = process.argv.slice(2)
if (!dir) throw new Error('Expected slug, price in pence, photo filename and output directory')
loadLocalEnv()
process.env.SOCIAL_ARTWORK_ENABLED = 'true' // This process only
mkdirSync(dir, { recursive: true })
const images = []
for (const format of formats) {
  const response = {
    setHeader() {},
    status(code) { this.code = code; return this },
    end(buffer) { this.buffer = buffer },
  }
  await handler({ method: 'GET', query: { slug, price, photo, format } }, response)
  if (response.code !== 200) throw new Error(format + ' returned ' + response.code)
  const png = response.buffer
  if (png.readUInt32BE(16) !== 1080 || png.readUInt32BE(20) !== (format === 'instagram' ? 1350 : 1920)) {
    throw new Error('Incorrect dimensions')
  }
  writeFileSync(join(dir, format + '.png'), png)
  console.log(format, png.length)
  images.push('<img width="270" src="data:image/png;base64,' + png.toString('base64') + '">')
}
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1110, height: 480 } })
  await page.setContent('<body style="margin:0;display:flex;align-items:center;gap:10px;background:#eee">' + images.join(''))
  await page.screenshot({ path: join(dir, 'preview.png') })
} finally {
  await browser.close()
}
