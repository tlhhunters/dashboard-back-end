import { Schema, model } from 'mongoose';

const mediaSchema = new Schema(
  {
    url: { type: String, required: true, unique: true }, // e.g. /uploads/media/abc.webp
    storedAs: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    alt: { type: String, default: '' },
    uploadedBy: { type: String },
  },
  {
    timestamps: true,
    toJSON: { transform: (_d, r: Record<string, unknown>) => { r.id = String(r._id); delete r._id; delete r.__v; delete r.storedAs; return r; } },
  },
);
mediaSchema.index({ createdAt: -1 });

export const Media = model('Media', mediaSchema);
