import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  legacyProductId: { type: Number, index: true },
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, index: true },
  productCode: { type: String, default: '' },
  description: { type: String, default: '' },
  price: { type: Number, default: 0 },
  salePrice: { type: Number, default: 0 },
  image: { type: String, default: '' },
  galleryImages: [{ type: String }],
  primaryLegacyCatId: { type: Number, default: 0, index: true },
  legacyCatIds: [{ type: Number, index: true }],
  categoryIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
  stockLevel: { type: Number, default: 0 },
  useStockLevel: { type: Boolean, default: false },
  purchasable: { type: Boolean, default: true },
  showFeatured: { type: Boolean, default: true },
  popularity: { type: Number, default: 0 },
  bikeType: { type: String, default: '' },
  brand: { type: String, default: '' },
  specifications: [{
    label: { type: String, trim: true, default: '' },
    value: { type: String, trim: true, default: '' }
  }],
  disabled: { type: Boolean, default: false },
  metaTitle: { type: String, default: '' },
  metaDesc: { type: String, default: '' }
}, { timestamps: true });

productSchema.index({ name: 'text', description: 'text', productCode: 'text' });

export default mongoose.model('Product', productSchema);
