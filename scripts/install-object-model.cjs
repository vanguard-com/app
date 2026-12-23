/* global __dirname */
// Restore the reviewed official TensorFlow EfficientDet-Lite2 asset without changing its pinned checksum.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const metadata = JSON.parse(
  fs.readFileSync(path.join(root, 'assets/models/efficientdet-lite2.json'), 'utf8'),
);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumi-objects-'));
try {
  const download = path.join(temp, 'model.tflite');
  execFileSync(
    'curl',
    [
      '--fail',
      '--location',
      '--proto',
      '=https',
      '--tlsv1.2',
      '--silent',
      '--show-error',
      metadata.source,
      '-o',
      download,
    ],
    { stdio: 'inherit' },
  );
  const bytes = fs.readFileSync(download);
  if (
    bytes.length !== metadata.bytes ||
    bytes.toString('ascii', 4, 8) !== 'TFL3' ||
    crypto.createHash('sha256').update(bytes).digest('hex') !== metadata.sha256
  )
    throw new Error('Object model changed; review its source and checksum before replacing it');
  fs.writeFileSync(path.join(root, 'assets/models/efficientdet-lite2.tflite'), bytes);
  console.warn('Installed verified object model:', bytes.length, 'bytes');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
