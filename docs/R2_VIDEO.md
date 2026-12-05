# Video upload (mp4 only) to Cloudflare R2

## Flow
1. Browser checks the file: MIME `video/mp4`, `.mp4` name, `ftyp` header bytes, 100 MB max (`lib/videoUpload.ts`).
2. Browser calls the `video-upload` edge function `sign_upload` (manager session required, same gate as `is-manager`). The function returns a 15 minute presigned PUT URL for a random key `posts/<year>/<uuid>.mp4`. The content type is part of the signature.
3. Browser PUTs the file straight to R2 (CORS allows the site origin). The bytes never pass through the function.
4. Browser calls `verify`. The function reads the object size and first bytes from R2: size under 100 MB, content type `video/mp4`, `ftyp` box with a known mp4 brand. A rejected object is deleted (only that key).
5. The post stores only `video_key` (migration `0004_video_r2_key.sql`). Playback uses `read_url`, a signed GET URL valid for 1 hour. The bucket stays private.

Images stay base64 in Postgres as before. Old base64 videos keep working until re-uploaded.

## Current state (set up by the Cloudflare agent, 15:05)
- Bucket `eg-social-videos` exists, private. CORS applied for http://localhost:3000, http://localhost:3001 and https://guardioesdaterra.github.io (GET, HEAD, PUT; headers Content-Type, Content-Length; exposes ETag). The social-media production origin is still to be confirmed by the user.
- S3 endpoint `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, region `auto`. Env names for the edge function: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=eg-social-videos`, `R2_ENDPOINT`. Values live in the vault, never in the repo.
- Not done yet (needs the user's OK): set the Supabase secrets, deploy the function, run migration 0004. `setup-r2.mjs` is still a dry run by default and is only needed again if the bucket or CORS must be recreated.

## What is needed to turn it on
- R2 enabled on the Cloudflare account, then `CF_API_TOKEN` (Workers R2 Storage: Edit) and `CF_ACCOUNT_ID` in the environment: `node scripts/setup-r2.mjs` (dry run), `--apply` (bucket + CORS), `--apply --apply-secrets` (stores the 5 secrets in Supabase). The S3 keys are derived from the token (key id = token id, secret = SHA-256 of the token value).
- Deploy `edge-functions/video-upload/` as `supabase/functions/video-upload` (the `supabase/` folder is git-ignored here).
- Run migration 0004. Make `calendar-save` and `calendar-get` (outside this repo) read and write `video_key`.
- Build with `NUXT_PUBLIC_VIDEO_R2=1`. Until then new videos still use base64, but mp4 only is already enforced in the UI.

## Checks
- `node --experimental-strip-types scripts/test-sigv4.mjs` matches the AWS documentation signature vector.
- `node --experimental-strip-types scripts/test-video-upload.mjs` runs the function against a fake R2 (MOV refused, oversize refused, bad bytes refused and deleted, path traversal refused).
- Not tested against a real R2 bucket yet (R2 is not enabled on the account).

## Limits
- A presigned PUT cannot cap the upload size. The cap is enforced at `verify` (the object is deleted when too large). Add an R2 lifecycle rule to expire stray uploads if wanted.
