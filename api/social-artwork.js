import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import process from 'node:process'
import { createClient } from '@supabase/supabase-js'
import { getCache } from '@vercel/functions'
import { preparedVideo } from '../scripts/lib/socialVideoCache.mjs'
import { artworkData, validRequest } from '../src/lib/socialArtwork.js'
import { renderSlide } from '../scripts/lib/renderSocialArtwork.mjs'
import { renderSocialVideo } from '../scripts/lib/renderSocialVideo.mjs'

// Only reuse exact pixels on the same worker. Eligibility and source bytes
// are checked on every request, including a simultaneous Planable import.
const recent = new Map()
function renderOnce(item, format, photo) {
  const key = createHash('sha256').update(JSON.stringify([item, format])).update(photo).digest('hex')
  if (recent.has(key)) return recent.get(key)
  const render = async () => {
    if (format !== 'tiktok.mp4') return renderSlide(item, format, photo)
    const slides = []
    for (const slide of ['tiktok-1', 'tiktok-2', 'tiktok-3']) {
      slides.push(await renderSlide(item, slide, photo, true))
    }
    return renderSocialVideo(slides, photo, item.category)
  }
  const result = render().catch(error => {
    if (recent.get(key) === result) recent.delete(key)
    throw error
  })
  if (recent.size >= 5) recent.delete(recent.keys().next().value)
  recent.set(key, result)
  return result
}

async function downloadPhoto(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) })
  const mime = response.headers.get('content-type')?.split(';')[0]
  if (!response.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    throw new Error('Photo unavailable')
  }
  let bytes = 0
  const chunks = []
  for await (const chunk of response.body) {
    bytes += chunk.length
    if (bytes > 12 * 1024 * 1024) throw new Error('Photo too large')
    chunks.push(chunk)
  }
  return 'data:' + mime + ';base64,' + Buffer.concat(chunks).toString('base64')
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  const env = process.env
  if (env.SOCIAL_ARTWORK_ENABLED !== 'true') return res.status(404).end()
  if (req.method !== 'GET') return res.status(405).end()
  if (!validRequest(req.query)) return res.status(400).end()
  let stage = 'listing'
  try {
    const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL
    const client = createClient(url, env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await client.from('listings_public_browse')
      .select('id,slug,status,source,is_test_data,quantity_reserved,quantity_available,price_pence,published_at,created_at,updated_at,brand,title,model,city,condition,category:categories(name),listing_images(storage_path)')
      .eq('slug', req.query.slug).abortSignal(AbortSignal.timeout(8000)).maybeSingle()
    if (error) return res.status(503).end()
    const item = artworkData(data, req.query)
    if (!item) return res.status(404).end()
    const video = req.query.format === 'tiktok.mp4'
    const render = async () => {
      stage = 'photo'
      const photo = await downloadPhoto(new URL('/storage/v1/object/public/listing-images/' + item.path, url))
      stage = 'render'
      return renderOnce(item, req.query.format, photo)
    }
    const { media, state } = video && env.VERCEL
      ? await preparedVideo(getCache(), [env.VERCEL_URL, data.id, data.updated_at, item], render)
      : { media: await render(), state: 'uncached' }
    if (media.length > 4400000) return res.status(422).end()
    if (video && req.query.prepare === '1') return res.status(200).json({ state, bytes: media.length })
    if (video) res.setHeader('Content-Disposition', 'inline; filename="equipd-tiktok.mp4"')
    res.setHeader('Content-Type', video ? 'video/mp4' : 'image/png')
    return res.status(200).end(media)
  } catch (error) {
    console.error('Social artwork generation failed', req.query.format, stage, error.name,
      error.message?.split('\n')[0].replace(/(?:https?:|data:)\S+/g, '[resource]').slice(0, 140))
    return res.status(502).end()
  }
}
