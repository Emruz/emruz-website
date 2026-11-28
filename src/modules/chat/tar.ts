import 'server-only';
import zlib from 'node:zlib';

// A copy of the kits tar reader (src/lib/server/kits/content-core.ts), so the module needs no site code.

const MAX_UNPACKED = 25 * 1024 * 1024;
const MAX_ENTRIES = 3000;

/**
 * Reads a .tar.gz into memory. Regular files only; the top folder
 * (emruz-kb-<sha>/) is stripped; paths with .. or a leading / are rejected.
 */
export function readTarGz(gz: Buffer): Map<string, Buffer> {
  const tar = zlib.gunzipSync(gz, { maxOutputLength: MAX_UNPACKED });
  const files = new Map<string, Buffer>();
  let off = 0;
  let longName: string | null = null;
  let entries = 0;
  const str = (a: number, b: number) => tar.subarray(off + a, off + b).toString('utf8').replace(/\0[\s\S]*$/, '');
  while (off + 512 <= tar.length) {
    if (tar.subarray(off, off + 512).every((x) => x === 0)) break;
    if (++entries > MAX_ENTRIES) throw new Error('archive has too many entries');
    const size = parseInt(str(124, 136).trim() || '0', 8);
    const type = String.fromCharCode(tar[off + 156] || 48);
    const prefix = str(345, 500);
    let name = longName ?? (prefix ? `${prefix}/${str(0, 100)}` : str(0, 100));
    longName = null;
    const body = tar.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === 'L') {
      longName = body.toString('utf8').replace(/\0[\s\S]*$/, '');
      continue;
    }
    if (type === 'x') {
      const m = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8'));
      if (m) longName = m[1];
      continue;
    }
    if (type !== '0' && type !== '\0') continue; // folders, links and the rest
    name = name.split('/').slice(1).join('/');
    if (!name || name.startsWith('/') || name.split('/').includes('..')) continue;
    files.set(name, Buffer.from(body));
  }
  return files;
}
