import { Schema, model } from 'mongoose';

export const MESSAGE_KINDS = ['contact', 'partner', 'job', 'newsletter'] as const;
export const MESSAGE_STATUSES = ['new', 'read', 'replied', 'archived'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

/** Every form on the website lands here: contact, partnership request, job application, newsletter signup. */
const messageSchema = new Schema(
  {
    kind: { type: String, enum: MESSAGE_KINDS, required: true, index: true },
    status: { type: String, enum: MESSAGE_STATUSES, default: 'new', index: true },
    fullName: { type: String, default: '' },
    email: { type: String, required: true, lowercase: true, trim: true },
    company: String,
    subject: String,
    message: String,
    phone: String,
    position: String,
    partnerType: String,
    website: String,
    cv: {
      fileName: String, // original name shown to admins
      storedAs: String, // file inside uploads/cv (never served publicly)
      size: Number,
      mimeType: String,
    },
    notes: { type: String, default: '' },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_d, r: Record<string, unknown>) => {
        r.id = String(r._id);
        delete r._id;
        delete r.__v;
        const cv = r.cv as { storedAs?: string; fileName?: string } | undefined;
        if (cv?.storedAs) { delete cv.storedAs; r.cvName = cv.fileName; } else delete r.cv;
        return r;
      },
    },
  },
);
messageSchema.index({ createdAt: -1 });
// One newsletter subscription per email.
messageSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { kind: 'newsletter' } });

export const Message = model('Message', messageSchema);
