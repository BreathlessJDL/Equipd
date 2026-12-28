import { faInstagram, faFacebook, faWhatsapp } from '@fortawesome/free-brands-svg-icons'

// Font Awesome Free brand icons by Fonticons, Inc. https://fontawesome.com/license/free
const destinations = [
  ['story', 'Instagram', 'Stories', faInstagram],
  ['facebook', 'Facebook', '', faFacebook],
  ['whatsapp', 'WhatsApp', '', faWhatsapp],
  ['post', 'Instagram', 'Post', faInstagram],
  ['more', 'More', '', null],
]

function SocialIcon({ brand, name }) {
  if (!brand) return <span className="share-symbol more" aria-hidden="true">
    <svg viewBox="0 0 24 24">{[5,12,19].map(x=><circle key={x} cx={x} cy="12" r="2" />)}</svg>
  </span>
  const [width,height,,,path] = brand.icon
  return <span className={'share-symbol '+name} aria-hidden="true">
    <svg viewBox={'0 0 '+width+' '+height}><path d={path}/></svg>
  </span>
}

export default function ShareDestinations({ publicUrl, caption, cover, ready, choose, native, onDirect, groupInstagram = false }) {
  const direct = {
    facebook:publicUrl && 'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(publicUrl),
    whatsapp:(!native || !cover) && 'https://wa.me/?text='+encodeURIComponent(caption),
  }
  return <div role="group" aria-label="Share to" className="share-destinations">
    {destinations.map(([key,label,sub,brand])=>{
      if (!cover && (key==='post'||key==='story')) return null
      if (groupInstagram && key==='post') return null
      if (groupInstagram && key==='story') return (
        <button key="instagram" type="button" onClick={()=>choose('instagram')}>
          <SocialIcon brand={brand} name={key}/><span>Instagram</span>
        </button>
      )
      const content=<><SocialIcon brand={brand} name={key}/><span>{label}{sub && <><br/>{sub}</>}</span></>
      const name=[label,sub].filter(Boolean).join(' ')
      return direct[key] ?
        <a key={key} href={direct[key]} onClick={()=>onDirect?.(key)} aria-label={name} target="_blank" rel="noopener noreferrer">{content}</a> :
        <button type="button" key={key} aria-label={name} disabled={!!cover && !ready(key)}
          onClick={()=>choose(key)}>{content}</button>
    })}
  </div>
}
