import { spawn } from 'child_process'
import fs from 'fs-extra'
import path from 'path'

const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000
const MAX_LOG_CHARS = 64 * 1024

export class NonRetryableVideoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NonRetryableVideoError'
  }
}

export type FfprobeResult = {
  durationSeconds: number
  width: number
  height: number
  hasAudio: boolean
}

function appendCapped(current: string, chunk: string): string {
  const next = current + chunk
  return next.length <= MAX_LOG_CHARS
    ? next
    : next.slice(next.length - MAX_LOG_CHARS)
}

function runCommand(
  bin: string,
  args: string[],
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true })
    let stdout = ''
    let stderr = ''
    let settled = false

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill('SIGKILL')
      reject(new Error(`${bin} timed out after ${timeoutMs}ms`))
    }, timeoutMs)

    child.stdout.on('data', (chunk) => {
      stdout = appendCapped(stdout, String(chunk))
    })
    child.stderr.on('data', (chunk) => {
      stderr = appendCapped(stderr, String(chunk))
    })

    child.on('error', (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(err)
    })

    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code !== 0) {
        reject(
          new Error(
            `${bin} exited with code ${code}: ${stderr.slice(-2000) || stdout.slice(-2000)}`,
          ),
        )
        return
      }
      resolve({ stdout, stderr })
    })
  })
}

function normalizeDegrees(degrees: number): number {
  return ((Math.round(degrees) % 360) + 360) % 360
}

/** Matches ffmpeg: `rotate` tag first, else Display Matrix (corrective = -matrixAngle). */
function parseRotation(stream: any): number {
  const rotateTag = Number(stream?.tags?.rotate ?? 0)
  if (!Number.isNaN(rotateTag) && rotateTag !== 0) {
    return normalizeDegrees(rotateTag)
  }

  const sideData = Array.isArray(stream?.side_data_list)
    ? stream.side_data_list
    : []
  for (const side of sideData) {
    if (side?.side_data_type !== 'Display Matrix' || side?.rotation == null) {
      continue
    }
    const matrixAngle = Number(side.rotation)
    if (!Number.isNaN(matrixAngle) && matrixAngle !== 0) {
      return normalizeDegrees(-matrixAngle)
    }
  }

  return 0
}

function even(n: number): number {
  const v = Math.max(2, Math.round(n))
  return v % 2 === 0 ? v : v - 1
}

export async function ffprobeVideo(filePath: string): Promise<FfprobeResult> {
  const { stdout } = await runCommand('ffprobe', [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ])

  let parsed: any
  try {
    parsed = JSON.parse(stdout)
  } catch {
    throw new NonRetryableVideoError(
      'Could not read video metadata (corrupt or unsupported file)',
    )
  }

  const streams = Array.isArray(parsed?.streams) ? parsed.streams : []
  const videoStream = streams.find((s: any) => s.codec_type === 'video')
  if (!videoStream) {
    throw new NonRetryableVideoError('File has no video stream')
  }

  const audioStream = streams.find((s: any) => s.codec_type === 'audio')
  const rotation = parseRotation(videoStream)
  const rawWidth = Number(videoStream.width) || 0
  const rawHeight = Number(videoStream.height) || 0
  if (rawWidth <= 0 || rawHeight <= 0) {
    throw new NonRetryableVideoError('Video has invalid dimensions')
  }

  const swapAxes = rotation === 90 || rotation === 270
  const durationFromFormat = Number(parsed?.format?.duration)
  const durationFromStream = Number(videoStream.duration)
  const durationSeconds = Number.isFinite(durationFromFormat)
    ? durationFromFormat
    : Number.isFinite(durationFromStream)
      ? durationFromStream
      : 0

  if (!durationSeconds || durationSeconds <= 0) {
    throw new NonRetryableVideoError('Could not determine video duration')
  }

  return {
    durationSeconds,
    width: swapAxes ? rawHeight : rawWidth,
    height: swapAxes ? rawWidth : rawHeight,
    hasAudio: Boolean(audioStream),
  }
}

export async function generateThumbnail(
  inputPath: string,
  outputPath: string,
  durationSeconds: number,
) {
  await fs.ensureDir(path.dirname(outputPath))
  const seek = durationSeconds >= 1 ? 1 : 0
  const args = [
    '-y',
    '-ss',
    String(seek),
    '-i',
    inputPath,
    '-frames:v',
    '1',
    '-q:v',
    '2',
    outputPath,
  ]
  await runCommand('ffmpeg', args)
}

export async function encodeMp4Rendition(options: {
  inputPath: string
  outputPath: string
  sourceHeight: number
  targetHeight: number
  hasAudio: boolean
  /** When true, always drop audio (muted rendition). */
  forceMute?: boolean
}) {
  const {
    inputPath,
    outputPath,
    sourceHeight,
    targetHeight,
    hasAudio,
    forceMute = false,
  } = options
  // Defaults bias: smaller files + solid web quality + quick encodes for ≤90s clips.
  // Slower presets compress better at the same CRF; CRF ~24 is a common web sweet spot.
  const crf = Number(process.env.VIDEO_ENCODE_CRF || 24)
  const preset = process.env.VIDEO_ENCODE_PRESET || 'fast'
  const includeAudio = !forceMute && hasAudio

  await fs.ensureDir(path.dirname(outputPath))
  const scaleHeight = even(Math.min(sourceHeight, targetHeight))
  const args = [
    '-y',
    '-i',
    inputPath,
    '-vf',
    `scale=-2:${scaleHeight}`,
    '-c:v',
    'libx264',
    '-preset',
    preset,
    '-crf',
    String(crf),
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-map_metadata',
    '-1',
  ]

  if (includeAudio) {
    args.push('-c:a', 'aac', '-b:a', '128k', '-ac', '2')
  } else {
    args.push('-an')
  }

  args.push(outputPath)
  await runCommand('ffmpeg', args)
}
