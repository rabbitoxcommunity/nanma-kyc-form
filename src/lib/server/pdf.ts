import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import { PDFDocument, PDFFont, PDFPage, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  B1_TYPES, DECLARATIONS, INCLUDE_RECEIVING_ACCOUNT_NUMBER, categoryLabel, commAddressOf, docsFor, hasCommAddress, receivingAccount, residentialLabel, type KycData,
} from '../form-config';
import { fmtDate, fmtDateTime, inr } from '../format';

const A4: [number, number] = [595.28, 841.89];
const M = 48; // margin
const NAVY = rgb(11 / 255, 42 / 255, 111 / 255);
const BLUE = rgb(26 / 255, 88 / 255, 211 / 255);
const INK = rgb(19 / 255, 26 / 255, 44 / 255);
const INK2 = rgb(57 / 255, 66 / 255, 87 / 255);
const MUTED = rgb(107 / 255, 116 / 255, 137 / 255);
const LINE = rgb(225 / 255, 231 / 255, 241 / 255);
const TINT = rgb(234 / 255, 240 / 255, 252 / 255);
const FIELD = rgb(247 / 255, 249 / 255, 253 / 255);

const assets = path.join(process.cwd(), 'assets');
let cache: { reg: Buffer; bold: Buffer; mark: string[] } | null = null;
async function loadAssets() {
  if (!cache) {
    const [reg, bold, mark] = await Promise.all([
      fs.readFile(path.join(assets, 'fonts/PlusJakartaSans-Regular.ttf')),
      fs.readFile(path.join(assets, 'fonts/PlusJakartaSans-Bold.ttf')),
      fs.readFile(path.join(assets, 'brand-mark.json'), 'utf8'),
    ]);
    cache = { reg, bold, mark: JSON.parse(mark) };
  }
  return cache;
}

export type UploadForPdf = { docKey: string; label: string; originalName: string; mime: string; buf: Buffer };

/** Checks an uploaded PDF can be opened and merged. Returns its page count or throws a friendly message. */
export async function checkPdf(buf: Buffer) {
  try {
    const doc = await PDFDocument.load(buf, { updateMetadata: false });
    const n = doc.getPageCount();
    if (!n) throw new Error('empty');
    return n;
  } catch (e) {
    const msg = String((e as Error)?.message || e);
    if (/encrypt/i.test(msg)) throw new Error('This PDF is password-protected. Please upload an unlocked copy.');
    throw new Error("This PDF couldn't be opened. Please upload another copy or a photo.");
  }
}

/** Appends every upload to `out`. Images get their own A4 page with a small label. Returns page ranges per upload (1-based, within `out`). */
async function appendUploads(out: PDFDocument, uploads: UploadForPdf[], font: PDFFont, bold: PDFFont) {
  const ranges: { docKey: string; from: number; to: number }[] = [];
  for (const u of uploads) {
    const from = out.getPageCount() + 1;
    if (u.mime === 'application/pdf') {
      const src = await PDFDocument.load(u.buf, { updateMetadata: false });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((p) => out.addPage(p));
    } else {
      const img = u.mime === 'image/png' ? await out.embedPng(u.buf) : await out.embedJpg(u.buf);
      const page = out.addPage(A4);
      const [w, h] = A4;
      page.drawText(u.label, { x: M, y: h - M, size: 11, font: bold, color: INK });
      page.drawText(u.originalName, { x: M, y: h - M - 15, size: 8.5, font, color: MUTED });
      const maxW = w - 2 * M, maxH = h - 2 * M - 34;
      const s = Math.min(maxW / img.width, maxH / img.height, 1.5);
      const iw = img.width * s, ih = img.height * s;
      page.drawImage(img, { x: (w - iw) / 2, y: h - M - 34 - ih, width: iw, height: ih });
    }
    ranges.push({ docKey: u.docKey, from, to: out.getPageCount() });
  }
  return ranges;
}

