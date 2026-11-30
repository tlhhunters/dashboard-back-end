/**
 * Which emails go out when something happens. Recipients and on/off switches come from the published
 * dashboard settings (Settings › Emails, Forms recipient, Booking notification email).
 * Everything here runs in the background: a slow or failing mail server never delays or breaks a request.
 */
import path from 'node:path';
import { env } from '../../config/env';
import { logger } from '../../common/utils/logger';
import { getPublishedSections } from '../content/content.service';
import { CV_DIR } from '../media/upload';
import { emailDelivers, sendEmail } from './mailer';
import { badge, button, details, esc, layout, p, toText, type Footer, type Lang } from './templates';

type L = { ar: string; en: string };
interface Ctx {
  team: string;
  bookingTeam: string;
  switches: { teamNotifications: boolean; clientConfirmations: boolean; bookingStatusEmails: boolean };
  footer: Footer;
  service: (slug: string) => L | undefined;
  consultant: (id: string) => L | undefined;
  hq: { address?: L; mapsUrl?: string } | undefined;
  /** Company-size code (s, m, l…) → label from the site texts. */
  size: (code: string) => string;
}

/** Settings for this email; null (logged) if they can't be read — the caller then just skips emailing. */
async function safeContext(): Promise<Ctx | null> {
  try {
    return await context();
  } catch (err) {
    logger.error({ err }, 'Could not load email settings');
    return null;
  }
}

async function context(): Promise<Ctx> {
  const c = await getPublishedSections(['settings', 'booking', 'contactInfo', 'services', 'consultants', 'headquarters', 'texts']);
  const sizes = ((c.texts as { en?: { forms?: { sizes?: Record<string, string> } } } | undefined)?.en?.forms?.sizes) ?? {};
  const settings = (c.settings ?? {}) as { formsRecipient?: string; emails?: Partial<Ctx['switches']> };
  const booking = (c.booking ?? {}) as { notifyEmail?: string };
  const contact = (c.contactInfo ?? {}) as { email?: string; phone?: string };
  const services = (c.services ?? []) as { slug: string; title: L }[];
  const consultants = (c.consultants ?? []) as { id: string; name: L }[];
  const team = settings.formsRecipient?.trim() || contact.email || '';
  return {
    team,
    bookingTeam: booking.notifyEmail?.trim() || team,
    switches: { teamNotifications: true, clientConfirmations: true, bookingStatusEmails: true, ...(settings.emails ?? {}) },
    footer: { email: contact.email ?? '', phone: contact.phone ?? '', site: env.PUBLIC_SITE_URL },
    service: (slug) => services.find((s) => s.slug === slug)?.title,
    consultant: (id) => consultants.find((x) => x.id === id)?.name,
    hq: c.headquarters as Ctx['hq'],
    size: (code) => sizes[code] ?? code,
  };
}

/** Fire-and-forget wrapper with logging. */
const background = (label: string, job: () => Promise<unknown>) => {
  void job().catch((err) => logger.error({ err }, `Email job failed: ${label}`));
};

/* --------------------------------- Bookings --------------------------------- */

export interface BookingLike {
  reference: string; status: string; serviceSlug: string; consultantId: string; mode: string; platform: string | null;
  duration: number; date: string; time: string; fullName: string; company: string; jobTitle: string; email: string;
  countryCode: string; phone: string; companySize: string; challenge: string; language: 'ar' | 'en';
}

