import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyTitle, parentRedirectTarget, repairMojibake } from './legacySeo.js';

test('repairMojibake fixes double-encoded dashes and leaves clean text alone', () => {
  assert.equal(repairMojibake('Up to 50% Off \u00e2\u20ac\u201c Used Bicycles'), 'Up to 50% Off \u2013 Used Bicycles');
  assert.equal(repairMojibake('Customer\u2019s caf\u00e9 \u00a310'), 'Customer\u2019s caf\u00e9 \u00a310');
  assert.equal(repairMojibake(''), '');
});

test('legacyTitle uses the CubeCart "<title> - Edgware Cycles" format', () => {
  assert.equal(legacyTitle('Chelsea Road Bike'), 'Chelsea Road Bike - Edgware Cycles');
  assert.equal(legacyTitle('  '), 'Edgware Cycles');
});

test('parentRedirectTarget picks the nearest surviving parent category', () => {
  const cats = new Map([
    ['/our-bicycle', '/our-bicycle/cat_45.html'],
    ['/our-bicycle/probike', '/our-bicycle/probike/cat_174.html']
  ]);
  assert.equal(parentRedirectTarget('/our-bicycle/land-rover/cat_189.html', cats), '/our-bicycle/cat_45.html');
  assert.equal(parentRedirectTarget('/our-bicycle/probike/old-bike/prod_765.html', cats), '/our-bicycle/probike/cat_174.html');
  assert.equal(parentRedirectTarget('/our-bicycle/probike/cat_174.html', cats), '/our-bicycle/cat_45.html');
  assert.equal(parentRedirectTarget('/unknown/prod_1.html', cats), '/');
});
