// WhatsApp notifications to the shop, sent from the number linked by QR code (services/whatsappLink.js).
// New website orders and service bookings are written to WhatsAppOutbox first, then sent in the
// background with retries. A WhatsApp problem never stops an order or booking.
//
// Where messages go:
//   APP_ENV=production  WHATSAPP_SHOP_NUMBER if set (e.g. 447...), otherwise the linked number itself
//   anything else       (test website) always the linked number itself, so tests never reach anyone else
// With no number linked, nothing is sent: messages are kept as "preview" in the admin log.
import WhatsAppOutbox from '../models/WhatsAppOutbox.js';
import { linkReady, linkedNumber, sendLinkedText, startWhatsAppLink } from './whatsappLink.js';

export const SHOP_NAME = 'Edgware Cycles';
const MAX_ATTEMPTS = 6;
const RETRY_DELAYS_MS = [60e3, 5 * 60e3, 15 * 60e3, 60 * 60e3, 4 * 60 * 60e3];
const STUCK_AFTER_MS = 10 * 60e3;

// A phone number as WhatsApp wants it: country code and number, digits only. UK numbers written the
// local way (07…) become 447…. Returns '' when it cannot be a phone number.
export function whatsappNumber(phone) {
  let s = String(phone || '').trim();
  const plus = s.startsWith('+');
  s = s.replace(/\D/g, '');
  if (!plus && s.startsWith('00')) s = s.slice(2);
  else if (!plus && /^0\d{10}$/.test(s)) s = `44${s.slice(1)}`;
  if (s.startsWith('440')) s = `44${s.slice(3)}`; // "+44 (0)7…"
  return /^[1-9]\d{7,14}$/.test(s) ? s : '';
}

export function maskNumber(n) {
  const s = String(n || '');
  return s.length > 6 ? `${s.slice(0, 4)}•••${s.slice(-3)}` : s;
}

// link: { ready, number } of the QR-linked device; only the server's own state is used outside tests.
export function resolveWhatsApp(env = process.env, link = { ready: linkReady(), number: linkedNumber() }) {
  const live = String(env.APP_ENV || '').trim().toLowerCase() === 'production';
  const own = link.ready ? whatsappNumber(link.number) : '';
  const configured = whatsappNumber(env.WHATSAPP_SHOP_NUMBER);
  if (!link.ready) return { live, mode: 'preview', shopNumber: live ? configured : '' };
  return { live, mode: live ? 'live' : 'test', shopNumber: live ? (configured || own) : own };
}

const log = (event, fields) => console.log(`[whatsapp] ${event} ${Object.entries(fields).map(([k, v]) => `${k}=${v}`).join(' ')}`);

export function safeWhatsAppError(err) {
  const code = err?.code || err?.status || 'ERROR';
  const message = String(err?.message || err).replace(/\s+/g, ' ').slice(0, 300);
  return `${code}: ${message}`;
}

function money(n) { return Number(n || 0).toFixed(2); }
function oneLine(v, fallback = '-') {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return t || fallback;
}

export function orderMessage(o, { live = true } = {}) {
  const count = (o.items || []).reduce((n, i) => n + (Number(i.quantity) || 0), 0);
  const name = `${o.customer?.firstName || ''} ${o.customer?.lastName || ''}`.trim();
  return `${live ? '' : '[TEST WEBSITE] '}${SHOP_NAME}: new website order ${oneLine(o.orderNumber)}. `
    + `${count} item(s), total £${money(o.total)}, ${oneLine(o.deliveryMethod)}. `
    + `Customer: ${oneLine(name)}, ${oneLine(o.customer?.phone)}. Full details are in the admin panel.`;
}

export function bookingMessage(b, { live = true } = {}) {
  return `${live ? '' : '[TEST WEBSITE] '}${SHOP_NAME}: new service booking. `
    + `${oneLine(b.servicePackage)} on ${oneLine(b.preferredDate, 'no date given')}. `
    + `Customer: ${oneLine(b.name)}, ${oneLine(b.phone)}. Bike: ${oneLine(b.bikeModel, 'not given')}. Full details are in the admin panel.`;
}