const T = {
  ar: {
    received: 'استلمنا طلب الاستشارة',
    receivedLead: (n: string) => `مرحباً ${n}، شكراً لاهتمامك. استلمنا طلبك وسيتواصل معك فريقنا لتأكيد الموعد قريباً.`,
    confirmed: 'تم تأكيد موعد استشارتك',
    confirmedLead: (n: string) => `مرحباً ${n}، يسعدنا تأكيد موعدك. أضف الموعد إلى تقويمك من الملف المرفق.`,
    cancelled: 'تم إلغاء موعد الاستشارة',
    cancelledLead: (n: string) => `مرحباً ${n}، نعتذر، تم إلغاء الموعد التالي. يسعدنا ترتيب موعد جديد في الوقت المناسب لك.`,
    rebook: 'حجز موعد جديد',
    ref: 'رقم الحجز', service: 'الخدمة', consultant: 'المستشار', when: 'الموعد', meeting: 'الاجتماع', duration: 'المدة',
    online: 'عبر الإنترنت', inPerson: 'حضوري', any: 'أي مستشار متاح', minutes: 'دقيقة', gst: 'بتوقيت الخليج',
    replyNote: 'لأي تعديل يمكنك الرد على هذا البريد مباشرة.',
  },
  en: {
    received: 'We received your consultation request',
    receivedLead: (n: string) => `Hi ${n}, thank you for your interest. We’ve received your request and our team will be in touch shortly to confirm the time.`,
    confirmed: 'Your consultation is confirmed',
    confirmedLead: (n: string) => `Hi ${n}, we’re pleased to confirm your consultation. Add it to your calendar with the attached file.`,
    cancelled: 'Your consultation has been cancelled',
    cancelledLead: (n: string) => `Hi ${n}, we’re sorry — the consultation below has been cancelled. We’d be glad to arrange a new time that suits you.`,
    rebook: 'Book a new time',
    ref: 'Reference', service: 'Service', consultant: 'Consultant', when: 'Date & time', meeting: 'Meeting', duration: 'Duration',
    online: 'Online', inPerson: 'In person', any: 'Any available consultant', minutes: 'minutes', gst: 'GST (UTC+4)',
    replyNote: 'Need to change something? Just reply to this email.',
  },
};

const platformName = (p: string | null) => ({ teams: 'Microsoft Teams', zoom: 'Zoom', meet: 'Google Meet' } as Record<string, string>)[p ?? ''] ?? '';

function bookingRows(b: BookingLike, lang: Lang, ctx: Ctx): [string, unknown][] {
  const t = T[lang];
  const when = new Date(`${b.date}T00:00:00Z`).toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return [
    [t.ref, b.reference],
    [t.service, ctx.service(b.serviceSlug)?.[lang] ?? b.serviceSlug],
    [t.consultant, ctx.consultant(b.consultantId)?.[lang] ?? t.any],
    [t.when, `${when} · ${b.time} (${t.gst})`],
    [t.meeting, b.mode === 'online' ? `${t.online}${b.platform ? ` · ${platformName(b.platform)}` : ''}` : `${t.inPerson}${ctx.hq?.address ? ` · ${ctx.hq.address[lang]}` : ''}`],
    [t.duration, `${b.duration} ${t.minutes}`],
  ];
}

