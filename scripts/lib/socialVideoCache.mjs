import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')

// Keep each base64 value below the 2 MB Runtime Cache limit. Publish the
// manifest last so concurrent renders cannot serve a partially written MP4.
export async function preparedVideo(cache, identity, render) {
  const key = 'social-video-' + digest(JSON.stringify(identity))
  try {
    const entry = await cache.get(key)
    if (entry && entry.parts > 0 && entry.parts <= 5) {
      const chunks = await Promise.all(Array.from({ length: entry.parts },
        (_, i) => cache.get(key + '-' + entry.hash + '-' + i)))
      if (chunks.every(chunk => typeof chunk === 'string')) {
        const media = Buffer.concat(chunks.map(chunk => Buffer.from(chunk, 'base64')))
        if (digest(media) === entry.hash) return { media, state: 'hit' }
      }
    }
  } catch {
    // Cache read failures must not prevent a fresh render.
  }
  const media = await render()
  if (media.length <= 4400000) {
    const hash = digest(media)
    const parts = Math.ceil(media.length / 1000000)
    try {
      await Promise.all(Array.from({ length: parts }, (_, i) =>
        cache.set(key + '-' + hash + '-' + i,
          media.subarray(i * 1000000, (i + 1) * 1000000).toString('base64'), { ttl: 360 })))
      await cache.set(key, { hash, parts }, { ttl: 300 })
      return { media, state: 'created' }
    } catch {
      // Still serve the validated video when cache writes are unavailable.
    }
  }
  return { media, state: 'uncached' }
}
