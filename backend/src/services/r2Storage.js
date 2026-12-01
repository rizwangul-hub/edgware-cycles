import { S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';

const configKeys = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'R2_PUBLIC_BASE_URL'
];

let cachedClient;
let cachedClientConfig;

function getConfig() {
  const values = Object.fromEntries(configKeys.map((key) => [key, process.env[key]?.trim() || '']));
  const configuredValues = Object.values(values).filter(Boolean);
  if (configuredValues.length === 0) return null;

  const missingKeys = configKeys.filter((key) => !values[key]);
  if (missingKeys.length > 0) {
    throw new Error(`R2 image storage is partially configured; missing: ${missingKeys.join(', ')}.`);
  }

  let publicBaseUrl;
  try {
    publicBaseUrl = new URL(values.R2_PUBLIC_BASE_URL);
  } catch {
    throw new Error('R2_PUBLIC_BASE_URL must be a valid HTTPS origin.');
  }
  if (
    publicBaseUrl.protocol !== 'https:' ||
    publicBaseUrl.origin !== values.R2_PUBLIC_BASE_URL.replace(/\/+$/, '') ||
    publicBaseUrl.pathname !== '/' ||
    publicBaseUrl.search ||
    publicBaseUrl.hash
  ) {
    throw new Error('R2_PUBLIC_BASE_URL must be an HTTPS origin without a path, query, or fragment.');
  }

  return {
    accountId: values.R2_ACCOUNT_ID,
    accessKeyId: values.R2_ACCESS_KEY_ID,
    secretAccessKey: values.R2_SECRET_ACCESS_KEY,
    bucket: values.R2_BUCKET,
    publicBaseUrl: publicBaseUrl.origin
  };
}

function getClient(config) {
  const configKey = `${config.accountId}:${config.accessKeyId}:${config.secretAccessKey}:${config.bucket}`;
  if (cachedClient && cachedClientConfig === configKey) return cachedClient;

  cachedClient = new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey
    }
  });
  cachedClientConfig = configKey;
  return cachedClient;
}

export function isR2StorageConfigured() {
  return getConfig() !== null;
}

export function normalizeUploadObjectKey(uploadPath) {
  const normalizedPath = String(uploadPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const relativePath = normalizedPath.startsWith('images/uploads/')
    ? normalizedPath.slice('images/'.length)
    : normalizedPath;
  const segments = relativePath.split('/');

  if (
    segments.length < 2 ||
    segments[0] !== 'uploads' ||
    segments.some((segment) => !segment || segment === '.' || segment === '..')
  ) {
    throw new Error('Image path must be inside /images/uploads/.');
  }

  return segments.join('/');
}

export function buildR2PublicUrl(publicBaseUrl, objectKey) {
  const encodedKey = normalizeUploadObjectKey(objectKey)
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${publicBaseUrl.replace(/\/+$/, '')}/${encodedKey}`;
}

export function getR2PublicUrlForUploadPath(uploadPath) {
  const config = getConfig();
  if (!config) throw new Error('R2 image storage is not configured.');
  return buildR2PublicUrl(config.publicBaseUrl, uploadPath);
}

export async function uploadFileToR2({ key, body, contentType }) {
  const config = getConfig();
  if (!config) throw new Error('R2 image storage is not configured.');

  const objectKey = normalizeUploadObjectKey(key);
  const upload = new Upload({
    client: getClient(config),
    params: {
      Bucket: config.bucket,
      Key: objectKey,
      Body: body,
      ContentType: contentType,
      CacheControl: 'public, max-age=86400'
    },
    partSize: 8 * 1024 * 1024,
    queueSize: 2,
    leavePartsOnError: false
  });

  await upload.done();
  return buildR2PublicUrl(config.publicBaseUrl, objectKey);
}
