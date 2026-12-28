import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const font = 'data:font/woff2;base64,' + readFileSync('public/fonts/inter-latin.woff2', 'base64')
const logo = 'data:image/png;base64,' + readFileSync('public/email/equipd-full-logo.png', 'base64')

// Option 2, shared between the local preview and the Vercel function.
const css = `
@font-face{font-family:Inter;src:url(${font})}

*{box-sizing:border-box}
body{margin:0;font-family:Inter,sans-serif;background:#ecebe8;color:#172234}
article{width:1080px;height:1350px;position:relative;overflow:hidden;isolation:isolate}
article.t{height:1920px}
h1,p{margin:0}
header,footer{display:flex;align-items:center;justify-content:space-between}
header,main,footer{position:absolute;left:62px;right:62px}
header{top:48px}
header img{width:200px}
footer{bottom:48px;font-size:28px;font-weight:600;letter-spacing:-.5px}
.photo{width:100%;height:100%;object-fit:cover;position:absolute;z-index:-2}
b{font-size:26px;letter-spacing:3px;font-weight:650}
small{font-size:25px;letter-spacing:0;font-weight:450}
span{color:#ff8628}
h1{font-weight:740;line-height:1;letter-spacing:-6px}
p{font-size:37px;line-height:1.28;letter-spacing:-1px}

.n{color:#fff;background:#101824}
.n:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#10192999,transparent 24%,transparent 48%,#07101ee8 88%,#060f1d);z-index:-1}
.n header img{background:#fffaf3;border-radius:12px;width:210px;padding:4px 13px}
.n header b{font-size:25px;text-shadow:0 1px 8px black}
.n main{bottom:164px}
.n main b{display:block;margin-bottom:20px;color:#ff9b4e}
.n h1{font-size:116px}
.n footer{border-top:2px solid #ffffff66;padding-top:30px}
.n footer strong{font-size:40px;letter-spacing:-1.8px}
.n .sub{display:flex;justify-content:space-between;align-items:end;margin-top:24px}
.t header{top:166px;right:136px}
.t main,.t footer{right:166px}
.t main{bottom:445px}
.t footer{bottom:326px}
.t h1{font-size:111px;letter-spacing:-5px}
.t p{margin-top:24px;font-size:41px}
.n.t:before{background:linear-gradient(#08152355,transparent 23%,transparent 40%,#081323db 74%,#081323)}
.n.t header b{background:#10192999;border-radius:40px;padding:12px 22px}

.n.t p{font-size:38px}
.n.t h1{letter-spacing:-4px}
.n h1{overflow-wrap:break-word}
main{max-height:65%}

header b, main b {white-space:nowrap}
footer svg {width:.75em;height:.75em;vertical-align:baseline}
`

let executable
async function launch() {
  if (!process.env.VERCEL) return chromium.launch({ channel: 'chrome' })
  const { default: runtime } = await import('@sparticuz/chromium')
  // Static image and text composition needs no WebGL or GPU process.
  runtime.setGraphicsMode = false
  // Concurrent carousel requests must wait for the same binary extraction.
  executable ??= runtime.executablePath().catch(error => {
    executable = undefined
    throw error
  })
  return chromium.launch({ args: [...runtime.args, '--disable-gpu'], executablePath: await executable })
}

function tips(category) {
  if (/^treadmills?$/i.test(category)) return [
    ['Check the', 'belt.', 'Ask to see it running at low and moderate speeds. Watch the tracking and listen for rubbing or slipping.', 'Next, test the incline'],
    ['Test the', 'incline.', 'Try several incline levels. Check for smooth movement and listen for unusual noise.'],
  ]
  if (/^cross trainers?$/i.test(category)) return [
    ['Check the', 'fit.', 'Ask for the machine’s height and pedal height. Check your headroom at the top of the stride.', 'Next, test the stride'],
    ['Try the', 'stride.', 'Try a few resistance levels. Look for a smooth motion and listen for knocking.'],
  ]
  return [
    ['Check the', 'condition.', 'Ask for close-ups of wear and confirm which accessories are included.', 'Next, check the fit'],
    ['Measure', 'your space.', 'Confirm the dimensions and check the route through your doors before making an offer.'],
  ]
}

