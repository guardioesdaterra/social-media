# Review notes

Full pass over the repo: bugs, UX/a11y, security and modernization. Nothing here was built or run — apply, then `pnpm install && pnpm check`.

## Bugs fixed
- **`calendario.vue`**: `deleteSiteUpdate` called itself (infinite recursion) — now calls the store.
- **`calendario.vue`**: week title had swapped `monthLabel` args and the wrong month; prev/next in week view jumped a *month* (now ±7 days); the Topics button could never toggle back to the day panel; `deletePost` had no error handling; `initApp` double-initialised stores/realtime.
- **Realtime DELETE was never applied** (posts, topics, newsletters, site updates): Supabase only sends `old` on delete, the code read `new`.
- **Logo 404 in production**: `/EG-Logo.webp` ignored the `/social-media/` base URL (`publicAsset()`).
- **Login always used popup mode**: `isEmbedded` (a computed) was tested without `.value`.
- **Session expired after ~1h**: `autoRefreshToken` was `false`. Now `true`, with `flowType: 'pkce'`; `exchangeCode` no longer fails when `detectSessionInUrl` already exchanged the code.
- **Clock**: invalid IANA ids (`Asia/Rangun`, `Australia_Current`) threw `RangeError` and broke the header; clock state/timer is now shared and ref-counted.
- **Presence**: simulated random "writing/clicking" activity (fake toasts) removed — activity now comes from real input events; presence only joins for signed-in managers; listeners/timers cleaned up; own-cursor overlay removed.
- **Editors**: stuck "Saving…" after a failed save (now driven by store `saving`), no Escape, scroll lock leak (`useModalShell` rewritten), site-update `wayback_url` was overwritten with `url`, "N days ago" shown for future dates, file names stored as the literal `upload`.
- `DayPanel`: `##tag` hashtags; time shown empty for `HH:mm` values (`timeLabel()`); mock store reset `created_at` on every save.
- `package.json`: `supabase:seed` pointed at a non-existent script. `eslint.config.mjs` required packages that weren't dependencies — now uses `withNuxt`.
- `wayback-snapshots.yml`: used `npm ci` in a pnpm repo, shell-injectable `${{ inputs.url }}`, `github.head_ref` empty on schedule, placeholder "diff" step. Replaced by `scripts/wayback-snapshot.mjs`.

## Security
- Newsletter / site-update previews used `v-html` on raw content (stored XSS next to a session in localStorage) → allow-list `sanitizeHtml()`.
- `next` redirect after login validated (`safeRedirect`); `window.open` uses `noopener`; `robots: noindex`.
- Forbidden `Origin` request header removed from all fetches.

## UX / a11y
- Visible nav (Calendar / Newsletters / Site updates) in the header; sign-out lives only in the header.
- Month grid cells are no longer `<button>`s wrapping buttons; chips are real buttons, drag highlight is cleared properly; "today" updates after midnight.
- Timezone menu shows a heading and a ✓ for the current zone (disabled items were hidden before).
- Skip link, `aria-pressed` on toggles, dialog roles, `prefers-reduced-motion`, `lang="en"`, retry buttons, delete confirmations, readable status chips, real stats lines.
- `.eg-prose` typography (the `prose` classes needed a plugin that isn't installed).

## Infra
- Prerender all routes + SPA `404.html` fallback for GitHub Pages deep links.
- `deploy-supabase.mjs` discovers `supabase/functions/*` (workspace/comment/notification functions were never deployed).
- Removed junk: `mock` log file, `.kilo/`, unused `useExitIntent`.

## Not changed (needs your call)
- Newsletter/site-update `datetime-local` values are stored without a timezone; calendar day is derived with `slice(0, 10)`.
- `NotificationCenter`, `useWorkspace` are unused by any page.
- Edge functions/RLS live outside this repo and were not reviewed.
