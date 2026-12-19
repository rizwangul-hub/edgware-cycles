// Notification emails for new orders, service bookings and contact messages.
// Each email is written to EmailOutbox first, then sent in the background with retries, so an email
// problem never stops an order, booking or message. Uses the SMTP settings of services/email.js.
//
// Who gets what:
//   order    -> the shop, and the customer (confirmation)
//   booking  -> the shop, and the customer (confirmation)
//   contact  -> the shop (Reply goes to the customer)
//
// Safety (settings in the API app):
//   APP_ENV=production   real addresses: customers get their emails, the shop gets SHOP_EMAIL
//                        (or the email in Admin > General Settings)
//   EMAIL_REDIRECT_TO    test website: EVERY email goes to this one address instead, marked [TEST]
//   neither              nothing is sent; emails are only kept (status "preview")
import EmailOutbox from '../models/EmailOutbox.js';
import StoreSettings from '../models/StoreSettings.js';
import { sendPlainEmail } from './email.js';

export const SHOP_NAME = 'Edgware Cycles';
const MAX_ATTEMPTS = 6;
const RETRY_DELAYS_MS = [60e3, 5 * 60e3, 15 * 60e3, 60 * 60e3, 4 * 60 * 60e3];
const STUCK_AFTER_MS = 10 * 60e3;

const isEmail = (v) => typeof v === 'string' && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v.trim());

export function resolveEmailMode(env = process.env) {
  const live = String(env.APP_ENV || '').trim().toLowerCase() === 'production';
  const redirect = String(env.EMAIL_REDIRECT_TO || '').trim();
  if (live) return { mode: 'live', redirectTo: '' };
  if (isEmail(redirect)) return { mode: 'redirect', redirectTo: redirect };
  return { mode: 'off', redirectTo: '' };
}

async function shopEmail(env = process.env) {
  if (isEmail(env.SHOP_EMAIL)) return env.SHOP_EMAIL.trim();
  try {
    const s = await StoreSettings.findOne({ key: 'default' }).select('email').lean();
    if (isEmail(s?.email)) return s.email.trim();
  } catch { /* fall back below */ }
  return isEmail(env.MAIL_FROM) ? env.MAIL_FROM.trim() : '';
}

const money = (n) => `£${Number(n || 0).toFixed(2)}`;
const line = (v, fallback = '-') => String(v ?? '').replace(/[\r\n]+/g, ' ').trim() || fallback;
const block = (v) => String(v ?? '').trim();

function orderLines(o) {
  const items = (o.items || []).map((i) => `- ${i.quantity} x ${line(i.name)}${i.productCode ? ` (${line(i.productCode)})` : ''}: ${money(i.price)} each = ${money(i.price * i.quantity)}`);
  const c = o.customer || {};
  const address = [c.addressLine1, c.addressLine2, c.town, c.postcode, c.country].map((p) => String(p || '').trim()).filter(Boolean).join(', ');
  return [
    ...items,
    '',
    `Subtotal: ${money(o.subtotal)}`,
    `Delivery: ${money(o.shippingCost)}`,
    `Total: ${money(o.total)}`,
    '',
    `Delivery method: ${line(o.deliveryMethod)}`,
    `Payment method: ${line(o.paymentMethod)}`,
    `Address: ${address || '-'}`
  ];
}

