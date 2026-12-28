import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { cropPhoto } from './renderSocialArtwork.mjs'

// Animate the underlying photograph only. Each shot eases across 150 frames.
function motionFilter(category) {
  const belt = /^treadmills?$/i.test(category)
  const ease = '(0.5-0.5*cos(PI*mod(on,150)/149))'
  const shots = (a, b, c) => `if(lt(on,150),${a},if(lt(on,300),${b},${c}))`
  const zoom = shots('1+0.066*' + ease, (belt ? '1.65' : '1.18') + '+0.048*' + ease, '1.085-0.085*' + ease)
  const x = shots('0.5', '0.46+0.094*' + ease, '0.55')
  const y = shots('0.44', belt ? '0.76' : '0.5', '0.36')
  return `[0:v]format=gbrp,zoompan=z='${zoom}':x='(iw-iw/zoom)*${x}':y='(ih-ih/zoom)*${y}':d=450:s=1080x1920:fps=30[bg];[bg][1:v]overlay=0:0:format=rgb,format=yuv420p[out]`
}

export async function renderSocialVideo(slides, photo, category) {
  if (slides.length !== 3 || slides.some(png => png.length < 24 ||
    png.toString('ascii', 1, 4) !== 'PNG' || png.readUInt32BE(16) !== 1080 ||
    png.readUInt32BE(20) !== 1920)) throw new Error('Invalid TikTok slides')
  const encoder = process.platform === 'linux' && process.env.VERCEL
    ? join(process.cwd(), 'node_modules/@ffmpeg-installer/linux-x64/ffmpeg')
    : 'ffmpeg'
  const cwd = await mkdtemp(join(tmpdir(), 'equipd-slides-'))
  try {
    await writeFile(join(cwd, 'photo.png'), await cropPhoto(photo, 1920, false, true))
    for (const [index, png] of slides.entries()) {
      await writeFile(join(cwd, index + '.png'), png)
    }
    await promisify(execFile)(encoder, [
      '-nostdin', '-v', 'error', '-i', 'photo.png', '-framerate', '1/5', '-start_number', '0',
      '-i', '%d.png', '-i', join(process.cwd(), 'scripts/lib/afterburn.m4a'),
      '-filter_complex_threads', '2', '-filter_complex', motionFilter(category),
      '-map', '[out]', '-map', '2:a:0', '-c:a', 'copy', '-c:v', 'libx264',
      '-threads', '2', '-preset', 'veryfast', '-crf', '21', '-maxrate', '1750k',
      '-bufsize', '2000k', '-movflags', '+faststart',
      '-t', '15', 'review.mp4',
    ], { cwd, timeout: 75000, windowsHide: true })
    return await readFile(join(cwd, 'review.mp4'))
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}
