/**
 * Branded, email-client-safe HTML (tables + inline styles). Every user-provided value goes through `esc`.
 */
export type Lang = 'ar' | 'en';

export const esc = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const LIME = '#D7F71E';
const INK = '#0A0A0A';

export interface Footer { email: string; phone: string; site: string }

/** Wraps content in the H HUNTERS layout: black header with the wordmark, white body, contact footer. */
export function layout({ lang, title, preheader, body, footer }: { lang: Lang; title: string; preheader?: string; body: string; footer: Footer }) {
  const rtl = lang === 'ar';
  const font = rtl ? "Tahoma, 'Segoe UI', Arial, sans-serif" : "'Segoe UI', Helvetica, Arial, sans-serif";
  return `<!doctype html>
<html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#F2F3EE;font-family:${font};color:${INK};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader ?? title)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F3EE;padding:32px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border-radius:16px;overflow:hidden;background:#ffffff;">
    <tr><td style="background:${INK};padding:26px 32px;" dir="ltr">
      <span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:8px;background:${LIME};color:${INK};font-weight:700;font-family:Arial,sans-serif;font-size:17px;">H</span>
      <span style="color:#ffffff;font-family:Arial,sans-serif;font-size:15px;letter-spacing:5px;vertical-align:middle;padding-left:10px;">HUNTERS</span>
    </td></tr>
    <tr><td style="height:4px;background:${LIME};line-height:4px;font-size:0;">&nbsp;</td></tr>
    <tr><td dir="${rtl ? 'rtl' : 'ltr'}" style="padding:34px 32px 10px;text-align:${rtl ? 'right' : 'left'};">
      <h1 style="margin:0 0 18px;font-size:22px;line-height:1.35;font-weight:600;color:${INK};">${esc(title)}</h1>
      ${body}
    </td></tr>
    <tr><td dir="${rtl ? 'rtl' : 'ltr'}" style="padding:22px 32px 30px;border-top:1px solid #ECECE6;font-size:12px;line-height:1.7;color:#6B6B6B;text-align:${rtl ? 'right' : 'left'};">
      H HUNTERS Technology Solutions<br>
      <a href="mailto:${esc(footer.email)}" style="color:#557000;text-decoration:none;" dir="ltr">${esc(footer.email)}</a> · <span dir="ltr">${esc(footer.phone)}</span>
      ${footer.site ? `<br><a href="${esc(footer.site)}" style="color:#557000;text-decoration:none;" dir="ltr">${esc(footer.site.replace(/^https?:\/\//, ''))}</a>` : ''}
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
}

export const p = (text: string, muted = false) =>
  `<p style="margin:0 0 14px;font-size:15px;line-height:1.7;color:${muted ? '#6B6B6B' : '#1F1F1F'};">${text}</p>`;

/** Label/value table for booking or form details. Values are escaped here. */
export function details(rows: [string, unknown][], rtl = false) {
  const tr = rows
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    .map(([k, v]) => `<tr>
      <td style="padding:10px 12px;border-bottom:1px solid #ECECE6;font-size:13px;color:#6B6B6B;white-space:nowrap;vertical-align:top;width:34%;">${esc(k)}</td>
      <td style="padding:10px 12px;border-bottom:1px solid #ECECE6;font-size:14px;color:${INK};white-space:pre-line;" dir="auto">${esc(v)}</td>
    </tr>`)
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;border:1px solid #ECECE6;border-radius:12px;border-collapse:separate;overflow:hidden;text-align:${rtl ? 'right' : 'left'};">${tr}</table>`;
}

export const badge = (text: string, color = LIME) =>
  `<span style="display:inline-block;padding:6px 14px;border-radius:999px;background:${color};color:${INK};font-size:13px;font-weight:600;letter-spacing:0.5px;" dir="ltr">${esc(text)}</span>`;

export const button = (href: string, label: string) =>
  `<p style="margin:8px 0 22px;"><a href="${esc(href)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:${LIME};color:${INK};font-size:14px;font-weight:600;text-decoration:none;">${esc(label)}</a></p>`;

/** Plain-text twin of an HTML email (for clients that don't render HTML). */
export function toText(title: string, rows: [string, unknown][] = [], lines: string[] = []) {
  return [title, '', ...lines, '', ...rows.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '').map(([k, v]) => `${k}: ${v}`), '', 'H HUNTERS Technology Solutions'].join('\n');
}
