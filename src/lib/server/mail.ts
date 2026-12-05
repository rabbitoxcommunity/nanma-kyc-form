import 'server-only';
import nodemailer from 'nodemailer';
import path from 'node:path';
import { env } from './env';

let transport: nodemailer.Transporter | null = null;
function tx() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transport;
}

type Mail = { to: string; subject: string; html: string; text: string; attachments?: { filename: string; path: string; cid?: string }[] };

// The logo travels inside each email (inline CID image), so it shows even when the app URL isn't publicly reachable
// (localhost, private networks) and in clients that block remote images.
const LOGO_CID = 'logo@nanma-kyc';
const LOGO_FILE = path.join(process.cwd(), 'public/brand/nanma-mark-white.png');

export async function send(m: Mail) {
  if (process.env.MAIL_DEV_LOG !== 'true' && !process.env.SMTP_HOST && env.isProd) {
    throw new Error('SMTP_HOST is not set, so emails cannot be sent.');
  }
  if (process.env.MAIL_DEV_LOG === 'true' || !process.env.SMTP_HOST) {
    console.log(`\n[mail] to=${m.to} subject="${m.subject}"\n${m.text}\n`);
    return;
  }
  const attachments = [...(m.attachments || [])];
  if (m.html.includes(`cid:${LOGO_CID}`)) attachments.push({ filename: 'nanma-logo.png', path: LOGO_FILE, cid: LOGO_CID });
  await tx().sendMail({ from: process.env.MAIL_FROM, ...m, attachments });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Branded email shell, matching the "Email the investor gets" preview in the CMS. */
function layout(title: string, bodyHtml: string, foot = '') {
  return `<!doctype html><html><body style="margin:0;background:#F3F6FB;font-family:'Plus Jakarta Sans',Segoe UI,Roboto,Arial,sans-serif;color:#394257">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F3F6FB;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border:1.5px solid #E1E7F1;border-radius:12px;overflow:hidden">
<tr><td style="background:#0B2A6F;color:#fff;padding:14px 18px;font-weight:700;font-size:13px"><img src="cid:${LOGO_CID}" width="18" height="23" alt="Nanma Mall" style="vertical-align:middle;margin-right:8px">Nanma Mall Thodupuzha LLP</td></tr>
<tr><td style="padding:20px 18px;font-size:14px;line-height:1.55">
<p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#131A2C">${esc(title)}</p>${bodyHtml}
${foot ? `<p style="margin:14px 0 0;font-size:12px;color:#6B7489">${foot}</p>` : ''}
</td></tr></table>
<p style="font-size:11.5px;color:#6B7489;margin:14px 0 0">Nanma Mall Thodupuzha LLP · Your details are used only for investor admission and KYC.</p>
</td></tr></table></body></html>`;
}
const p = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;
const cta = (href: string, label: string) =>
  `<p style="margin:4px 0 6px"><a href="${href}" style="display:inline-block;background:#1A58D3;color:#fff;font-weight:700;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:13.5px">${esc(label)}</a></p>`;
const code = (c: string) =>
  `<p style="margin:6px 0 14px;font-size:28px;font-weight:800;letter-spacing:.3em;color:#131A2C">${c}</p>`;

export function inviteMail(o: { to: string; name: string; link: string; closes: string; reminder?: boolean }) {
  const title = o.reminder ? 'Reminder: complete your investor KYC' : 'Complete your investor KYC';
  const intro = o.reminder
    ? `Dear ${esc(o.name)}, this is a reminder to finish your KYC as a proposed investor partner. Your earlier link no longer works, so please use this new one.`
    : `Dear ${esc(o.name)}, you've been invited to submit your KYC as a proposed investor partner. Open your private link and confirm with the code we email you.`;
  return send({
    to: o.to,
    subject: title + ' – Nanma Mall Thodupuzha LLP',
    html: layout(title, p(intro) + cta(o.link, 'Start my KYC'), `Open until ${esc(o.closes)}. Only for you, so please don't forward it.`),
    text: `${title}\n\n${intro}\n\nStart my KYC: ${o.link}\n\nOpen until ${o.closes}. Only for you, so please don't forward it.`,
  });
}

export function returnMail(o: { to: string; name: string; link: string; closes: string; note: string; reference?: string; reminder?: boolean }) {
  const title = o.reminder ? 'Reminder: please correct your KYC' : 'Please correct your KYC';
  const intro = `Dear ${esc(o.name)}, Nanma Mall Thodupuzha LLP checked your KYC application${o.reference ? ` (${esc(o.reference)})` : ''} and needs a few details corrected:`;
  const box = `<div style="margin:0 0 14px;padding:12px 14px;background:#F3F6FB;border-left:3px solid #1A58D3;border-radius:6px;color:#131A2C">${esc(o.note).replace(/\n/g, '<br>')}</div>`;
  const after = 'Open your link, confirm with the code we email you, correct the details and submit again. Everything you filled in before is already there.';
  return send({
    to: o.to,
    subject: `${title}${o.reference ? ' – ' + o.reference : ''} – Nanma Mall Thodupuzha LLP`,
    html: layout(title, p(intro) + box + p(after) + cta(o.link, 'Correct my KYC'), `Open until ${esc(o.closes)}. Only for you, so please don't forward it. Your earlier link no longer works.`),
    text: `${title}\n\nDear ${o.name}, Nanma Mall Thodupuzha LLP checked your KYC application${o.reference ? ` (${o.reference})` : ''} and needs a few details corrected:\n\n${o.note}\n\n${after}\n\nCorrect my KYC: ${o.link}\n\nOpen until ${o.closes}. Only for you, so please don't forward it.`,
  });
}

export function otpMail(o: { to: string; code: string; purpose: 'access' | 'sign' }) {
  const what = o.purpose === 'sign' ? 'sign your KYC application' : 'open your KYC form';
  return send({
    to: o.to,
    subject: `${o.code} is your Nanma Mall KYC code`,
    html: layout('Your verification code', p(`Use this code to ${what}:`) + code(o.code), 'The code works for 10 minutes. If you did not ask for it, you can ignore this email.'),
    text: `Use this code to ${what}: ${o.code}\n\nThe code works for 10 minutes.`,
  });
}

export function submittedMail(o: { to: string; name: string; reference: string; pdfPath?: string; corrected?: boolean }) {
  const body = p(`Dear ${esc(o.name)}, Nanma Mall Thodupuzha LLP has received your ${o.corrected ? 'corrected ' : ''}KYC application and documents.`) +
    p(`Your reference is <b style="color:#131A2C">${esc(o.reference)}</b>.`) +
    p(o.pdfPath ? 'A copy of your KYC PDF is attached.' : 'Your PDF was too large to attach. Please keep the copy you downloaded after submitting, or ask the LLP team for one.') +
    p('The LLP team checks your documents, usually within 5 working days. You\'ll hear from them by email if anything else is needed.');
  return send({
    to: o.to,
    subject: `${o.corrected ? 'Corrected KYC' : 'KYC'} received – ${o.reference}`,
    html: layout(o.corrected ? 'Corrected application received' : 'Application received', body),
    text: `Dear ${o.name}, we have received your ${o.corrected ? 'corrected ' : ''}KYC application. Reference: ${o.reference}.`,
    attachments: o.pdfPath ? [{ filename: `${o.reference}.pdf`, path: o.pdfPath }] : undefined,
  });
}

export function askDocsMail(o: { to: string; name: string; message: string; reference?: string }) {
  const body = p(`Dear ${esc(o.name)},`) + p(esc(o.message).replace(/\n/g, '<br>')) +
    p('Please reply to this email with the documents, or contact the LLP office.');
  return send({
    to: o.to,
    subject: `More documents needed${o.reference ? ' – ' + o.reference : ''}`,
    html: layout('A few more documents are needed', body),
    text: `Dear ${o.name},\n\n${o.message}\n\nPlease reply to this email with the documents, or contact the LLP office.`,
  });
}
