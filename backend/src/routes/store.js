import express from 'express';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import DocumentPage from '../models/DocumentPage.js';
import Banner from '../models/Banner.js';
import Review from '../models/Review.js';
import ServiceBooking from '../models/ServiceBooking.js';
import { ContactMessage, NewsletterSubscriber } from '../models/Inquiry.js';

const router = express.Router();

// GET /api/store/home - Homepage data matching live edgwarecycles.co.uk
router.get('/home', async (req, res, next) => {
  try {
    const [
      banners,
      rootCategories,
      allCategories,
      topSellers,
      specialOffers,
      docs
    ] = await Promise.all([
      Banner.find({ active: true }).sort({ priority: 1, _id: 1 }).lean(),
      Category.find({ parentLegacyId: 0, hide: false }).sort({ priority: 1, name: 1 }).lean(),
      Category.find({ hide: false }).sort({ priority: 1, name: 1 }).lean(),
      Product.find({ disabled: false, name: { $ne: 'Product' } }).sort({ popularity: -1, _id: -1 }).limit(4).lean(),
      Product.find({ disabled: false, showFeatured: true, image: { $ne: '' }, name: { $ne: 'Product' } }).sort({ legacyProductId: -1, _id: -1 }).limit(8).lean(),
      DocumentPage.find({}).sort({ order: 1 }).select('title slug legacyDocId').lean()
    ]);

    // Build category tree for left sidebar
    const byParent = new Map();
    for (const c of allCategories) {
      const pid = c.parentLegacyId || 0;
      if (!byParent.has(pid)) byParent.set(pid, []);
      byParent.get(pid).push(c);
    }

    const sidebarCategories = rootCategories.map((c) => ({
      ...c,
      children: (byParent.get(c.legacyCatId) || []).map((sub) => ({
        ...sub,
        children: byParent.get(sub.legacyCatId) || []
      }))
    }));

    // "Our Bikes" (children of New Bikes cat_id=45 or matching bike categories)
    const newBikesCat = allCategories.find((c) => /new bikes/i.test(c.name) && c.parentLegacyId === 0);
    let ourBikes = newBikesCat ? (byParent.get(newBikesCat.legacyCatId) || []).slice(0, 3) : [];
    if (ourBikes.length === 0) {
      ourBikes = rootCategories.slice(0, 3);
    }

    // "Accessories" (children of Accessories category)
    const accCat = allCategories.find((c) => /^accessories$/i.test(c.name) && c.parentLegacyId === 0);
    let accessories = accCat ? (byParent.get(accCat.legacyCatId) || []).slice(0, 8) : [];
    if (accessories.length === 0) {
      accessories = allCategories.filter((c) => c.parentLegacyId > 0).slice(0, 8);
    }

    let finalSpecialOffers = specialOffers;
    if (finalSpecialOffers.length < 8) {
      const existingIds = finalSpecialOffers.map((p) => p._id);
      const extra = await Product.find({ disabled: false, image: { $ne: '' }, name: { $ne: 'Product' }, _id: { $nin: existingIds } })
        .sort({ legacyProductId: -1, _id: -1 })
        .limit(8 - finalSpecialOffers.length)
        .lean();
      finalSpecialOffers = [...finalSpecialOffers, ...extra];
    }

    res.json({
      success: true,
      banners,
      sidebarCategories,
      ourBikes,
      accessories,
      specialOffers: finalSpecialOffers,
      topSellers,
      docs
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/store/categories/:idOrSlug
router.get('/categories/:idOrSlug', async (req, res, next) => {
  try {
    const { idOrSlug } = req.params;
    const { sort = 'featured', page = 1, limit = 24 } = req.query;

    let category = null;
    if (/^\d+$/.test(idOrSlug)) {
      category = await Category.findOne({ legacyCatId: Number(idOrSlug) }).lean();
    } else if (/^[0-9a-fA-F]{24}$/.test(idOrSlug)) {
      category = await Category.findById(idOrSlug).lean();
    }
    if (!category) {
      category = await Category.findOne({ slug: idOrSlug }).lean();
    }
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    const subcategories = await Category.find({
      parentLegacyId: category.legacyCatId,
      hide: false
    }).sort({ priority: 1, name: 1 }).lean();

    // Collect this category + all descendant legacyCatIds
    const allCats = await Category.find({ hide: false }).lean();
    const catIds = new Set([category.legacyCatId]);
    let added = true;
    while (added) {
      added = false;
      for (const c of allCats) {
        if (catIds.has(c.parentLegacyId) && !catIds.has(c.legacyCatId)) {
          catIds.add(c.legacyCatId);
          added = true;
        }
      }
    }

    const query = {
      disabled: false,
      $or: [
        { legacyCatIds: { $in: Array.from(catIds) } },
        { categoryIds: category._id }
      ]
    };

    let sortObj = { popularity: -1, _id: -1 };
    if (sort === 'price_asc') sortObj = { price: 1 };
    else if (sort === 'price_desc') sortObj = { price: -1 };
    else if (sort === 'name_asc') sortObj = { name: 1 };
    else if (sort === 'name_desc') sortObj = { name: -1 };

    const skip = (Math.max(1, Number(page)) - 1) * Number(limit);
    const [products, total] = await Promise.all([
      Product.find(query).sort(sortObj).skip(skip).limit(Number(limit)).lean(),
      Product.countDocuments(query)
    ]);

    // Breadcrumb trail
    const breadcrumb = [];
    let cur = category;
    while (cur) {
      breadcrumb.unshift({ _id: cur._id, legacyCatId: cur.legacyCatId, name: cur.name, slug: cur.slug });
      cur = cur.parentLegacyId ? allCats.find((c) => c.legacyCatId === cur.parentLegacyId) : null;
    }

    res.json({
      success: true,
      category,
      breadcrumb,
      subcategories,
      products,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / Number(limit))
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/store/products (search & list)
router.get('/products', async (req, res, next) => {
  try {
    const { q = '', sort = 'featured', page = 1, limit = 24, special } = req.query;
    const query = { disabled: false };
    if (special === 'true') query.showFeatured = true;
    if (q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ name: regex }, { productCode: regex }, { description: regex }];
    }

    let sortObj = { popularity: -1, _id: -1 };
    if (sort === 'price_asc') sortObj = { price: 1 };
    else if (sort === 'price_desc') sortObj = { price: -1 };
    else if (sort === 'name_asc') sortObj = { name: 1 };
    else if (sort === 'name_desc') sortObj = { name: -1 };

    const skip = (Math.max(1, Number(page)) - 1) * Number(limit);
    const [products, total] = await Promise.all([
      Product.find(query).sort(sortObj).skip(skip).limit(Number(limit)).lean(),
      Product.countDocuments(query)
    ]);

    res.json({
      success: true,
      products,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / Number(limit))
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/store/products/:idOrSlug
router.get('/products/:idOrSlug', async (req, res, next) => {
  try {
    const { idOrSlug } = req.params;
    let product = null;
    if (/^\d+$/.test(idOrSlug)) {
      product = await Product.findOne({ legacyProductId: Number(idOrSlug) }).populate('categoryIds').lean();
    } else if (/^[0-9a-fA-F]{24}$/.test(idOrSlug)) {
      product = await Product.findById(idOrSlug).populate('categoryIds').lean();
    }
    if (!product) {
      product = await Product.findOne({ slug: idOrSlug }).populate('categoryIds').lean();
    }
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const [reviews, allCats, relatedProducts] = await Promise.all([
      Review.find({ productId: product._id, approved: true }).sort({ createdAt: -1 }).lean(),
      Category.find({ hide: false }).select('legacyCatId name slug parentLegacyId').lean(),
      Product.find({
        disabled: false,
        _id: { $ne: product._id },
        $or: [
          { primaryLegacyCatId: product.primaryLegacyCatId || -1 },
          { legacyCatIds: product.primaryLegacyCatId || -1 }
        ]
      }).sort({ popularity: -1, _id: -1 }).limit(4).lean()
    ]);

    // Build category breadcrumb trail
    const breadcrumb = [];
    const catByLegacyId = new Map(allCats.map((c) => [c.legacyCatId, c]));
    let cur = product.primaryLegacyCatId
      ? catByLegacyId.get(product.primaryLegacyCatId)
      : (product.categoryIds?.[0] ? catByLegacyId.get(product.categoryIds[0].legacyCatId) : null);
    const seen = new Set();
    while (cur && !seen.has(cur.legacyCatId)) {
      seen.add(cur.legacyCatId);
      breadcrumb.unshift({ _id: cur._id, legacyCatId: cur.legacyCatId, name: cur.name, slug: cur.slug });
      cur = cur.parentLegacyId ? catByLegacyId.get(cur.parentLegacyId) : null;
    }

    res.json({ success: true, product, breadcrumb, relatedProducts, reviews });
  } catch (err) {
    next(err);
  }
});

// POST /api/store/products/:id/reviews
router.post('/products/:id/reviews', async (req, res, next) => {
  try {
    const { name, email = '', title, review, rating = 5 } = req.body;
    if (!name || !title || !review) {
      return res.status(400).json({ success: false, message: 'Name, title and review are required.' });
    }
    const created = await Review.create({
      productId: req.params.id,
      name,
      email,
      title,
      review,
      rating: Math.min(5, Math.max(1, Number(rating)))
    });
    res.status(201).json({ success: true, review: created });
  } catch (err) {
    next(err);
  }
});

// GET /api/store/docs/:slugOrId
router.get('/docs/:slugOrId', async (req, res, next) => {
  try {
    const { slugOrId } = req.params;
    let doc = null;
    if (/^\d+$/.test(slugOrId)) {
      doc = await DocumentPage.findOne({ legacyDocId: Number(slugOrId) }).lean();
    } else {
      doc = await DocumentPage.findOne({ slug: slugOrId }).lean();
    }
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Page not found' });
    }
    res.json({ success: true, doc });
  } catch (err) {
    next(err);
  }
});

// POST /api/store/service-booking
router.post('/service-booking', async (req, res, next) => {
  try {
    const { name, email, phone, bikeModel, servicePackage, preferredDate, notes } = req.body;
    if (!name || !email || !phone) {
      return res.status(400).json({ success: false, message: 'Name, email, and phone are required.' });
    }
    const booking = await ServiceBooking.create({
      name, email, phone, bikeModel, servicePackage, preferredDate, notes
    });
    res.status(201).json({ success: true, booking });
  } catch (err) {
    next(err);
  }
});

// POST /api/store/contact
router.post('/contact', async (req, res, next) => {
  try {
    const { name, email, phone, subject, message } = req.body;
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, message: 'Name, email, and message are required.' });
    }
    const entry = await ContactMessage.create({ name, email, phone, subject, message });
    res.status(201).json({ success: true, inquiry: entry });
  } catch (err) {
    next(err);
  }
});

// POST /api/store/newsletter
router.post('/newsletter', async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, message: 'Valid email is required.' });
    }
    await NewsletterSubscriber.updateOne(
      { email: email.toLowerCase().trim() },
      { $setOnInsert: { email: email.toLowerCase().trim() } },
      { upsert: true }
    );
    res.json({ success: true, message: 'Subscribed successfully!' });
  } catch (err) {
    next(err);
  }
});

export default router;