/** .ics invite. Booking times are Gulf time (UTC+4). */
function icsFor(b: BookingLike, ctx: Ctx) {
  const start = new Date(`${b.date}T${b.time}:00+04:00`);
  const end = new Date(start.getTime() + b.duration * 60_000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const clean = (s: string) => s.replace(/[\\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const service = ctx.service(b.serviceSlug)?.en ?? b.serviceSlug;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//H HUNTERS//Consultations//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${b.reference}@hhunters`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${clean(`H HUNTERS — ${service}`)}`,
    `DESCRIPTION:${clean(`Reference ${b.reference}`)}`,
    `LOCATION:${clean(b.mode === 'online' ? platformName(b.platform) || 'Online' : ctx.hq?.address?.en ?? 'H HUNTERS office')}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

/**
 * New booking from the website: notify the team, acknowledge to the client.
 * Returns whether the team will really be emailed (so the website can skip its own email fallback).
 */
export async function bookingCreated(b: BookingLike) {
  const ctx = await safeContext();
  if (!ctx) return { notified: false };
  const notifiesTeam = emailDelivers() && ctx.switches.teamNotifications && !!ctx.bookingTeam;
  background('booking.created', async () => {
    if (ctx.switches.teamNotifications) {
      const rows: [string, unknown][] = [
        ...bookingRows(b, 'en', ctx),
        ['Name', b.fullName], ['Company', b.company], ['Job title', b.jobTitle], ['Email', b.email],
        ['Phone', `${b.countryCode} ${b.phone}`], ['Company size', ctx.size(b.companySize)], ['Preferred language', b.language === 'ar' ? 'Arabic' : 'English'],
        ['Challenge', b.challenge],
      ];
      const title = `New consultation booking ${b.reference}`;
      await sendEmail({
        to: ctx.bookingTeam, replyTo: b.email, kind: 'booking.team', ref: b.reference,
        subject: `${title} — ${b.fullName}`,
        html: layout({ lang: 'en', title, footer: ctx.footer, body: p(`${esc(b.fullName)} · ${esc(b.company)}`, true) + details(rows) + p('Manage it in the dashboard › Bookings. Reply to this email to answer the client.', true) }),
        text: toText(title, rows),
      });
    }
    if (ctx.switches.clientConfirmations) {
      const t = T[b.language];
      const rows = bookingRows(b, b.language, ctx);
      await sendEmail({
        to: b.email, kind: 'booking.client.received', ref: b.reference,
        subject: `${t.received} · ${b.reference}`,
        html: layout({ lang: b.language, title: t.received, footer: ctx.footer, body: p(esc(t.receivedLead(b.fullName))) + details(rows, b.language === 'ar') + p(esc(t.replyNote), true) }),
        text: toText(t.received, rows, [t.receivedLead(b.fullName)]),
      });
    }
  });
  return { notified: notifiesTeam };
}

/** Status changed in the dashboard: tell the client when it's confirmed or cancelled. Returns whether an email goes out. */
export async function bookingStatusChanged(b: BookingLike, previous: string) {
  if (b.status === previous || !['confirmed', 'cancelled'].includes(b.status)) return { clientEmailed: false };
  const ctx = await safeContext();
  if (!ctx || !ctx.switches.bookingStatusEmails) return { clientEmailed: false };
  const t = T[b.language];
  const rows = bookingRows(b, b.language, ctx);
  const confirmed = b.status === 'confirmed';
  const title = confirmed ? t.confirmed : t.cancelled;
  const body = confirmed
    ? p(esc(t.confirmedLead(b.fullName))) + `<p style="margin:0 0 16px">${badge(b.reference)}</p>` + details(rows, b.language === 'ar') + p(esc(t.replyNote), true)
    : p(esc(t.cancelledLead(b.fullName))) + details(rows, b.language === 'ar') + button(`${env.PUBLIC_SITE_URL.replace(/\/$/, '')}/book-consultation`, t.rebook);
  background(`booking.${b.status}`, () => sendEmail({
    to: b.email, replyTo: ctx.bookingTeam || undefined, kind: `booking.client.${b.status}`, ref: b.reference,
    subject: `${title} · ${b.reference}`,
    html: layout({ lang: b.language, title, footer: ctx.footer, body }),
    text: toText(title, rows, [confirmed ? t.confirmedLead(b.fullName) : t.cancelledLead(b.fullName)]),
    attachments: confirmed ? [{ filename: `HHUNTERS-${b.reference}.ics`, content: icsFor(b, ctx), contentType: 'text/calendar; charset=utf-8; method=PUBLISH' }] : undefined,
  }));
  return { clientEmailed: true };
}

/* --------------------------------- Messages --------------------------------- */

export interface MessageLike {
  id: string; kind: 'contact' | 'partner' | 'job' | 'newsletter'; fullName?: string; email: string; company?: string;
  subject?: string; message?: string; phone?: string; position?: string; partnerType?: string; website?: string;
  cv?: { fileName?: string; storedAs?: string; mimeType?: string };
}

const ACK: Record<MessageLike['kind'], { title: L; lead: L }> = {
  contact: {
    title: { ar: 'استلمنا رسالتك', en: 'We received your message' },
    lead: { ar: 'شكراً لتواصلك مع اتش هانترز. سيرد عليك فريقنا في أقرب وقت.', en: 'Thank you for contacting H HUNTERS. Our team will get back to you shortly.' },
  },
  partner: {
    title: { ar: 'استلمنا طلب الشراكة', en: 'We received your partnership request' },
    lead: { ar: 'شكراً لاهتمامك بالشراكة معنا. سيراجع فريقنا طلبك ويتواصل معك.', en: 'Thank you for your interest in partnering with us. Our team will review your request and be in touch.' },
  },
  job: {
    title: { ar: 'استلمنا طلب التوظيف', en: 'We received your application' },
    lead: { ar: 'شكراً لتقديمك. سنراجع سيرتك الذاتية ونتواصل معك إذا كان هناك توافق مع الوظيفة.', en: 'Thank you for applying. We’ll review your CV and contact you if there’s a match for the role.' },
  },
  newsletter: {
    title: { ar: 'أهلاً بك في نشرة اتش هانترز', en: 'Welcome to the H HUNTERS newsletter' },
    lead: { ar: 'تم اشتراكك بنجاح. سنرسل لك أخبار الشركة ورؤى الذكاء الاصطناعي من وقت لآخر.', en: 'You’re subscribed. We’ll send you company news and AI perspectives from time to time.' },
  },
};

const TEAM_TITLE: Record<MessageLike['kind'], string> = {
  contact: 'New contact message', partner: 'New partnership request', job: 'New job application', newsletter: 'New newsletter subscriber',
};

/** Website form received: notify the team (CV attached), acknowledge to the sender in Arabic and English. */
export async function messageCreated(m: MessageLike) {
  const ctx = await safeContext();
  if (!ctx) return { notified: false };
  const notifiesTeam = emailDelivers() && ctx.switches.teamNotifications && !!ctx.team;
  background(`message.${m.kind}`, async () => {
    if (ctx.switches.teamNotifications) {
      const rows: [string, unknown][] = [
        ['Name', m.fullName], ['Email', m.email], ['Company', m.company], ['Phone', m.phone], ['Position', m.position],
        ['Partner type', m.partnerType], ['Website', m.website], ['Subject', m.subject], ['Message', m.message], ['CV', m.cv?.fileName],
      ];
      const title = TEAM_TITLE[m.kind];
      const extra = m.subject ?? m.position ?? m.company ?? m.fullName ?? m.email;
      await sendEmail({
        to: ctx.team, replyTo: m.email, kind: `${m.kind}.team`, ref: m.id,
        subject: `${title} — ${extra}`,
        html: layout({ lang: 'en', title, footer: ctx.footer, body: details(rows) + p('Also in the dashboard › Messages.', true) }),
        text: toText(title, rows),
        attachments: m.cv?.storedAs ? [{ filename: m.cv.fileName ?? 'cv', path: path.join(CV_DIR, path.basename(m.cv.storedAs)), contentType: m.cv.mimeType }] : undefined,
      });
    }
    if (ctx.switches.clientConfirmations) {
      const ack = ACK[m.kind];
      const hi = m.fullName ? { ar: `مرحباً ${m.fullName}،`, en: `Hi ${m.fullName},` } : { ar: 'مرحباً،', en: 'Hi,' };
      // Language unknown for website forms: one email, Arabic then English.
      const body =
        `<div dir="rtl" style="text-align:right">${p(`<strong>${esc(ack.title.ar)}</strong>`)}${p(`${esc(hi.ar)} ${esc(ack.lead.ar)}`)}</div>` +
        `<hr style="border:none;border-top:1px solid #ECECE6;margin:18px 0">` +
        `<div dir="ltr" style="text-align:left">${p(`<strong>${esc(ack.title.en)}</strong>`)}${p(`${esc(hi.en)} ${esc(ack.lead.en)}`)}</div>`;
      await sendEmail({
        to: m.email, kind: `${m.kind}.client`, ref: m.id,
        subject: `${ack.title.en} · ${ack.title.ar}`,
        html: layout({ lang: 'en', title: 'H HUNTERS', footer: ctx.footer, body }),
        text: toText('H HUNTERS', [], [`${hi.ar} ${ack.lead.ar}`, '', `${hi.en} ${ack.lead.en}`]),
      });
    }
  });
  return { notified: notifiesTeam };
}

/* ---------------------------------- Replies --------------------------------- */

/**
 * A reply written in the dashboard (booking or message). Sent from the server in the company's template; the
 * client's answer goes back to the team (reply-to). Returns the delivery status so the dashboard can say whether
 * it really left (sent), was only previewed (saved: SMTP not configured) or failed.
 */
export async function sendReply(r: { to: string; subject: string; message: string; lang: Lang; ref: string; by: string }) {
  const ctx = await safeContext();
  const footer = ctx?.footer ?? { email: '', phone: '', site: env.PUBLIC_SITE_URL };
  const paragraphs = r.message.split(/\n{2,}/).map((para) => p(esc(para).replace(/\n/g, '<br>'))).join('');
  return sendEmail({
    to: r.to,
    replyTo: ctx?.team || undefined,
    kind: 'reply',
    ref: r.ref,
    subject: r.subject,
    html: layout({ lang: r.lang, title: r.subject, footer, body: paragraphs }),
    text: r.message,
  });
}
