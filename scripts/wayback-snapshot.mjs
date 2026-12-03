#!/usr/bin/env node
/**
 * scripts/wayback-snapshot.mjs
 * @why Asks the Internet Archive (Save Page Now 2) to capture every tracked
 *  site-update URL. Used by .github/workflows/wayback-snapshots.yml.
 *
 * Env:
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   – read the tracked URLs
 *   WAYBACK_API_KEY                           – "accesskey:secret" from archive.org/account/s3.php
 *   SINGLE_URL (optional)                     – only snapshot this URL
 *
 * No dependencies: Node 20+ (global fetch).
 */
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, WAYBACK_API_KEY, SINGLE_URL } = process.env

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function isHttpUrl(value) {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

async function trackedUrls() {
  if (SINGLE_URL) return [SINGLE_URL.trim()]
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when SINGLE_URL is not set.')
  }
  const endpoint = `${SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/site_updates?select=url,wayback_url&url=not.is.null`
  const res = await fetch(endpoint, {
    headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
  })
  if (!res.ok) throw new Error(`Supabase responded ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const rows = await res.json()
  return rows.map((r) => r.wayback_url || r.url).filter(Boolean)
}

async function capture(url) {
  const body = new URLSearchParams({ url, if_not_archived_within: '7d', capture_all: '1' })
  const headers = { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }
  if (WAYBACK_API_KEY) headers.Authorization = `LOW ${WAYBACK_API_KEY}`
  const res = await fetch('https://web.archive.org/save', { method: 'POST', headers, body })
  return res.status
}

async function main() {
  const urls = [...new Set(await trackedUrls())].filter(isHttpUrl)
  if (urls.length === 0) {
    console.log('No tracked URLs — nothing to snapshot.')
    return
  }
  let failed = 0
  for (const url of urls) {
    try {
      const status = await capture(url)
      const ok = status >= 200 && status < 300
      console.log(`${ok ? 'OK  ' : 'FAIL'} ${status} ${url}`)
      if (!ok) failed += 1
    } catch (err) {
      failed += 1
      console.log(`FAIL --- ${url}: ${err.message}`)
    }
    await sleep(5000) // be polite to the Save Page Now rate limit
  }
  console.log(`Done: ${urls.length - failed}/${urls.length} requested.`)
  if (failed === urls.length) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
