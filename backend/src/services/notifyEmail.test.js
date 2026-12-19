import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEmailMode, buildOrderEmails, buildBookingEmails, buildContactEmails } from './notifyEmail.js';

const shop = { email: 'shop@example.com', phone: '020 0000 0000', address: '1 Test Road' };

test('email is off unless live or redirected', () => {
  assert.equal(resolveEmailMode({}).mode, 'off');
  assert.equal(resolveEmailMode({ EMAIL_REDIRECT_TO: 'not-an-email' }).mode, 'off');
  assert.deepEqual(resolveEmailMode({ EMAIL_REDIRECT_TO: 'tester@example.com' }), { mode: 'redirect', redirectTo: 'tester@example.com' });
  assert.equal(resolveEmailMode({ APP_ENV: 'production', EMAIL_REDIRECT_TO: 'tester@example.com' }).mode, 'live');
});

test('order: shop email replies to the customer; customer gets a confirmation', () => {
  const o = { orderNumber: 'EC-1', subtotal: 20, shippingCost: 0, total: 20, deliveryMethod: 'Collect', paymentMethod: 'Pay on Collection',
    items: [{ name: 'Tube', quantity: 2, price: 10 }], customer: { firstName: 'Ann', lastName: 'Lee', email: 'ann@example.com', phone: '07700 900000', addressLine1: '1 A St', town: 'London', postcode: 'N1 1AA' }, notes: '' };
  const [toShop, toCustomer] = buildOrderEmails(o, shop);
  assert.equal(toShop.to, 'shop@example.com');
  assert.equal(toShop.replyTo, 'ann@example.com');
  assert.match(toShop.text, /2 x Tube: £10\.00 each = £20\.00/);
  assert.equal(toCustomer.to, 'ann@example.com');
  assert.match(toCustomer.text, /No payment has been taken online/);
  assert.ok(!/\n{3,}/.test(toCustomer.text));
});

test('booking and contact go to the shop with Reply-To', () => {
  const [b] = buildBookingEmails({ name: 'Bo', email: 'bo@example.com', phone: '1', servicePackage: 'Basic Service (£45)' }, shop);
  assert.equal(b.replyTo, 'bo@example.com');
  const [c] = buildContactEmails({ name: 'Cy', email: 'cy@example.com', subject: 'Hi', message: 'Hello' }, shop);
  assert.equal(c.to, 'shop@example.com');
  assert.match(c.subject, /Website message: Hi - Cy/);
});
