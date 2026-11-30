/**
 * Every content section the website renders. Each is stored as one document (draft + published).
 * `list` sections are arrays of items; `idKey` must be unique inside the list (slugs are used in URLs).
 */
export const SECTIONS = {
  heroSlides: { kind: 'list', idKey: 'id' },
  philosophyShifts: { kind: 'list' },
  whyPillars: { kind: 'list', idKey: 'id' },
  modelLayers: { kind: 'list', idKey: 'id' },
  executiveItems: { kind: 'list' },
  customerAiItems: { kind: 'list' },
  governancePractices: { kind: 'list' },
  serviceFaqs: { kind: 'list', idKey: 'id' },
  chatScript: { kind: 'list' },
  services: { kind: 'list', idKey: 'slug' },
  industries: { kind: 'list', idKey: 'slug' },
  news: { kind: 'list', idKey: 'slug' },
  partners: { kind: 'list', idKey: 'slug' },
  milestones: { kind: 'list', idKey: 'id' },
  positions: { kind: 'list', idKey: 'id' },
  consultants: { kind: 'list', idKey: 'id' },
  phases: { kind: 'list', idKey: 'id' },
  engagementModels: { kind: 'list', idKey: 'id' },
  valuePropositions: { kind: 'list', idKey: 'id' },
  markets: { kind: 'list', idKey: 'id' },
  headquarters: { kind: 'object' },
  contactInfo: { kind: 'object' },
  texts: { kind: 'object' },
  labels: { kind: 'object' },
  booking: { kind: 'object' },
  settings: { kind: 'object' },
} as const satisfies Record<string, { kind: 'list' | 'object'; idKey?: string }>;

export type SectionKey = keyof typeof SECTIONS;
export const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[];
export const isSectionKey = (k: string): k is SectionKey => k in SECTIONS;

/** Sections the public website may read. `settings` holds admin-only values and is filtered (see content.service). */
export const PUBLIC_SETTINGS_FIELDS = ['siteName', 'siteUrl', 'defaultLanguage', 'defaultTheme', 'maintenance', 'seo', 'features', 'pages', 'fonts', 'formsRecipient'] as const;
