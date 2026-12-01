import test from 'node:test';
import assert from 'node:assert/strict';
import { buildR2PublicUrl, normalizeUploadObjectKey } from './r2Storage.js';

test('normalizes legacy image paths to R2 object keys', () => {
  assert.equal(
    normalizeUploadObjectKey('/images/uploads/Coyote Gravel/bike photo.jpg'),
    'uploads/Coyote Gravel/bike photo.jpg'
  );
  assert.equal(normalizeUploadObjectKey('uploads/image.webp'), 'uploads/image.webp');
});

test('encodes object key segments in public image URLs', () => {
  assert.equal(
    buildR2PublicUrl('https://images.example.com/', 'uploads/Coyote Gravel/bike photo.jpg'),
    'https://images.example.com/uploads/Coyote%20Gravel/bike%20photo.jpg'
  );
});

test('rejects upload paths outside the uploads directory', () => {
  assert.throws(() => normalizeUploadObjectKey('/images/private/photo.jpg'));
  assert.throws(() => normalizeUploadObjectKey('/images/uploads/../private/photo.jpg'));
});
