/**
 * lib/videoUpload.ts
 * @why Browser side of the mp4-only video flow. The video-upload edge function signs a
 *  short-lived URL, the browser PUTs the file straight to the private Cloudflare R2
 *  bucket, then the function checks the stored file. Reading uses signed GET URLs.
 */
import { edgeFunctionUrl, useSupabase } from '~/lib/supabase'
import { MAX_VIDEO_BYTES } from '~/lib/constants'

export const MP4_ONLY_MESSAGE = 'Only .mp4 videos are accepted.'
const BRANDS = new Set(['isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'dash', 'M4V ', 'M4A ', 'mmp4', 'f4v '])

/** MIME, extension and the mp4 "ftyp" header bytes must all agree. */
export async function checkMp4(file: File): Promise<string | null> {
  if (file.type !== 'video/mp4' || !/\.mp4$/i.test(file.name)) return MP4_ONLY_MESSAGE
  if (file.size > MAX_VIDEO_BYTES) return 'Video is larger than 100 MB.'
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const dec = new TextDecoder('latin1')
  if (head.length < 12 || dec.decode(head.slice(4, 8)) !== 'ftyp' || !BRANDS.has(dec.decode(head.slice(8, 12)))) {
    return 'This file is named .mp4 but is not a valid mp4 video.'
  }
  return null
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const token = (await useSupabase().auth.getSession()).data.session?.access_token
  if (!token) throw new Error('Your session expired. Please sign in again.')
  const res = await fetch(edgeFunctionUrl('video-upload'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'x-client-info': 'eg-social-media/1.0' },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(data.error || `Video service error (HTTP ${res.status})`)
  return data as T
}

export interface UploadedVideo { key: string, bytes: number, name: string }

export async function uploadVideo(file: File, onProgress?: (pct: number) => void): Promise<UploadedVideo> {
  const bad = await checkMp4(file)
  if (bad) throw new Error(bad)
  const signed = await call<{ key: string, upload_url: string, headers: Record<string, string> }>({
    method: 'sign_upload', name: file.name, size: file.size, mime: file.type,
  })
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', signed.upload_url)
    for (const [k, v] of Object.entries(signed.headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)) }
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'))
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload rejected (HTTP ${xhr.status}).`)))
    xhr.send(file)
  })
  const check = await call<{ ok: boolean, error?: string, bytes?: number, key?: string }>({ method: 'verify', key: signed.key })
  if (!check.ok) throw new Error(check.error || 'The server rejected this video.')
  return { key: check.key ?? signed.key, bytes: check.bytes ?? file.size, name: file.name }
}

export async function videoReadUrl(key: string): Promise<string> {
  return (await call<{ url: string }>({ method: 'read_url', key })).url
}
