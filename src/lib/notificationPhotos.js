import {extractOfferIdFromNotificationLink} from './notificationNavigation.js'

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i
function reference(link) {
  if (!link) return null
  try {
    const path = new URL(link,'https://www.equipd.co.uk').pathname
    const [,route,id] = path.split('/')
    if (route==='listings' && /^[\w-]+$/.test(id || '') && id!=='new') return ['slug',id]
    if (route==='orders' && uuid.test(id)) return ['orders',id]
    if (route==='messages' && uuid.test(id)) return ['conversations',id]
    const offer=extractOfferIdFromNotificationLink(link)
    if (uuid.test(offer)) return ['offers',offer]
  } catch { return null }
  return null
}

// Resolve only references visible under the signed-in user's normal read policies.
export async function notificationPhotos(rows,client,urlFor) {
  const groups=new Map()
  for(const row of rows){
    const ref=reference(row.link_url)
    if(!ref)continue
    const [kind,id]=ref
    if(!groups.has(kind))groups.set(kind,new Map())
    const refs=groups.get(kind)
    if(!refs.has(id))refs.set(id,[])
    refs.get(id).push(row.id)
  }
  const photos=new Map()
  await Promise.allSettled(Array.from(groups,async ([kind,refs])=>{
    const field=kind==='slug'?'slug':'id'
    const ids=[...refs.keys()]
    for(let i=0;i<ids.length;i+=40){
      const query=kind==='slug'?client.from('listings').select('slug,listing_images(storage_path,sort_order)'):
        client.from(kind).select('id,listing:listings(listing_images(storage_path,sort_order))')
      const {data}=await query.in(field,ids.slice(i,i+40))
      for(const row of data || []){
        const images=(row.listing || row).listing_images || []
        const cover=images.slice().sort((a,b)=>a.sort_order-b.sort_order)[0]?.storage_path
        if(cover)for(const id of refs.get(row[field])||[])photos.set(id,urlFor(cover))
      }
    }
  }))
  return photos
}
