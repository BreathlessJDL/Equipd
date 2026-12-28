import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'

// Only accept the three internally rendered PNGs. No external inputs to FFmpeg.
export async function renderSocialVideo(slides) {
  if (slides.length !== 3 || slides.some(png => png.length < 24 ||
    png.toString('ascii', 1, 4) !== 'PNG' || png.readUInt32BE(16) !== 1080 ||
    png.readUInt32BE(20) !== 1920)) throw new Error('Invalid TikTok slides')
  const encoder = process.platform === 'linux' && process.env.VERCEL
    ? join(process.cwd(), 'node_modules/@ffmpeg-installer/linux-x64/ffmpeg')
    : 'ffmpeg'
  const cwd = await mkdtemp(join(tmpdir(), 'equipd-slides-'))
  try {
    for (const [index, png] of slides.entries()) {
      await writeFile(join(cwd, index + '.png'), png)
    }
    await promisify(execFile)(encoder, [
      '-nostdin', '-v', 'error', '-framerate', '1/5', '-start_number', '0',
      '-i', '%d.png', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264',
      '-threads', '2', '-preset', 'veryfast', '-crf', '18', '-movflags', '+faststart',
      '-t', '15', '-an', 'review.mp4',
    ], { cwd, timeout: 30000, windowsHide: true })
    return await readFile(join(cwd, 'review.mp4'))
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}