export function buildOrderEmails(o, shop) {
  const c = o.customer || {};
  const name = `${line(c.firstName, '')} ${line(c.lastName, '')}`.trim();
  const notes = block(o.notes);
  const customer = {
    kind: 'order-customer',
    to: line(c.email, ''),
    subject: `Your ${SHOP_NAME} order ${o.orderNumber}`,
    text: [
      `Hello ${line(c.firstName, 'there')},`,
      '',
      `Thank you for your order with ${SHOP_NAME}. Your order number is ${o.orderNumber}.`,
      '',
      ...orderLines(o),
      '',
      'No payment has been taken online. We will contact you shortly to confirm your order.',
      '',
      `${SHOP_NAME}`,
      shop.phone ? `Phone: ${shop.phone}` : '',
      shop.address || ''
    ].join('\n').replace(/\n{3,}/g, '\n\n').trim()
  };
  const toShop = {
    kind: 'order-shop',
    to: shop.email,
    replyTo: isEmail(c.email) ? c.email.trim() : '',
    subject: `New website order ${o.orderNumber} - ${money(o.total)}`,
    text: [
      `New order ${o.orderNumber} on the ${SHOP_NAME} website.`,
      '',
      `Customer: ${name || '-'}`,
      `Email: ${line(c.email)}`,
      `Phone: ${line(c.phone)}`,
      '',
      ...orderLines(o),
      ...(notes ? ['', 'Customer notes:', notes] : []),
      '',
      'Full details are in the admin panel. Reply to this email to answer the customer.'
    ].join('\n')
  };
  return [toShop, customer];
}

export function buildBookingEmails(b, shop) {
  const details = [
    `Service: ${line(b.servicePackage)}`,
    `Preferred date: ${line(b.preferredDate, 'not given')}`,
    `Bike: ${line(b.bikeModel, 'not given')}`
  ];
  const notes = block(b.notes);
  return [
    {
      kind: 'booking-shop',
      to: shop.email,
      replyTo: isEmail(b.email) ? b.email.trim() : '',
      subject: `New service booking - ${line(b.name)}`,
      text: [
        `New service booking on the ${SHOP_NAME} website.`,
        '',
        `Customer: ${line(b.name)}`,
        `Email: ${line(b.email)}`,
        `Phone: ${line(b.phone)}`,
        ...details,
        ...(notes ? ['', 'Notes:', notes] : []),
        '',
        'Reply to this email to answer the customer.'
      ].join('\n')
    },
    {
      kind: 'booking-customer',
      to: line(b.email, ''),
      subject: `Your ${SHOP_NAME} service booking`,
      text: [
        `Hello ${line(b.name, 'there')},`,
        '',
        `Thank you for booking a service with ${SHOP_NAME}. We have received your request:`,
        '',
        ...details,
        '',
        'We will contact you to confirm the date and time.',
        '',
        `${SHOP_NAME}`,
        shop.phone ? `Phone: ${shop.phone}` : '',
        shop.address || ''
      ].join('\n').replace(/\n{3,}/g, '\n\n').trim()
    }
  ];
}

export function buildContactEmails(m, shop) {
  return [{
    kind: 'contact-shop',
    to: shop.email,
    replyTo: isEmail(m.email) ? m.email.trim() : '',
    subject: `Website message${m.subject ? `: ${line(m.subject)}` : ''} - ${line(m.name)}`,
    text: [
      `New message from the ${SHOP_NAME} contact form.`,
      '',
      `Name: ${line(m.name)}`,
      `Email: ${line(m.email)}`,
      `Phone: ${line(m.phone)}`,
      `Subject: ${line(m.subject)}`,
      '',
      block(m.message),
      '',
      'Reply to this email to answer the customer.'
    ].join('\n')
  }];
}

const log = (event, fields) => console.log(`[email] ${event} ${Object.entries(fields).map(([k, v]) => `${k}=${v}`).join(' ')}`);
const maskEmail = (e) => String(e || '').replace(/^(.).*?(@.*)$/, '$1•••$2');

export function safeEmailError(err) {
  const code = err?.responseCode || err?.code || 'ERROR';
  return `${code}: ${String(err?.message || err).replace(/\s+/g, ' ').slice(0, 300)}`;
}

async function shopDetails() {
  let s = null;
  try { s = await StoreSettings.findOne({ key: 'default' }).select('phone address').lean(); } catch { /* defaults */ }
  return { email: await shopEmail(), phone: s?.phone || '', address: s?.address || '' };
}

