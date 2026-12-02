import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { api, assetUrl } from '../services/api';
import { useStore } from '../context/StoreContext';

const emptyProduct = {
  name: '',
  productCode: '',
  eanupcCode: '',
  brand: '',
  bikeType: '',
  price: '',
  salePrice: '',
  quantity: 0,
  stockLevel: 0,
  useStockLevel: false,
  purchasable: true,
  showFeatured: true,
  disabled: false,
  primaryLegacyCatId: '',
  legacyCatIds: [],
  description: '',
  image: '',
  galleryImages: [],
  specifications: [],
  metaTitle: '',
  metaDesc: '',
  metaKeywords: ''
};

const emptyCategory = {
  name: '',
  parentLegacyId: 0,
  priority: 0,
  hide: false,
  image: '',
  imageTwo: '',
  description: '',
  metaTitle: '',
  metaDesc: '',
  metaKeywords: ''
};

const emptyBanner = {
  title: '',
  image: '',
  link: '',
  active: true,
  priority: 0
};

const emptyAdmin = {
  firstName: '',
  lastName: '',
  email: '',
  password: ''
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
  const [banners, setBanners] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [prodForm, setProdForm] = useState(emptyProduct);
  const [editingId, setEditingId] = useState(null);

  const [catForm, setCatForm] = useState(emptyCategory);
  const [editingCatId, setEditingCatId] = useState(null);
  const [bannerForm, setBannerForm] = useState(emptyBanner);
  const [editingBannerId, setEditingBannerId] = useState(null);
  const [newDocForm, setNewDocForm] = useState({ title: '', content: '', metaTitle: '', metaDesc: '' });
  const [adminForm, setAdminForm] = useState(emptyAdmin);
  const [customerEdit, setCustomerEdit] = useState(null);

  const loadData = async () => {
    setErrorMessage('');
    try {
      const [st, pr, ct, or, bk, dc, rv, cu, bn, iq, ns, us] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/products', { params: { q: search, limit: 100 } }),
        api.get('/admin/categories'),
        api.get('/admin/orders'),
        api.get('/admin/bookings'),
        api.get('/admin/docs'),
        api.get('/admin/reviews'),
        api.get('/admin/customers'),
        api.get('/admin/banners'),
        api.get('/admin/inquiries'),
        api.get('/admin/newsletter-subscribers'),
        api.get('/admin/users')
      ]);
      setStats(st.data?.stats);
      setProducts(pr.data?.products || []);
      setCategories(ct.data?.categories || []);
      setOrders(or.data?.orders || []);
      setBookings(bk.data?.bookings || []);
      setDocs(dc.data?.docs || []);
      setReviews(rv.data?.reviews || []);
      setCustomers(cu.data?.customers || []);
      setBanners(bn.data?.banners || []);
      setInquiries(iq.data?.inquiries || []);
      setSubscribers(ns.data?.subscribers || []);
      setAdminUsers(us.data?.users || []);
      return true;
    } catch (error) {
      setErrorMessage(error.response?.data?.message || 'Admin data could not be loaded. Please try again.');
      return false;
    }
  };

  const runAdminAction = async (action, successText) => {
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await action();
      if (await loadData()) {
        setSuccessMessage(successText);
        return true;
      }
    } catch (error) {
      setErrorMessage(error.response?.data?.message || error.message || 'The action could not be completed.');
    }
    return false;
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
    try {
      setErrorMessage('');
      const res = await api.post('/admin/upload', fd);
      if (res.data?.url) {
        if (target === 'category') {
          setCatForm((prev) => ({ ...prev, image: res.data.url }));
        } else if (target === 'banner') {
          setBannerForm((prev) => ({ ...prev, image: res.data.url }));
        } else {
          setProdForm((prev) => ({ ...prev, image: res.data.url }));
        }
      }
    } catch (error) {
      setErrorMessage(error.response?.data?.message || 'Image upload failed.');
    }
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    const catIdNum = Number(prodForm.primaryLegacyCatId || 0);
    const selectedCatIds = Array.from(new Set([
      ...(prodForm.legacyCatIds || []).map(Number).filter(Boolean),
      ...(catIdNum ? [catIdNum] : [])
    ]));
    const matchedCategories = categories.filter((c) => selectedCatIds.includes(c.legacyCatId));
    const payload = {
      ...prodForm,
      price: Number(prodForm.price || 0),
      salePrice: Number(prodForm.salePrice || 0),
      quantity: Number(prodForm.quantity || 0),
      stockLevel: Number(prodForm.stockLevel || 0),
      stockWarn: Number(prodForm.stockWarn || 0),
      primaryLegacyCatId: catIdNum,
      legacyCatIds: selectedCatIds,
      categoryIds: matchedCategories.map((category) => category._id),
      galleryImages: Array.from(new Set([prodForm.image, ...(prodForm.galleryImages || [])].filter(Boolean))),
      specifications: (prodForm.specifications || []).filter((s) => s.label.trim() && s.value.trim())
    };
    const saved = await runAdminAction(
      () => editingId
        ? api.put(`/admin/products/${editingId}`, payload)
        : api.post('/admin/products', payload),
      editingId ? 'Product updated.' : 'Product created.'
    );
    if (saved) {
      setProdForm(emptyProduct);
      setEditingId(null);
    }
  };

  const deleteProduct = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    await runAdminAction(() => api.delete(`/admin/products/${id}`), 'Product deleted.');
  };

  const saveCategory = async (e) => {
    e.preventDefault();
    const payload = {
      ...catForm,
      parentLegacyId: Number(catForm.parentLegacyId || 0),
      priority: Number(catForm.priority || 0)
    };
    const saved = await runAdminAction(
      () => editingCatId
        ? api.put(`/admin/categories/${editingCatId}`, payload)
        : api.post('/admin/categories', payload),
      editingCatId ? 'Category updated.' : 'Category created.'
    );
    if (saved) {
      setCatForm(emptyCategory);
      setEditingCatId(null);
    }
  };

  const deleteCategory = async (id) => {
    if (!window.confirm('Delete this category?')) return;
    await runAdminAction(() => api.delete(`/admin/categories/${id}`), 'Category deleted.');
  };

  const saveBanner = async (event) => {
    event.preventDefault();
    const saved = await runAdminAction(
      () => editingBannerId
        ? api.put(`/admin/banners/${editingBannerId}`, bannerForm)
        : api.post('/admin/banners', bannerForm),
      editingBannerId ? 'Banner updated.' : 'Banner created.'
    );
    if (saved) {
      setBannerForm(emptyBanner);
      setEditingBannerId(null);
    }
  };

  const deleteBanner = async (id) => {
    if (!window.confirm('Delete this banner?')) return;
    await runAdminAction(() => api.delete(`/admin/banners/${id}`), 'Banner deleted.');
  };

  const saveDocument = async (doc) => {
    await runAdminAction(
      () => api.put(`/admin/docs/${doc._id}`, {
        title: doc.title,
        content: doc.content,
        metaTitle: doc.metaTitle,
        metaDesc: doc.metaDesc,
        metaKeywords: doc.metaKeywords
      }),
      `Page "${doc.title}" updated.`
    );
  };

  const createDocument = async (event) => {
    event.preventDefault();
    const created = await runAdminAction(() => api.post('/admin/docs', newDocForm), 'Page created.');
    if (created) setNewDocForm({ title: '', content: '', metaTitle: '', metaDesc: '' });
  };

  const updateInquiryStatus = async (id, status) => {
    await runAdminAction(() => api.patch(`/admin/inquiries/${id}/status`, { status }), 'Enquiry status updated.');
  };

  const deleteInquiry = async (id) => {
    if (!window.confirm('Delete this enquiry?')) return;
    await runAdminAction(() => api.delete(`/admin/inquiries/${id}`), 'Enquiry deleted.');
  };

  const deleteSubscriber = async (id) => {
    if (!window.confirm('Remove this newsletter subscriber?')) return;
    await runAdminAction(() => api.delete(`/admin/newsletter-subscribers/${id}`), 'Subscriber removed.');
  };

  const saveCustomer = async (event) => {
    event.preventDefault();
    const saved = await runAdminAction(
      () => api.patch(`/admin/customers/${customerEdit._id}`, {
        firstName: customerEdit.firstName,
        lastName: customerEdit.lastName,
        phone: customerEdit.phone
      }),
      'Customer updated.'
    );
    if (saved) setCustomerEdit(null);
  };

  const deleteCustomer = async (id) => {
    if (!window.confirm('Delete this customer account? Their order records will remain.')) return;
    await runAdminAction(() => api.delete(`/admin/customers/${id}`), 'Customer deleted.');
  };

  const createAdminUser = async (event) => {
    event.preventDefault();
    const created = await runAdminAction(() => api.post('/admin/users', adminForm), 'Admin user created.');
    if (created) setAdminForm(emptyAdmin);
  };

  const deleteAdminUser = async (id) => {
    if (!window.confirm('Remove this admin account?')) return;
    await runAdminAction(() => api.delete(`/admin/users/${id}`), 'Admin user removed.');
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>Edgware Cycles Admin Panel</span>
      </div>

      {errorMessage && <p className="ec-admin-notice error" role="alert">{errorMessage}</p>}
      {successMessage && <p className="ec-admin-notice success" role="status">{successMessage}</p>}

      {stats && (
        <div className="ec-admin-stats">
          {[
            ['Products', stats.products],
            ['Categories', stats.categories],
            ['Orders', stats.orders],
            ['Services', stats.bookings],
            ['New Enquiries', stats.messages],
            ['Pending Reviews', stats.pendingReviews],
            ['Low Stock', stats.lowStock],
            ['Newsletter Subscribers', stats.subscribers],
            ['Recorded Order Total', `£${Number(stats.revenue || 0).toFixed(2)}`]
          ].map(([label, value]) => (
            <div key={label} className="ec-admin-stat"><strong>{value}</strong><div>{label}</div></div>
          ))}
        </div>
      )}

      <div className="ec-admin-tabs">
        {['products', 'categories', 'orders', 'bookings', 'reviews', 'customers', 'pages', 'banners', 'inquiries', 'newsletter', 'admins'].map((t) => (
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
              <input placeholder="EAN / UPC" value={prodForm.eanupcCode} onChange={(e) => setProdForm({ ...prodForm, eanupcCode: e.target.value })} style={{ flex: 1, minWidth: 100, padding: 6 }} />
              <input placeholder="Brand (e.g. Coyote)" value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} style={{ flex: 1, minWidth: 110, padding: 6 }} />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input required type="number" step="0.01" placeholder="Price (£) *" value={prodForm.price} onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })} style={{ flex: 1, minWidth: 90, padding: 6 }} />
              <input type="number" step="0.01" placeholder="Sale Price (£)" value={prodForm.salePrice} onChange={(e) => setProdForm({ ...prodForm, salePrice: e.target.value })} style={{ flex: 1, minWidth: 90, padding: 6 }} />
              <input placeholder="Condition (New / Used)" value={prodForm.bikeType} onChange={(e) => setProdForm({ ...prodForm, bikeType: e.target.value })} style={{ flex: 1, minWidth: 110, padding: 6 }} />
              <input type="number" min="0" placeholder="Quantity" value={prodForm.quantity} onChange={(e) => setProdForm({ ...prodForm, quantity: e.target.value })} style={{ width: 90, padding: 6 }} />
              <input type="number" placeholder="Stock" value={prodForm.stockLevel} onChange={(e) => setProdForm({ ...prodForm, stockLevel: e.target.value })} style={{ width: 80, padding: 6 }} />
              <input type="number" min="0" placeholder="Low-stock warning" value={prodForm.stockWarn || ''} onChange={(e) => setProdForm({ ...prodForm, stockWarn: e.target.value })} style={{ width: 125, padding: 6 }} />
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
              <select
                multiple
                aria-label="Additional product categories"
                value={(prodForm.legacyCatIds || []).map(String)}
                onChange={(e) => setProdForm({
                  ...prodForm,
                  legacyCatIds: Array.from(e.target.selectedOptions, (option) => Number(option.value))
                })}
                style={{ flex: 1, minWidth: 160, minHeight: 56, padding: 6 }}
              >
                {categories.map((c) => <option key={c._id} value={c.legacyCatId || ''}>{c.name}</option>)}
              </select>
              <label style={{ fontSize: 12 }}><input type="checkbox" checked={prodForm.useStockLevel} onChange={(e) => setProdForm({ ...prodForm, useStockLevel: e.target.checked })} /> Track Stock</label>
              <label style={{ fontSize: 12 }}><input type="checkbox" checked={prodForm.purchasable !== false} onChange={(e) => setProdForm({ ...prodForm, purchasable: e.target.checked })} /> Purchasable</label>
              <label style={{ fontSize: 12 }}><input type="checkbox" checked={prodForm.showFeatured} onChange={(e) => setProdForm({ ...prodForm, showFeatured: e.target.checked })} /> Featured</label>
              <label style={{ fontSize: 12 }}><input type="checkbox" checked={prodForm.disabled} onChange={(e) => setProdForm({ ...prodForm, disabled: e.target.checked })} /> Disabled</label>
              <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'product')} />
            </div>
            <textarea rows={2} placeholder="Description / HTML Specification" value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} style={{ padding: 6 }} />
            <textarea
              rows={2}
              placeholder="Additional image paths or URLs, one per line"
              value={(prodForm.galleryImages || []).filter((image) => image !== prodForm.image).join('\n')}
              onChange={(e) => setProdForm({ ...prodForm, galleryImages: e.target.value.split(/\r?\n/).map((image) => image.trim()).filter(Boolean) })}
              style={{ padding: 6 }}
            />
            <div className="ec-admin-form-row">
              <input placeholder="SEO title" value={prodForm.metaTitle || ''} onChange={(e) => setProdForm({ ...prodForm, metaTitle: e.target.value })} />
              <input placeholder="SEO description" value={prodForm.metaDesc || ''} onChange={(e) => setProdForm({ ...prodForm, metaDesc: e.target.value })} />
              <input placeholder="SEO keywords" value={prodForm.metaKeywords || ''} onChange={(e) => setProdForm({ ...prodForm, metaKeywords: e.target.value })} />
            </div>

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
                    eanupcCode: p.eanupcCode || '',
                    brand: p.brand || '',
                    bikeType: p.bikeType || '',
                    price: p.price,
                    salePrice: p.salePrice || '',
                    quantity: p.quantity || 0,
                    stockLevel: p.stockLevel || 0,
                    stockWarn: p.stockWarn || 0,
                    useStockLevel: Boolean(p.useStockLevel),
                    purchasable: p.purchasable !== false,
                    showFeatured: p.showFeatured !== false,
                    disabled: Boolean(p.disabled),
                    primaryLegacyCatId: p.primaryLegacyCatId || '',
                    legacyCatIds: p.legacyCatIds || [],
                    description: p.description || '',
                    image: p.image || '',
                    galleryImages: p.galleryImages || [],
                    specifications: p.specifications || [],
                    metaTitle: p.metaTitle || '',
                    metaDesc: p.metaDesc || '',
                    metaKeywords: p.metaKeywords || ''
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
            <div className="ec-admin-form-row">
              <input placeholder="SEO title" value={catForm.metaTitle || ''} onChange={(e) => setCatForm({ ...catForm, metaTitle: e.target.value })} />
              <input placeholder="SEO description" value={catForm.metaDesc || ''} onChange={(e) => setCatForm({ ...catForm, metaDesc: e.target.value })} />
              <input placeholder="SEO keywords" value={catForm.metaKeywords || ''} onChange={(e) => setCatForm({ ...catForm, metaKeywords: e.target.value })} />
            </div>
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
                    imageTwo: c.imageTwo || '',
                    description: c.description || '',
                    metaTitle: c.metaTitle || '',
                    metaDesc: c.metaDesc || '',
                    metaKeywords: c.metaKeywords || ''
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
                  onChange={(e) => runAdminAction(
                    () => api.patch(`/admin/orders/${o._id}/status`, { status: e.target.value }),
                    'Order status updated.'
                  )}
                >
                  <option>Pending</option>
                  <option>Processing</option>
                  <option>Ready for Collection</option>
                  <option>Shipped</option>
                  <option>Completed</option>
                  <option>Cancelled</option>
                </select>
              </div>
              <details style={{ marginTop: 8 }}>
                <summary>Order details ({o.items?.length || 0} items)</summary>
                <div style={{ padding: 8 }}>
                  <p>{o.customer?.email} | {o.customer?.addressLine1}, {o.customer?.town}, {o.customer?.postcode}</p>
                  {(o.items || []).map((item, index) => (
                    <p key={`${item.productId}-${index}`}>
                      {item.name} × {item.quantity} — £{(Number(item.price) * Number(item.quantity)).toFixed(2)}
                    </p>
                  ))}
                  {o.notes && <p>Notes: {o.notes}</p>}
                </div>
              </details>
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
                  onChange={(e) => runAdminAction(
                    () => api.patch(`/admin/bookings/${b._id}/status`, { status: e.target.value }),
                    'Booking status updated.'
                  )}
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
                <button onClick={() => runAdminAction(
                  () => api.patch(`/admin/reviews/${r._id}`, { approved: !r.approved }),
                  r.approved ? 'Review hidden.' : 'Review approved.'
                )}>
                  {r.approved ? 'Hide' : 'Approve'}
                </button>
                <button onClick={() => {
                  if (window.confirm('Delete this review?')) {
                    runAdminAction(() => api.delete(`/admin/reviews/${r._id}`), 'Review deleted.');
                  }
                }} style={{ color: '#c62828' }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'customers' && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {customers.length === 0 && <p style={{ color: '#666' }}>No registered customers yet.</p>}
          {customers.map((c) => (
            <div key={c._id} className="ec-admin-record">
              {customerEdit?._id === c._id ? (
                <form onSubmit={saveCustomer} className="ec-admin-form-row">
                  <input required value={customerEdit.firstName} onChange={(e) => setCustomerEdit({ ...customerEdit, firstName: e.target.value })} aria-label="First name" />
                  <input value={customerEdit.lastName || ''} onChange={(e) => setCustomerEdit({ ...customerEdit, lastName: e.target.value })} aria-label="Last name" />
                  <input value={customerEdit.phone || ''} onChange={(e) => setCustomerEdit({ ...customerEdit, phone: e.target.value })} aria-label="Phone" />
                  <button type="submit">Save</button>
                  <button type="button" onClick={() => setCustomerEdit(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  <div><strong>{c.firstName} {c.lastName}</strong> — {c.email} — {c.phone || 'No phone'}</div>
                  <div className="ec-admin-actions">
                    <button onClick={() => setCustomerEdit({ ...c })}>Edit</button>
                    <button className="ec-danger-button" onClick={() => deleteCustomer(c._id)}>Delete</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'pages' && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <form onSubmit={createDocument} className="ec-admin-form">
            <h4>Create content page</h4>
            <input required placeholder="Page title" value={newDocForm.title} onChange={(e) => setNewDocForm({ ...newDocForm, title: e.target.value })} />
            <textarea rows={4} placeholder="Page content (HTML supported)" value={newDocForm.content} onChange={(e) => setNewDocForm({ ...newDocForm, content: e.target.value })} />
            <input placeholder="SEO title" value={newDocForm.metaTitle} onChange={(e) => setNewDocForm({ ...newDocForm, metaTitle: e.target.value })} />
            <input placeholder="SEO description" value={newDocForm.metaDesc} onChange={(e) => setNewDocForm({ ...newDocForm, metaDesc: e.target.value })} />
            <button type="submit" className="ec-btn-details">Create page</button>
          </form>
          {docs.map((d) => (
            <div key={d._id} className="ec-admin-record">
              <strong>{d.title}</strong> (<code>/page/{d.slug}</code> / <code>/info_{d.legacyDocId}.html</code>)
              <input aria-label="Page title" value={d.title} onChange={(e) => setDocs((current) => current.map((item) => item._id === d._id ? { ...item, title: e.target.value } : item))} />
              <textarea aria-label="Page content" rows={5} value={d.content || ''} onChange={(e) => setDocs((current) => current.map((item) => item._id === d._id ? { ...item, content: e.target.value } : item))} />
              <div className="ec-admin-form-row">
                <input aria-label="SEO title" placeholder="SEO title" value={d.metaTitle || ''} onChange={(e) => setDocs((current) => current.map((item) => item._id === d._id ? { ...item, metaTitle: e.target.value } : item))} />
                <input aria-label="SEO description" placeholder="SEO description" value={d.metaDesc || ''} onChange={(e) => setDocs((current) => current.map((item) => item._id === d._id ? { ...item, metaDesc: e.target.value } : item))} />
                <input aria-label="SEO keywords" placeholder="SEO keywords" value={d.metaKeywords || ''} onChange={(e) => setDocs((current) => current.map((item) => item._id === d._id ? { ...item, metaKeywords: e.target.value } : item))} />
              </div>
              <div className="ec-admin-actions">
                <button className="ec-btn-details" onClick={() => saveDocument(d)}>Save page</button>
                <button className="ec-danger-button" onClick={() => {
                  if (window.confirm('Delete this page?')) {
                    runAdminAction(() => api.delete(`/admin/docs/${d._id}`), 'Page deleted.');
                  }
                }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'banners' && (
        <div className="ec-admin-stack">
          <form onSubmit={saveBanner} className="ec-admin-form">
            <h4>{editingBannerId ? 'Edit banner' : 'Add banner'}</h4>
            <input required placeholder="Banner title" value={bannerForm.title} onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })} />
            <div className="ec-admin-form-row">
              <input required placeholder="Image URL/path" value={bannerForm.image} onChange={(e) => setBannerForm({ ...bannerForm, image: e.target.value })} />
              <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={(e) => handleImageUpload(e, 'banner')} />
            </div>
            <div className="ec-admin-form-row">
              <input placeholder="Link (optional)" value={bannerForm.link} onChange={(e) => setBannerForm({ ...bannerForm, link: e.target.value })} />
              <input type="number" placeholder="Priority" value={bannerForm.priority} onChange={(e) => setBannerForm({ ...bannerForm, priority: Number(e.target.value) })} />
              <label><input type="checkbox" checked={bannerForm.active} onChange={(e) => setBannerForm({ ...bannerForm, active: e.target.checked })} /> Active</label>
            </div>
            <div className="ec-admin-actions">
              <button type="submit" className="ec-btn-details">{editingBannerId ? 'Update banner' : 'Create banner'}</button>
              {editingBannerId && <button type="button" onClick={() => { setEditingBannerId(null); setBannerForm(emptyBanner); }}>Cancel</button>}
            </div>
          </form>
          {banners.map((banner) => (
            <div className="ec-admin-record" key={banner._id}>
              <div><strong>{banner.title}</strong> — {banner.active ? 'Active' : 'Hidden'} — Priority {banner.priority}</div>
              <img src={assetUrl(banner.image)} alt={banner.title} style={{ maxWidth: 180, maxHeight: 80, objectFit: 'contain' }} />
              <div className="ec-admin-actions">
                <button onClick={() => { setEditingBannerId(banner._id); setBannerForm({ title: banner.title, image: banner.image, link: banner.link || '', active: banner.active, priority: banner.priority || 0 }); }}>Edit</button>
                <button className="ec-danger-button" onClick={() => deleteBanner(banner._id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'inquiries' && (
        <div className="ec-admin-stack">
          {inquiries.length === 0 && <p>No enquiries received.</p>}
          {inquiries.map((inquiry) => (
            <div className="ec-admin-record" key={inquiry._id}>
              <div><strong>{inquiry.subject || 'General Enquiry'}</strong> — {inquiry.name} ({inquiry.email}) — {inquiry.phone || 'No phone'}</div>
              <p>{inquiry.message}</p>
              <div className="ec-admin-actions">
                <a href={`mailto:${encodeURIComponent(inquiry.email)}?subject=${encodeURIComponent(`Re: ${inquiry.subject || 'General Enquiry'}`)}`}>Reply by email</a>
                <select value={inquiry.status} onChange={(e) => updateInquiryStatus(inquiry._id, e.target.value)} aria-label="Enquiry status">
                  <option>New</option><option>Replied</option>
                </select>
                <button className="ec-danger-button" onClick={() => deleteInquiry(inquiry._id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'newsletter' && (
        <div className="ec-admin-stack">
          <h4>{subscribers.length} newsletter subscribers</h4>
          {subscribers.map((subscriber) => (
            <div className="ec-admin-record ec-admin-actions" key={subscriber._id}>
              <span>{subscriber.email}</span>
              <span>Joined {new Date(subscriber.createdAt).toLocaleDateString()}</span>
              <button className="ec-danger-button" onClick={() => deleteSubscriber(subscriber._id)}>Remove</button>
            </div>
          ))}
        </div>
      )}

      {tab === 'admins' && (
        <div className="ec-admin-stack">
          <form onSubmit={createAdminUser} className="ec-admin-form">
            <h4>Create admin account</h4>
            <div className="ec-admin-form-row">
              <input required placeholder="First name" value={adminForm.firstName} onChange={(e) => setAdminForm({ ...adminForm, firstName: e.target.value })} />
              <input placeholder="Last name" value={adminForm.lastName} onChange={(e) => setAdminForm({ ...adminForm, lastName: e.target.value })} />
              <input required type="email" placeholder="Email" value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} />
            </div>
            <input required type="password" minLength={12} maxLength={72} autoComplete="new-password" placeholder="Temporary password (12+ characters)" value={adminForm.password} onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })} />
            <button type="submit" className="ec-btn-details">Create admin</button>
            <small>Admin accounts have full access; module-level permissions are not yet available.</small>
          </form>
          {adminUsers.map((admin) => (
            <div className="ec-admin-record ec-admin-actions" key={admin._id}>
              <span><strong>{admin.firstName} {admin.lastName}</strong> — {admin.email}</span>
              {admin._id !== (user.id || user._id) && (
                <button className="ec-danger-button" onClick={() => deleteAdminUser(admin._id)}>Remove</button>
              )}
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}
