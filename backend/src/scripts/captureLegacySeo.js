/**
 * Capture the SEO tags Google currently sees on the legacy PHP site, so the MERN
 * pre-rendered pages can reproduce them exactly.
 *
 * Read-only: it only sends GET requests to the legacy site (4 at a time) and
 * writes src/seo/legacy-seo.json. Run it while the old PHP site is still live:
 *   npm run seo:capture
 *
 * Records, per legacy id (prod/cat/info):
 *   path        - the nested URL Google has indexed (from the legacy sitemap and internal links)
 *   title, description, keywords - exactly as served by the legacy page
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import DocumentPage from '../models/DocumentPage.js';
import { repairMojibake } from '../utils/legacySeo.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const LEGACY = (process.env.LEGACY_SITE_URL || 'https://edgwarecycles.co.uk').replace(/\/+$/, '');
const OUT = path.resolve(process.cwd(), 'src/seo/legacy-seo.json');
const LEGACY_URL_RE = /((?:\/[^"'\s<>?#]*)?\/(prod|cat|info|tell)_(\d+)\.html)/gi;

const decodeEntities = (s) => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&rsquo;/g, '’').replace(/&lsquo;/g, '‘')
  .replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&pound;/g, '£')
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&');
const clean = (s) => repairMojibake(decodeEntities(s)).replace(/\s+/g, ' ').trim();
const pick = (html, re) => clean((html.match(re) || [])[1]);

function normalisePath(raw) {
  let p = String(raw).replace(/^(?:https?:)?\/\/[^/]+/i, '').replace(/\/{2,}/g, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  return p;
}

async function fetchPage(urlPath) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(LEGACY + urlPath, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
      return { status: res.status, html: res.status === 200 ? await res.text() : '' };
    } catch (err) {
      if (attempt === 3) return { status: 0, html: '', error: err.message };
    }
  }
  return { status: 0, html: '' };
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const [products, categories, documents] = await Promise.all([
    Product.find({}, 'legacyProductId').lean(),
    Category.find({}, 'legacyCatId').lean(),
    DocumentPage.find({}, 'legacyDocId').lean()
  ]);
  await mongoose.disconnect();

  // Known nested paths: count every occurrence so the most-linked path wins.
  const pathVotes = new Map(); // key -> Map(path -> votes)
  const vote = (rawPath, weight = 1) => {
    const p = normalisePath(rawPath);
    const m = p.match(/\/(prod|cat|info|tell)_(\d+)\.html$/i);
    if (!m) return;
    const key = `${m[1].toLowerCase()}:${m[2]}`;
    if (!pathVotes.has(key)) pathVotes.set(key, new Map());
    const votes = pathVotes.get(key);
    votes.set(p, (votes.get(p) || 0) + weight);
  };

  const sitemap = await fetchPage('/sitemap.xml');
  for (const loc of sitemap.html.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const url = decodeEntities(loc[1]).split('?')[0];
    vote(url, 1e6); // the submitted sitemap URL always wins over internal-link variants
  }

  const keys = new Set([
    ...categories.filter((c) => c.legacyCatId).map((c) => `cat:${c.legacyCatId}`),
    ...documents.filter((d) => d.legacyDocId).map((d) => `info:${d.legacyDocId}`),
    ...products.filter((p) => p.legacyProductId).map((p) => `prod:${p.legacyProductId}`),
    ...[...pathVotes.keys()].filter((k) => !k.startsWith('tell:'))
  ]);
  // Categories first so their product links are counted before products are fetched.
  const order = [...keys].sort((a, b) => ['cat', 'info', 'prod'].indexOf(a.split(':')[0]) - ['cat', 'info', 'prod'].indexOf(b.split(':')[0]));

  const pages = {};
  const home = await fetchPage('/');
  for (const m of home.html.matchAll(LEGACY_URL_RE)) vote(m[1]);

  let next = 0;
  let done = 0;
  async function worker() {
    while (next < order.length) {
      const key = order[next++];
      const [type, id] = key.split(':');
      const { status, html } = await fetchPage(`/${type}_${id}.html`);
      if (status === 200) {
        for (const m of html.matchAll(LEGACY_URL_RE)) vote(m[1]);
        pages[key] = {
          title: pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i),
          description: pick(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i),
          keywords: pick(html, /<meta[^>]+name=["']keywords["'][^>]+content=["']([^"']*)/i)
        };
      } else {
        pages[key] = { status };
      }
      if (++done % 100 === 0) console.log(`  ${done}/${order.length}`);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));

  const bestPath = (key) => {
    const votes = pathVotes.get(key);
    if (!votes) return null;
    return [...votes.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
  };

  const items = {};
  for (const key of [...keys].sort()) {
    const [type, id] = key.split(':');
    items[key] = { path: bestPath(key) || `/${type}_${id}.html`, ...pages[key] };
  }
  const tell = {};
  for (const key of pathVotes.keys()) if (key.startsWith('tell:')) tell[key] = bestPath(key);

  const homeTags = {
    title: pick(home.html, /<title[^>]*>([\s\S]*?)<\/title>/i),
    description: pick(home.html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i),
    keywords: pick(home.html, /<meta[^>]+name=["']keywords["'][^>]+content=["']([^"']*)/i)
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify({ source: LEGACY, capturedAt: new Date().toISOString(), home: homeTags, items, tell }, null, 1)}\n`);
  const failed = Object.values(items).filter((i) => i.status).length;
  console.log(`Captured ${Object.keys(items).length} legacy pages (${failed} not 200) -> ${OUT}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
