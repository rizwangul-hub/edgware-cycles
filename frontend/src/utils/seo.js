/**
 * Update document title, meta description, keywords, Open Graph, canonical link, and JSON-LD for SEO parity.
 */

// Canonical URLs always point at the real shop domain, even on the staging copy.
const SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://edgwarecycles.co.uk').replace(/\/+$/, '');

// Pages pre-rendered by `npm run seo:prerender` already carry the exact legacy tags.
// Keep them for the URL the visitor (or Googlebot) landed on; update only after in-app navigation.
let keepPrerenderedTags = typeof document !== 'undefined' &&
  Boolean(document.querySelector('meta[name="ec-prerendered"]'));

const DEFAULT_TITLE = 'Used bike | Cycle Service | Bike Repair | Edgware Cycles - Edgware Cycles';
const DEFAULT_DESCRIPTION = 'Edgware Cycles a name of trusted brand providing best bike repair services. Also deals in brand new bikes and second hand bicycles at Edgware Cycles';
const DEFAULT_KEYWORDS = 'edgware cycle, cycle repairs, new bike, bike mechanic, bicycle handyman, buy new cycle, new bike, 2nd hand bike, second-hand bike, HS bike, Hs ebike,';

/**
 * Called on every in-app navigation (not the first page load): drop the previous page's
 * page-specific tags so a page that sets none does not inherit them.
 */
export function resetSeoMeta() {
  keepPrerenderedTags = false;
  document.querySelectorAll('[data-ec-prerender], link[rel="canonical"], meta[property="og:url"], meta[property="og:image"], #ec-jsonld')
    .forEach((el) => el.remove());
  document.title = DEFAULT_TITLE;
  for (const [attr, key, value] of [
    ['name', 'description', DEFAULT_DESCRIPTION],
    ['name', 'keywords', DEFAULT_KEYWORDS],
    ['property', 'og:title', DEFAULT_TITLE],
    ['property', 'og:description', DEFAULT_DESCRIPTION],
    ['name', 'robots', 'index, follow']
  ]) {
    document.querySelector(`meta[${attr}="${key}"]`)?.setAttribute('content', value);
  }
}

export const STORE_NAME = 'Edgware Cycles';
/** Legacy CubeCart title format, kept so search results look the same: "<title> - Edgware Cycles". */
export const legacyTitle = (title) => (title && String(title).trim() ? `${String(title).trim()} - ${STORE_NAME}` : STORE_NAME);

export function setSeoMeta({ title, description, keywords, canonicalPath, ogImage, ogType = 'website', jsonLd, noindex = false }) {
  if (keepPrerenderedTags) return;
  const setMeta = (attr, key, value) => {
    if (typeof value !== 'string' || !value) return;
    let el = document.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', value);
  };

  if (title) {
    document.title = title;
    setMeta('property', 'og:title', title);
  }
  if (typeof description === 'string') {
    setMeta('name', 'description', description);
    setMeta('property', 'og:description', description);
  }
  if (typeof keywords === 'string') {
    setMeta('name', 'keywords', keywords);
  }
  setMeta('property', 'og:type', ogType);
  setMeta('name', 'robots', noindex ? 'noindex, follow' : 'index, follow');
  if (ogImage) {
    setMeta('property', 'og:image', ogImage);
  }
  if (canonicalPath) {
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', `${SITE_URL}${canonicalPath}`);
  }
  if (jsonLd) {
    let script = document.getElementById('ec-jsonld');
    if (!script) {
      script = document.createElement('script');
      script.id = 'ec-jsonld';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(jsonLd);
  }
}
