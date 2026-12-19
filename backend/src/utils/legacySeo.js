/**
 * Helpers shared by the legacy SEO capture and the static pre-render.
 */

/**
 * The legacy CubeCart site double-encoded some UTF-8 text (e.g. "–" shown as "â€“").
 * Re-decode those sequences; text without them is returned unchanged.
 */
export function repairMojibake(text) {
  const s = String(text || '');
  if (!/[Â-ô][\u0080-⃿]/.test(s)) return s;
  const cp1252 = {
    0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
    0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91,
    0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98,
    0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f
  };
  const bytes = [];
  for (const ch of s) {
    const code = ch.codePointAt(0);
    if (code < 0x100) bytes.push(code);
    else if (cp1252[code] !== undefined) bytes.push(cp1252[code]);
    else return s; // real non-Latin text: leave untouched
  }
  const decoded = Buffer.from(bytes).toString('utf8');
  return decoded.includes('�') ? s : decoded;
}

/** Legacy CubeCart title format: "<SEO title> - Edgware Cycles", or the store name alone. */
export function legacyTitle(seoTitle, storeName = 'Edgware Cycles') {
  const t = String(seoTitle || '').replace(/\s+/g, ' ').trim();
  return t ? `${t} - ${storeName}` : storeName;
}

/** Map a missing legacy page to its nearest surviving parent category path, else "/". */
export function parentRedirectTarget(missingPath, categoryPathsByDir) {
  let dir = String(missingPath).replace(/\/[^/]*$/, '');
  // A category URL lives in its own folder; start one level up so it never maps to itself.
  if (/\/cat_\d+\.html$/i.test(missingPath)) dir = dir.replace(/\/[^/]*$/, '');
  while (dir) {
    if (categoryPathsByDir.has(dir)) return categoryPathsByDir.get(dir);
    dir = dir.replace(/\/[^/]*$/, '');
  }
  return '/';
}
