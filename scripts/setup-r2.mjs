#!/usr/bin/env node
/**
 * scripts/setup-r2.mjs
 * @why One-shot setup of the Cloudflare R2 bucket for post videos: creates the bucket,
 *  sets CORS for the site origin, derives the S3 access keys from the API token, and
 *  (only with --apply-secrets) stores them as Supabase edge function secrets.
 *  Default is a dry run that changes nothing.
 *
 * Needs, as environment variables (never as arguments, never committed):
 *   CF_API_TOKEN    Cloudflare API token with "Workers R2 Storage: Edit"
 *   CF_ACCOUNT_ID   Cloudflare account id
 * Optional: R2_BUCKET (default eg-social-videos), SITE_ORIGINS (comma list),
 *   SUPABASE_PROJECT_REF (for --apply-secrets).
 *
 * Run:  node scripts/setup-r2.mjs            (dry run, read-only checks)
 *       node scripts/setup-r2.mjs --apply    (create bucket + CORS)
 *       node scripts/setup-r2.mjs --apply --apply-secrets
 *
 * S3 keys: for a Cloudflare API token, Access Key ID = the token id and
 * Secret Access Key = SHA-256 (hex) of the token value (Cloudflare R2 docs, "API tokens").
 */
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const token = process.env.CF_API_TOKEN
const account = process.env.CF_ACCOUNT_ID
const bucket = process.env.R2_BUCKET || 'eg-social-videos'
const origins = (process.env.SITE_ORIGINS || 'https://guardioesdaterra.github.io,http://localhost:3000').split(',').map((s) => s.trim())
const apply = process.argv.includes('--apply')
const applySecrets = process.argv.includes('--apply-secrets')
if (!token || !account) { console.error('Set CF_API_TOKEN and CF_ACCOUNT_ID in the environment.'); process.exit(1) }

const api = async (method, path, body) => {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  return { ok: res.ok && json.success !== false, status: res.status, json }
}
const step = (m) => console.log(`[r2] ${m}`)

// 1) token check and id
let verify = await api('GET', `/accounts/${account}/tokens/verify`)
if (!verify.ok) verify = await api('GET', '/user/tokens/verify')
if (!verify.ok) { console.error('[r2] token rejected:', verify.status, JSON.stringify(verify.json.errors ?? [])); process.exit(1) }
const tokenId = verify.json.result.id
step(`token ok (status ${verify.json.result.status})`)

// 2) bucket
const list = await api('GET', `/accounts/${account}/r2/buckets`)
if (!list.ok) { console.error('[r2] cannot list buckets:', list.status, JSON.stringify(list.json.errors ?? [])); process.exit(1) }
const exists = (list.json.result?.buckets ?? []).some((b) => b.name === bucket)
step(exists ? `bucket "${bucket}" already exists` : `bucket "${bucket}" will be created (private, no public access)`)
if (!exists && apply) {
  const r = await api('POST', `/accounts/${account}/r2/buckets`, { name: bucket })
  if (!r.ok) { console.error('[r2] create failed:', r.status, JSON.stringify(r.json.errors ?? [])); process.exit(1) }
  step('bucket created')
}

// 3) CORS: browser PUT of the mp4 and GET for playback
const cors = { rules: [{ id: 'site-upload', allowed: { origins, methods: ['PUT', 'GET', 'HEAD'], headers: ['content-type', 'range'] }, exposeHeaders: ['ETag', 'Content-Length', 'Content-Range'], maxAgeSeconds: 3600 }] }
step(`CORS: origins ${origins.join(', ')}; methods PUT, GET, HEAD`)
if (apply) {
  const r = await api('PUT', `/accounts/${account}/r2/buckets/${bucket}/cors`, cors)
  if (!r.ok) { console.error('[r2] CORS failed:', r.status, JSON.stringify(r.json.errors ?? [])); process.exit(1) }
  step('CORS set')
}

// 4) S3 keys and Supabase secrets
const secrets = {
  R2_ACCOUNT_ID: account,
  R2_BUCKET: bucket,
  R2_ACCESS_KEY_ID: tokenId,
  R2_SECRET_ACCESS_KEY: createHash('sha256').update(token).digest('hex'),
  ALLOWED_ORIGINS: origins.filter((o) => o.startsWith('https://')).join(','),
}
step(`edge function secrets to set: ${Object.keys(secrets).join(', ')} (values not printed)`)
if (apply && applySecrets) {
  const ref = process.env.SUPABASE_PROJECT_REF
  if (!ref) { console.error('[r2] set SUPABASE_PROJECT_REF to apply secrets'); process.exit(1) }
  const dir = mkdtempSync(join(tmpdir(), 'r2-'))
  const file = join(dir, 'secrets.env')
  writeFileSync(file, Object.entries(secrets).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 })
  const r = spawnSync('npx', ['--yes', 'supabase', 'secrets', 'set', '--env-file', file, '--project-ref', ref], { stdio: 'inherit' })
  rmSync(dir, { recursive: true, force: true })
  if (r.status !== 0) process.exit(r.status ?? 1)
  step('secrets stored in Supabase')
}
if (!apply) step('dry run only. Add --apply to create the bucket and CORS.')
