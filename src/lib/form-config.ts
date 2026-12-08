// Shared by the investor form, the server validation, the PDF and the CMS.
// The content follows docs/KYC DOCUMENTATION - Template with Bank Details.docx.

/**
 * Section 5.2 (receiving account) has no account number in the Word template.
 * Set this to true to add an "Account number" field to 5.2 in the form,
 * the validation, the CMS and the PDF.
 */
export const INCLUDE_RECEIVING_ACCOUNT_NUMBER = true;

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

export type CategoryKey = 'ind' | 'nri';

export const CATEGORIES: { key: CategoryKey; label: string; short: string; icon: string }[] = [
  { key: 'ind', label: 'Individual – Resident', short: 'Individual', icon: 'user' },
  { key: 'nri', label: 'NRI / OCI', short: 'NRI / OCI', icon: 'globe' },
];
export const categoryLabel = (k?: string) => CATEGORIES.find((c) => c.key === k)?.label ?? '—';

export const RESIDENTIAL = [
  { key: 'resident', label: 'Resident' },
  { key: 'nri', label: 'NRI' },
  { key: 'oci', label: 'OCI' },
] as const;
/** Individual – Resident is always Resident; NRI / OCI picks NRI or OCI. */
export const residentialFor = (category?: string) =>
  category === 'ind' ? RESIDENTIAL.filter((r) => r.key === 'resident')
  : category === 'nri' ? RESIDENTIAL.filter((r) => r.key === 'nri' || r.key === 'oci') : [...RESIDENTIAL];
/** Every invite offers Individual and NRI / OCI. */
export const categoriesFor = (_preset?: string) => CATEGORIES;
export const residentialLabel = (k?: string) =>
  RESIDENTIAL.find((r) => r.key === k)?.label ?? '—';

export const SOURCES = ['Salary / savings', 'Business income', 'Sale of property', 'Investments', 'Other'];
export const RELATIONS = ['Spouse', 'Son', 'Daughter', 'Parent', 'Sibling', 'Other'];
export const CAPACITIES = ['Self', 'Authorised signatory'];

export const B1_TYPES = ['Resident savings / current', 'NRO', 'NRE', 'FCNR (B)', 'Overseas / foreign bank account'];
/** Individual – Resident investors can only pay from a resident savings or current account. */
export const b1TypesFor = (category?: string) => (category === 'ind' ? [B1_TYPES[0]] : B1_TYPES);
export const B1_MODES = ['NEFT / RTGS', 'Cheque', 'SWIFT / wire transfer', 'Other'];
/** Individual – Resident investors can only pay by NEFT / RTGS or cheque. */
export const b1ModesFor = (category?: string) => (category === 'ind' ? B1_MODES.slice(0, 2) : B1_MODES);
export const B2_TYPES = ['Resident', 'NRO'];

/** `template` is a blank form the investor downloads, fills in, signs and uploads back. */
export type DocDef = { key: string; label: string; required: boolean; hint?: string; template?: { href: string; label: string } };

export const DOCS_EVERY: DocDef[] = [
  { key: 'pan', label: 'PAN card', required: true },
  { key: 'photo', label: 'Recent photograph', required: true, hint: 'Of you, or each authorised signatory' },
  { key: 'address', label: 'Proof of permanent address', required: true, hint: 'Must match the address and email you gave' },
  { key: 'signature', label: 'Specimen signature', required: true, hint: 'Of you, or each authorised signatory' },
];

export const DOCS_BY_CATEGORY: Record<CategoryKey, { title: string; docs: DocDef[] }> = {
  ind: {
    title: 'Individual – resident in India',
    docs: [
      { key: 'ind_ovd', label: 'Aadhaar, passport, licence or voter ID', required: true, hint: 'Any one officially valid document for identity and address' },
      { key: 'ind_addr2', label: 'Second address proof', required: false, hint: 'Only if your ID shows an old address' },
      { key: 'ind_nom_pan', label: 'Nominee PAN', required: false, hint: 'Needed if you named a nominee' },
      { key: 'ind_nom_id', label: 'Nominee ID proof', required: false, hint: 'Any government ID. Needed if you named a nominee' },
    ],
  },
  nri: {
    title: 'Individual – NRI or OCI',
    docs: [
      { key: 'nri_passport', label: 'Passport', required: true, hint: 'All pages with photo, personal details, address and validity' },
      { key: 'nri_oci', label: 'OCI card', required: false, hint: 'Only if you are an Overseas Citizen of India' },
      { key: 'nri_visa', label: 'Visa, residence permit or equivalent', required: true },
      { key: 'nri_residence', label: 'Proof of residence', required: true, hint: 'Of the country you live in' },
      { key: 'nri_overseas_addr', label: 'Overseas address proof', required: true, hint: 'Utility bill, bank statement or government document' },
      { key: 'nri_indian_addr', label: 'Indian address proof', required: false, hint: 'Only if you gave an Indian permanent address' },
      { key: 'nri_sched3', label: 'Schedule III declaration (NRI/OCI admission)', required: true, hint: 'Required under Clause 7.8(d) of the LLP Agreement. Download the form, fill it in, sign it and upload it here.', template: { href: '/templates/Schedule-III-NRI-declaration.docx', label: 'Download form (.docx)' } },
      { key: 'nri_tin', label: 'TIN (Tax Identification Number)', required: false, hint: 'Issued by the country you live in' },
      { key: 'nri_rescert', label: 'Residential certificate', required: false, hint: 'Issued by the country you live in' },
      { key: 'nri_nom_pan', label: 'Nominee PAN', required: false, hint: 'Needed if you named a nominee' },
      { key: 'nri_nom_id', label: 'Nominee ID proof', required: false, hint: 'Any government ID. Needed if you named a nominee' },
    ],
  },
};

