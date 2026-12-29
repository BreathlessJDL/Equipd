import process from 'node:process'
import { createClient } from '@supabase/supabase-js'

// Never forward the seller's access token, private listing data or user identity to Lens.
export function createLensHandler({ env = process.env, verify, send = fetch } = {}) {
  return async function lens(req, res) {
    res.setHeader('Cache-Control', 'private, no-store')
    const fail = status => res.status(status).json({ error: 'Enter your equipment details manually.' })
    if (req.method !== 'POST') return fail(405)
    const { LENS_ORIGIN, LENS_SECRET } = env
    if (!/^https:\/\/[a-z0-9.-]+(:(?:8443|10000))?$/i.test(LENS_ORIGIN || '') || !(LENS_SECRET?.length >= 40)) return fail(503)
    const token = req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1]
    if (!token) return fail(401)
    const files = req.body?.files
    if (!Array.isArray(files) || !files.length || files.length > 8 ||
        files.some(file => typeof file !== 'string' || !file || file.length > 750000) ||
        files.reduce((n,file) => n + file.length,0) > 3100000) return fail(400)
    try {
      const authenticate = verify || (jwt => createClient(
        env.VITE_SUPABASE_URL || env.SUPABASE_URL,
        env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } },
      ).auth.getUser(jwt))
      const { data, error } = await authenticate(token)
      if (error || !data?.user?.id || data.user.is_anonymous) return fail(401)
      const { createHmac } = await import('node:crypto')
      const bucket = createHmac('sha256', LENS_SECRET).update(data.user.id).digest('hex').slice(0,36)
      const response = await send(LENS_ORIGIN + '/identify', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(24000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + LENS_SECRET, 'X-Lens-User': bucket },
        body: JSON.stringify({files}),
      })
      if (!response.ok) return fail(response.status === 429 ? 429 : 503)
      const {type, brand, groups} = await response.json()
      return res.status(200).json({type, brand, groups})
    } catch {
      return fail(503)
    }
  }
}
export default createLensHandler()
