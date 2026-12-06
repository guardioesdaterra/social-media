/**
 * edge-functions/video-upload/index.ts   (deploy as supabase/functions/video-upload)
 * @why Receives video uploads for Reels and posts: mp4 only, stored in a private
 *  Cloudflare R2 bucket. The video bytes never pass through the function. The browser
 *  PUTs them straight to R2 with a short-lived presigned URL; the function decides who
 *  may upload, signs the URL, then checks the stored file (size, MIME, mp4 magic bytes)
 *  and removes a rejected upload.
 *
 *  Methods (POST JSON `{ "method": ..., ...params }`, caller must be a signed-in manager):
 *    sign_upload { name, size, mime }  -> { key (incoming/<uuid>.mp4), upload_url, headers, max_bytes, expires_in }
 *    verify      { key }               -> { ok, key (posts/<year>/<uuid>.mp4), bytes, brand } | { ok: false, error }
 *      Uploads land under incoming/; verify checks them and copies them to posts/. A rule on the bucket
 *      expires incoming/ after 2 days, so abandoned uploads clean themselves up and posts/ is never touched.
 *    read_url    { key }               -> { url, expires_in }   (signed GET, 1 hour)
 *
 *  Secrets (supabase secrets set ...), never in the repo or the browser:
 *    R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
 *    ALLOWED_ORIGINS (optional, comma list; default https://guardioesdaterra.github.io)
 * @notes Reuse the existing gate so there is one definition of "manager". [near: const gate = await fetch(`${base}/functions/v1/i]
 * @notes Only the object this call was asked about, and only because it failed validation. [near: await fetch(await sign('DELETE', key, 60), { met]
 */
import { presignUrl } from './sigv4.ts'

const MAX_BYTES = 100 * 1024 * 1024
const UPLOAD_TTL = 900
const READ_TTL = 3600
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const INCOMING_RE = new RegExp(`^incoming/${UUID}\\.mp4$`)
const KEY_RE = /^posts\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$/
// ISO base media "ftyp" brands that real-world mp4 files use
const BRANDS = new Set(['isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'dash', 'M4V ', 'M4A ', 'mmp4', 'f4v '])

const env = (k: string): string => {
  const v = Deno.env.get(k)
  if (!v) throw new Error(`${k} is not configured`)
  return v
}

function cors(req: Request): Record<string, string> {
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') || 'https://guardioesdaterra.github.io').split(',').map((s) => s.trim())
  const origin = req.headers.get('origin') || ''
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0]!,
    'Access-Control-Allow-Headers': 'authorization, content-type, x-client-info, apikey',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}
function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } })
}

async function requireManager(req: Request): Promise<void> {
  const auth = req.headers.get('authorization') || ''
  if (!auth.startsWith('Bearer ')) throw new HttpError(401, 'Sign in first.')
  const base = env('SUPABASE_URL')
  const me = await fetch(`${base}/auth/v1/user`, { headers: { Authorization: auth, apikey: env('SUPABASE_ANON_KEY') } })
  if (!me.ok) throw new HttpError(401, 'Your session expired.')
  const email = ((await me.json()) as { email?: string }).email || ''
  const gate = await fetch(`${base}/functions/v1/is-manager`, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json', apikey: env('SUPABASE_ANON_KEY') },
    body: JSON.stringify({ email }),
  })
  const ok = gate.ok && ((await gate.json()) as { is_manager?: boolean }).is_manager === true
  if (!ok) throw new HttpError(403, 'Only managers can upload videos.')
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

const r2Host = () => `${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`
const objPath = (key: string) => `/${env('R2_BUCKET')}/${key}`
const sign = (method: 'GET' | 'PUT' | 'HEAD' | 'DELETE', key: string, ttl: number, signedHeaders?: Record<string, string>) =>
  presignUrl({
    method, host: r2Host(), path: objPath(key), region: 'auto', expiresSeconds: ttl, signedHeaders,
    accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY'),
  })

function checkKey(key: unknown): string {
  if (typeof key !== 'string' || !KEY_RE.test(key)) throw new HttpError(400, 'Invalid video key.')
  return key
}

function checkIncoming(key: unknown): string {
  if (typeof key !== 'string' || !INCOMING_RE.test(key)) throw new HttpError(400, 'Invalid video key.')
  return key
}