export const DOC_BANK1: DocDef = { key: 'bank1', label: 'Statement – paying account', required: true, hint: 'Account statement showing your name and account number' };
export const DOC_BANK2: DocDef = { key: 'bank2', label: 'Statement – receiving account', required: true, hint: 'Last 3 months, showing your name and account number' };

export type BankFrom = {
  type?: string; typeOther?: string; holder?: string; soleJoint?: string; ifsc?: string; bank?: string;
  account?: string; country?: string; currency?: string; amount?: string; mode?: string; modeOther?: string;
};
export type BankTo = { same?: boolean; type?: string; soleJoint?: string; holder?: string; bank?: string; ifsc?: string; account?: string };

/** Individual and NRI / OCI investors also give a communication address. */
export const hasCommAddress = (category?: string) => category === 'ind' || category === 'nri';
/** The communication address, following the permanent address when "Same as above" is ticked. */
export const commAddressOf = (d: { address?: string; commAddress?: string; commSame?: boolean; category?: string }) =>
  !hasCommAddress(d.category) ? undefined : d.commSame ? d.address : d.commAddress;

export type KycData = {
  category?: CategoryKey;
  name?: string; pan?: string; dob?: string; mobile?: string; address?: string;
  commAddress?: string; commSame?: boolean;
  residentialStatus?: string;
  contribution?: string; pius?: string; sources?: string[]; sourceOther?: string;
  nomineeName?: string; nomineeRelation?: string; nomineeEmail?: string; nomineeMobile?: string;
  b1?: BankFrom; b2?: BankTo;
  decl?: { funds?: boolean; residence?: boolean; consent?: boolean; accurate?: boolean };
  place?: string; signName?: string; capacity?: string;
};

export const DECLARATIONS: { key: keyof NonNullable<KycData['decl']>; title: string; short: string; text: string }[] = [
  { key: 'funds', title: 'My money is from lawful sources', short: 'Lawful source of funds', text: 'I/We declare that the contribution is from lawful sources and that the supporting information provided is true and complete.' },
  { key: 'residence', title: 'My residential status is correct', short: 'Residential status is correct', text: 'I/We declare that the residential status selected in this application is correct and agree to provide supporting evidence and notify the LLP of any change.' },
  { key: 'consent', title: 'I consent to the use of my data', short: 'Consent to data processing', text: "I/We consent to the LLP collecting and processing the personal information and documents submitted for investor admission, KYC verification, statutory, banking, audit and compliance purposes, and retaining them in accordance with applicable law and the LLP's record-retention requirements." },
  { key: 'accurate', title: 'Everything I gave is accurate', short: 'Information is accurate', text: 'I/We confirm that the information and documents provided are true, complete and accurate to the best of my/our knowledge.' },
];

const NOMINEE_DOCS = ['ind_nom_pan', 'ind_nom_id', 'nri_nom_pan', 'nri_nom_id'];

/** Every document that applies to this investor, in display order, with requiredness resolved. */
export function docsFor(data: KycData): DocDef[] {
  const cat = DOCS_BY_CATEGORY[data.category as CategoryKey] ?? DOCS_BY_CATEGORY.ind;
  const nominee = !!data.nomineeName?.trim();
  // Nominee documents become required once a nominee is named.
  const catDocs = cat.docs.map((d) => (NOMINEE_DOCS.includes(d.key) && nominee ? { ...d, required: true } : d));
  const bank = [DOC_BANK1, ...(data.b2?.same ? [] : [DOC_BANK2])];
  return [...DOCS_EVERY, ...catDocs, ...bank];
}

