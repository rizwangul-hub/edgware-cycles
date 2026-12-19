import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

// Pictures change rarely (a new upload gets a new file name), so browsers may keep them for a week.
export const IMAGE_CACHE_CONTROL = 'public, max-age=604800';

// Large PNG/JPEG uploads (banners are ~350 KB PNGs) are sent as WebP to browsers that accept it:
// same picture, a fraction of the size. Each WebP is made once and kept in tmp/webp-cache.
// "sharp" is optional: without it (or if it fails), the original file is sent as before.
const CACHE_DIR = path.resolve(process.cwd(), 'tmp/webp-cache');
const MIN_BYTES = 40 * 1024;
const CONVERTIBLE = /\.(png|jpe?g)$/i;

let sharpPromise;
function loadSharp() {
  if (!sharpPromise) {
    sharpPromise = import('sharp').then((m) => m.default || m).catch(() => null);
  }
  return sharpPromise;
}

const inProgress = new Map();
async function webpFor(file, stat) {
  const sharp = await loadSharp();
  if (!sharp) return null;
  const key = crypto.createHash('sha1').update(`${file}|${stat.mtimeMs}|${stat.size}`).digest('hex');
  const out = path.join(CACHE_DIR, `${key}.webp`);
  if (fs.existsSync(out)) return out;
  if (!inProgress.has(out)) {
    inProgress.set(out, (async () => {
      await fsp.mkdir(CACHE_DIR, { recursive: true });
      const tmp = `${out}.${process.pid}.${Date.now()}.tmp`;
      await sharp(file).rotate().webp({ quality: 80 }).toFile(tmp);
      await fsp.rename(tmp, out);
      return out;
    })().finally(() => inProgress.delete(out)));
  }
  return inProgress.get(out);
}

/** Send a picture file with a week of browser caching, as WebP when that is smaller and accepted. */
export async function sendImage(req, res, file) {
  res.set('Cache-Control', IMAGE_CACHE_CONTROL);
  res.vary('Accept');
  try {
    if (CONVERTIBLE.test(file) && /image\/webp/i.test(req.get('accept') || '')) {
      const stat = await fsp.stat(file);
      if (stat.size >= MIN_BYTES) {
        const webp = await webpFor(file, stat);
        if (webp && (await fsp.stat(webp)).size < stat.size) {
          res.type('image/webp');
          return res.sendFile(webp);
        }
      }
    }
  } catch {
    // fall through to the original file
  }
  return res.sendFile(file);
}

/** Express middleware: serve files under `root` (mounted path stripped) through sendImage. */
export function imageFiles(root) {
  const base = path.resolve(root);
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let rel;
    try {
      rel = decodeURIComponent(req.path);
    } catch {
      return next();
    }
    const file = path.resolve(base, `.${rel}`);
    if (!file.startsWith(base + path.sep)) return next();
    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) return next();
      sendImage(req, res, file).catch(next);
    });
  };
}