type FormInput = {
  reference: string;
  data: KycData;
  email: string;
  submittedAt: Date;
  signature: { method: string; png?: Buffer; typedName?: string; ip?: string };
  uploads: UploadForPdf[];
};

/** Writes the typed details (sections 1 to 6 and the signature) as PDF pages. */
async function drawForm(doc: PDFDocument, f: FormInput, docRefs: Map<string, string>) {
  const { reg, bold: boldBuf, mark } = await loadAssets();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(reg, { subset: true });
  const bold = await doc.embedFont(boldBuf, { subset: true });
  const [W, H] = A4;
  let page!: PDFPage;
  let y = 0;

  const wrap = (text: string, size: number, maxW: number, fnt = font) => {
    const out: string[] = [];
    for (const para of String(text ?? '').replace(/[\u0000-\u0009\u000B-\u001F]/g, ' ').split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const t = line ? line + ' ' + word : word;
        if (fnt.widthOfTextAtSize(t, size) <= maxW) { line = t; continue; }
        if (line) out.push(line);
        line = word;
        while (fnt.widthOfTextAtSize(line, size) > maxW) {
          let i = line.length;
          while (i > 1 && fnt.widthOfTextAtSize(line.slice(0, i), size) > maxW) i--;
          out.push(line.slice(0, i));
          line = line.slice(i);
        }
      }
      out.push(line);
    }
    return out;
  };

  const newPage = (first = false) => {
    page = doc.addPage(A4);
    if (first) {
      page.drawRectangle({ x: 0, y: H - 96, width: W, height: 96, color: NAVY });
      const s = 0.2;
      for (const d of mark) page.drawSvgPath(d, { x: M - 436 * s, y: H - 22 + 352 * s, scale: s, color: rgb(1, 1, 1) });
      page.drawText('NANMA MALL', { x: M + 54, y: H - 44, size: 13, font: bold, color: rgb(1, 1, 1) });
      page.drawText('Thodupuzha LLP', { x: M + 54, y: H - 60, size: 9.5, font, color: rgb(0.8, 0.85, 0.95) });
      const r = f.reference;
      page.drawText('REFERENCE', { x: W - M - bold.widthOfTextAtSize(r, 12), y: H - 40, size: 7.5, font: bold, color: rgb(0.62, 0.73, 0.96) });
      page.drawText(r, { x: W - M - bold.widthOfTextAtSize(r, 12), y: H - 56, size: 12, font: bold, color: rgb(1, 1, 1) });
      y = H - 130;
      page.drawText('KYC DOCUMENTATION', { x: M, y, size: 18, font: bold, color: INK });
      y -= 18;
      page.drawText('Investor Partner Admission – KYC Application', { x: M, y, size: 10.5, font, color: INK2 });
      y -= 14;
      page.drawText(`Submitted ${fmtDateTime(f.submittedAt)} IST`, { x: M, y, size: 9, font, color: MUTED });
      y -= 18;
    } else {
      y = H - M;
    }
  };
  const ensure = (h: number) => { if (y - h < M + 24) newPage(); };

  const section = (title: string) => {
    ensure(48);
    y -= 14;
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 24, color: TINT });
    page.drawText(title, { x: M + 10, y: y + 1, size: 11, font: bold, color: rgb(20 / 255, 70 / 255, 174 / 255) });
    y -= 26;
  };
  const sub = (title: string) => {
    ensure(30);
    y -= 4;
    page.drawText(title, { x: M, y, size: 9.5, font: bold, color: INK2 });
    y -= 14;
  };

  const LBL = 178;
  const row = (label: string, value: string | undefined) => {
    const size = 9.5;
    const lw = wrap(label, size, LBL - 16, font);
    const vw = wrap(value && String(value).trim() ? String(value) : '—', size, W - 2 * M - LBL - 12, bold);
    const lines = Math.max(lw.length, vw.length);
    const h = lines * 13 + 10;
    ensure(h);
    page.drawRectangle({ x: M, y: y - h + 10, width: LBL, height: h, color: FIELD });
    page.drawLine({ start: { x: M, y: y - h + 10 }, end: { x: W - M, y: y - h + 10 }, thickness: 0.6, color: LINE });
    lw.forEach((l, i) => page.drawText(l, { x: M + 8, y: y - 3 - i * 13, size, font, color: MUTED }));
    vw.forEach((l, i) => page.drawText(l, { x: M + LBL + 10, y: y - 3 - i * 13, size, font: bold, color: INK }));
    y -= h;
  };
  const para = (text: string, size = 9.5, color = INK2, fnt = font, indent = 0) => {
    for (const l of wrap(text, size, W - 2 * M - indent, fnt)) {
      ensure(14);
      page.drawText(l, { x: M + indent, y, size, font: fnt, color });
      y -= size + 4;
    }
  };
  const tick = (x: number, yy: number) => {
    page.drawRectangle({ x, y: yy - 2, width: 10, height: 10, color: BLUE });
    page.drawLine({ start: { x: x + 2.2, y: yy + 3 }, end: { x: x + 4.3, y: yy + 0.8 }, thickness: 1.4, color: rgb(1, 1, 1) });
    page.drawLine({ start: { x: x + 4.3, y: yy + 0.8 }, end: { x: x + 8, y: yy + 6 }, thickness: 1.4, color: rgb(1, 1, 1) });
  };

  const d = f.data;
  newPage(true);

  section('1. Investor Information');
  row('Name of Investor / Entity', d.name);
  row('Investor Category', categoryLabel(d.category));
  row('PAN', d.pan);
  row('Date of Birth / Incorporation', d.dob ? fmtDate(d.dob) : '');
  row('Email Address', `${f.email} (verified by OTP)`);
  row('Mobile Number', d.mobile);
  row('Address for Service', d.address);
  if (hasCommAddress(d.category)) row('Communication Address', commAddressOf(d));
  row('Residential Status', residentialLabel(d.residentialStatus));
  row('Proposed Contribution (₹)', inr(d.contribution));
  row("Proposed PIU's (Nos)", d.pius);
  row('Source of Funds', (d.sources || []).map((s) => (s === 'Other' && d.sourceOther ? `Other: ${d.sourceOther}` : s)).join(', '));
  row('Nominee Name', d.nomineeName);
  row('Nominee Relationship', d.nomineeRelation);
  row('Nominee Email', d.nomineeEmail);
  row('Nominee Mobile', d.nomineeMobile);

  section('2–4. Documents Attached');
  para('Every document below is attached after this form, in the same order. Page numbers refer to this PDF.', 8.5, MUTED);
  y -= 4;
  for (const u of f.uploads) row(u.label, `${u.originalName} · ${docRefs.get(u.docKey) || ''}`);

  section('5. Bank Account & Remittance Details');
  sub('5.1 Account from which capital contribution will be remitted / transferred');
  const b = d.b1 || {};
  row('Type of account', b.type === 'Other' ? `Other: ${b.typeOther || ''}` : b.type && B1_TYPES.includes(b.type) ? b.type : b.type);
  row('Account holder name(s)', b.holder);
  row('Sole or joint account', b.soleJoint);
  row('Bank name and branch', b.bank);
  row('Country of bank', b.country);
  row('Account no.', b.account);
  row('IFSC / SWIFT / BIC / IBAN', b.ifsc);
  row('Currency', b.currency);
  row('Amount proposed to be transferred', b.amount ? `${b.currency && b.currency !== 'INR' ? b.currency + ' ' + Number(b.amount).toLocaleString('en-IN') : inr(b.amount)}` : '');
  row('Mode of transfer', b.mode === 'Other' ? `Other: ${b.modeOther || ''}` : b.mode);
  row('Proof of account (account statement)', docRefs.get('bank1') ? `Attached · ${docRefs.get('bank1')}` : '');
  y -= 6;
  sub('5.2 Account in which profit share / drawings / repatriation proceeds will be received');
  const r = receivingAccount(d);
  if (r.same) para('Same as the account in 5.1.', 9, MUTED);
  row('Type of account', r.type);
  row('Account holder name(s)', r.holder);
  row('Sole or joint account', r.soleJoint);
  row('Bank name and branch', r.bank);
  row('IFSC', r.ifsc);
  if (INCLUDE_RECEIVING_ACCOUNT_NUMBER) row('Account no.', r.account);
  row('Proof of account (account statement)', r.same ? 'Same statement as 5.1' : docRefs.get('bank2') ? `Attached · ${docRefs.get('bank2')}` : '');

  section('6. Declarations and Personal Data Consent');
  for (const x of DECLARATIONS) {
    const lines = wrap(x.text, 9, W - 2 * M - 20);
    ensure(lines.length * 13 + 18);
    tick(M, y);
    page.drawText(x.title, { x: M + 18, y, size: 9.5, font: bold, color: INK });
    y -= 14;
    for (const l of lines) { page.drawText(l, { x: M + 18, y, size: 9, font, color: INK2 }); y -= 12.5; }
    y -= 6;
  }
  y -= 4;
  row('Place', d.place);
  row('Date', fmtDate(f.submittedAt));
  row('Name of Investor / Authorised Signatory', d.signName);
  row('Capacity / Designation', d.capacity);

  // signature box
  const manual = f.signature.method === 'manual';
  ensure(manual ? 190 : 150);
  y -= 10;
  page.drawText(manual ? 'Signature of Investor / Authorised Signatory' : 'Signature', { x: M, y, size: 9.5, font: bold, color: INK2 });
  y -= 8;
  const boxH = manual ? 110 : 96, boxW = manual ? 300 : 260;
  page.drawRectangle({ x: M, y: y - boxH, width: boxW, height: boxH, borderColor: manual ? INK2 : LINE, borderWidth: 1 });
  if (manual) {
    // sign-here line with a cross, and the signer's name under it
    const base = y - boxH + 34;
    page.drawText('×', { x: M + 14, y: base + 3, size: 14, font, color: MUTED });
    page.drawLine({ start: { x: M + 30, y: base }, end: { x: M + boxW - 16, y: base }, thickness: 0.8, color: MUTED });
    const nm = [d.signName, d.capacity].filter(Boolean).join(' · ');
    if (nm) page.drawText(wrap(nm, 8.5, boxW - 46)[0], { x: M + 30, y: base - 14, size: 8.5, font, color: INK2 });
    // date and place boxes to the right
    const bx = M + boxW + 16, bw = W - M - bx;
    for (const [i, label] of ['Date', 'Place'].entries()) {
      const top = y - i * (boxH / 2 + 4), h = boxH / 2 - 4;
      page.drawRectangle({ x: bx, y: top - h, width: bw, height: h, borderColor: INK2, borderWidth: 1 });
      page.drawText(label, { x: bx + 8, y: top - 14, size: 8, font: bold, color: MUTED });
      page.drawLine({ start: { x: bx + 8, y: top - h + 12 }, end: { x: bx + bw - 8, y: top - h + 12 }, thickness: 0.6, color: LINE });
    }
  }
  if (f.signature.png) {
    const sig = await doc.embedPng(f.signature.png);
    const s = Math.min((boxW - 16) / sig.width, (boxH - 12) / sig.height);
    page.drawImage(sig, { x: M + (boxW - sig.width * s) / 2, y: y - boxH + (boxH - sig.height * s) / 2, width: sig.width * s, height: sig.height * s });
  }
  y -= boxH + 14;
  if (f.signature.method === 'manual') {
    para(`Please print this page, sign in the box above and fill in the date and place. Submitted online on ${fmtDateTime(f.submittedAt)} IST; email ${f.email} verified by one-time code.`, 8.5, MUTED);
  } else {
    const how = f.signature.method === 'typed'
      ? `Signed electronically by typed name "${f.signature.typedName}", confirmed with a one-time code sent to ${f.email}.`
      : `Signed electronically with a drawn signature. Email ${f.email} verified by one-time code.`;
    para(`${how} Signed on ${fmtDateTime(f.submittedAt)} IST${f.signature.ip ? ` from IP ${f.signature.ip}` : ''}.`, 8.5, MUTED);
  }

  return { font, bold };
}

