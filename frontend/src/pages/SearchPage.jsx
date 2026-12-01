import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { api, assetUrl, stripHtml } from '../services/api';

export default function SearchPage({ specialOnly = false }) {
  const [params] = useSearchParams();
  const q = params.get('q') || '';
  const special = specialOnly ? 'true' : (params.get('special') || '');
  const [sort, setSort] = useState('featured');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ products: [], pagination: { total: 0, pages: 1 } });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get('/store/products', { params: { q, special, sort, page, limit: 24 } })
      .then((res) => setData(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [q, special, sort, page]);

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>
          {special === 'true' ? 'Special Offers' : q ? `Search Results for "${q}"` : 'All Products'} ({data.pagination?.total || 0})
        </span>
        <select
          value={sort}
          onChange={(e) => { setSort(e.target.value); setPage(1); }}
          style={{ padding: '4px 8px', borderRadius: 4, border: 'none', fontSize: 12 }}
        >
          <option value="featured">SORT: Featured</option>
          <option value="price_asc">Price (Low to High)</option>
          <option value="price_desc">Price (High to Low)</option>
          <option value="name_asc">Name (A to Z)</option>
          <option value="name_desc">Name (Z to A)</option>
        </select>
      </div>

      {loading ? <p style={{ padding: 12 }}>Searching...</p> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          {data.products?.map((prod) => {
            const hasSale = prod.salePrice > 0 && prod.salePrice < prod.price;
            const displayPrice = hasSale ? prod.salePrice : prod.price;
            return (
              <div
                key={prod._id}
                style={{
                  display: 'flex', gap: 14, alignItems: 'center',
                  border: '1px solid #bce8e9', borderRadius: 6, padding: 10, background: '#fff'
                }}
              >
                <Link to={`/product/${prod.legacyProductId || prod._id}`}>
                  <img
                    src={assetUrl(prod.image)}
                    alt={prod.name}
                    style={{ width: 100, height: 80, objectFit: 'contain' }}
                    onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                  />
                </Link>
                <div style={{ flex: 1 }}>
                  <Link
                    to={`/product/${prod.legacyProductId || prod._id}`}
                    style={{ fontSize: 15, fontWeight: 'bold', color: '#005f62' }}
                  >
                    {prod.name}
                  </Link>
                  <p style={{ fontSize: 12, color: '#555', margin: '4px 0' }}>
                    {stripHtml(prod.description).slice(0, 140)}...
                  </p>
                  <div style={{ fontSize: 14, fontWeight: 'bold' }}>
                    {displayPrice > 0 ? `£${Number(displayPrice).toFixed(2)}` : 'Call for Price'}
                  </div>
                </div>
                <Link to={`/product/${prod.legacyProductId || prod._id}`} className="ec-btn-details">
                  Details
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {data.pagination?.pages > 1 && (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 16 }}>
          {Array.from({ length: Math.min(10, data.pagination.pages) }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              style={{
                padding: '6px 12px', borderRadius: 4, border: '1px solid #005f62',
                background: p === page ? '#005f62' : '#fff',
                color: p === page ? '#fff' : '#005f62', cursor: 'pointer'
              }}
            >
              {p}
            </button>
          ))}
        </div>
      )}
    </Layout>
  );
}
