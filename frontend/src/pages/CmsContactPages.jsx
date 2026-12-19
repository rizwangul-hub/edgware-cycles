import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { api, API_BASE, assetUrl } from '../services/api';
import { legacyTitle, setSeoMeta } from '../utils/seo';

export function DocumentPageView({ legacyDocId }) {
  const { slug } = useParams();
  const lookupSlug = legacyDocId || slug || '';
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get(`/store/docs/${lookupSlug}`)
      .then((res) => {
        const d = res.data?.doc || null;
        setDoc(d);
        if (d) {
          setSeoMeta({
            title: legacyTitle(d.metaTitle || d.title),
            description: d.metaDesc || d.title,
            canonicalPath: d.legacyDocId ? `/info_${d.legacyDocId}.html` : `/page/${d.slug}`
          });
        }
      })
      .catch(() => setDoc(null))
      .finally(() => setLoading(false));
  }, [lookupSlug]);

  return (
    <Layout showHero={false}>
      {loading && <p>Loading page...</p>}
      {!loading && !doc && (
        <div>
          <div className="ec-section-heading" style={{ marginTop: 0 }}>
            <span>Page Not Found</span>
          </div>
          <p role="alert" style={{ marginTop: 12, fontSize: 13, lineHeight: 1.6 }}>
            This page could not be found. Please <a href="/contact">contact Edgware Cycles</a> if you need help.
          </p>
        </div>
      )}
      {!loading && doc && (
        <div>
          <div className="ec-section-heading" style={{ marginTop: 0 }}>
            <span>{doc.title}</span>
          </div>
          {(doc.imageOne || doc.imageTwo) && (
            <div style={{ display: 'flex', gap: 11, marginTop: 10, flexWrap: 'wrap' }}>
              {doc.imageOne && (
                <img
                  src={assetUrl(doc.imageOne.includes('/') ? doc.imageOne : `/images/uploads/docImages/${doc.imageOne}`)}
                  alt={doc.title}
                  style={{ maxWidth: '49%', height: 'auto', display: 'block' }}
                />
              )}
              {doc.imageTwo && (
                <img
                  src={assetUrl(doc.imageTwo.includes('/') ? doc.imageTwo : `/images/uploads/docImages/${doc.imageTwo}`)}
                  alt={`${doc.title} 2`}
                  style={{ maxWidth: '49%', height: 'auto', display: 'block' }}
                />
              )}
            </div>
          )}
          <div
            style={{ marginTop: 14, fontSize: 13, lineHeight: 1.65 }}
            dangerouslySetInnerHTML={{
              __html: (doc.content || '').replace(/src=["']\/?images\/uploads\//gi, `src="${API_BASE}/images/uploads/`)
            }}
          />
        </div>
      )}
    </Layout>
  );
}

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: 'General Enquiry', message: '' });
  const [sent, setSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    try {
      await api.post('/store/contact', form);
      setSent(true);
      setForm({ name: '', email: '', phone: '', subject: 'General Enquiry', message: '' });
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to send message. Please try again.');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>Contact Us — Edgware Cycles</span>
      </div>

      <div style={{ display: 'flex', gap: 11, marginTop: 10, flexWrap: 'wrap' }}>
        <img
          src={assetUrl('/images/uploads/docImages/23112024155117_1.jpg')}
          alt="Edgware Cycles Shop"
          style={{ maxWidth: '49%', height: 'auto', display: 'block' }}
        />
        <img
          src={assetUrl('/images/uploads/docImages/23112024155117_2.jpg')}
          alt="Edgware Cycles Cycling"
          style={{ maxWidth: '49%', height: 'auto', display: 'block' }}
        />
      </div>

      <div style={{ display: 'flex', gap: 20, marginTop: 14, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 240, fontSize: 13, lineHeight: 1.6 }}>
          <h3 style={{ color: '#005f62', marginBottom: 6 }}>Store Details</h3>
          <p><strong>Address:</strong> 11 The Quadrant, Manor Park Crescent, Edgware HA8 7LU</p>
          <p><strong>Telephone:</strong> 020 8952 5085</p>
          <p><strong>WhatsApp:</strong> +44 7440 536406</p>
          <p><strong>Email:</strong> info@edgwarecycles.co.uk</p>
          <p style={{ marginTop: 8 }}><strong>Opening Hours (Open 7 Days):</strong></p>
          <p>Monday – Saturday: 9:30am – 6:30pm</p>
          <p>Sunday &amp; Bank Holidays: 11:00am – 6:00pm</p>
        </div>

        <div style={{ flex: 1, minWidth: 260 }}>
          {sent ? (
            <div style={{ background: '#e6f7ea', border: '1px solid #2e7d32', padding: 14, borderRadius: 6, color: '#1b5e20' }}>
              Thank you! Your message has been sent to Edgware Cycles.
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {errorMessage && <p role="alert" style={{ color: '#b71c1c' }}>{errorMessage}</p>}
              <input required placeholder="Your Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <input required type="email" placeholder="Your Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <input placeholder="Phone Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <input placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <textarea required rows={4} placeholder="Your Message *" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <button type="submit" className="ec-btn-details" style={{ padding: 10 }}>Send Message</button>
            </form>
          )}
        </div>
      </div>
    </Layout>
  );
}