function slide({ town, category, name, price, used }, format, photo) {
  const ig = format === 'instagram'
  const detail = ['tiktok-2', 'tiktok-3'].indexOf(format)
  const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const heading = escape(name)
  const badge = escape((detail < 0 ? town : name).toUpperCase())
  // Serverless Chromium has no guaranteed fallback font for arrow glyphs.
  const arrow = detail >= 0 ? '' : `<span><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5">
    <path d="${ig ? 'M5 19L19 5M5 5H19V19' : 'M2 12H22M14 4L22 12L14 20'}"/></svg></span>`
  let main, footer
  if (ig) {
    main = `<b>${used ? 'PRE-OWNED ' : ''}${escape(category.toUpperCase())}</b>
      <h1>${heading}<span>.</span></h1>
      <div class="sub"><p>Asking price &nbsp;<strong>${price}</strong></p><small>Buyer Protection fees apply</small></div>`
    footer = `<strong>Make an offer ${arrow}</strong>equipd.co.uk`
  } else if (detail < 0) {
    main = `<b>${used ? 'USED ' : ''}${heading.toUpperCase()}</b>
      <h1>What does<br><span>${price}</span> get you?</h1><p>Asking price · Buyer Protection fees apply</p>`
    footer = `<strong>Take a closer look ${arrow}</strong>01 / 03`
  } else {
    const [lead, highlight, body, next] = tips(category)[detail]
    main = `<h1>${lead}<br><span>${highlight}</span></h1><p>${body}</p>`
    footer = `${next || 'Make an offer on equipd.co.uk'} <span>0${detail + 2} / 03</span>`
  }
  const crop = detail === 0 && /^treadmills?$/i.test(category)
    ? 'object-position:50% 85%;transform:scale(1.65);transform-origin:50% 76%' : ''
  return `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
    <style>${css}</style><article class="n${ig ? '' : ' t'}">
    <img class="photo" style="${crop}" src="${photo}">
    <header><img src="${logo}"><b>${badge}</b></header>
    <main>${main}</main><footer>${footer}</footer></article>`
}

// Bound peak memory on a shared Vercel instance during a multi-slide import.
let pending = Promise.resolve()
export function renderSlide(item, format, photo, overlayOnly = false) {
  const result = pending.then(async () => {
    try {
      return await capture(item, format, photo, overlayOnly)
    } catch (error) {
      // Rendering is read-only. Retry a terminated browser once with a fresh process.
      if (!/Target page, context or browser has been closed|Target crashed|Unable to capture screenshot/.test(error.message)) throw error
      return capture(item, format, photo, overlayOnly)
    }
  })
  pending = result.then(() => undefined, () => undefined)
  return result
}

export async function cropPhoto(photo, height, closeUp, video = false) {
  // Trim off-canvas pixels before Chromium decodes the image. Keep extra
  // resolution for the belt close-up and preserve its vertical crop origin.
  const input = Buffer.from(photo.slice(photo.indexOf(',') + 1), 'base64')
  const frame = sharp(input, { limitInputPixels: 40000000 }).autoOrient()
  const { autoOrient: dimensions } = await frame.metadata()
  const scale = Math.min(dimensions.width / 1080, dimensions.height / height)
  const width = Math.max(1, Math.floor(1080 * scale))
  const cropHeight = Math.max(1, Math.floor(height * scale))
  const cropped = frame.extract({
    left: Math.round((dimensions.width - width) / 2),
    top: Math.round((dimensions.height - cropHeight) * (closeUp ? 0.85 : 0.5)),
    width, height: cropHeight,
  })
  if (video) return cropped.resize(2160, 3840).removeAlpha().png().toBuffer()
  return cropped.resize(closeUp ? 1782 : 1080, closeUp ? 3168 : height)
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer()
}

async function capture(item, format, photo, overlayOnly) {
  const height = format === 'instagram' ? 1350 : 1920
  const closeUp = format === 'tiktok-2' && /^treadmills?$/i.test(item.category)
  const resized = overlayOnly ? null : await cropPhoto(photo, height, closeUp)
  const browser = await launch()
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 1080, height } })
    const html = slide(item, format, resized ? 'data:image/jpeg;base64,' + resized.toString('base64') : logo)
    await page.setContent(html)
    if (overlayOnly) await page.addStyleTag({ content: 'body,article.n{background:transparent}.photo{display:none}' })
    await page.evaluate(async () => {
      await Promise.all(Array.from(document.images, img => img.decode()))
      await document.fonts.ready
      for (const node of document.querySelectorAll('header b, main b, h1')) {
        const parent = node.parentElement
        const max = parent.clientWidth - (parent.tagName === 'HEADER' ? 234 : 0)
        const headline = node.tagName === 'H1'
        let size = parseFloat(getComputedStyle(node).fontSize)
        while (node.scrollWidth > max || node.offsetWidth > max ||
          (headline && node.offsetHeight > 2 * size + 1)) {
          if (--size < (headline ? 56 : 19)) throw new Error('Copy too long in ' + node.tagName)
          node.style.fontSize = size + 'px'
        }
      }
    })
    return await page.screenshot({ type: 'png', omitBackground: overlayOnly })
  } finally {
    await browser.close()
  }
}