async function signUpload(params: Record<string, unknown>) {
  const name = String(params.name ?? '')
  const size = Number(params.size)
  if (params.mime !== 'video/mp4' || !/\.mp4$/i.test(name)) throw new HttpError(415, 'Only .mp4 files (video/mp4) are accepted.')
  if (!Number.isFinite(size) || size < 1 || size > MAX_BYTES) throw new HttpError(413, `Video must be between 1 byte and ${MAX_BYTES / 1024 / 1024} MB.`)
  const key = `incoming/${crypto.randomUUID()}.mp4`
  const upload_url = await sign('PUT', key, UPLOAD_TTL, { 'content-type': 'video/mp4' })
  return { key, upload_url, headers: { 'Content-Type': 'video/mp4' }, max_bytes: MAX_BYTES, expires_in: UPLOAD_TTL }
}

/** Size, MIME and mp4 magic-byte checks. A rejected object is deleted. */
async function validate(key: string): Promise<{ ok: true, bytes: number, brand: string } | { ok: false, error: string }> {
  const head = await fetch(await sign('HEAD', key, 60), { method: 'HEAD' })
  if (!head.ok) return { ok: false, error: 'Upload not found. Try again.' }
  const bytes = Number(head.headers.get('content-length') || 0)
  const fail = async (error: string) => {
    await fetch(await sign('DELETE', key, 60), { method: 'DELETE' })
    return { ok: false as const, error }
  }
  if (bytes < 12 || bytes > MAX_BYTES) return fail(`Video must be under ${MAX_BYTES / 1024 / 1024} MB.`)
  if ((head.headers.get('content-type') || '').split(';')[0] !== 'video/mp4') return fail('Stored file is not video/mp4.')
  const first = await fetch(await sign('GET', key, 60), { headers: { Range: 'bytes=0-4095' } })
  const buf = new Uint8Array(await first.arrayBuffer())
  const tag = new TextDecoder('latin1').decode(buf.slice(4, 8))
  const brand = new TextDecoder('latin1').decode(buf.slice(8, 12))
  if (tag !== 'ftyp' || !BRANDS.has(brand)) return fail('The file is not a valid mp4.')
  return { ok: true, bytes, brand }
}

async function verify(params: Record<string, unknown>) {
  const raw = params.key
  // Older browser tabs still send a posts/ key from before the incoming/ prefix: keep that path working.
  if (typeof raw === 'string' && KEY_RE.test(raw)) {
    const v = await validate(raw)
    return v.ok ? { ok: true, key: raw, bytes: v.bytes, brand: v.brand } : v
  }
  const key = checkIncoming(raw)
  const v = await validate(key)
  if (!v.ok) return v
  // Promote: copy to the permanent posts/ key, then drop the incoming object. Only incoming/ expires.
  const final = `posts/${new Date().getUTCFullYear()}/${key.slice('incoming/'.length)}`
  const copy = await fetch(await sign('PUT', final, 60, { 'x-amz-copy-source': `/${env('R2_BUCKET')}/${key}` }), {
    method: 'PUT', headers: { 'x-amz-copy-source': `/${env('R2_BUCKET')}/${key}` },
  })
  if (!copy.ok) return { ok: false, error: 'Could not store the video. Try again.' }
  const check = await fetch(await sign('HEAD', final, 60), { method: 'HEAD' })
  if (!check.ok || Number(check.headers.get('content-length') || 0) !== v.bytes) return { ok: false, error: 'Could not store the video. Try again.' }
  await fetch(await sign('DELETE', key, 60), { method: 'DELETE' })
  return { ok: true, key: final, bytes: v.bytes, brand: v.brand }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) })
  if (req.method !== 'POST') return json(req, { error: 'POST only' }, 405)
  try {
    await requireManager(req)
    const body = (await req.json()) as { method?: string } & Record<string, unknown>
    switch (body.method) {
      case 'sign_upload': return json(req, await signUpload(body))
      case 'verify': return json(req, await verify(body))
      case 'read_url': return json(req, { url: await sign('GET', checkKey(body.key), READ_TTL), expires_in: READ_TTL })
      default: return json(req, { error: 'Unknown method' }, 400)
    }
  } catch (e) {
    if (e instanceof HttpError) return json(req, { error: e.message }, e.status)
    console.error('[video-upload]', e)
    return json(req, { error: 'Video service error' }, 500)
  }
})
