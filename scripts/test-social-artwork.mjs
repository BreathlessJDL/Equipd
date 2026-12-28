import { test } from 'node:test'
import { Buffer } from 'node:buffer'
import { preparedVideo } from './lib/socialVideoCache.mjs'
import { execFileSync } from 'node:child_process'
import { renderSocialVideo } from './lib/renderSocialVideo.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import handler from '../api/social-artwork.js'
import { artworkData, formats, validRequest } from '../src/lib/socialArtwork.js'
import { renderSlide } from './lib/renderSocialArtwork.mjs'

const query = { slug: 'example-tf30', photo: 'machine.jpg', price: '35200', format: 'instagram' }
const row = {
  slug: query.slug, brand: 'Matrix', model: 'Matrix 30 Series TF30', city: 'Stafford',
  category: { name: 'Treadmill' }, price_pence: 35200, status: 'active', source: 'manual',
  condition: 'like_new', quantity_available: 1, quantity_reserved: 0,
  published_at: '2026-11-29T00:58:00Z', listing_images: [
    { storage_path: 'seller/listing/console.jpg' }, { storage_path: 'seller/listing/machine.jpg' },
  ],
}
const now = Date.parse('2026-12-28T10:00:00Z')
const item = artworkData(row, query, now)

test('prepared videos reuse exact revisions and recover from missing chunks', async () => {
  const cache = new Map()
  const bytes = Buffer.alloc(2800000, 23)
  let renders = 0
  const read = revision => preparedVideo(cache, [item, revision], () => {
    renders++
    return bytes
  })
  assert.equal((await read(1)).state, 'created')
  assert.deepEqual((await read(1)).media, bytes)
  assert.equal(renders, 1)
  cache.delete(cache.keys().next().value)
  assert.equal((await read(1)).state, 'created')
  assert.equal((await read(2)).state, 'created')
  assert.equal(renders, 3)
})

test('approved photo, product and asking price from public fields only', () => {
  assert.deepEqual(item, { name: 'Matrix TF30', price: '£352', town: 'Stafford', used: true,
    category: 'Treadmill', path: 'seller/listing/machine.jpg' })
  assert.equal(artworkData({ ...row, price_pence: 12345 }, { ...query, price: '12345' }, now).price, '£123.45')
})
test('refuses invalid requests, changed inventory, unsafe text and stale listings', () => {
  for (const changes of [{ slug: '../abc' }, { photo: 'https://example.org/file.jpg' },
    { format: 'html' }, { photo: ['machine.jpg'] }, { price: '0' }]) {
    assert.equal(validRequest({ ...query, ...changes }), false)
  }
  for (const changes of [{ is_test_data: true }, { status: 'sold' }, { status: 'draft' },
    { seller_is_suspended: true }, { seller_deleted_at: '2026' }, { quantity_available: 0 },
    { quantity_reserved: 1 }, { price_pence: 35201 }, { source: 'import' }, { listing_images: [] },
    { city: '12 High Street' }, { model: '<script>' }, { published_at: 'bad' },
    { listing_images: [{ storage_path: '../machine.jpg' }] }]) {
    assert.equal(artworkData({ ...row, ...changes }, query, now), null)
  }
  assert.equal(artworkData(row, query, Date.parse(row.published_at) + 30 * 86400000), null)
})
test('disabled route fails closed before network access', async () => {
  delete process.env.SOCIAL_ARTWORK_ENABLED
  const headers = {}
  const code = await handler({ method: 'GET', query }, {
    setHeader(key, value) { headers[key] = value },
    status(value) { return { end: () => value } },
  })
  assert.equal(code, 404)
  assert.match(headers['Cache-Control'], /no-store/)
  assert.match(headers['X-Robots-Tag'], /noindex/)
})
test('TikTok output uses the same validated stock and refuses incomplete slides', async () => {
  const video = { ...query, format: 'tiktok.mp4' }
  assert.deepEqual(artworkData(row, video, now), item)
  assert.equal(artworkData({ ...row, status: 'sold' }, video, now), null)
  assert.equal(artworkData(row, { ...video, price: '1' }, now), null)
  await assert.rejects(renderSocialVideo([]), /Invalid TikTok slides/)
})
test('four Option 2 PNGs and a 15-second vertical video with the approved Afterburn mix', async () => {
  const slides = []
  const fixture = 'data:image/png;base64,' + readFileSync('public/email/equipd-full-logo.png', 'base64')
  for (const format of formats) {
    const png = await renderSlide(item, format, fixture)
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.equal(png.readUInt32BE(16), 1080)
    assert.equal(png.readUInt32BE(20), format === 'instagram' ? 1350 : 1920)
    if (format !== 'instagram') slides.push(await renderSlide(item, format, fixture, true))
  }
  const input = await renderSocialVideo(slides, fixture, item.category)
  assert.ok(input.length <= 4400000)
  const { streams } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_entries', 'stream=codec_name,width,height,duration,nb_read_frames',
    '-of', 'json', 'pipe:0',
  ], { input }))
  assert.equal(streams.length, 2)
  assert.deepEqual(streams[0], { codec_name: 'h264', width: 1080, height: 1920,
    duration: '15.000000', nb_read_frames: '450' })
  assert.equal(streams[1].codec_name, 'aac')
  assert.equal(streams[1].duration, '15.000000')
  const audioHash = execFileSync('ffmpeg', [
    '-v', 'error', '-i', 'pipe:0', '-map', '0:a:0', '-c', 'copy', '-f', 'hash', '-hash', 'sha256', '-',
  ], { input, encoding: 'utf8' })
  assert.equal(audioHash.trim(), 'SHA256=0729d70ae97f830a8321fa5e5a8debc3618b5671e8ec05f12dba05c1f39a614e')
})