async function enqueue(refId, reference, build, doc) {
  const { mode } = resolveEmailMode();
  const shop = await shopDetails();
  let queued = 0;
  for (const e of build(doc, shop)) {
    if (!isEmail(e.to)) { log('skipped-no-address', { kind: e.kind, ref: reference }); continue; }
    const prefix = e.kind.endsWith('-shop') ? 'shop' : 'customer';
    try {
      await EmailOutbox.create({
        ...e,
        key: `${e.kind.split('-')[0]}:${refId}:${prefix}`,
        refId,
        reference,
        status: mode === 'off' ? 'preview' : 'pending'
      });
      queued += 1;
      log(mode === 'off' ? 'kept-as-preview' : 'queued', { kind: e.kind, ref: reference });
    } catch (err) {
      if (err?.code === 11000) log('duplicate-skipped', { kind: e.kind, ref: reference });
      else throw err;
    }
  }
  if (queued && mode !== 'off') kickEmail();
}

export const queueOrderEmails = (order) => enqueue(order._id, order.orderNumber, buildOrderEmails, order);
export const queueBookingEmails = (booking) => enqueue(booking._id, booking.preferredDate || booking.servicePackage || 'booking', buildBookingEmails, booking);
export const queueContactEmails = (message) => enqueue(message._id, line(message.subject, 'contact'), buildContactEmails, message);

// Never let email break an order, booking or message: log and carry on.
export function notifyByEmail(queue, doc) {
  Promise.resolve().then(() => queue(doc)).catch((err) => console.error('[email] could not queue:', err.message));
}

async function claimNext(now) {
  return EmailOutbox.findOneAndUpdate(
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

export async function processEmails({ now = new Date(), send = sendPlainEmail, limit = 20, env = process.env } = {}) {
  const result = { sent: 0, failed: 0, dead: 0 };
  const { mode, redirectTo } = resolveEmailMode(env);
  if (mode === 'off') return result;
  for (let i = 0; i < limit; i += 1) {
    const job = await claimNext(now);
    if (!job) break;
    const to = mode === 'redirect' ? redirectTo : job.to;
    const subject = mode === 'redirect' ? `[TEST for ${job.to}] ${job.subject}` : job.subject;
    try {
      await send({ to, subject, text: job.text, replyTo: job.replyTo || undefined });
      await EmailOutbox.updateOne({ _id: job._id }, { $set: { status: 'sent', sentAt: new Date(), lockedAt: null, lastError: '', deliveredTo: maskEmail(to) } });
      result.sent += 1;
      log('sent', { kind: job.kind, ref: job.reference, to: maskEmail(to), attempt: job.attempts });
    } catch (err) {
      const giveUp = job.attempts >= MAX_ATTEMPTS || err?.status === 503;
      const delay = RETRY_DELAYS_MS[Math.min(job.attempts - 1, RETRY_DELAYS_MS.length - 1)];
      await EmailOutbox.updateOne({ _id: job._id }, {
        $set: { status: giveUp ? 'dead' : 'failed', lockedAt: null, lastError: safeEmailError(err), nextAttemptAt: new Date(now.getTime() + delay) }
      });
      result[giveUp ? 'dead' : 'failed'] += 1;
      log(giveUp ? 'gave-up' : 'failed', { kind: job.kind, ref: job.reference, attempt: job.attempts, error: JSON.stringify(safeEmailError(err)) });
    }
  }
  return result;
}

let timer = null;
let running = false;
let again = false;

export function kickEmail() {
  if (running) { again = true; return; }
  running = true;
  setImmediate(async () => {
    try {
      do { again = false; await processEmails(); } while (again);
    } catch (err) {
      console.error('[email] worker error', safeEmailError(err));
    } finally {
      running = false;
    }
  });
}

export function startEmailWorker(intervalMs = 60e3) {
  if (timer) return;
  const { mode, redirectTo } = resolveEmailMode();
  log('worker-start', { mode, redirect: maskEmail(redirectTo) || '-' });
  timer = setInterval(kickEmail, intervalMs);
  timer.unref();
  kickEmail();
}
