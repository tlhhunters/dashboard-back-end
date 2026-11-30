import { Schema, model } from 'mongoose';
import { SECTION_KEYS } from './content.keys';

/** One website section. `draft` is what editors work on; `published` is what the website serves. */
const sectionSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, enum: SECTION_KEYS },
    draft: { type: Schema.Types.Mixed, required: true },
    published: { type: Schema.Types.Mixed, required: true },
    draftUpdatedAt: { type: Date, default: Date.now },
    draftUpdatedBy: { type: String },
    publishedAt: { type: Date, default: Date.now },
    publishedBy: { type: String },
  },
  { minimize: false, versionKey: false },
);

export const Section = model('Section', sectionSchema);

/** A publish event: which sections changed, by whom, and their new values (so it can be restored later). */
const releaseSchema = new Schema(
  {
    note: { type: String, default: '', maxlength: 500 },
    sections: [{ type: String, enum: SECTION_KEYS }],
    by: { id: String, name: String },
    values: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false, versionKey: false },
);
releaseSchema.index({ createdAt: -1 });

export const Release = model('Release', releaseSchema);
