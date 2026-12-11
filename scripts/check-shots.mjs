// Verify the screenshots: PNG magic, dimensions, size caps (gate: long side
// <= 1280, short side >= 480, each <= 256 KiB).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'screenshots';
let ok = true;
for (const name of readdirSync(dir).sort()) {
  if (name.startsWith('.')) continue;
  const path = join(dir, name);
  const buf = readFileSync(path);
  const size = statSync(path).size;
  const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf.length > 2 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  let dims = '?';
  if (isPng) dims = `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
  const longSide = isPng ? Math.max(buf.readUInt32BE(16), buf.readUInt32BE(20)) : 0;
  const shortSide = isPng ? Math.min(buf.readUInt32BE(16), buf.readUInt32BE(20)) : 0;
  const valid = (isPng || isJpeg) && size <= 262144 && longSide <= 1280 && shortSide >= 480;
  if (!valid) ok = false;
  console.log(`${name}: ${isPng ? 'PNG' : isJpeg ? 'JPEG' : 'NOT AN IMAGE'} ${dims} ${size} bytes ${valid ? 'OK' : 'FAIL'}`);
}
process.exitCode = ok ? 0 : 1;
