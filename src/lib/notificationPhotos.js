import {extractOfferIdFromNotificationLink} from './notificationNavigation.js'

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i
function reference(link) {
  if (!link) return null
  try {
    const {pathname:path, searchParams} = new URL(link,'https://www.equipd.co.uk')
    const [,route,id] = path.split('/')
    if (['listing','listings'].includes(route) && uuid.test(id)) return ['listings',id]
    if (['listing','listings'].includes(route) && /^[\w-]+$/.test(id || '') && id!=='new') return ['slug',id]
    if (route==='orders' && uuid.test(id)) return ['orders',id]
    if (route==='messages' && uuid.test(id)) return ['conversations',id]
    const offer=extractOfferIdFromNotificationLink(link)
    if (uuid.test(offer)) return ['offers',offer]
    for (const [table, key] of [['orders','order'],['conversations','conversation'],['listings','listing']]) {
      const value = searchParams.get(key+'Id') || searchParams.get(key+'_id')
      if (uuid.test(value)) return [table,value]
    }
  } catch { return null }
  return null
}

// Use the same participant-scoped order view as My Hub. Fetch covers once per listing.
export async function notificationPhotos(rows, client, urlFor) {
  const groups = new Map()
  const listingRefs = new Map()
  function add(map, key, ids) {
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(...ids)
  }
  for (const row of rows) {
    const ref = reference(row.link_url)
    if (!ref) continue
    const [kind, id] = ref
    if (!groups.has(kind)) groups.set(kind, new Map())
    add(groups.get(kind), id, [row.id])
  }

  async function batches(refs, table, fields, key, collect) {
    const ids = [...refs.keys()]
    for (let i = 0; i < ids.length; i += 40) {
      try {
        const { data, error } = await client.from(table).select(fields).in(key, ids.slice(i, i + 40))
        if (error) throw error
        for (const row of data ?? []) collect(row, refs.get(row[key]) ?? [])
      } catch {
        // A failed optional lookup must not remove the rest of the inbox.
        console.warn('Notification photo lookup failed for', table)
      }
    }
  }

  await Promise.all(Array.from(groups, ([kind, refs]) => {
    if (kind === 'listings') {
      for (const [id, ids] of refs) add(listingRefs, id, ids)
      return
    }
    if (kind === 'slug') {
      return batches(refs, 'listings', 'id,slug', 'slug', (row, ids) => add(listingRefs, row.id, ids))
    }
    const table = kind === 'orders' ? 'orders_client' : kind
    return batches(refs, table, 'id,listing_id', 'id', (row, ids) => {
      if (row.listing_id) add(listingRefs, row.listing_id, ids)
    })
  }))

  const covers = new Map()
  await batches(listingRefs, 'listing_images', 'id,listing_id,storage_path,sort_order', 'listing_id', row => {
    if (!row.storage_path) return
    const old = covers.get(row.listing_id)
    if (!old || row.sort_order < old.sort_order ||
        (row.sort_order === old.sort_order && row.id < old.id)) covers.set(row.listing_id, row)
  })
  const photos = new Map()
  for (const [listingId, cover] of covers) {
    const url = urlFor(cover.storage_path)
    for (const id of listingRefs.get(listingId) ?? []) photos.set(id, url)
  }
  return photos
}
