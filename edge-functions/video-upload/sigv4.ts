/**
 * edge-functions/video-upload/sigv4.ts
 * @why Minimal AWS Signature V4 query-string presigner (WebCrypto only, no SDK) for
 *  Cloudflare R2's S3 API. Verified against the AWS documentation test vector
 *  (see scripts/test-sigv4.mjs).
 */
const enc = new TextEncoder()

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
async function sha256Hex(s: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)))
}
async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return crypto.subtle.sign('HMAC', k, enc.encode(data))
}
/** RFC 3986 encode, as SigV4 requires. */
function uriEncode(s: string, keepSlash = false): string {
  return [...s].map((ch) => {
    if (/[A-Za-z0-9_.~-]/.test(ch)) return ch
    if (ch === '/' && keepSlash) return ch
    return [...enc.encode(ch)].map((b) => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join('')
  }).join('')
}

export interface PresignInput {
  method: 'GET' | 'PUT' | 'HEAD' | 'DELETE'
  host: string
  /** Path as sent, for example `/bucket/posts/abc.mp4` */
  path: string
  accessKeyId: string
  secretAccessKey: string
  region: string
  expiresSeconds: number
  /** Headers that must match when the URL is used (lowercase names), for example content-type. */
  signedHeaders?: Record<string, string>
  now?: Date
  service?: string
}

export async function presignUrl(i: PresignInput): Promise<string> {
  const now = i.now ?? new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const date = amzDate.slice(0, 8)
  const service = i.service ?? 's3'
  const scope = `${date}/${i.region}/${service}/aws4_request`
  const headers: Record<string, string> = { host: i.host, ...(i.signedHeaders ?? {}) }
  const names = Object.keys(headers).sort()
  const query: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${i.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(i.expiresSeconds),
    'X-Amz-SignedHeaders': names.join(';'),
  }
  const canonicalQuery = Object.keys(query).sort().map((k) => `${uriEncode(k)}=${uriEncode(query[k]!)}`).join('&')
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]!.trim()}\n`).join('')
  const canonicalRequest = [
    i.method,
    uriEncode(i.path, true),
    canonicalQuery,
    canonicalHeaders,
    names.join(';'),
    'UNSIGNED-PAYLOAD',
  ].join('\n')
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256Hex(canonicalRequest)].join('\n')
  let k: ArrayBuffer = await hmac(enc.encode('AWS4' + i.secretAccessKey), date)
  k = await hmac(k, i.region)
  k = await hmac(k, service)
  k = await hmac(k, 'aws4_request')
  const signature = hex(await hmac(k, stringToSign))
  return `https://${i.host}${uriEncode(i.path, true)}?${canonicalQuery}&X-Amz-Signature=${signature}`
}
