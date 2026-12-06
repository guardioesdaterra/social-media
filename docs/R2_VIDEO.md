# Video upload (mp4 only) to a private R2 bucket

Why: videos used to be stored as base64 inside Postgres, which is heavy and slow. They now go straight from the browser to a private object bucket, and a post keeps only the object key.

How it connects: `lib/videoUpload.ts` (browser checks and calls) -> `edge-functions/video-upload` (decides who may upload, signs URLs, validates the stored file) -> private bucket -> `calendar_posts.video_key` (migration `scripts/migrations/0004_video_r2_key.sql`).

## Flow
1. The browser checks the file: MIME `video/mp4`, `.mp4` name, `ftyp` header bytes, 100 MB maximum.
2. It calls `sign_upload` on the `video-upload` function (manager session required). The function returns a 15 minute presigned PUT URL for a random key `incoming/<uuid>.mp4`. The content type is part of the signature.
3. The browser PUTs the file straight to the bucket. The bytes never pass through the function.
4. The browser calls `verify`, which returns the permanent key `posts/<year>/<uuid>.mp4` after copying the object there and deleting the incoming one (an older tab that still sends a `posts/` key is validated in place).
   Details of the check: The function reads the object size and first bytes: size under 100 MB, content type `video/mp4`, `ftyp` box with a known mp4 brand. A rejected object is deleted (only that key).
5. The post stores only `video_key`. Playback uses `read_url`, a signed GET URL valid for 1 hour. The bucket stays private.

Images stay base64 in Postgres. Old base64 videos keep working until they are replaced.

## Configuration
- Function secrets (never in the repo): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_ENDPOINT`.
- Bucket CORS must allow the site origins for GET, HEAD and PUT with headers Content-Type and Content-Length, and expose ETag.
- Presigned PUT requests use request checksum "when_required".
- The build flag `NUXT_PUBLIC_VIDEO_R2=1` turns the new flow on (set in the deploy workflow).
- The calendar save and read functions must store and return `video_key` (optional, validated as `posts/YYYY/<uuid>.mp4`).

## Checks
- `node --experimental-strip-types scripts/test-sigv4.mjs` matches the published signature test vector.
- `node --experimental-strip-types scripts/test-video-upload.mjs` runs the function against a fake bucket (MOV refused, oversize refused, bad bytes refused and deleted, path traversal refused).
- Verified once against the real bucket: presigned PUT, verify, signed GET (byte identical), range request, and rejection plus deletion of a non-mp4 file.

## Cleanup of abandoned uploads
Uploads that are never verified stay under `incoming/`. A bucket lifecycle rule expires `incoming/` after 2 days. `posts/` has no expiry rule.

## Limits
- A presigned PUT cannot cap the upload size. The cap is enforced at `verify` (the object is deleted when too large). The `incoming/` expiry rule above removes stray uploads.
