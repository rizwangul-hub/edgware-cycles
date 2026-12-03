/**
 * Update document title, meta description, keywords, Open Graph, canonical link, and JSON-LD for SEO parity.
 */
export function setSeoMeta({ title, description, keywords, canonicalPath, ogImage, ogType = 'website', jsonLd }) {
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
    link.setAttribute('href', `${window.location.origin}${canonicalPath}`);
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
