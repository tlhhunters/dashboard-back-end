import { Schema, model, type InferSchemaType } from 'mongoose';

export const BOOKING_STATUSES = ['new', 'confirmed', 'completed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

const bookingSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    status: { type: String, enum: BOOKING_STATUSES, default: 'new', index: true },
    serviceSlug: { type: String, required: true },
    consultantId: { type: String, default: 'any' },
    mode: { type: String, enum: ['online', 'in-person'], required: true },
    platform: { type: String, enum: ['teams', 'zoom', 'meet', null], default: null },
    duration: { type: Number, required: true },
    date: { type: String, required: true, index: true }, // YYYY-MM-DD (Gulf time)
    time: { type: String, required: true }, // HH:mm
    fullName: { type: String, required: true },
    company: { type: String, required: true },
    jobTitle: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    countryCode: { type: String, required: true },
    phone: { type: String, required: true },
    companySize: { type: String, required: true },
    challenge: { type: String, required: true },
    language: { type: String, enum: ['ar', 'en'], default: 'ar' },
    notes: { type: String, default: '' },
  },
  {
    timestamps: true,
    toJSON: { transform: (_d, r: Record<string, unknown>) => { r.id = String(r._id); delete r._id; delete r.__v; return r; } },
  },
);
bookingSchema.index({ createdAt: -1 });
bookingSchema.index({ date: 1, time: 1, consultantId: 1 });

export type BookingDoc = InferSchemaType<typeof bookingSchema>;
export const Booking = model('Booking', bookingSchema);
