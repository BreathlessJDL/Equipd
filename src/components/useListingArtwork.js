import { useEffect, useState } from 'react'
import { drawTicket, shareSizes } from '../lib/listingShare.js'

const logoUrl = '/brand-logos/equipd-full-logo.webp'
export const formats = { post:'Post', story:'Story', link:'Link preview' }

function loadPhoto(src) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = src
  return image.decode().then(() => image)
}

async function createFile(details, photo, logo, format, web) {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = shareSizes[format]
  drawTicket(canvas.getContext('2d'), details, photo, logo, format, web)
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw Error('No image')
  return new File([blob], 'equipd-'+format+'.png', {type:blob.type})
}

// Web Share needs an active tap, so prepare the files before enabling their buttons.
export function useArtwork(details, cover, web=false) {
  const [assets, setAssets] = useState({})
  useEffect(() => {
    if (!cover) return
    let disposed = false
    const urls = []
    async function prepare() {
      try {
        const [photo, logo] = await Promise.all([loadPhoto(cover), loadPhoto(logoUrl), document.fonts.ready])
        for (const format of Object.keys(formats)) {
          if (disposed) return
          const file = await createFile(details, photo, logo, format, web)
          if (disposed) return
          const url = URL.createObjectURL(file)
          urls.push(url)
          setAssets(previous=>({...previous, [format]:{file,url}}))
        }
      } catch {
        if (!disposed) setAssets(previous=>({...previous, failed:true}))
      }
    }
    prepare()
    return () => {
      disposed = true
      urls.forEach(url=>URL.revokeObjectURL(url))
    }
  }, [details, cover, web])
  return assets
}
