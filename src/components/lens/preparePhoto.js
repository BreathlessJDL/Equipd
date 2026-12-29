import {ALLOWED_IMAGE_TYPES,MAX_IMAGE_FILE_SIZE} from '../../lib/listingImages'

// WebKit can supply WebP as an untyped file. Decode before accepting it.
export async function preparePhoto(file){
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
