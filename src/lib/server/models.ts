import 'server-only';
import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const AdminSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  sessionVersion: { type: Number, default: 1 },
}, { timestamps: true });

const SettingsSchema = new Schema({
  _id: { type: String, default: 'app' },
  maxInvestors: { type: Number, default: 50 },
  defaultValidityDays: { type: Number, default: 7 },
  signDrawn: { type: Boolean, default: true },
  signTyped: { type: Boolean, default: true },
}, { timestamps: true });

const FileSchema = new Schema({
  docKey: { type: String, required: true },
  label: String,
  originalName: String,
  storedName: { type: String, required: true },
  size: Number,
  mime: String,
  uploadedAt: { type: Date, default: Date.now },
});

const OtpSchema = new Schema({
  purpose: { type: String, enum: ['access', 'sign'], required: true },
  codeHash: String,
  expiresAt: Date,
  attempts: { type: Number, default: 0 },
  sentAt: Date,
}, { _id: false });

const InviteSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  mobile: { type: String, required: true, trim: true },
  categoryPreset: { type: String, default: '' },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
  emailVerifiedAt: Date,
  lastVerifiedAt: Date,
  // The browser that first verified this link. Other browsers are turned away until the admin resets it.
  deviceHash: String,
  deviceLockedAt: Date,
  step: { type: Number, default: 0 },
  data: { type: Schema.Types.Mixed, default: {} },
  files: { type: [FileSchema], default: [] },
  otp: { type: [OtpSchema], default: [] },
  otpSends: { type: [{ type: Date }], default: [] },
  signature: {
    method: String,
    typedName: String,
    file: String,
    signedAt: Date,
    ip: String,
    userAgent: String,
  },
  submittedAt: Date,
  submitLock: Date,
  reference: String,
  pdf: {
    kyc: String,
    kycSize: Number,
    kycPages: Number,
    docs: String,
    docsSize: Number,
    docsPages: Number,
  },
  verifiedAt: Date,
  // Set when the LLP sends a submitted form back for corrections; cleared when the investor submits again.
  returnedAt: Date,
  returnNote: String,
  returnCount: { type: Number, default: 0 },
  note: { type: String, default: '' },
}, { timestamps: true, minimize: false });
InviteSchema.index({ email: 1 });
InviteSchema.index({ createdAt: -1 });

const EventSchema = new Schema({
  invite: { type: Schema.Types.ObjectId, ref: 'Invite', index: true },
  type: { type: String, required: true },
  message: { type: String, required: true },
  at: { type: Date, default: Date.now, index: true },
});

const CounterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });

function model<T extends Schema>(name: string, schema: T) {
  return (mongoose.models[name] as Model<InferSchemaType<T>>) || mongoose.model(name, schema);
}

export const Admin = model('Admin', AdminSchema);
export const Settings = model('Settings', SettingsSchema);
export const Invite = model('Invite', InviteSchema);
export const Event = model('Event', EventSchema);
export const Counter = model('Counter', CounterSchema);

export type InviteDoc = InferSchemaType<typeof InviteSchema> & { _id: mongoose.Types.ObjectId };
export type SettingsDoc = InferSchemaType<typeof SettingsSchema>;

export async function getSettings() {
  const s = await Settings.findById('app').lean();
  if (s) return s;
  await Settings.updateOne({ _id: 'app' }, { $setOnInsert: { _id: 'app' } }, { upsert: true });
  return (await Settings.findById('app').lean())!;
}

export async function nextReference(prefix: string) {
  const year = new Date().getFullYear();
  const c = await Counter.findOneAndUpdate({ _id: `ref-${year}` }, { $inc: { seq: 1 } }, { upsert: true, new: true }).lean();
  return `${prefix}-${year}-${String(c!.seq).padStart(4, '0')}`;
}

export async function logEvent(invite: mongoose.Types.ObjectId | string | null, type: string, message: string) {
  await Event.create({ invite: invite ?? undefined, type, message });
}
