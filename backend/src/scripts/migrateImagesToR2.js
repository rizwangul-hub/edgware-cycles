import dotenv from 'dotenv';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uploadFileToR2 } from '../services/r2Storage.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const backendDirectory = path.resolve(scriptDirectory, '../..');
const uploadsDirectory = path.join(backendDirectory, 'public', 'images', 'uploads');
const supportedImageTypes = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp']
]);

dotenv.config({ path: path.join(backendDirectory, '.env') });

async function collectFiles(directory, relativeDirectory = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  let skipped = 0;

  for (const entry of entries) {
    const relativePath = path.join(relativeDirectory, entry.name);
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      const nested = await collectFiles(fullPath, relativePath);
      files.push(...nested.files);
      skipped += nested.skipped;
    } else if (entry.isFile()) {
      const contentType = supportedImageTypes.get(path.extname(entry.name).toLowerCase());
      if (!contentType) {
        skipped++;
        continue;
      }
      const fileStats = await stat(fullPath);
      files.push({ fullPath, relativePath, contentType, size: fileStats.size });
    } else {
      skipped++;
    }
  }

  return { files, skipped };
}

async function run() {
  const args = process.argv.slice(2);
  if (args.some((argument) => argument !== '--apply')) {
    throw new Error('Usage: npm run images:migrate-r2 [-- --apply]');
  }
  const apply = args.includes('--apply');
  const { files, skipped } = await collectFiles(uploadsDirectory);
  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  const totalMegabytes = (totalBytes / (1024 * 1024)).toFixed(2);

  console.log(`Image files found: ${files.length}`);
  console.log(`Total image size: ${totalMegabytes} MiB`);
  console.log(`Unsupported files skipped: ${skipped}`);
  console.log(`Source directory: ${uploadsDirectory}`);

  if (!apply) {
    console.log('Dry run only. No files were uploaded and MongoDB was not modified.');
    console.log('Review this report, configure R2, then rerun with -- --apply to upload.');
    return;
  }
  if (files.length === 0) {
    throw new Error('No supported image files were found to upload.');
  }

  for (const [index, file] of files.entries()) {
    const relativePath = file.relativePath.split(path.sep).join('/');
    await uploadFileToR2({
      key: `uploads/${relativePath}`,
      body: createReadStream(file.fullPath),
      contentType: file.contentType
    });
    console.log(`Uploaded ${index + 1}/${files.length}`);
  }

  console.log(`Uploaded ${files.length} image files. MongoDB was not modified.`);
}

run().catch((error) => {
  console.error(`Image migration failed: ${error.message}`);
  process.exitCode = 1;
});