async function enqueue(entry) {
  const { mode, shopNumber } = resolveWhatsApp();
  try {
    await WhatsAppOutbox.create({ ...entry, to: shopNumber, status: mode === 'preview' ? 'preview' : 'pending' });
    log(mode === 'preview' ? 'kept-as-preview' : 'queued', { kind: entry.kind, ref: entry.reference });
  } catch (err) {
    if (err?.code === 11000) { log('duplicate-skipped', { kind: entry.kind, ref: entry.reference }); return; }
    throw err;
  }
  if (mode !== 'preview') kickWhatsApp();
}

export function queueOrderWhatsApp(order) {
  const { live } = resolveWhatsApp();
  return enqueue({
    key: `order:${order._id}:shop`, kind: 'order-shop', refType: 'Order', refId: order._id,
    reference: order.orderNumber, preview: orderMessage(order, { live })
  });
}

export function queueBookingWhatsApp(booking) {
  const { live } = resolveWhatsApp();
  return enqueue({
    key: `booking:${booking._id}:shop`, kind: 'booking-shop', refType: 'ServiceBooking', refId: booking._id,
    reference: booking.preferredDate || booking.servicePackage || 'booking', preview: bookingMessage(booking, { live })
  });
}

// Never let WhatsApp break an order or booking: log and carry on.
export function notifyShop(queue, doc) {
  Promise.resolve().then(() => queue(doc)).catch((err) => console.error('[whatsapp] could not queue message:', err.message));
}

async function claimNext(now) {
  return WhatsAppOutbox.findOneAndUpdate(
    {
      $or: [
        { status: { $in: ['pending', 'failed'] }, nextAttemptAt: { $lte: now } },
        { status: 'sending', lockedAt: { $lte: new Date(now.getTime() - STUCK_AFTER_MS) } }
      ]
    },
    { $set: { status: 'sending', lockedAt: now }, $inc: { attempts: 1 } },
    { sort: { nextAttemptAt: 1 }, new: true }
  );
}

export async function processWhatsApp({ now = new Date(), send = sendLinkedText, limit = 20, env = process.env } = {}) {
  const result = { sent: 0, failed: 0, dead: 0 };
  const { mode, live, shopNumber } = resolveWhatsApp(env);
  if (mode === 'preview') return result;
  for (let i = 0; i < limit; i += 1) {
    const job = await claimNext(now);
    if (!job) break;
    // On the test website every message goes to the linked number, whatever was stored.
    const to = live ? (job.to || shopNumber) : shopNumber;
    try {
      if (!to) {
        const e = new Error('No WhatsApp number to send to (set WHATSAPP_SHOP_NUMBER).');
        e.permanent = true;
        throw e;
      }
      await send(to, job.preview);
      await WhatsAppOutbox.updateOne({ _id: job._id }, {
        $set: { status: 'sent', sentAt: new Date(), lockedAt: null, lastError: '', deliveredTo: maskNumber(to) }
      });
      result.sent += 1;
      log('sent', { kind: job.kind, ref: job.reference, to: maskNumber(to), attempt: job.attempts });
    } catch (err) {
      const giveUp = err?.permanent || job.attempts >= MAX_ATTEMPTS;
      const delay = RETRY_DELAYS_MS[Math.min(job.attempts - 1, RETRY_DELAYS_MS.length - 1)];
      await WhatsAppOutbox.updateOne({ _id: job._id }, {
        $set: { status: giveUp ? 'dead' : 'failed', lockedAt: null, lastError: safeWhatsAppError(err), nextAttemptAt: new Date(now.getTime() + delay) }
      });
      result[giveUp ? 'dead' : 'failed'] += 1;
      log(giveUp ? 'gave-up' : 'failed', { kind: job.kind, ref: job.reference, attempt: job.attempts, error: JSON.stringify(safeWhatsAppError(err)) });
    }
  }
  return result;
}

let timer = null;
let running = false;
let again = false;

export function kickWhatsApp() {
  if (running) { again = true; return; }
  running = true;
  setImmediate(async () => {
    try {
      do { again = false; await processWhatsApp(); } while (again);
    } catch (err) {
      console.error('[whatsapp] worker error', safeWhatsAppError(err));
    } finally {
      running = false;
    }
  });
}

export function startWhatsAppWorker(intervalMs = 60e3) {
  if (timer) return;
  const { live } = resolveWhatsApp();
  log('worker-start', { live });
  // A number linked earlier by QR code reconnects by itself; the queue is checked again once it is up.
  startWhatsAppLink().then(() => kickWhatsApp()).catch(() => {});
  timer = setInterval(kickWhatsApp, intervalMs);
  timer.unref();
}
