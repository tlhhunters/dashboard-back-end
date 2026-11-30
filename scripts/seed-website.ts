/**
 * Loads the website's current content (read-only from ../hunters/src) into MongoDB as draft + published.
 *   npm run seed:website            → only creates sections that don't exist yet
 *   npm run seed:website -- --force → overwrites every section with the website files (loses dashboard edits!)
 */
import {
  chatScript, customerAiItems, executiveItems, governancePractices, heroSlides,
  modelLayers, philosophyShifts, serviceFaqs, whyPillars,
} from '../../hunters/src/data/company';
import { consultants, contactInfo, headquarters, markets, milestones, partners, positions } from '../../hunters/src/data/directory';
import { engagementModels, phases, valuePropositions } from '../../hunters/src/data/framework';
import { industries } from '../../hunters/src/data/industries';
import { news } from '../../hunters/src/data/news';
import { services } from '../../hunters/src/data/services';
import { en } from '../../hunters/src/i18n/en';
import { ar } from '../../hunters/src/i18n/ar';
import { arLabels } from '../../hunters/src/i18n/labelMap';
import { siteSettings } from '../../hunters/src/data/settings';
import { defaultFonts } from '../../hunters/src/data/fonts';
import { connectDB, disconnectDB } from '../src/config/db';
import { seedSections } from '../src/modules/content/content.service';

const values = JSON.parse(JSON.stringify({
  heroSlides, philosophyShifts, whyPillars, modelLayers, executiveItems, customerAiItems, governancePractices,
  serviceFaqs, chatScript, services, industries, news, partners, milestones, positions, consultants,
  phases, engagementModels, valuePropositions, headquarters, markets, contactInfo,
  texts: { ar, en },
  labels: arLabels,
  // Mirrors what the website's booking flow currently hard-codes.
  booking: {
    dayStart: '09:00', dayEnd: '16:30', slotMinutes: 30, durations: [30, 60],
    platforms: { teams: true, zoom: true, meet: true }, inPerson: true, workingDays: [1, 2, 3, 4, 5],
    timezone: 'GST (UTC+4)', countryCodes: ['+971', '+966', '+974', '+965', '+973', '+968', '+20', '+44', '+1'],
    notifyEmail: contactInfo.email,
  },
  settings: {
    siteName: en.brand.name, siteUrl: 'https://hhunterstechnology.com', previewUrl: 'https://hhunterstechnology.com',
    defaultLanguage: 'en', defaultTheme: 'dark', maintenance: false,
    formsProvider: 'FormSubmit', formsRecipient: contactInfo.email,
    seo: { ogImage: '/og-image.jpg', indexable: true },
    pages: siteSettings.pages,
    fonts: defaultFonts,
    emails: { teamNotifications: true, clientConfirmations: true, bookingStatusEmails: true },
    features: { whatsappButton: true, floatingCta: true, customCursor: true, smoothScroll: true, siteSearch: true, newsletter: true, consultantStep: false },
  },
}));

async function run() {
  const force = process.argv.includes('--force');
  await connectDB();
  const r = await seedSections(values, { force });
  console.log(`✔ created: ${r.created.length}  replaced: ${r.replaced.length}  kept: ${r.kept.length}`);
  if (r.kept.length) console.log(`  kept (already in DB): ${r.kept.join(', ')}  — use --force to overwrite`);
  await disconnectDB();
}

run().catch(async (e) => {
  console.error(e);
  await disconnectDB();
  process.exit(1);
});
