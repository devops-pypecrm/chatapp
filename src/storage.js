// File storage for user uploads. Local disk by default (UPLOAD_DIR). Set S3_BUCKET (+ AWS_REGION, optional S3_PUBLIC_BASE) to use S3.
// S3 needs `npm i @aws-sdk/client-s3` and an instance/task IAM role with s3:PutObject and s3:DeleteObject on the bucket.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = Number(process.env.MAX_UPLOAD_BYTES || 2 * 1024 * 1024);
// Detect the real type from magic bytes. The client-sent Content-Type is never trusted.
function sniff(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
async function put(buf, mime, userId) {
  const key = `avatars/${userId}-${crypto.randomBytes(8).toString('hex')}.${TYPES[mime]}`;
  if (process.env.S3_BUCKET) {
    const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
    await new S3Client({ region: process.env.AWS_REGION }).send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: buf, ContentType: mime, CacheControl: 'public, max-age=31536000, immutable' }));
    return (process.env.S3_PUBLIC_BASE || `https://${process.env.S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com`) + '/' + key;
  }
  const file = path.join(DIR, key); await fs.promises.mkdir(path.dirname(file), { recursive: true }); await fs.promises.writeFile(file, buf);
  return '/uploads/' + key;
}
async function remove(url) {
  if (!url) return;
  try {
    if (process.env.S3_BUCKET && /^https?:/.test(url)) { const { S3Client, DeleteObjectCommand } = require('@aws-sdk/client-s3'); await new S3Client({ region: process.env.AWS_REGION }).send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: new URL(url).pathname.slice(1) })); }
    else if (url.startsWith('/uploads/')) { const f = path.join(DIR, url.slice('/uploads/'.length)); if (f.startsWith(DIR + path.sep)) await fs.promises.unlink(f); }
  } catch {}
}
module.exports = { put, remove, sniff, DIR, MAX_BYTES, TYPES };
