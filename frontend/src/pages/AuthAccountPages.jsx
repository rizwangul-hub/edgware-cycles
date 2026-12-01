import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';
import { useStore } from '../context/StoreContext';

export function LoginPage() {
  const { loginUser } = useStore();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.data?.token) {
        loginUser(res.data.token, res.data.user);
        navigate(res.data.user.role === 'admin' ? '/admin' : '/account');
      }
    } catch (error) {
      setErr(error.response?.data?.message || 'Login failed');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>Customer / Admin Login</span>
      </div>
      <form onSubmit={handleSubmit} style={{ maxWidth: 380, marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {err && <div style={{ color: '#c62828', fontWeight: 'bold' }}>{err}</div>}
        <input required type="email" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <input required type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <button type="submit" className="ec-btn-details" style={{ padding: 10, fontSize: 14 }}>Login</button>
        <p style={{ fontSize: 12 }}>
          New customer? <Link to="/register" style={{ color: '#005f62', textDecoration: 'underline' }}>Register here</Link>
        </p>
      </form>
    </Layout>
  );
}

export function RegisterPage() {
  const { loginUser } = useStore();
  const navigate = useNavigate();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await api.post('/auth/register', form);
      if (res.data?.token) {
        loginUser(res.data.token, res.data.user);
        navigate('/account');
      }
    } catch (error) {
      setErr(error.response?.data?.message || 'Registration failed');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>Create An Account</span>
      </div>
      <form onSubmit={handleSubmit} style={{ maxWidth: 420, marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {err && <div style={{ color: '#c62828', fontWeight: 'bold' }}>{err}</div>}
        <input required placeholder="First Name *" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <input placeholder="Last Name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <input required type="email" placeholder="Email Address *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <input required type="password" minLength={12} maxLength={72} autoComplete="new-password" placeholder="Password (12+ characters) *" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <button type="submit" className="ec-btn-details" style={{ padding: 10, fontSize: 14 }}>Register</button>
      </form>
    </Layout>
  );
}

export function AccountPage() {
  const { user } = useStore();
  const [orders, setOrders] = useState([]);
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordMessage('');
    setPasswordError('');
    try {
      const response = await api.post('/auth/change-password', passwords);
      setPasswordMessage(response.data?.message || 'Password updated.');
      setPasswords({ currentPassword: '', newPassword: '' });
    } catch (error) {
      setPasswordError(error.response?.data?.message || 'Password could not be updated.');
    }
  };

  useEffect(() => {
    if (user) {
      api.get('/orders/my').then((res) => setOrders(res.data?.orders || [])).catch(() => {});
    }
  }, [user]);

  if (!user) {
    return (
      <Layout showHero={false}>
        <p style={{ padding: 16 }}>Please <Link to="/login" style={{ color: '#005f62', textDecoration: 'underline' }}>login</Link> to view your account.</p>
      </Layout>
    );
  }

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>My Account — {user.firstName} {user.lastName}</span>
      </div>
      <div style={{ padding: '10px 0', fontSize: 13 }}>
        <p><strong>Email:</strong> {user.email}</p>
        {user.role === 'admin' && (
          <p style={{ marginTop: 8 }}>
            <Link to="/admin" className="ec-btn-details">Open Admin Control Panel</Link>
          </p>
        )}
      </div>

      <div className="ec-section-heading">
        <span>Change Password</span>
      </div>
      <form onSubmit={handlePasswordChange} style={{ maxWidth: 380, marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {passwordError && <p role="alert" style={{ color: '#c62828' }}>{passwordError}</p>}
        {passwordMessage && <p role="status" style={{ color: '#27632a' }}>{passwordMessage}</p>}
        <input
          required
          type="password"
          autoComplete="current-password"
          placeholder="Current password"
          value={passwords.currentPassword}
          onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
          style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }}
        />
        <input
          required
          type="password"
          minLength={12}
          maxLength={72}
          autoComplete="new-password"
          placeholder="New password (12+ characters)"
          value={passwords.newPassword}
          onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
          style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }}
        />
        <button type="submit" className="ec-btn-details" style={{ alignSelf: 'flex-start', padding: '8px 12px' }}>
          Update Password
        </button>
      </form>

      <div className="ec-section-heading">
        <span>My Orders ({orders.length})</span>
      </div>
      <div style={{ marginTop: 10 }}>
        {orders.length === 0 ? <p>No orders placed yet.</p> : orders.map((o) => (
          <div key={o._id} style={{ border: '1px solid #bce8e9', padding: 10, borderRadius: 6, marginBottom: 8 }}>
            <div><strong>{o.orderNumber}</strong> — Status: <strong>{o.status}</strong> — Total: <strong>£{Number(o.total).toFixed(2)}</strong></div>
            <div style={{ fontSize: 12, color: '#666' }}>{o.items?.length} item(s) | {o.deliveryMethod}</div>
          </div>
        ))}
      </div>
    </Layout>
  );
}