/** Individuals receive into a Resident account only; NRI / OCI investors into an NRO account only. */
export const b2TypesFor = (category?: string) => (category === 'nri' ? ['NRO'] : category === 'ind' ? ['Resident'] : B2_TYPES);
export const b2SameAllowed = (b1Type?: string, category?: string, b1SoleJoint?: string) =>
  category === 'nri'
    ? b1Type === 'NRO' && b1SoleJoint === 'Sole'
    : b1Type === 'Resident savings / current' || b1Type === 'NRO';

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/** Returns a map of field path -> message for the given step (1, 3 or 4). Empty when valid. */
export function validateStep(step: number, d: KycData): Record<string, string> {
  const e: Record<string, string> = {};
  const req = (path: string, v: unknown, msg = 'Required') => {
    if (v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length)) e[path] = msg;
  };
  if (step === 1) {
    req('category', d.category, 'Pick who is investing');
    req('name', d.name);
    req('pan', d.pan);
    if (d.pan && !PAN_RE.test(d.pan)) e.pan = 'PAN should look like ABCDE1234F';
    req('dob', d.dob);
    req('mobile', d.mobile);
    if (d.mobile && d.mobile.replace(/\D/g, '').length < 8) e.mobile = 'Enter a full mobile number with country code';
    req('address', d.address);
    if (hasCommAddress(d.category) && !d.commSame) req('commAddress', d.commAddress);
    req('residentialStatus', d.residentialStatus);
    if (d.residentialStatus && !residentialFor(d.category).some((r) => r.key === d.residentialStatus)) e.residentialStatus = d.category === 'ind' ? 'Must be Resident' : 'Pick NRI or OCI';
    req('contribution', d.contribution);
    if (d.contribution && !(Number(d.contribution) > 0)) e.contribution = 'Enter an amount in rupees';
    req('pius', d.pius);
    if (d.pius && !(Number(d.pius) > 0)) e.pius = 'Enter the number of PIUs';
    req('sources', d.sources, 'Pick at least one');
    if (d.sources?.includes('Other')) req('sourceOther', d.sourceOther, 'Say what the other source is');
    if (d.nomineeName?.trim()) {
      req('nomineeRelation', d.nomineeRelation);
      req('nomineeEmail', d.nomineeEmail);
      if (d.nomineeEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.nomineeEmail.trim())) e.nomineeEmail = 'Enter a valid email address';
      req('nomineeMobile', d.nomineeMobile);
      if (d.nomineeMobile && d.nomineeMobile.replace(/\D/g, '').length < 8) e.nomineeMobile = 'Enter a full mobile number with country code';
    }
  }
  if (step === 3) {
    const b = d.b1 ?? {};
    req('b1.type', b.type);
    if (b.type && !b1TypesFor(d.category).includes(b.type)) e['b1.type'] = 'Pick one of the listed account types';
    if (b.type === 'Other') req('b1.typeOther', b.typeOther);
    req('b1.holder', b.holder);
    req('b1.soleJoint', b.soleJoint);
    if (b.soleJoint && b.soleJoint !== 'Sole') e['b1.soleJoint'] = 'Only a sole account is accepted';
    req('b1.ifsc', b.ifsc);
    req('b1.bank', b.bank);
    req('b1.account', b.account);
    req('b1.mode', b.mode);
    if (d.category === 'ind' && b.currency && b.currency !== 'INR') e['b1.currency'] = 'Individuals can only pay in INR';
    if (b.mode && !b1ModesFor(d.category).includes(b.mode)) e['b1.mode'] = 'Pick one of the listed modes of transfer';
    if (b.mode === 'Other') req('b1.modeOther', b.modeOther);
    const r = d.b2 ?? {};
    if (r.same) {
      if (!b2SameAllowed(b.type, d.category, b.soleJoint)) e['b2.same'] = d.category === 'nri' ? 'Only possible when the account above is a sole NRO account' : 'Only possible when the account above is a resident savings / current account';
    } else {
      req('b2.type', r.type);
      if (r.type && !b2TypesFor(d.category).includes(r.type)) e['b2.type'] = 'Pick one of the listed account types';
      req('b2.soleJoint', r.soleJoint);
      if (r.soleJoint && r.soleJoint !== 'Sole') e['b2.soleJoint'] = 'Only a sole account is accepted';
      req('b2.holder', r.holder);
      req('b2.bank', r.bank);
      req('b2.ifsc', r.ifsc);
      if (r.ifsc && !IFSC_RE.test(r.ifsc)) e['b2.ifsc'] = 'IFSC should look like SBIN0001234';
      if (INCLUDE_RECEIVING_ACCOUNT_NUMBER) req('b2.account', r.account);
    }
  }
  if (step === 4) {
    for (const x of DECLARATIONS) if (!d.decl?.[x.key]) e[`decl.${x.key}`] = 'Please agree to continue';
    req('place', d.place);
    req('signName', d.signName);
    req('capacity', d.capacity);
  }
  return e;
}

/** The receiving account, resolved when "same as above" is ticked. */
export function receivingAccount(d: KycData): BankTo {
  if (!d.b2?.same) return d.b2 ?? {};
  const b = d.b1 ?? {};
  return { same: true, type: b.type === 'NRO' ? 'NRO' : 'Resident', soleJoint: b.soleJoint, holder: b.holder, bank: b.bank, ifsc: b.ifsc, account: b.account };
}
