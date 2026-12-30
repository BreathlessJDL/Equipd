import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import EquipdLogo from '../EquipdLogo'
import DraftPhotos from './DraftPhotos'
import useListingPosition from './useListingPosition'
import './lens.css'

import ids from './productIds.json'
import {supabase} from '../../lib/supabase'
import {resolveEquipmentProductImageDisplayUrl} from '../../lib/equipmentProductImages'

function ModelPhoto({id}){
 const [src,setSrc]=useState('')
 useEffect(()=>{
  if(!id||!supabase)return
  const controller=new AbortController()
  supabase.from('equipment_products').select('id,image_url,image_status,image_storage_path')
    .eq('id',id).eq('status','approved').abortSignal(controller.signal).maybeSingle()
    .then(({data})=>{
      if(!controller.signal.aborted&&data)setSrc(resolveEquipmentProductImageDisplayUrl(data,supabase))
    }).catch(()=>{})
  return ()=>controller.abort()
 },[id])
 return src?<img src={src} alt="" onError={()=>setSrc('')}/>:null
}
const views=['Full view','Brand logo','ID sticker']
const categories={treadmill:'Treadmill',bench:'Bench',elliptical:'Crosstrainers',rower:'Rowers',barbell:'Barbells',plates:'Weight Plates',dumbbells:'Dumbbells',rack:'Squat Racks','stair climber':'Stairclimbers','strength machine':'Strength'}
const fallback=['treadmill','elliptical','bike','rower','bench','rack','barbell','dumbbells','plates','multi gym','stair climber','strength machine','cable','other']
const cap=s=>s?s[0].toUpperCase()+s.slice(1):''
export function Step({n,status,pause,busy}){
 const saving=status==='Saving…'
 return <header className="lens-progress">
   <div><EquipdLogo variant="header"/>{n && <span>{n} of 4</span>}
    <button type="button" disabled={busy||saving} onClick={pause}>Close</button>
   </div>
   {n && <progress aria-label="Listing progress" max="4" value={n}/>}
   {(status?.includes('not saved')||status?.includes('unavailable'))&&<small role="alert">{status}</small>}
 </header>
}
export default function Lens({pause,api,d,patch,savePhotos,upload,busy,lock,error,warn,status,brands,discard,session,setSession}){
 const {config={},result={},custom=false}=session
 const [slot,choose]=useState(null)
 const step=d.lensStep||1
 const positionEvents=useListingPosition(step,d.images)
 const scroll=useRef(null)
 const pending=useRef(null)
 useEffect(()=>()=>pending.current?.abort(),[])
 function enterManually(){
   pending.current?.abort()
   pending.current=null
   lock(false)
   setSession({config})
   patch({lensStep:2})
 }
 const type=d.lensType||'', brand=d.brand||'', model=d.lensModel||''
 const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
 const key=type+'|'+(Object.keys(config.brands||{}).find(k=>norm(config.brands[k])===norm(brand))||norm(brand))
 const cards=result.groups?.[key]||[]
 const options=Array.from(new Set([...brands,...Object.values(config.brands||{})])).filter(v=>v&&v!=='Other').sort()
 const other=!!d.customBrand||!!brand&&!options.includes(brand)
 useLayoutEffect(() => {
   // The two-row mobile header covers the desktop scroll target.
   if (window.matchMedia('(max-width: 767px)').matches) {
     window.scrollTo({top: 0, behavior: 'instant'})
   } else {
     scroll.current.scrollIntoView({block: 'start'})
   }
 }, [step])
 async function analyse(images,next){
  if(!images.length)return warn('Add a photo or choose manual entry.')
  const request=new AbortController()
  pending.current=request
  lock(true);warn('')
  try{

   const result=await api(images,request.signal)
   if(request.signal.aborted)return
   const lensType=d.typeEdited?type:result.type||''
   const nextBrand=d.brandEdited?brand:config.brands[result.brand]||''
   setSession({config,result})
   patch({lensStep:next,lensType,brand:nextBrand,lensModel:''})
  }catch{if(!request.signal.aborted)warn('Lens could not check these photos. Try again or enter details manually.')}
  finally{if(pending.current===request){pending.current=null;lock(false)}}
 }
 function nextBrand(){
  if(!type)return warn('Choose an equipment type.')
  if(!brand.trim()||brand.trim().toLowerCase()==='other')
    return warn(other?'Enter the brand name.':'Choose a brand or select Other brand to enter its name.')
  patch({lensStep:3,brand:brand.trim(),brandEdited:true,typeEdited:true})
 }
 function finish(skip){
  if(!type||!brand.trim()||brand.trim().toLowerCase()==='other')return patch({lensStep:2})
  const name=skip?'':model.trim()
  const suggested=[brand,name,cap(type)].filter(Boolean).join(' ').slice(0,70)
  patch({lensStep:4,lensModel:name,lensTitle:suggested,
   title:!d.title||d.title===d.lensTitle?suggested:d.title,
   category:categories[type]||cap(type)||'Other',canonical_product_key:null})
 }
 function art(i){
  const image=d.images[(d.lensSlots||[]).indexOf(i)]
  return <span className={'lens-art v'+i+(image?' filled':'')}>{image?<img src={image} alt=""/>:<span/>}<b>{image?'✓':'+'}</b></span>
 }
 const tip=step===2?1:2
 const manual=custom||!cards.length||!!model&&!cards.some(x=>x.model===model)
 return <section className={"market-scroll lens stage-"+step} ref={scroll} {...positionEvents}>
  <Step pause={pause} busy={busy} n={step} status={status}/>
  <fieldset disabled={busy}>
   <div className="lens-workspace">
  {step===1?<><div className="lens-upload"><h1>Show us your equipment</h1>
   <p>Add up to 8 photos. You can rearrange them and choose your cover on the last step.</p>
   <div className="lens-pick"><button className="orange" onClick={()=>upload('camera')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="M3 6h4l2-3h6l2 3h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2Z"/><circle cx="12" cy="13" r="4"/></svg>Camera</button><button onClick={()=>upload('library')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 17 6-6 4 4 3-3 5 5"/></svg>Upload photos</button></div>
   {!!d.images.length&&<><div className="lens-row"><b>{d.images.length} of 8 photos</b><button onClick={()=>savePhotos([])}>Remove all</button></div><DraftPhotos images={d.images} busy={busy} change={savePhotos}/></>}
   </div><div className="lens-guide"><div className="lens-row guide"><h2>Help Lens find a match</h2><small>Optional</small></div>
   <div className="lens-views">{views.map((v,i)=><button key={v} onClick={()=>choose(i)}>{art(i)}{v}</button>)}</div>
   <p>Continue checks resized photos with Equipd Lens. Published photos and equipment details may be used to improve Lens. Cover personal details and serial numbers.</p></div></>:
   <>{d.images.length>0&&<div className="lens-compare"><img src={d.images[0]} alt="Your equipment"/></div>}<div className="lens-questions"><span className="lens-tag">{step===2?(type&&result.type===type?cap(type)+' detected':'Check equipment type'):[brand,cap(type)].filter(Boolean).join(' · ')}</span>
   <h1>{step===2?'Equipment type and brand':'Closest matches'}</h1>
   <button className="lens-tip" onClick={()=>choose(tip)}>{art(tip)}<span>{step===2?'Try a logo close-up':'Check the model name'}<small>{step===2?'Look on the frame or above the console.':'Add a close-up of the label or side rail.'}</small></span></button>
   {step===2?<><small>Both fields are required. You can skip the model on the next step.</small><label>Equipment type<select aria-label="Equipment type" required value={type} onChange={e=>patch({lensType:e.target.value,typeEdited:true,lensModel:''})}><option value="">Choose type</option>{(config.types||fallback).map(v=><option key={v} value={v}>{cap(v)}</option>)}</select></label>
   <label>Brand<select required aria-label="Brand" value={other?'Other':brand} onChange={e=>{
     const selected=e.target.value
     patch({brand:selected==='Other'?'':selected,customBrand:selected==='Other',brandEdited:true,lensModel:''})
   }}>
     <option value="">Choose a brand</option>
     {options.map(v=><option key={v}>{v}</option>)}
     <option value="Other">Other brand</option>
   </select></label>
   {other&&<label>Brand name (required)<input required value={brand} maxLength={80} onChange={e=>patch({brand:e.target.value,brandEdited:true,lensModel:''})}/></label>}</>:
   <>{!!cards.length&&<p>Closest visual matches. Check the plate before selecting.</p>}
   {cards.map((item,i)=><button className="lens-choice" key={key+i+item.model} aria-pressed={model===item.model} onClick={()=>{patch({lensModel:item.model});setSession(s=>({...s,custom:false}))}}><ModelPhoto id={ids[key]?.[item.model]}/>{item.model}{model===item.model&&' ✓'}</button>)}
   {manual?<label>Model<input list="lensModels" placeholder="Search or enter a model" value={model} maxLength={70} onChange={e=>{patch({lensModel:e.target.value});setSession(s=>({...s,custom:true}))}}/><datalist id="lensModels">{[...new Set(config.catalogue?.[key]||[])].map(m=><option key={m} value={m}/>)}</datalist></label>:<button className="lens-choice" onClick={()=>setSession(s=>({...s,custom:true}))}>Search instead</button>}</>}
   <button className="bare return" onClick={()=>patch({lensStep:step-1})}>Back to {step===2?'photos':'brand'}</button></div></>}
   </div>
   {step===1&&d.images.length>0&&<button className="bare" onClick={discard}>Start again</button>}
   <div className="lens-foot">{error&&<p role="alert">{error}</p>}
   <button className="orange" disabled={step===3&&!model.trim()} onClick={()=>step===1?analyse(d.images,2):step===2?nextBrand():finish(false)}>{busy?'Checking photos…':step===3?'Use selected model':'Continue'}</button>
   {step===3&&<button className="bare" onClick={()=>finish(true)}>Continue without a model</button>}</div>
  </fieldset>
  {step===1&&<button className="lens-manual" onClick={enterManually}>Enter details manually</button>}
  {slot!==null&&<dialog ref={node=>{if(node&&!node.open)node.showModal()}} onCancel={()=>choose(null)} aria-label="Add guided photo"><h2>{d.lensSlots?.includes(slot)?'Replace':'Add'} {views[slot].toLowerCase()}</h2>
   {['camera','library'].map(source=><button key={source} className={source==='camera'?'lens-camera':undefined} onClick={()=>{choose(null);upload(source,slot,step>1?images=>analyse(images,step):null)}}>{source==='camera'?'Camera':'Upload photo'}</button>)}
   <button className="bare" onClick={()=>choose(null)}>Cancel</button></dialog>}
 </section>
}
