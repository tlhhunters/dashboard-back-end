import { isDeepStrictEqual } from 'node:util';
import { ApiError } from '../../common/errors/ApiError';
import type { AuthUser } from '../../common/middleware/auth';
import { PUBLIC_SETTINGS_FIELDS, SECTIONS, SECTION_KEYS, isSectionKey, type SectionKey } from './content.keys';
import { Release, Section } from './section.model';

type Values = Partial<Record<SectionKey, unknown>>;

/** Shape check for a section value: lists must be arrays of objects with unique ids, the rest plain objects. */
export function assertSectionValue(key: SectionKey, value: unknown) {
  const def = SECTIONS[key];
  if (def.kind === 'list') {
    if (!Array.isArray(value)) throw ApiError.badRequest(`"${key}" must be an array`);
    if (!value.every((v) => v && typeof v === 'object')) throw ApiError.badRequest(`"${key}" items must be objects`);
    if ('idKey' in def) {
      const ids = value.map((v) => (v as Record<string, unknown>)[def.idKey]);
      if (ids.some((id) => typeof id !== 'string' || !id.trim())) throw ApiError.badRequest(`Every "${key}" item needs a "${def.idKey}"`);
      const dup = ids.find((id, i) => ids.indexOf(id) !== i);
      if (dup) throw ApiError.badRequest(`Duplicate ${def.idKey} "${String(dup)}" in "${key}"`);
    }
  } else if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw ApiError.badRequest(`"${key}" must be an object`);
  }
}

function assertKey(key: string): asserts key is SectionKey {
  if (!isSectionKey(key)) throw ApiError.notFound(`Unknown section "${key}"`);
}

/* ------------------------------ Public cache ------------------------------ */

let publicCache: { at: number; data: Values } | null = null;
const invalidate = () => { publicCache = null; };

/** What the website renders. Cached in memory until the next publish. */
export async function getPublished(): Promise<Values> {
  if (publicCache && Date.now() - publicCache.at < 5 * 60_000) return publicCache.data;
  const docs = await Section.find().select('key published').lean();
  const data: Values = {};
  for (const d of docs) data[d.key as SectionKey] = d.published;
  if (data.settings && typeof data.settings === 'object') {
    const s = data.settings as Record<string, unknown>;
    data.settings = Object.fromEntries(PUBLIC_SETTINGS_FIELDS.map((f) => [f, s[f]]));
  }
  publicCache = { at: Date.now(), data };
  return data;
}

/* ------------------------------ Admin (draft) ------------------------------ */

export async function getState() {
  const docs = await Section.find().lean();
  const draft: Values = {};
  const published: Values = {};
  const changed: SectionKey[] = [];
  for (const d of docs) {
    const key = d.key as SectionKey;
    draft[key] = d.draft;
    published[key] = d.published;
    if (!isDeepStrictEqual(d.draft, d.published)) changed.push(key);
  }
  const missing = SECTION_KEYS.filter((k) => !(k in draft));
  return { draft, published, changed, missing };
}

export async function getSection(key: string) {
  assertKey(key);
  const doc = await Section.findOne({ key }).lean();
  if (!doc) throw ApiError.notFound(`Section "${key}" has not been seeded yet`);
  return doc;
}

export async function saveDraft(key: string, value: unknown, user: AuthUser) {
  assertKey(key);
  assertSectionValue(key, value);
  const doc = await Section.findOneAndUpdate(
    { key },
    {
      $set: { draft: value, draftUpdatedAt: new Date(), draftUpdatedBy: user.name },
      // A brand-new section starts unpublished: published copy is the empty shape.
      $setOnInsert: { published: SECTIONS[key].kind === 'list' ? [] : {}, publishedAt: new Date() },
    },
    { upsert: true, new: true, lean: true },
  );
  return { key, changed: !isDeepStrictEqual(doc!.draft, doc!.published) };
}

/** Saves several drafts at once (dashboard "import JSON"). Unknown keys are ignored and reported. */
export async function saveDrafts(values: Record<string, unknown>, user: AuthUser) {
  const keys = Object.keys(values);
  const unknown = keys.filter((k) => !isSectionKey(k));
  const valid = keys.filter(isSectionKey);
  for (const k of valid) assertSectionValue(k, values[k]); // validate all before writing any
  for (const k of valid) await saveDraft(k, values[k], user);
  return { saved: valid, ignored: unknown };
}

export async function publish(note: string, user: AuthUser, only?: SectionKey[]) {
  const { draft, changed } = await getState();
  const toPublish = only?.length ? changed.filter((k) => only.includes(k)) : changed;
  if (!toPublish.length) throw ApiError.badRequest('Nothing to publish');

  const now = new Date();
  await Section.bulkWrite(toPublish.map((key) => ({
    updateOne: { filter: { key }, update: { $set: { published: draft[key], publishedAt: now, publishedBy: user.name } } },
  })));
  const release = await Release.create({
    note,
    sections: toPublish,
    by: { id: user.id, name: user.name },
    values: Object.fromEntries(toPublish.map((k) => [k, draft[k]])),
  });
  invalidate();
  return { id: String(release._id), sections: toPublish, at: release.createdAt };
}

export async function discard(key?: string) {
  if (key) {
    assertKey(key);
    const doc = await getSection(key);
    await Section.updateOne({ key }, { $set: { draft: doc.published, draftUpdatedAt: new Date() } });
    return { discarded: [key] };
  }
  const { changed, published } = await getState();
  for (const k of changed) await Section.updateOne({ key: k }, { $set: { draft: published[k], draftUpdatedAt: new Date() } });
  return { discarded: changed };
}

export async function listReleases(limit = 30) {
  const items = await Release.find().select('-values').sort({ createdAt: -1 }).limit(limit).lean();
  return items.map(({ _id, ...r }) => ({ id: String(_id), ...r }));
}

/** Copies the values of an old release back into the drafts (then publish to make it live). */
export async function restoreRelease(id: string, user: AuthUser) {
  const release = await Release.findById(id).lean();
  if (!release) throw ApiError.notFound('Release not found');
  return saveDrafts(release.values as Record<string, unknown>, user);
}

/** Initial content (from the website's source files). Existing sections are kept unless `force`. */
export async function seedSections(values: Values, { force = false } = {}) {
  const result = { created: [] as string[], replaced: [] as string[], kept: [] as string[] };
  for (const key of SECTION_KEYS) {
    if (!(key in values)) continue;
    const value = values[key];
    assertSectionValue(key, value);
    const exists = await Section.exists({ key });
    if (exists && !force) { result.kept.push(key); continue; }
    await Section.updateOne(
      { key },
      { $set: { draft: value, published: value, draftUpdatedAt: new Date(), publishedAt: new Date(), publishedBy: 'seed', draftUpdatedBy: 'seed' } },
      { upsert: true },
    );
    (exists ? result.replaced : result.created).push(key);
  }
  invalidate();
  return result;
}

/** Raw published values (settings unfiltered) — for server-side use only, never sent to the public site. */
export async function getPublishedSections(keys: SectionKey[]): Promise<Values> {
  const docs = await Section.find({ key: { $in: keys } }).select('key published').lean();
  return Object.fromEntries(docs.map((d) => [d.key, d.published])) as Values;
}
