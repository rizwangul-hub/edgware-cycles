import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';

// Admin > WhatsApp: link the shop's WhatsApp by QR code (like WhatsApp Web) and see the messages
// sent to the shop for new orders and service bookings.
const STATE_TEXT = {
  off: 'Not connected',
  connecting: 'Connecting…',
  qr: 'Waiting for the QR code to be scanned',
  open: 'Connected',
  'logged-out': 'Unlinked from the phone',
  unavailable: 'Not available on the server'
};
const KIND_TEXT = { 'order-shop': 'New order', 'booking-shop': 'Service booking' };
const STATUS_TEXT = { preview: 'Not sent (no WhatsApp linked yet)', pending: 'Waiting', sending: 'Sending', sent: 'Sent', failed: 'Failed, will retry', dead: 'Failed' };

export default function WhatsAppSection({ canConnect, canSeeLog, canRetry, showMsg }) {
  const [info, setInfo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  // The admin page makes a new showMsg on every render; keep the latest without reloading each time.
  const msgRef = useRef(showMsg);
  msgRef.current = showMsg;

  const load = useCallback(async () => {
    try {
      if (canConnect) {
        const res = await api.get('/admin/whatsapp-link');
        setInfo(res.data);
      }
      if (canSeeLog) {
        const res = await api.get('/admin/whatsapp-outbox');
        setMessages(res.data?.messages || []);
      }
    } catch (err) {
      msgRef.current(err.response?.data?.message || 'Could not load the WhatsApp status.', true);
    }
  }, [canConnect, canSeeLog]);

  useEffect(() => { load(); }, [load]);

  const state = info?.link?.state || 'off';
  // While a QR code is shown or the link is starting, check again every few seconds.
  useEffect(() => {
    if (state !== 'qr' && state !== 'connecting') return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [state, load]);

  const connect = async () => {
    setBusy(true);
    try {
      const res = await api.post('/admin/whatsapp-link/connect');
      setInfo((prev) => ({ ...prev, link: res.data.link }));
    } catch (err) {
      showMsg(err.response?.data?.message || 'Could not start WhatsApp.', true);
    } finally {
      setBusy(false);
    }
  };

  const unlinkPhone = async () => {
    if (!window.confirm('Unlink WhatsApp? The shop will stop getting WhatsApp messages until a phone is linked again.')) return;
    setBusy(true);
    try {
      const res = await api.post('/admin/whatsapp-link/unlink');
      setInfo((prev) => ({ ...prev, link: res.data.link }));
      showMsg('WhatsApp unlinked.');
    } catch (err) {
      showMsg(err.response?.data?.message || 'Could not unlink WhatsApp.', true);
    } finally {
      setBusy(false);
    }
  };

  const retry = async (id) => {
    try {
      await api.post(`/admin/whatsapp-outbox/${id}/retry`);
      showMsg('The message will be sent again.');
      setTimeout(load, 3000);
    } catch (err) {
      showMsg(err.response?.data?.message || 'Could not send again.', true);
    }
  };

  const link = info?.link;
  return (
    <>
      <h1 className="cc-page-title">WhatsApp</h1>

      {canConnect && (
        <table className="cc-main-table">
          <thead><tr><th colSpan={2} className="cc-td-title">WhatsApp connection</th></tr></thead>
          <tbody>
            <tr className="cc-td-odd">
              <td style={{ width: 180 }}><strong>Status</strong></td>
              <td>
                <strong style={{ color: state === 'open' ? '#1a7f37' : '#b54708' }}>{STATE_TEXT[state] || state}</strong>
                {link?.number ? <span> ({link.number})</span> : null}
                {link?.lastError ? <div style={{ color: '#b42318', marginTop: 4 }}>{link.lastError}</div> : null}
              </td>
            </tr>
            <tr className="cc-td-even">
              <td><strong>Messages go to</strong></td>
              <td>
                {info?.mode === 'preview' ? 'Nothing is sent until a phone is linked.' : (info?.sendsTo || '-')}
                {info && !info.live ? <div style={{ fontSize: 11, color: '#666' }}>Test website: every message goes to the linked phone itself (“Message yourself” chat).</div> : null}
              </td>
            </tr>
            <tr className="cc-td-odd">
              <td colSpan={2}>
                {state === 'qr' && link?.qrImage ? (
                  <div style={{ textAlign: 'center', padding: 10 }}>
                    <img src={link.qrImage} alt="WhatsApp QR code" width="280" height="280" style={{ background: '#fff' }} />
                    <p>On the shop phone: WhatsApp → <strong>Settings</strong> (or ⋮) → <strong>Linked devices</strong> → <strong>Link a device</strong>, then scan this code.</p>
                  </div>
                ) : null}
                {state !== 'open' && state !== 'qr' && state !== 'connecting' ? (
                  <button type="button" className="cc-submit" disabled={busy} onClick={connect}>{busy ? 'Starting…' : 'Connect WhatsApp (show QR code)'}</button>
                ) : null}
                {link?.linked || state === 'open' ? (
                  <button type="button" className="cc-submit" style={{ marginLeft: 8 }} disabled={busy} onClick={unlinkPhone}>Unlink</button>
                ) : null}
                <p style={{ fontSize: 11, color: '#666', marginTop: 8 }}>
                  This works like WhatsApp Web and is not Meta's official business API: WhatsApp can block a number that sends automated messages, so use a number the shop can afford to lose.
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      )}

      {canSeeLog && (
        <table className="cc-main-table" style={{ marginTop: 16 }}>
          <thead>
            <tr><th colSpan={5} className="cc-td-title">Messages to the shop ({messages.length})</th></tr>
            <tr className="cc-sub-head"><th>Date</th><th>Type</th><th>Message</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {messages.length === 0 ? (
              <tr><td colSpan={5} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No WhatsApp messages yet.</td></tr>
            ) : messages.map((m, idx) => (
              <tr key={m._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                <td style={{ whiteSpace: 'nowrap' }}>{new Date(m.createdAt).toLocaleString('en-GB')}</td>
                <td>{KIND_TEXT[m.kind] || m.kind}<div style={{ fontSize: 10 }}>{m.reference}</div></td>
                <td style={{ fontSize: 11 }}>{m.preview}</td>
                <td>
                  {STATUS_TEXT[m.status] || m.status}
                  {m.deliveredTo ? <div style={{ fontSize: 10 }}>to {m.deliveredTo}</div> : null}
                  {m.lastError ? <div style={{ fontSize: 10, color: '#b42318' }}>{m.lastError}</div> : null}
                </td>
                <td>{['failed', 'dead'].includes(m.status) && canRetry ? <button type="button" className="cc-submit" onClick={() => retry(m._id)}>Send again</button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
