import mongoose from 'mongoose';

const storeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    storeName: { type: String, default: 'Edgware Cycles' },
    siteTitle: { type: String, default: 'Edgware Cycles - Sale, Spares & Services' },
    email: { type: String, default: 'info@edgwarecycles.co.uk' },
    phone: { type: String, default: '020 8952 5085' },
    whatsapp: { type: String, default: '+44 7440 536406' },
    address: { type: String, default: '11 the Quadrant Manor Park Crescent, Edgware HA8 7LU' },
    openingHoursMonSat: { type: String, default: '9:30am - 6:30pm' },
    openingHoursSunHol: { type: String, default: '11:00am - 6:00pm' },
    currencySymbol: { type: String, default: '£' },
    lowStockWarnLevel: { type: Number, default: 5 },
    metaDescription: {
      type: String,
      default: 'Edgware Cycles is the name of trust in the field of bike repair, new bikes, second hand bikes, parts and accessories in Edgware, London.'
    }
  },
  { timestamps: true }
);

export default mongoose.model('StoreSettings', storeSettingsSchema);
