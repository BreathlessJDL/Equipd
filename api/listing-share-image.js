import { Buffer } from 'node:buffer'
import process from 'node:process'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import sharp from 'sharp'
import { drawTicket, shareableListing, shareDetails } from '../src/lib/listingShare.js'
import { buildListingImagePublicUrl } from '../src/lib/listingImagePublicUrl.js'
import { getEquipdDefaultSocialImageUrl } from '../src/lib/socialPreview.js'

let logo
export async function renderLinkPreview(listing, bytes) {
  if (!logo) {
    GlobalFonts.register(readFileSync(new URL('../public/fonts/inter-latin.woff2', import.meta.url)), 'Inter')
    logo = loadImage(readFileSync(new URL('../public/brand-logos/equipd-full-logo.webp', import.meta.url)))
  }
  const input = sharp(bytes, {limitInputPixels: 40000000})
  const {format} = await input.metadata()
  if (!['jpeg','png','webp','avif','heif'].includes(format)) throw Error('Unsupported cover')
  const photo = await loadImage(await input.rotate().resize(507,522).png().toBuffer())
  const canvas = createCanvas(1200,630)
  drawTicket(canvas.getContext('2d'), shareDetails(listing), photo, await logo, 'link')
  return canvas.encode('jpeg', 91)
}

// No arbitrary remote URLs. Read the first public photo from the configured project only.
async function coverBytes(url) {
  const response = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(5000)})
  if (!response.ok) throw Error('Photo unavailable')
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > 12*1024*1024) throw Error('Cover too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store')
  if (!['HEAD','GET'].includes(req.method)) return res.status(405).end()
  const slug = req.query.slug
  if (typeof slug !== 'string' || !/^[a-z0-9_-]{1,240}$/i.test(slug)) return res.status(404).end()
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY
  if (!url || !key) return res.status(503).end()
  let cover
  try {
    const client = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
    const {data,error} = await client.from('listings_public_browse')
      .select('slug,status,title,city,condition,price_pence,listing_images(storage_path,sort_order)')
      .eq('slug',slug).eq('status','active')
      .order('sort_order',{foreignTable:'listing_images'}).limit(1,{foreignTable:'listing_images'}).maybeSingle()
    if (error) throw error
    if (!shareableListing(data)) return res.status(404).end()
    const path = data.listing_images?.[0]?.storage_path
    if (!path || !path.split('/').every(p=>/^[a-z0-9_-][a-z0-9_.-]*$/i.test(p))) {
      return res.redirect(302,getEquipdDefaultSocialImageUrl())
    }
    cover = buildListingImagePublicUrl(path,url)
    const image = await renderLinkPreview(data, await coverBytes(cover))
    res.setHeader('Content-Type','image/jpeg')
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=60')
    return res.status(200).end(req.method==='HEAD' ? undefined : image)
  } catch {
    return res.redirect(302,cover || getEquipdDefaultSocialImageUrl())
  }
}
