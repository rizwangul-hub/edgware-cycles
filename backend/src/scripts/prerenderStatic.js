/**
 * Pre-render static SEO pages into frontend/dist after `vite build`, so crawlers that
 * do not run JavaScript see the same title/description/keywords as the legacy PHP site.
 *
 *   cd frontend && npm run build
 *   cd ../backend && npm run seo:prerender
 *
 * Writes (inside frontend/dist):
 *   prod_<id>.html, cat_<id>.html, info_<id>.html  - one page per live legacy id; .htaccess
 *       serves them for every nested legacy URL such as /our-bicycle/probike/cat_174.html
 *   sitemap.xml                                     - canonical URLs on SEO_SITE_URL
 *   .htaccess legacy-redirects block                - 301s for legacy pages that no longer exist
 *
 * Tags come from src/seo/legacy-seo.json (captured from the old site by `npm run seo:capture`).
 * A non-empty SEO field edited in the database wins over the snapshot.
 * Read-only against MongoDB.
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import DocumentPage from '../models/DocumentPage.js';
import { legacyTitle, parentRedirectTarget, repairMojibake } from '../utils/legacySeo.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const SITE_URL = (process.env.SEO_SITE_URL || 'https://edgwarecycles.co.uk').replace(/\/+$/, '');
const API_URL = (process.env.PUBLIC_API_URL || 'https://api.edgwarecycles.co.uk').replace(/\/+$/, '');
const DIST_DIR = path.resolve(process.cwd(), '../frontend/dist');
const SNAPSHOT = path.resolve(process.cwd(), 'src/seo/legacy-seo.json');
const BEGIN = '# BEGIN legacy-redirects';
const END = '# END legacy-redirects';

const escapeHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NAMED_ENTITIES = {
  nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', pound: '\u00a3', euro: '\u20ac',
  rsquo: '\u2019', lsquo: '\u2018', rdquo: '\u201d', ldquo: '\u201c', ndash: '\u2013', mdash: '\u2014',
  hellip: '\u2026', copy: '\u00a9', reg: '\u00ae', trade: '\u2122', deg: '\u00b0',
  bull: '\u2022', middot: '\u00b7', times: '\u00d7', raquo: '\u00bb', laquo: '\u00ab', ordm: '\u00ba',
  uml: '\u00a8', acirc: '\u00e2', eacute: '\u00e9', oacute: '\u00f3', aacute: '\u00e1', iacute: '\u00ed',
  uacute: '\u00fa', frac12: '\u00bd', lrm: '', rlm: '', shy: '',
  qout: '"' // common typo in the legacy product data
};
const decodeOnce = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+\d*);/gi, (m, name) => NAMED_ENTITIES[name] ?? NAMED_ENTITIES[name.toLowerCase()] ?? m);
// Some legacy text was escaped twice (e.g. "&amp;raquo;"), so decode twice.
const decodeEntities = (s) => decodeOnce(decodeOnce(s));
/** Plain text from stored HTML: tags removed, entities decoded, legacy encoding damage repaired. */
const text = (html) => repairMojibake(decodeEntities(String(html || '')
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')))
  .replace(/\u00c2(?=[\s\u00a0])/g, '')
  .replace(/\s+/g, ' ')
  .trim();
const clip = (s, n) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}\u2026` : s);
const money = (n) => `\u00a3${Number(n || 0).toFixed(2)}`;
const imageUrl = (img) => {
  if (!img) return '';
  if (/^https?:\/\//i.test(img)) return img;
  return `${API_URL}${img.startsWith('/') ? img : `/images/uploads/${img}`}`;
};

/** Database SEO fields win when set; otherwise use what the legacy site served. */
function seoTags(doc, legacy, fallbackName) {
  const dbTitle = String(doc.metaTitle || '').trim();
  return {
    title: dbTitle ? legacyTitle(text(dbTitle)) : (text(legacy?.title) || legacyTitle(fallbackName)),
    description: text(doc.metaDesc) || text(legacy?.description),
    keywords: text(doc.metaKeywords) || text(legacy?.keywords)
  };
}

function renderPage(template, { title, description, keywords, canonicalUrl, ogImage, jsonLd, bodyHtml }) {
  let html = template;
  const replaceTag = (re, tag) => { html = re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`); };
  replaceTag(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  replaceTag(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${escapeHtml(description)}" />`);
  replaceTag(/<meta\s+name="keywords"[^>]*>/i, `<meta name="keywords" content="${escapeHtml(keywords)}" />`);
  replaceTag(/<meta\s+property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeHtml(title)}" />`);
  replaceTag(/<meta\s+property="og:description"[^>]*>/i, `<meta property="og:description" content="${escapeHtml(description)}" />`);
  const extraHead = [
    '<meta name="ec-prerendered" content="1" data-ec-prerender />',
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : '',
    jsonLd ? `<script type="application/ld+json" data-ec-prerender>${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''
  ].filter(Boolean).join('\n    ');
  html = html.replace('</head>', `    ${extraHead}\n  </head>`);
  return html.replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`);
}

function updateHtaccess(redirects) {
  const file = path.join(DIST_DIR, '.htaccess');
  const current = fs.readFileSync(file, 'utf8');
  if (!current.includes(BEGIN) || !current.includes(END)) {
    throw new Error(`${file} is missing the "${BEGIN}" / "${END}" markers.`);
  }
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  const lines = redirects.map(({ type, id, target }) =>
    `  RewriteRule ^(?:.*/)?${type}_${id}\\.html$ ${target.replace(/ /g, '%20')} [R=301,L,NE]`);
  const block = `${BEGIN}\n  # Legacy pages with no live equivalent -> nearest parent category (generated; do not edit)\n${lines.join('\n')}\n  ${END}`;
  fs.writeFileSync(file, current.replace(new RegExp(`${escapeRe(BEGIN)}[\\s\\S]*?${escapeRe(END)}`), block));
}

async function run() {
  const indexPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexPath)) throw new Error(`Build the frontend first: ${indexPath} not found.`);
  const template = fs.readFileSync(indexPath, 'utf8');
  if (template.includes('ec-prerendered')) throw new Error('dist/index.html is already pre-rendered; run `npm run build` in frontend first.');
  const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
  const legacy = snapshot.items;

  // Remove pages from earlier runs so deleted products cannot linger.
  for (const name of fs.readdirSync(DIST_DIR)) {
    if (/^(prod|cat|info)_\d+\.html$/.test(name)) fs.rmSync(path.join(DIST_DIR, name));
  }
  for (const dir of ['product', 'page']) fs.rmSync(path.join(DIST_DIR, dir), { recursive: true, force: true });

  await mongoose.connect(process.env.MONGODB_URI);
  const [categories, products, documents] = await Promise.all([
    Category.find({ hide: { $ne: true } }).lean(),
    Product.find({ disabled: { $ne: true } }).lean(),
    DocumentPage.find({}).lean()
  ]);
  await mongoose.disconnect();

  const pathOf = (type, id) => legacy[`${type}:${id}`]?.path || `/${type}_${id}.html`;
  const live = new Set();
  const sitemap = [{ loc: `${SITE_URL}/`, freq: 'daily', priority: '1.0' }];
  const write = (type, id, html) => {
    fs.writeFileSync(path.join(DIST_DIR, `${type}_${id}.html`), html, 'utf8');
    live.add(`${type}:${id}`);
  };

  const catById = new Map(categories.filter((c) => c.legacyCatId).map((c) => [c.legacyCatId, c]));
  const productsByCat = new Map();
  for (const p of products) {
    for (const catId of p.legacyCatIds || []) {
      if (!productsByCat.has(catId)) productsByCat.set(catId, []);
      productsByCat.get(catId).push(p);
    }
  }
  const breadcrumb = (catId) => {
    const trail = [];
    for (let c = catById.get(catId), guard = 0; c && guard < 10; c = catById.get(c.parentLegacyId), guard++) trail.unshift(c);
    return `<nav aria-label="Breadcrumb"><a href="/">Home</a>${trail.map((c) => ` &rsaquo; <a href="${escapeHtml(pathOf('cat', c.legacyCatId))}">${escapeHtml(text(c.name))}</a>`).join('')}</nav>`;
  };

  for (const c of categories) {
    if (!c.legacyCatId) continue;
    const id = c.legacyCatId;
    const canonicalUrl = SITE_URL + pathOf('cat', id);
    const tags = seoTags(c, legacy[`cat:${id}`], text(c.name));
    const subcats = categories.filter((s) => s.parentLegacyId === id && s.legacyCatId);
    const items = (productsByCat.get(id) || []).slice(0, 200);
    const bodyHtml = [
      '<main class="ec-prerender">',
      breadcrumb(id),
      `<h1>${escapeHtml(text(c.name))}</h1>`,
      text(c.description) ? `<p>${escapeHtml(clip(text(c.description), 1500))}</p>` : '',
      subcats.length ? `<ul>${subcats.map((s) => `<li><a href="${escapeHtml(pathOf('cat', s.legacyCatId))}">${escapeHtml(text(s.name))}</a></li>`).join('')}</ul>` : '',
      items.length ? `<ul>${items.map((p) => `<li><a href="${escapeHtml(pathOf('prod', p.legacyProductId))}">${escapeHtml(text(p.name))}</a> ${money(p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price)}</li>`).join('')}</ul>` : '',
      '</main>'
    ].join('');
    write('cat', id, renderPage(template, { ...tags, canonicalUrl, bodyHtml }));
    sitemap.push({ loc: canonicalUrl, freq: 'weekly', priority: '0.8' });
  }

  for (const p of products) {
    if (!p.legacyProductId) continue;
    const id = p.legacyProductId;
    const canonicalUrl = SITE_URL + pathOf('prod', id);
    const tags = seoTags(p, legacy[`prod:${id}`], text(p.name));
    const price = p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price;
    const image = imageUrl(p.image);
    const description = clip(text(p.description), 3000);
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: text(p.name),
      description: clip(description || tags.description || text(p.name), 500),
      sku: p.productCode || String(id),
      ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
      ...(image ? { image: [image] } : {}),
      offers: {
        '@type': 'Offer',
        priceCurrency: 'GBP',
        price: Number(price || 0).toFixed(2),
        availability: p.purchasable === false || (p.useStockLevel && p.stockLevel <= 0)
          ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        url: canonicalUrl
      }
    };
    const bodyHtml = [
      '<main class="ec-prerender">',
      breadcrumb(p.primaryLegacyCatId || (p.legacyCatIds || [])[0]),
      `<h1>${escapeHtml(text(p.name))}</h1>`,
      image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(text(p.name))}" width="300" loading="lazy" />` : '',
      `<p>Price: ${money(price)}</p>`,
      description ? `<p>${escapeHtml(description)}</p>` : '',
      '</main>'
    ].join('');
    write('prod', id, renderPage(template, { ...tags, canonicalUrl, ogImage: image, jsonLd, bodyHtml }));
    sitemap.push({ loc: canonicalUrl, freq: 'weekly', priority: '0.7' });
  }

  for (const d of documents) {
    if (!d.legacyDocId) continue;
    const id = d.legacyDocId;
    const canonicalUrl = SITE_URL + pathOf('info', id);
    const tags = seoTags(d, legacy[`info:${id}`], text(d.title));
    const body = clip(text(d.content), 5000);
    const bodyHtml = `<main class="ec-prerender"><h1>${escapeHtml(text(d.title))}</h1>${body ? `<p>${escapeHtml(body)}</p>` : ''}</main>`;
    write('info', id, renderPage(template, { ...tags, canonicalUrl, bodyHtml }));
    sitemap.push({ loc: canonicalUrl, freq: 'monthly', priority: '0.5' });
  }

  // Legacy pages Google knows about that have no live equivalent: 301 to the nearest parent category.
  const categoryPathsByDir = new Map();
  for (const key of live) {
    if (!key.startsWith('cat:')) continue;
    const p = pathOf('cat', key.slice(4));
    const dir = p.replace(/\/[^/]*$/, '');
    if (dir && !categoryPathsByDir.has(dir)) categoryPathsByDir.set(dir, p);
  }
  const redirects = [];
  for (const [key, info] of Object.entries(legacy)) {
    if (live.has(key)) continue;
    const [type, id] = key.split(':');
    redirects.push({ type, id, target: parentRedirectTarget(info.path, categoryPathsByDir) });
  }
  redirects.sort((a, b) => a.type.localeCompare(b.type) || Number(a.id) - Number(b.id));
  updateHtaccess(redirects);

  const xml = sitemap.map((u) => `  <url><loc>${escapeHtml(u.loc)}</loc><changefreq>${u.freq}</changefreq><priority>${u.priority}</priority></url>`);
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xml.join('\n')}\n</urlset>\n`);

  const count = (t) => [...live].filter((k) => k.startsWith(`${t}:`)).length;
  console.log(`Pre-rendered ${live.size} pages (${count('cat')} categories, ${count('prod')} products, ${count('info')} documents)`);
  console.log(`sitemap.xml: ${sitemap.length} URLs on ${SITE_URL}; ${redirects.length} legacy 301 redirects in .htaccess`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
