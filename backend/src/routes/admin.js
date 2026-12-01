import express from 'express';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import multer from 'multer';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { hasValidImageSignature, isSupportedImageUpload } from '../utils/imageUpload.js';
import { isCloudinaryConfigured, uploadCloudinaryBuffer } from '../services/cloudinaryStorage.js';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import Order from '../models/Order.js';
import ServiceBooking from '../models/ServiceBooking.js';
import DocumentPage from '../models/DocumentPage.js';
import Banner from '../models/Banner.js';
import Review from '../models/Review.js';
import User from '../models/User.js';
import { ContactMessage } from '../models/Inquiry.js';

const router = express.Router();
router.use(requireAuth, requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!isSupportedImageUpload(file.originalname, file.mimetype)) {
      const error = new Error('Only JPEG, PNG, GIF, or WebP images are allowed.');
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

function createUploadFilename(originalName) {
  const originalExtension = path.extname(originalName);
  const extension = originalExtension.toLowerCase();
  const base = path.basename(originalName, originalExtension)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80) || 'image';
  return `${Date.now()}-${randomBytes(8).toString('hex')}-${base}${extension}`;
}

router.get('/stats', async (req, res, next) => {
  try {
    const [products, categories, orders, bookings, messages] = await Promise.all([
      Product.countDocuments(),
      Category.countDocuments(),
      Order.countDocuments(),
      ServiceBooking.countDocuments(),
      ContactMessage.countDocuments()
    ]);
    res.json({ success: true, stats: { products, categories, orders, bookings, messages } });
  } catch (err) {
    next(err);
  }
});

router.post('/upload', upload.single('image'), async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No image uploaded' });
  }
  try {
    const header = req.file.buffer.subarray(0, 12);
    if (!hasValidImageSignature(header, req.file.mimetype)) {
      return res.status(400).json({ success: false, message: 'The uploaded file is not a valid supported image.' });
    }

    const filename = createUploadFilename(req.file.originalname);
    let url;
    if (isCloudinaryConfigured()) {
      const extension = path.extname(filename);
      const publicId = `edgware-admin/${path.basename(filename, extension)}`;
      const result = await uploadCloudinaryBuffer(req.file.buffer, {
        public_id: publicId
      });
      url = result.secure_url;
    } else {
      if (process.env.VERCEL === '1') {
        return res.status(503).json({
          success: false,
          message: 'Durable image storage is not configured on this deployment.'
        });
      }
      const uploadDirectory = path.resolve(process.cwd(), 'public/images/uploads');
      await mkdir(uploadDirectory, { recursive: true });
      await writeFile(path.join(uploadDirectory, filename), req.file.buffer, { flag: 'wx' });
      url = `/images/uploads/${filename}`;
    }

    res.json({ success: true, url });
  } catch (error) {
    next(error);
  }
});

// Products CRUD
router.get('/products', async (req, res, next) => {
  try {
    const { q = '', page = 1, limit = 30 } = req.query;
    const query = q.trim()
      ? { name: new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }
      : {};
    const skip = (Math.max(1, Number(page)) - 1) * Number(limit);
    const [products, total] = await Promise.all([
      Product.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(Number(limit)).lean(),
      Product.countDocuments(query)
    ]);
    res.json({ success: true, products, total });
  } catch (err) {
    next(err);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const data = req.body;
    const slug = (data.name || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now();
    const product = await Product.create({ ...data, slug });
    res.status(201).json({ success: true, product });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, product });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Categories
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await Category.find({}).sort({ priority: 1, name: 1 }).lean();
    res.json({ success: true, categories });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const data = req.body;
    const slug = (data.name || 'category').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now();
    const category = await Category.create({ ...data, slug });
    res.status(201).json({ success: true, category });
  } catch (err) {
    next(err);
  }
});

router.put('/categories/:id', async (req, res, next) => {
  try {
    const category = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    res.json({ success: true, category });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    await Category.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Orders
router.get('/orders', async (req, res, next) => {
  try {
    const orders = await Order.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, orders });
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/status', async (req, res, next) => {
  try {
    const order = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

// Service Bookings
router.get('/bookings', async (req, res, next) => {
  try {
    const bookings = await ServiceBooking.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, bookings });
  } catch (err) {
    next(err);
  }
});

router.patch('/bookings/:id/status', async (req, res, next) => {
  try {
    const booking = await ServiceBooking.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    res.json({ success: true, booking });
  } catch (err) {
    next(err);
  }
});

// CMS Pages
router.get('/docs', async (req, res, next) => {
  try {
    const docs = await DocumentPage.find({}).sort({ order: 1 }).lean();
    res.json({ success: true, docs });
  } catch (err) {
    next(err);
  }
});

router.put('/docs/:id', async (req, res, next) => {
  try {
    const doc = await DocumentPage.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ success: true, doc });
  } catch (err) {
    next(err);
  }
});

// Banners
router.get('/banners', async (req, res, next) => {
  try {
    const banners = await Banner.find({}).sort({ priority: 1 }).lean();
    res.json({ success: true, banners });
  } catch (err) {
    next(err);
  }
});

router.post('/banners', async (req, res, next) => {
  try {
    const banner = await Banner.create(req.body);
    res.status(201).json({ success: true, banner });
  } catch (err) {
    next(err);
  }
});

router.delete('/banners/:id', async (req, res, next) => {
  try {
    await Banner.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Reviews Moderation
router.get('/reviews', async (req, res, next) => {
  try {
    const reviews = await Review.find({}).populate('productId', 'name legacyProductId').sort({ createdAt: -1 }).lean();
    res.json({ success: true, reviews });
  } catch (err) {
    next(err);
  }
});

router.patch('/reviews/:id', async (req, res, next) => {
  try {
    const review = await Review.findByIdAndUpdate(req.params.id, { approved: Boolean(req.body.approved) }, { new: true });
    res.json({ success: true, review });
  } catch (err) {
    next(err);
  }
});

router.delete('/reviews/:id', async (req, res, next) => {
  try {
    await Review.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Customers
router.get('/customers', async (req, res, next) => {
  try {
    const customers = await User.find({ role: 'customer' })
      .select('firstName lastName email phone createdAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, customers });
  } catch (err) {
    next(err);
  }
});

export default router;