function stampFooters(doc: PDFDocument, font: PDFFont, reference: string, formPages: number) {
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const t = `${reference} · Page ${i + 1} of ${pages.length}`;
    const { width } = p.getSize();
    if (i < formPages) {
      p.drawText('Nanma Mall Thodupuzha LLP · Investor KYC', { x: M, y: 24, size: 7.5, font, color: MUTED });
      p.drawText(t, { x: width - M - font.widthOfTextAtSize(t, 7.5), y: 24, size: 7.5, font, color: MUTED });
    } else {
      p.drawText(t, { x: width - 24 - font.widthOfTextAtSize(t, 7), y: 10, size: 7, font, color: MUTED });
    }
  });
}

const rangeText = (from: number, to: number) => (from === to ? `page ${from}` : `pages ${from}–${to}`);

/**
 * Builds the two PDFs kept for each submission:
 * - kyc: the filled form followed by every uploaded document (the investor's copy)
 * - docs: only the uploaded documents, merged (shown on the CMS Documents page)
 */
export async function buildPdfs(f: FormInput) {
  // documents only
  const docs = await PDFDocument.create();
  docs.registerFontkit(fontkit);
  const { reg, bold: boldBuf } = await loadAssets();
  const dFont = await docs.embedFont(reg, { subset: true });
  const dBold = await docs.embedFont(boldBuf, { subset: true });
  await appendUploads(docs, f.uploads, dFont, dBold);
  docs.setTitle(`${f.reference} – documents`);
  docs.setAuthor('Nanma Mall Thodupuzha LLP');
  const docsBytes = await docs.save();

  // form + documents. Draw the form once to count its pages, then again with the right page numbers.
  let formPages = 2;
  for (let pass = 0; pass < 3; pass++) {
    const refs = new Map<string, string>();
    let p = formPages + 1;
    for (const u of f.uploads) {
      const n = u.mime === 'application/pdf' ? (await PDFDocument.load(u.buf, { updateMetadata: false })).getPageCount() : 1;
      refs.set(u.docKey, rangeText(p, p + n - 1));
      p += n;
    }
    const kyc = await PDFDocument.create();
    const { font, bold } = await drawForm(kyc, f, refs);
    const drawn = kyc.getPageCount();
    if (drawn !== formPages && pass < 2) { formPages = drawn; continue; }
    await appendUploads(kyc, f.uploads, font, bold);
    stampFooters(kyc, font, f.reference, drawn);
    kyc.setTitle(`${f.reference} – KYC application`);
    kyc.setAuthor('Nanma Mall Thodupuzha LLP');
    kyc.setSubject(`KYC application of ${f.data.name}`);
    const kycBytes = await kyc.save();
    return { kyc: Buffer.from(kycBytes), kycPages: kyc.getPageCount(), docs: Buffer.from(docsBytes), docsPages: docs.getPageCount() };
  }
  throw new Error('PDF layout did not settle');
}

/** Orders uploads as the form lists them. */
export function orderUploads<T extends { docKey: string }>(data: KycData, files: T[]) {
  const order = docsFor(data).map((d) => d.key);
  return files.filter((f) => order.includes(f.docKey)).sort((a, b) => order.indexOf(a.docKey) - order.indexOf(b.docKey));
}
