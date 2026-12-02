# GitHub and Vercel deployment

## Deployment layout

Deploy `frontend/` to Vercel as a Vite static site and deploy the Express API separately. The legacy catalogue image tree is excluded from Git, and Vercel function filesystems are not persistent. Configure durable image storage before relying on product images or admin uploads in a serverless deployment.

The image upload tree is excluded from Git, so its files are not included in the backend deployment. Use durable storage for catalogue images and admin uploads; the frontend Vercel deployment does not serve the backend upload directory.

### Cloudinary image storage

The backend uses Cloudinary for durable image delivery and admin uploads. Configure either `CLOUDINARY_URL` (from Cloudinary Console → Settings → API Keys) or all three values below in the backend host's environment settings:

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

Keep the API secret server-side and never commit or share it. The backend redirects existing `/images/uploads/...` catalogue paths to deterministic Cloudinary URLs, so MongoDB image paths do not need to be rewritten. Admin uploads go directly to Cloudinary when configured. On Vercel, uploads fail with an explicit error if Cloudinary is not configured; local development can still use the local uploads directory.

From `backend/`, first run `npm run images:migrate-cloudinary` to review the local image count and total size. This is a dry run and does not upload files or modify MongoDB. Check that the Cloudinary account has enough storage before running `npm run images:migrate-cloudinary -- --apply`. The apply command uploads supported files and overwrites matching deterministic public IDs, but does not modify MongoDB. Deploy the backend after adding its Cloudinary environment variables.

## Keep credentials out of Git

- The repository-level `.gitignore` excludes local `.env` files, dependencies, generated builds, and key files. The checked-in `.env.example` files contain placeholders only.
- Never add `.env` files, MongoDB credentials, JWT secrets, or production API credentials to GitHub. `VITE_*` values are included in the browser bundle and must be treated as public.
- If a secret was ever committed or shared, rotate it; deleting the file in a later commit does not remove it from Git history.
- Before pushing, review `git status --ignored --short` and confirm no `.env` or other credentials are staged.

## Vercel frontend

1. Import the GitHub repository into Vercel.
2. Set **Root Directory** to `frontend`. Use the Vite preset, build command `npm run build`, and output directory `dist`.
3. Add `VITE_API_URL` in Vercel Project Settings for Production (and Preview if used). Its value is the HTTPS origin of the deployed API, without `/api`, for example `https://api.example.com`. This value is public, not a secret. The Vercel build rejects a missing, non-HTTPS, or non-origin value rather than silently deploying a site pointed at localhost.
4. Add the production Vercel URL and any custom website domain to the API's `CORS_ORIGINS` setting as exact comma-separated origins, with no trailing slash.
5. The frontend `vercel.json` provides SPA route fallback and baseline browser security headers. Test direct navigation to a product/category route after deployment.

## API host and production environment

Set these variables in the API host's secret/environment settings; do not put production values in Git:

- `NODE_ENV=production`
- `MONGODB_URI` — production MongoDB connection string; use a dedicated database user with only the permissions the app needs.
- `JWT_SECRET` — unique random value of at least 32 characters. Generate one locally, for example with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`; do not reuse the development value.
- `CORS_ORIGINS` — exact HTTPS origin(s) for the Vercel site and any production custom domain.
- `PUBLIC_SITE_URL` — canonical HTTPS website origin used by the sitemap.
- `PORT` is normally assigned by the hosting provider.

Restrict database network access to the API host's supported private network or outbound IPs where possible. Do not expose MongoDB directly to the public internet.

If you do not use Cloudinary, the API must run on a host with persistent disk mounted at `backend/public/images/uploads`. Back up uploaded images and the database separately.

The SQL importer no longer creates an administrator. To create one explicitly, set `INITIAL_ADMIN_EMAIL` and a unique `INITIAL_ADMIN_PASSWORD` (at least 20 characters and at most 72 UTF-8 bytes; generate a 64-character value with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`), then run `npm run admin:create` from `backend/`. This command refuses to overwrite an existing account. Remove the bootstrap variables afterwards, sign in, and set a separate long-term password under **My Account → Change Password**. If the old built-in password may already exist in the database, reset it before launch by temporarily setting `ADMIN_EMAIL` and `ADMIN_NEW_PASSWORD`, then running `npm run admin:reset-password` from `backend/`; remove those variables afterwards.

## Legacy SQL import

The importer reads `SQL_BACKUP_PATH` from `backend/.env` (or its documented default path). From `backend/`, run `npm run import:sql` first. This is a read-only dry run: it reports the source row counts and does not connect to MongoDB. The importer is a **full replacement**, not a merge. Only after verifying the SQL backup and taking a restorable MongoDB backup, run `npm run import:sql -- --apply --replace-existing-data`. Both flags are required; this deletes and recreates the imported categories, products, pages, banners, and reviews. It does not import users or orders.

Checkout/payment choices remain display-only. Do not configure or advertise payment processing, and do not treat an order or payment as completed through this site.

## Before launch

- Confirm the GitHub repository visibility is intentional and inspect staged files for secrets.
- Set distinct production secrets; never use the local `.env` values.
- Create/verify the production admin account and use a unique password with MFA on the hosting and database accounts.
- Verify API health, login, admin authorization, product images, cart behavior, and the display-only checkout choices against production data before announcing the site. Do not test or advertise payment processing; it is not implemented.
- Check that CORS only lists the intended website origins and that the Vercel response includes the configured security headers.
- Configure backups and a rollback path before importing or modifying production catalogue data.
