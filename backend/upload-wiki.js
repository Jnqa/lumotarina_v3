require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

const root = path.resolve(__dirname, '..', 'frontend', 'public', 'lore');
const bucket = process.env.S3_BUCKET || 'lumotarina-public';
const endpoint = process.env.S3_ENDPOINT;
if (!endpoint || !process.env.S3_ACCESS_KEY || !process.env.S3_SECRET_KEY) throw new Error('S3 credentials are not configured');
const s3 = new S3Client({ endpoint: `https://${endpoint}:${process.env.S3_PORT || '443'}`, region: process.env.S3_REGION || 'ru-1', credentials: { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY }, forcePathStyle: true });

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filePath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(filePath) : [filePath];
  });
}

(async () => {
  const files = walk(root).filter(filePath => filePath.endsWith('.md') || path.basename(filePath) === 'index.json');
  for (const filePath of files) {
    const relative = path.relative(root, filePath).split(path.sep).join('/');
    const key = `lore/wiki/${relative}`;
    const contentType = filePath.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/markdown; charset=utf-8';
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: fs.readFileSync(filePath), ContentType: contentType }));
    console.log(`Uploaded ${key}`);
  }
  console.log(`Uploaded ${files.length} wiki objects to s3://${bucket}/lore/wiki/`);
})().catch(error => { console.error(error); process.exitCode = 1; });
