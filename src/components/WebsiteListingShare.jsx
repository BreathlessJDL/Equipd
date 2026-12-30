import { useEffect, useRef, useState } from 'react'
import { PublishedPayoutPrompt } from './BuyNow'
import { createPortal } from 'react-dom'
import { trackEvent } from '../lib/analytics.js'
import { shareableListing, shareDetails } from '../lib/listingShare.js'
import ShareDestinations from './ShareDestinations'
import { formats, useArtwork } from './useListingArtwork'
import './ListingShare.css'
import './WebsiteListingShare.css'

function PhoneCode({ url }) {
  const [image, setImage] = useState(null)
  useEffect(() => {
    let active = true
    import('qrcode').then(({default: qr}) => qr.toDataURL(url, {
      width: 480, margin: 4, color: {dark:'#162539',light:'#ffffff'},
    })).then(src=>{ if (active) setImage(src) }).catch(()=>{ if (active) setImage(false) })
    return ()=>{ active=false }
  }, [url])
  return <div className="handoff-code">
    {image ? <img width="146" height="146" src={image} alt="Scan to open this design on your phone"/> :
      image===false ? <a href={url}>Open mobile view</a> : <span>Creating QR…</span>}
  </div>
}

function WebsiteDialog({ listing, initial, published, close }) {
  const dialog=useRef(null)
  const [format, setFormat]=useState(initial || 'post')
  const [details]=useState(()=>shareDetails(listing))
  const cover=listing.primary_image_url || listing.listing_images?.[0]?.url
  const assets=useArtwork(details,cover,true)
  const art=assets[format]
  const [notice, show]=useState('')
  const [page,setPage]=useState(initial && cover ? 'art' : 'home')
  const [manual, setManual]=useState('')
  useEffect(()=>{
    dialog.current.querySelector('h2').focus({preventScroll:true})
    dialog.current.scrollTop=0
  },[page])
  const path='/listings/'+encodeURIComponent(listing.slug)
  const handoff=location.origin+path+'#share-'+format
  const canonical='https://www.equipd.co.uk/listings/'+encodeURIComponent(listing.slug)
  const link=source=>canonical+'?utm_source='+source+'&utm_medium=social&utm_campaign=listing_share'
  const caption=source=>[
    details.title+' for sale on Equipd',
    details.meta, details.ask+' asking price · '+details.total,
    'View photos or make an offer', link(source),
  ].filter(Boolean).join('\n')
  const story=format==='story'
  const phoneSource='caption_'+format
  const sharedLink=link(story?'story_link':'copy')
  // Intent only. An OS handoff or external composer cannot confirm publication.
  function measure(method, kind=format) {
    trackEvent('listing_share_intent',{listing_id:String(listing.id),method,share_format:kind})
  }
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  function select(next,kind=format){
    setPage(next)
    setFormat(kind)
    show('')
    setManual('')
  }
  async function copy(text, method) {
    try {
      await navigator.clipboard.writeText(text)
      measure(method)
      setManual('')
      show(method==='caption'?'Caption copied':'Link copied')
    } catch {
      setManual(text)
      show('Select the text below to copy it.')
    }
  }
  const canSend=file=>file && navigator.share && navigator.canShare?.({files:[file]})
  const desktop=()=>matchMedia('(min-width: 800px) and (pointer: fine)').matches
  async function choose(key){
    if (key==='more' || key==='instagram') return select(key)
    const instagram=key==='story'||key==='post'
    const kind=instagram?key:format
    const file=assets[kind]?.file
    if (instagram && desktop()) {
      select('phone',kind)
      measure('qr_preview',kind)
      return
    }
    try {
      if(key==='link' && navigator.share){
        measure('link_sheet','link')
        await navigator.share({title:details.title,url:link('share_sheet')})
        return
      }
      if (canSend(file)) {
        measure(instagram?'instagram_sheet':'image_sheet',kind)
        await navigator.share({files:[file]})
        return
      }
    } catch (error) {
      if (error.name==='AbortError') return
    }
    select('more',kind)
    show(key==='link'?'Use Copy link to share this listing.':'Save the image to share it from your device.')
  }
  const home=page==='home'
  const title=home ? (published?'Your listing is live!':'Share listing') :
    page==='instagram' ? 'Share to Instagram' :
    page==='phone' ? (story?'Instagram Stories':'Instagram post') :
    page==='art' ? (story?'Share story':'Share image') : 'More ways to share'
  const save=art && <a href={art.url} onClick={()=>measure('download')} download={art.file.name}>Save image</a>
  const copyLink=<button type="button" className="web-primary web-copy-link" onClick={()=>copy(sharedLink,'link')}>Copy link</button>
  return createPortal(<dialog className="listing-share web-share"
    ref={dialog} aria-labelledby="web-share-title" onClose={e=>{if(!e.currentTarget.open)close()}}
    onClick={e=>{if(e.target===dialog.current)close()}}>
    <div className="web-body">
      <div className="web-heading">
        {!home && <button type="button" aria-label="Back" onClick={()=>select(page==='phone'?'instagram':'home','post')}>←</button>}
        <h2 id="web-share-title" tabIndex={-1}>{title}</h2>
        <button type="button" aria-label="Close sharing" onClick={close}>×</button>
      </div>
      {home && <>
        <div className="web-item">
          {cover && <img src={cover} alt=""/>}
          <div><strong>{details.title}</strong><span>{details.ask}</span></div>
        </div>
        {published && <PublishedPayoutPrompt listing={listing} />}
        <ShareDestinations groupInstagram publicUrl={link('facebook')} caption={caption('whatsapp')} cover={cover}
          onDirect={method=>measure(method,'link')} ready={key=>key==='more' || assets[key] || assets.failed} choose={choose}/>
        {copyLink}
      </>}
      {page==='instagram' && <div className="web-instagram">
        {['post','story'].map(kind=>
          <button key={kind} type="button" disabled={!assets[kind] && !assets.failed}
            onClick={()=>choose(kind)}>
            {assets[kind] && <img src={assets[kind].url} alt=""/>}
            Share as a {kind}
          </button>
        )}
      </div>}
      {page==='phone' && <>
        <PhoneCode key={handoff} url={handoff}/>
        <p>Scan with your phone to open the {story?'story':'post'}.</p>
        {save}
      </>}
      {page==='art' && <>
        {art ? <img className="share-ticket" src={art.url} alt={details.title+' · '+details.ask}/> :
          <p>{assets.failed?'Image unavailable':'Preparing image…'}</p>}
        {story && <p>Use the listing link for your Instagram link sticker.</p>}
        {art && (canSend(art.file) ? <button className="web-primary" type="button" onClick={()=>choose('image')}>{title}</button> : save)}
        {copyLink}
      </>}
      {page==='more' && <>
        {navigator.share && <button type="button" onClick={()=>choose('link')}>Share listing link</button>}
        <button type="button" onClick={()=>copy(caption(phoneSource),'caption')}>Copy caption</button>
        <a href={'mailto:?subject='+encodeURIComponent(details.title)+'&body='+encodeURIComponent(caption('email'))} onClick={()=>measure('email','link')}>Email listing</a>
        {cover && <div className="web-files">
          <select aria-label="Image format" value={format} onChange={e=>select('more',e.target.value)}>
            {Object.entries(formats).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select>
          {save || <span>{assets.failed?'Image unavailable':'Preparing…'}</span>}
          {art && canSend(art.file) && <button type="button" onClick={()=>choose('image')}>Share image</button>}
        </div>}
        {copyLink}
      </>}
      <div role="status">{notice}</div>
      {manual && <textarea readOnly aria-label="Text to copy" value={manual} onFocus={e=>e.target.select()}/>}
    </div>
  </dialog>,document.body)
}

export default function WebsiteListingShare({listing, published, initial, dismiss, iconOnly = false}) {
  const [open,setOpen]=useState(false)
  if(!shareableListing(listing))return null
  return <>
    <button type="button" className="listing-share-open" onClick={()=>setOpen(true)} aria-label="Share listing" title="Share listing">
      {iconOnly ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 16V2m-6 6 6-6 6 6M6 11H3v10h18V11h-3" />
      </svg> : 'Share listing'}
    </button>
    {(open || published || initial) && <WebsiteDialog key={listing.id} listing={listing} initial={initial} published={published}
      close={()=>{setOpen(false);if(published || initial)dismiss()}}/>}
  </>
}
