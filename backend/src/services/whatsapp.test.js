import test from 'node:test';
import assert from 'node:assert/strict';
import { whatsappNumber, resolveWhatsApp, orderMessage, bookingMessage, maskNumber } from './whatsapp.js';

test('whatsappNumber turns UK numbers into WhatsApp form', () => {
  assert.equal(whatsappNumber('07440 536406'), '447440536406');
  assert.equal(whatsappNumber('+44 (0)7440 536406'), '447440536406');
  assert.equal(whatsappNumber('0044 7440 536406'), '447440536406');
  assert.equal(whatsappNumber('abc'), '');
});

test('test website always sends to the linked number; nothing is sent without a link', () => {
  const link = { ready: true, number: '447700900123' };
  assert.deepEqual(resolveWhatsApp({ WHATSAPP_SHOP_NUMBER: '07440536406' }, link), { live: false, mode: 'test', shopNumber: '447700900123' });
  assert.equal(resolveWhatsApp({}, { ready: false, number: '' }).mode, 'preview');
});

test('live website uses WHATSAPP_SHOP_NUMBER, else the linked number', () => {
  const link = { ready: true, number: '447700900123' };
  assert.equal(resolveWhatsApp({ APP_ENV: 'production', WHATSAPP_SHOP_NUMBER: '07440536406' }, link).shopNumber, '447440536406');
  assert.equal(resolveWhatsApp({ APP_ENV: 'production' }, link).shopNumber, '447700900123');
});

test('messages are one line and marked on the test website', () => {
  const o = { orderNumber: 'EC-1', items: [{ quantity: 2 }, { quantity: 1 }], total: 10, deliveryMethod: 'Collect', customer: { firstName: 'A', lastName: 'B', phone: '0770\n0900' } };
  const m = orderMessage(o, { live: false });
  assert.match(m, /^\[TEST WEBSITE\] /);
  assert.match(m, /3 item\(s\), total £10\.00/);
  assert.ok(!m.includes('\n'));
  assert.ok(!bookingMessage({ name: 'A', phone: '1' }).startsWith('['));
  assert.equal(maskNumber('447700900123'), '4477•••123');
});
