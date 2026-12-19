import mongoose from 'mongoose';

// Every notification email is written here first, then sent by the email worker (services/notifyEmail.js).
// The unique `key` (e.g. "order:<id>:customer") makes each email exist once, however often it is queued.
// "preview" means email is switched off on this server: the email is kept to show what would have been sent.
const emailOutboxSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  kind: { type: String, required: true, enum: ['order-shop', 'order-customer', 'booking-shop', 'booking-customer', 'contact-shop'] },
  refId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  reference: { type: String, default: '' },
  to: { type: String, required: true },
  replyTo: { type: String, default: '' },
  subject: { type: String, required: true },
  text: { type: String, required: true },
  status: { type: String, enum: ['preview', 'pending', 'sending', 'sent', 'failed', 'dead'], default: 'pending', index: true },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: () => new Date(), index: true },
  lockedAt: { type: Date, default: null },
  lastError: { type: String, default: '' },
  sentAt: { type: Date, default: null },
  deliveredTo: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.model('EmailOutbox', emailOutboxSchema);
