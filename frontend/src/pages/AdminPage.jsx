import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { api, assetUrl } from '../services/api';
import { useStore } from '../context/StoreContext';

const emptyProduct = {
  name: '',
  productCode: '',
  brand: '',
  bikeType: '',
  price: '',
  salePrice: '',
  stockLevel: 0,
  useStockLevel: false,
  showFeatured: true,
  disabled: false,
  primaryLegacyCatId: '',
  description: '',
  image: '',
  specifications: []
};

const emptyCategory = {
  name: '',
  parentLegacyId: 0,
  priority: 0,
  hide: false,
  image: '',
  description: ''
};

export default function AdminPage() {
  const { user } = useStore();
  const [tab, setTab] = useState('products');
  const [stats, setStats] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [docs, setDocs] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');

  const [prodForm, setProdForm] = useState(emptyProduct);
  const [editingId, setEditingId] = useState(null);

  const [catForm, setCatForm] = useState(emptyCategory);
  const [editingCatId, setEditingCatId] = useState(null);

  const loadData = async () => {
    try {
      const [st, pr, ct, or, bk, dc, rv, cu] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/products', { params: { q: search, limit: 30 } }),
        api.get('/admin/categories'),
        api.get('/admin/orders'),
        api.get('/admin/bookings'),
        api.get('/admin/docs'),
        api.get('/admin/reviews'),
        api.get('/admin/customers')
      ]);
      setStats(st.data?.stats);
      setProducts(pr.data?.products || []);
      setCategories(ct.data?.categories || []);
      setOrders(or.data?.orders || []);
      setBookings(bk.data?.bookings || []);
      setDocs(dc.data?.docs || []);
      setReviews(rv.data?.reviews || []);
      setCustomers(cu.data?.customers || []);
    } catch {}
  };

  useEffect(() => {
    if (user?.role === 'admin') loadData();
  }, [user, search]);

  if (!user || user.role !== 'admin') {
    return (
      <Layout showHero={false}>
        <div style={{ padding: 20 }}>
          <h2 style={{ color: '#005f62', marginBottom: 8 }}>Admin Panel Access</h2>
          <p>Please <Link to="/login" style={{ color: '#005f62', textDecoration: 'underline' }}>login as Admin</Link> to manage products, categories, orders, and pages.</p>
        </div>
      </Layout>
    );
  }

  const handleImageUpload = async (e, target = 'product') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    const res = await api.post('/admin/upload', fd);
    if (res.data?.url) {
      if (target === 'category') {
        setCatForm((prev) => ({ ...prev, image: res.data.url }));
      } else {
        setProdForm((prev) => ({ ...prev, image: res.data.url }));
      }
    }
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    const catIdNum = Number(prodForm.primaryLegacyCatId || 0);
    const matchedCat = categories.find((c) => c.legacyCatId === catIdNum);
    const payload = {
      ...prodForm,
      price: Number(prodForm.price || 0),
      salePrice: Number(prodForm.salePrice || 0),
      stockLevel: Number(prodForm.stockLevel || 0),
      primaryLegacyCatId: catIdNum,
      ...(matchedCat ? { legacyCatIds: [catIdNum], categoryIds: [matchedCat._id] } : {}),
      specifications: (prodForm.specifications || []).filter((s) => s.label.trim() && s.value.trim())
    };
    if (editingId) {
      await api.put(`/admin/products/${editingId}`, payload);
    } else {
      await api.post('/admin/products', payload);
    }
    setProdForm(emptyProduct);
    setEditingId(null);
    loadData();
  };

  const deleteProduct = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    await api.delete(`/admin/products/${id}`);
    loadData();
  };

  const saveCategory = async (e) => {
    e.preventDefault();
    const payload = {
      ...catForm,
      parentLegacyId: Number(catForm.parentLegacyId || 0),
      priority: Number(catForm.priority || 0)
    };
    if (editingCatId) {
      await api.put(`/admin/categories/${editingCatId}`, payload);
    } else {
      await api.post('/admin/categories', payload);
    }
    setCatForm(emptyCategory);
    setEditingCatId(null);
    loadData();
  };

  const deleteCategory = async (id) => {
    if (!window.confirm('Delete this category?')) return;
    await api.delete(`/admin/categories/${id}`);
    loadData();
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>Edgware Cycles Admin Panel</span>
      </div>

      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginTop: 12 }}>
          <div style={{ background: '#e6f7f7', padding: 10, borderRadius: 6, textAlign: 'center' }}><strong>{stats.products}</strong><div>Products</div></div>
          <div style={{ background: '#e6f7f7', padding: 10, borderRadius: 6, textAlign: 'center' }}><strong>{stats.categories}</strong><div>Categories</div></div>
          <div style={{ background: '#e6f7f7', padding: 10, borderRadius: 6, textAlign: 'center' }}><strong>{stats.orders}</strong><div>Orders</div></div>
          <div style={{ background: '#e6f7f7', padding: 10, borderRadius: 6, textAlign: 'center' }}><strong>{stats.bookings}</strong><div>Services</div></div>
          <div style={{ background: '#e6f7f7', padding: 10, borderRadius: 6, textAlign: 'center' }}><strong>{stats.messages}</strong><div>Enquiries</div></div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 14, borderBottom: '2px solid #005f62', paddingBottom: 8 }}>
        {['products', 'categories', 'orders', 'bookings', 'reviews', 'customers', 'pages'].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              padding: '6px 12px', borderRadius: 4, border: 'none', cursor: 'pointer', fontWeight: 'bold', fontSize: 12,
              background: tab === t ? '#005f62' : '#e0e0e0', color: tab === t ? '#fff' : '#333'
            }}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </div>

      {tab === 'products' && (
        <div style={{ marginTop: 12 }}>
          <form onSubmit={saveProduct} style={{ background: '#f9f9f9', padding: 12, borderRadius: 6, border: '1px solid #ddd', marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h4>{editingId ? 'Edit Product' : 'Add New Product'}</h4>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input required placeholder="Product Name *" value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} style={{ flex: 2, minWidth: 180, padding: 6 }} />
              <input placeholder="Product Code" value={prodForm.productCode} onChange={(e) => setProdForm({ ...prodForm, productCode: e.target.value })} style={{ flex: 1, minWidth: 100, padding: 6 }} />
              <input placeholder="Brand (e.g. Coyote)" value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} style={{ flex: 1, minWidth: 110, padding: 6 }} />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input required type="number" step="0.01" placeholder="Price (£) *" value={prodForm.price} onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })} style={{ flex: 1, minWidth: 90, padding: 6 }} />
              <input type="number" step="0.01" placeholder="Sale Price (£)" value={prodForm.salePrice} onChange={(e) => setProdForm({ ...prodForm, salePrice: e.target.value })} style={{ flex: 1, minWidth: 90, padding: 6 }} />
              <input placeholder="Condition (New / Used)" value={prodForm.bikeType} onChange={(e) => setProdForm({ ...prodForm, bikeType: e.target.value })} style={{ flex: 1, minWidth: 110, padding: 6 }} />
              <input type="number" placeholder="Stock" value={prodForm.stockLevel} onChange={(e) => setProdForm({ ...prodForm, stockLevel: e.target.value })} style={{ width: 80, padding: 6 }} />
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                value={prodForm.primaryLegacyCatId}
                onChange={(e) => setProdForm({ ...prodForm, primaryLegacyCatId: e.target.value })}
                style={{ flex: 1, minWidth: 160, padding: 6 }}
              >
                <option value="">-- Select Primary Category --</option>
                {categories.map((c) => (
                  <option key={c._id} value={c.legacyCatId || ''}>{c.name}</option>
                ))}
              </select>
              <label style={{ fontSize: 12 }}><input type="checkbox" checked={prodForm.useStockLevel} onChange={(e) => setProdForm({ ...prodForm, useStockLevel: e.target.checked })} /> Track Stock</label>
              <label style={{ fontSize: 12 }}><input type="checkbox" checked={prodForm.showFeatured} onChange={(e) => setProdForm({ ...prodForm, showFeatured: e.target.checked })} /> Featured</label>
              <label style={{ fontSize: 12 }}><input type="checkbox" checked={prodForm.disabled} onChange={(e) => setProdForm({ ...prodForm, disabled: e.target.checked })} /> Disabled</label>
              <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'product')} />
            </div>
            <textarea rows={2} placeholder="Description / HTML Specification" value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} style={{ padding: 6 }} />

            {/* Flexible Product Specifications */}
            <div style={{ borderTop: '1px solid #e0e0e0', paddingTop: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <strong style={{ fontSize: 12, color: '#005f62' }}>Custom Specifications (Frame Size, Wheel Size, Gears, Colour, etc.)</strong>
                <button
                  type="button"
                  onClick={() => setProdForm({ ...prodForm, specifications: [...(prodForm.specifications || []), { label: '', value: '' }] })}
                  style={{ fontSize: 11, padding: '2px 8px' }}
                >
                  + Add Spec Row
                </button>
              </div>
              {(prodForm.specifications || []).map((spec, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                  <input
                    placeholder="Attribute (e.g. Frame Size)"
                    value={spec.label}
                    onChange={(e) => {
                      const next = [...prodForm.specifications];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setProdForm({ ...prodForm, specifications: next });
                    }}
                    style={{ flex: 1, padding: 5 }}
                  />
                  <input
                    placeholder="Value (e.g. 54cm / 700c)"
                    value={spec.value}
                    onChange={(e) => {
                      const next = [...prodForm.specifications];
                      next[idx] = { ...next[idx], value: e.target.value };
                      setProdForm({ ...prodForm, specifications: next });
                    }}
                    style={{ flex: 1, padding: 5 }}
                  />
                  <button
                    type="button"
                    onClick={() => setProdForm({ ...prodForm, specifications: prodForm.specifications.filter((_, i) => i !== idx) })}
                    style={{ color: '#c62828' }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="ec-btn-details">{editingId ? 'Update Product' : 'Add Product'}</button>
              {editingId && (
                <button type="button" onClick={() => { setEditingId(null); setProdForm(emptyProduct); }}>Cancel</button>
              )}
            </div>
          </form>

          <input
            placeholder="Filter products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ padding: 7, width: '100%', marginBottom: 10, border: '1px solid #ccc', borderRadius: 4 }}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {products.map((p) => (
              <div key={p._id} style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px solid #ddd', padding: 8, borderRadius: 4 }}>
                <img src={assetUrl(p.image)} alt="" style={{ width: 42, height: 36, objectFit: 'contain' }} />
                <div style={{ flex: 1 }}>
                  <strong>{p.name}</strong> — £{Number(p.price).toFixed(2)} {p.disabled && <span style={{ color: '#c62828', fontSize: 11 }}>(Disabled)</span>}
                </div>
                <button onClick={() => {
                  setEditingId(p._id);
                  setProdForm({
                    name: p.name,
                    productCode: p.productCode || '',
                    brand: p.brand || '',
                    bikeType: p.bikeType || '',
                    price: p.price,
                    salePrice: p.salePrice || '',
                    stockLevel: p.stockLevel || 0,
                    useStockLevel: Boolean(p.useStockLevel),
                    showFeatured: p.showFeatured !== false,
                    disabled: Boolean(p.disabled),
                    primaryLegacyCatId: p.primaryLegacyCatId || '',
                    description: p.description || '',
                    image: p.image || '',
                    specifications: p.specifications || []
                  });
                }}>Edit</button>
                <button onClick={() => deleteProduct(p._id)} style={{ color: '#c62828' }}>Delete</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div style={{ marginTop: 12 }}>
          <form onSubmit={saveCategory} style={{ background: '#f9f9f9', padding: 12, borderRadius: 6, border: '1px solid #ddd', marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h4>{editingCatId ? 'Edit Category' : 'Add New Category'}</h4>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input required placeholder="Category Name *" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} style={{ flex: 2, padding: 6 }} />
              <select
                value={catForm.parentLegacyId}
                onChange={(e) => setCatForm({ ...catForm, parentLegacyId: Number(e.target.value) })}
                style={{ flex: 1, padding: 6 }}
              >
                <option value={0}>Top Level (Root)</option>
                {categories.map((c) => (
                  <option key={c._id} value={c.legacyCatId || 0}>{c.name}</option>
                ))}
              </select>
              <input type="number" placeholder="Priority" value={catForm.priority} onChange={(e) => setCatForm({ ...catForm, priority: e.target.value })} style={{ width: 80, padding: 6 }} />
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <label style={{ fontSize: 12 }}><input type="checkbox" checked={catForm.hide} onChange={(e) => setCatForm({ ...catForm, hide: e.target.checked })} /> Hide Category</label>
              <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'category')} />
            </div>
            <textarea rows={2} placeholder="Category Description" value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} style={{ padding: 6 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="ec-btn-details">{editingCatId ? 'Update Category' : 'Add Category'}</button>
              {editingCatId && (
                <button type="button" onClick={() => { setEditingCatId(null); setCatForm(emptyCategory); }}>Cancel</button>
              )}
            </div>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {categories.map((c) => (
              <div key={c._id} style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px solid #ddd', padding: 8, borderRadius: 4 }}>
                <img src={assetUrl(c.image)} alt="" style={{ width: 42, height: 36, objectFit: 'contain' }} onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }} />
                <div style={{ flex: 1 }}>
                  <strong>{c.name}</strong> <span style={{ fontSize: 11, color: '#666' }}>(ID: {c.legacyCatId || '-'}, Priority: {c.priority})</span>
                  {c.hide && <span style={{ color: '#c62828', fontSize: 11, marginLeft: 6 }}>(Hidden)</span>}
                </div>
                <button onClick={() => {
                  setEditingCatId(c._id);
                  setCatForm({
                    name: c.name,
                    parentLegacyId: c.parentLegacyId || 0,
                    priority: c.priority || 0,
                    hide: Boolean(c.hide),
                    image: c.image || '',
                    description: c.description || ''
                  });
                }}>Edit</button>
                <button onClick={() => deleteCategory(c._id)} style={{ color: '#c62828' }}>Delete</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {orders.map((o) => (
            <div key={o._id} style={{ border: '1px solid #ccc', padding: 10, borderRadius: 6 }}>
              <div><strong>{o.orderNumber}</strong> — {o.customer?.firstName} ({o.customer?.phone}) — <strong>£{Number(o.total).toFixed(2)}</strong></div>
              <div style={{ marginTop: 6 }}>
                Status:{' '}
                <select
                  value={o.status}
                  onChange={async (e) => { await api.patch(`/admin/orders/${o._id}/status`, { status: e.target.value }); loadData(); }}
                >
                  <option>Pending</option>
                  <option>Processing</option>
                  <option>Ready for Collection</option>
                  <option>Shipped</option>
                  <option>Completed</option>
                  <option>Cancelled</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'bookings' && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {bookings.map((b) => (
            <div key={b._id} style={{ border: '1px solid #ccc', padding: 10, borderRadius: 6 }}>
              <div><strong>{b.name}</strong> ({b.phone}) — <strong>{b.servicePackage}</strong> — Bike: {b.bikeModel || 'N/A'}</div>
              <div style={{ marginTop: 6 }}>
                Status:{' '}
                <select
                  value={b.status}
                  onChange={async (e) => { await api.patch(`/admin/bookings/${b._id}/status`, { status: e.target.value }); loadData(); }}
                >
                  <option>New</option>
                  <option>Confirmed</option>
                  <option>In Workshop</option>
                  <option>Completed</option>
                  <option>Cancelled</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'reviews' && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {reviews.length === 0 && <p style={{ color: '#666' }}>No customer reviews yet.</p>}
          {reviews.map((r) => (
            <div key={r._id} style={{ border: '1px solid #ccc', padding: 10, borderRadius: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <strong>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} {r.title}</strong> — <span style={{ fontSize: 12, color: '#666' }}>by {r.name} on {r.productId?.name || 'Product'}</span>
                <p style={{ fontSize: 12, marginTop: 4 }}>{r.review}</p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={async () => { await api.patch(`/admin/reviews/${r._id}`, { approved: !r.approved }); loadData(); }}>
                  {r.approved ? 'Hide' : 'Approve'}
                </button>
                <button onClick={async () => { await api.delete(`/admin/reviews/${r._id}`); loadData(); }} style={{ color: '#c62828' }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'customers' && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {customers.length === 0 && <p style={{ color: '#666' }}>No registered customers yet.</p>}
          {customers.map((c) => (
            <div key={c._id} style={{ border: '1px solid #ccc', padding: 8, borderRadius: 6 }}>
              <strong>{c.firstName} {c.lastName}</strong> — {c.email} — {c.phone || 'No phone'}
            </div>
          ))}
        </div>
      )}

      {tab === 'pages' && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {docs.map((d) => (
            <div key={d._id} style={{ border: '1px solid #ccc', padding: 10, borderRadius: 6 }}>
              <strong>{d.title}</strong> (<code>/page/{d.slug}</code> / <code>/info_{d.legacyDocId}.html</code>)
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}
