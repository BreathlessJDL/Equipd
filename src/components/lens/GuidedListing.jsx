import {useRef, useState} from 'react'
import Lens from './Lens'
import config from './catalogue.json'
import {supabase} from '../../lib/supabase'
import {validateImageSelection,ALLOWED_IMAGE_TYPES,MAX_IMAGE_FILE_SIZE} from '../../lib/listingImages'
import {buildBrandSelectOptions} from '../../lib/listingOptions'

const slugs = {treadmill:'treadmill',bench:'bench',elliptical:'crosstrainers',rower:'rowers',
  barbell:'barbells',plates:'weight-plates',dumbbells:'dumbbells',rack:'squat-rack',
  'multi gym':'multi-gyms','stair climber':'stairclimbers',other:'other'}

// WebKit can supply WebP as an untyped file. Decode before accepting it.
async function preparePhoto(file){
  if(ALLOWED_IMAGE_TYPES.includes(file.type)&&file.size<=MAX_IMAGE_FILE_SIZE)return file
  if(file.size>25000000)throw Error('Image too large')
  const url=URL.createObjectURL(file)
  try{
    const image=new Image()
    image.src=url
    await image.decode()
    const scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    const jpg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9))
    if(!jpg)throw Error('Photo conversion failed')
    return new File([jpg],'equipment.jpg',{type:'image/jpeg'})
  }finally{URL.revokeObjectURL(url)}
}

async function identify(urls,signal) {
  const files=[]
  for (const url of urls) {
    signal.throwIfAborted()
    const photo = new Image()
    photo.src=url
    await photo.decode()
    const scale=Math.min(1,1024/Math.max(photo.naturalWidth,photo.naturalHeight))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(photo,0,0,canvas.width,canvas.height)
    for (const quality of [.84,.66,.45,.3]) {
      const encoded=canvas.toDataURL('image/jpeg',quality).split(',')[1]
      if(encoded && encoded.length<=380000){files.push(encoded);break}
    }
  }
  if(files.length!==urls.length) throw Error('Resize failed')
  const {data:{session}}=await supabase.auth.getSession()
  if(!session)throw Error('Sign in')
  const response=await fetch('/api/lens',{method:'POST',redirect:'error',
    headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({files}),signal:AbortSignal.any([signal,AbortSignal.timeout(28000)])})
  if(!response.ok) throw Error('Manual entry')
  return response.json()
}

export default function GuidedListing({flow,setFlow,form,setForm,categories,files,setFiles,close}){
  const camera=useRef(null), library=useRef(null), request=useRef({})
  const [busy,lock]=useState(false)
  const [error,warn]=useState('')
  function change(next) {
    for(const item of files) if(!next.includes(item)) URL.revokeObjectURL(item.previewUrl)
    setFiles(next)
    setFlow(f=>({...f,session:{config},lensType:f.typeEdited?f.lensType:'',brand:f.brandEdited?f.brand:'',lensModel:''}))
    warn('')
  }
  function upload(source,slot=null,again) {
    request.current={slot,again}
    const el=(source==='camera'?camera:library).current
    el.multiple=source==='library'&&slot===null
    el.click()
  }
  async function selected(e) {
    const selectedFiles=Array.from(e.target.files)
    e.target.value=''
    if(!selectedFiles.length)return
    const {slot,again}=request.current
    const index=slot===null?-1:files.findIndex(x=>x.slot===slot)
    if(files.length+selectedFiles.length-(index>=0?1:0)>8)return warn('Add up to 8 photos.')
    const items=[]
    lock(true)
    try{
      for(const file of selectedFiles)items.push(await preparePhoto(file))
    }catch{
      return warn('Unable to read this photo. Try a JPEG, PNG or WebP image.')
    }finally{lock(false)}
    const problem=validateImageSelection(items,files.length-(index>=0?1:0))
    if(problem)return warn(problem)
    const next=[...files]
    next.splice(index<0?next.length:index,index<0?0:1,...items.map(file=>({
      file,slot,previewUrl:URL.createObjectURL(file),id:crypto.randomUUID(),
    })))
    change(next)
    again?.(next.map(x=>x.previewUrl))
  }
  function patch(update){
    warn('')
    if(update.lensStep===4){
      const category=categories.find(c=>c.slug===slugs[flow.lensType])
      setForm(f=>({...f,title:update.title,brand:flow.brand,model:update.lensModel,
        categoryId:flow.confirmedType===flow.lensType?f.categoryId:category?.id||''}))
      update.confirmedType=flow.lensType
    }
    setFlow(f=>({...f,...update}))
  }
  return <>
    <input hidden type="file" accept="image/*" ref={camera} capture="environment" onChange={selected}/>
    <input hidden type="file" accept="image/*" ref={library} onChange={selected}/>
    <Lens pause={close} api={identify} busy={busy} lock={lock} error={error} warn={warn}
      d={{...flow,title:form.title,images:files.map(x=>x.previewUrl),lensSlots:files.map(x=>x.slot)}}
      session={flow.session||{config}} setSession={value=>setFlow(f=>({...f,session:typeof value==='function'?value(f.session||{config}):value}))}
      patch={patch} brands={buildBrandSelectOptions()} upload={upload}
      savePhotos={urls=>change(urls.map(url=>files.find(x=>x.previewUrl===url)))}
      discard={()=>{change([]);setFlow({})}}/>
  </>
}
