// Checks the presigner against the AWS documentation example (S3 query-string auth).
// Run: node --experimental-strip-types scripts/test-sigv4.mjs
import { presignUrl } from '../edge-functions/video-upload/sigv4.ts'
const url = await presignUrl({
  method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: '/test.txt',
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  region: 'us-east-1', expiresSeconds: 86400, now: new Date('2013-05-24T00:00:00Z'),
})
const want = 'aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'
const got = new URL(url).searchParams.get('X-Amz-Signature')
console.log(got === want ? 'PASS sigv4 matches AWS test vector' : `FAIL got ${got}`)
process.exit(got === want ? 0 : 1)
