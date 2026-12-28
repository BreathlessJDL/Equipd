import { isActivePublicListingCandidate } from './listingDiscoveryEligibility.js'
import { calculateBuyerCheckoutTotals } from './buyerProtection.js'

const conditions = { new: 'New', like_new: 'Like new', good: 'Good', fair: 'Fair', poor: 'Poor' }
const gbp = p => '£' + (p / 100).toLocaleString('en-GB', {minimumFractionDigits:p % 100 ? 2 : 0})

export function shareableListing(item) {
  return isActivePublicListingCandidate(item) && !item.reserved && Number(item.price_pence) > 0
}

// Only public display fields. Never fall back to an address, postcode or seller profile.
export function shareDetails(item) {
  const city = String(item.city || '').trim()
  const location = /^[\p{L} .’'-]{1,45}$/u.test(city) ? city : ''
  const price = Number(item.price_pence)
  const {buyerTotalPence} = calculateBuyerCheckoutTotals(price)
  return {
    title: String(item.title || '').replace(/\s+/g, ' ').trim(),
    meta: [location, conditions[item.condition]].filter(Boolean).join(' · '),
    ask: gbp(price), total: gbp(buyerTotalPence) + ' incl. Buyer Protection',
  }
}

export const shareSizes = {post:[1080,1350], story:[1080,1920], link:[1200,630]}

// The same ticket artwork is drawn in the browser and on the public image endpoint.
export function drawTicket(ctx, details, photo, logo, format, web = false) {
  const wide = format === 'link'
  const story = format === 'story'
  const [width,height] = shareSizes[format]
  const navy = '#162539', orange = '#fa8628'
  ctx.save()
  ctx.scale(3,3)
  ctx.fillStyle = orange
  ctx.fillRect(0,0,width/3,height/3)
  if (story) ctx.translate(0,web ? 58 : 82)
  function box(x,y,w,h,r,colour) {
    ctx.beginPath()
    ctx.roundRect(x,y,w,h,r)
    ctx.fillStyle=colour
    ctx.fill()
  }
  function text(str,x,y,size,weight=600,max=300,align='left',color=navy) {
    ctx.fillStyle=color
    ctx.textAlign=align
    ctx.font=weight+' '+size+'px Inter, sans-serif'
    ctx.fillText(str,x,y,max)
  }
  function heading(x,y,w,size) {
    const words=details.title.split(' ')
    let lines=[]
    for (;size>=14;size--) {
      ctx.font='bold '+size+'px Inter, sans-serif'
      lines=['']
      for (const word of words) {
        const next=(lines.at(-1)+' '+word).trim()
        if (lines.at(-1) && ctx.measureText(next).width>w) lines.push(word)
        else lines[lines.length-1]=next
      }
      if (lines.length<=2 && lines.every(s=>ctx.measureText(s).width<=w)) break
    }
    if (lines.length === 1) y += wide ? 9 : 13
    if (lines.length>2) lines[1]+='…'
    lines.slice(0,2).forEach((line,i)=>{
      if (ctx.measureText(line).width>w) {
        while(line && ctx.measureText(line+'…').width>w) line=line.slice(0,-1)
        line+='…'
      }
      text(line,x,y+i*(size+2),size,750,w)
    })
  }
  function cover(x,y,w,h){
    ctx.save()
    box(x,y,w,h,7,'#f5f6fa')
    ctx.clip()
    const scale=Math.max(w/photo.width,h/photo.height)
    const dw=photo.width*scale,dh=photo.height*scale
    ctx.drawImage(photo,x+(w-dw)/2,y+(h-dh)/2,dw,dh)
    ctx.restore()
  }
  function divider(x,y,end){
    ctx.setLineDash([3,3])
    ctx.strokeStyle='#adb5be'
    ctx.lineWidth=.85
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(end,y)
    ctx.stroke()
  }
  function badge(x,y){
    box(x,y,wide?56:73,wide?17:23,5,orange)
    text('FOR SALE',x+(wide?28:36.5),y+(wide?11.8:15.5),wide?8:10,800,60,'center')
  }
  if (wide) {
    box(9,9,382,192,11,'white')
    cover(18,18,169,174)
    ctx.drawImage(logo,200,24,80,20)
    badge(320,25)
    heading(200,75,178,19)
    text(details.meta,200,120,11,550,176)
    divider(200,132,377)
    text(details.ask,200,161,25,800,176)
    text(details.total,200,180,10,550,176)
  } else {
    const extra=story ? (web ? 0 : 32) : 0
    box(14,14,332,422+extra,15,'white')
    ctx.drawImage(logo,30,30,94,24)
    badge(257,30)
    cover(30,68,300,194+extra)
    ctx.translate(0,extra)
    heading(30,299,300,26)
    if(details.meta){
      ctx.strokeStyle=navy
      ctx.lineWidth=1.25
      ctx.beginPath()
      ctx.arc(36,345,5,Math.PI*.2,Math.PI*.8,true)
      ctx.lineTo(36,353)
      ctx.closePath()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(36,345,1.4,0,2*Math.PI)
      ctx.stroke()
      text(details.meta,48,351,13,550,282)
    }
    divider(30,368,330)
    text(details.ask,30,407,31,800,122)
    text(details.total,330,402,12,550,171,'right')
    if (story && web) {
      // Leave the area below the call to action clear for a real Instagram link sticker.
      text('View this listing on Equipd',180,468,18,800,310,'center')
      ctx.beginPath()
      ctx.moveTo(174,478)
      ctx.lineTo(180,484)
      ctx.lineTo(186,478)
      ctx.lineWidth=2
      ctx.setLineDash([])
      ctx.strokeStyle=navy
      ctx.stroke()
    }
  }
  ctx.restore()
}
