// Shared by the investor form, the server validation, the PDF and the CMS.
// The content follows docs/KYC DOCUMENTATION - Template with Bank Details.docx.

/**
 * Section 5.2 (receiving account) has no account number in the Word template.
 * Set this to true to add an "Account number" field to 5.2 in the form,
 * the validation, the CMS and the PDF.
 */
export const INCLUDE_RECEIVING_ACCOUNT_NUMBER = false;

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

export type CategoryKey = 'ind' | 'nri' | 'co' | 'firm' | 'llp' | 'huf' | 'trust';

export const CATEGORIES: { key: CategoryKey; label: string; short: string; icon: string }[] = [
  { key: 'ind', label: 'Individual – Resident', short: 'Individual', icon: 'user' },
  { key: 'nri', label: 'NRI / OCI', short: 'NRI / OCI', icon: 'globe' },
  { key: 'co', label: 'Company', short: 'Company', icon: 'building' },
  { key: 'firm', label: 'Partnership Firm', short: 'Partnership', icon: 'hands' },
  { key: 'llp', label: 'LLP', short: 'LLP', icon: 'hands' },
  { key: 'huf', label: 'HUF', short: 'HUF', icon: 'home' },
  { key: 'trust', label: 'Trust / Society / Other', short: 'Trust, society or other body', icon: 'leaf' },
];
export const categoryLabel = (k?: string) => CATEGORIES.find((c) => c.key === k)?.label ?? '—';

export const RESIDENTIAL = [
  { key: 'resident', label: 'Resident' },
  { key: 'nri', label: 'NRI' },
  { key: 'oci', label: 'OCI' },
  { key: 'entity', label: 'Entity' },
] as const;
/** NRI / OCI investors can only be NRI or OCI. */
/** Individual – Resident is always Resident; NRI / OCI picks NRI or OCI; entities can pick any. */
export const residentialFor = (category?: string) =>
  category === 'ind' ? RESIDENTIAL.filter((r) => r.key === 'resident')
  : category === 'nri' ? RESIDENTIAL.filter((r) => r.key === 'nri' || r.key === 'oci') : [...RESIDENTIAL];
/** Individual and NRI / OCI invites only offer the two personal categories; entity types are hidden. */
export const categoriesFor = (preset?: string) => (preset === 'ind' || preset === 'nri' ? CATEGORIES.filter((c) => c.key === 'ind' || c.key === 'nri') : CATEGORIES);
export const residentialLabel = (k?: string) =>
  k === 'entity' ? 'Not applicable – Entity' : RESIDENTIAL.find((r) => r.key === k)?.label ?? '—';

export const SOURCES = ['Salary / savings', 'Business income', 'Sale of property', 'Investments', 'Other'];
export const RELATIONS = ['Spouse', 'Son', 'Daughter', 'Parent', 'Sibling', 'Other'];
export const CAPACITIES = ['Self', 'Director', 'Partner', 'Designated partner', 'Karta', 'Trustee', 'Authorised signatory'];

export const B1_TYPES = ['Resident savings / current', 'NRO', 'NRE', 'FCNR (B)', 'Overseas / foreign bank account', 'Other'];
/** Individual – Resident investors can only pay from a resident savings or current account. */
export const b1TypesFor = (category?: string) => (category === 'ind' ? [B1_TYPES[0]] : B1_TYPES);
export const B1_MODES = ['NEFT / RTGS', 'Cheque', 'SWIFT / wire transfer', 'Other'];
/** Individual – Resident investors can only pay by NEFT / RTGS or cheque. */
export const b1ModesFor = (category?: string) => (category === 'ind' ? B1_MODES.slice(0, 2) : B1_MODES);
export const B2_TYPES = ['Resident', 'NRO'];

export type DocDef = { key: string; label: string; required: boolean; hint?: string };

export const DOCS_EVERY: DocDef[] = [
  { key: 'pan', label: 'PAN card', required: true },
  { key: 'photo', label: 'Recent photograph', required: true, hint: 'Of you, or each authorised signatory' },
  { key: 'address', label: 'Proof of address for service', required: true, hint: 'Must match the address and email you gave' },
  { key: 'signature', label: 'Specimen signature', required: true, hint: 'Of you, or each authorised signatory' },
];

const AS = 'As per the individual or NRI/OCI list';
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
      { key: 'nri_indian_addr', label: 'Indian address proof', required: false, hint: 'Only if you gave an Indian address for service' },
      { key: 'nri_sched3', label: 'Schedule III declaration (NRI/OCI admission)', required: true, hint: 'Required under Clause 7.8(d) of the LLP Agreement' },
      { key: 'nri_tin', label: 'TIN (Tax Identification Number)', required: false, hint: 'Issued by the country you live in' },
      { key: 'nri_rescert', label: 'Residential certificate', required: false, hint: 'Issued by the country you live in' },
    ],
  },
  co: {
    title: 'Company',
    docs: [
      { key: 'co_coi', label: 'Certificate of Incorporation', required: true, hint: 'Include any change-of-name certificate' },
      { key: 'co_moa', label: 'Memorandum and Articles of Association', required: true, hint: 'Current version' },
      { key: 'co_pan', label: 'PAN of the company', required: true },
      { key: 'co_board', label: 'Board resolution', required: true, hint: 'Authorising the investment, amount and signatory' },
      { key: 'co_directors', label: 'List of directors with DIN', required: true, hint: 'Certified by a director or company secretary' },
      { key: 'co_shares', label: 'Shareholding pattern', required: true, hint: 'To identify beneficial owners' },
      { key: 'co_bo', label: 'Beneficial ownership declaration', required: true, hint: 'Every person holding more than 25%, directly or indirectly' },
      { key: 'co_kyc', label: 'KYC of each authorised signatory', required: true, hint: AS },
      { key: 'co_fin', label: 'Latest audited financial statements', required: true },
      { key: 'co_gst', label: 'GST registration certificate', required: false, hint: 'Only if registered' },
      { key: 'co_auth', label: 'Confirmation of corporate authority', required: true, hint: 'Investment is within the objects and Companies Act approvals are in place' },
    ],
  },
  firm: {
    title: 'Partnership firm',
    docs: [
      { key: 'firm_deed', label: 'Partnership deed', required: true, hint: 'Include every supplementary deed' },
      { key: 'firm_reg', label: 'Certificate of registration', required: false, hint: 'Only if the firm is registered' },
      { key: 'firm_pan', label: 'PAN of the firm', required: true },
      { key: 'firm_consent', label: 'Resolution or consent letter of all partners', required: true, hint: 'Authorising the investment and naming the signatory' },
      { key: 'firm_partners', label: 'List of partners', required: true, hint: 'With PAN and an ID document for each' },
      { key: 'firm_bo', label: 'Beneficial ownership declaration', required: true, hint: 'Every partner holding more than 15%' },
      { key: 'firm_kyc', label: 'KYC of the authorised signatory', required: true, hint: AS },
      { key: 'firm_fin', label: 'Latest financial statements', required: true },
      { key: 'firm_permit', label: 'Confirmation that the deed permits the investment', required: true },
    ],
  },
  llp: {
    title: 'Limited liability partnership',
    docs: [
      { key: 'llp_coi', label: 'Certificate of Incorporation and LLPIN', required: true },
      { key: 'llp_agreement', label: 'LLP Agreement', required: true, hint: 'Include every supplementary agreement' },
      { key: 'llp_pan', label: 'PAN of the LLP', required: true },
      { key: 'llp_resolution', label: 'Resolution of the designated partners', required: true, hint: 'Authorising the investment and naming the signatory' },
      { key: 'llp_partners', label: 'List of partners and designated partners', required: true, hint: 'With DPIN for each designated partner' },
      { key: 'llp_bo', label: 'Beneficial ownership declaration', required: true, hint: 'Every partner holding more than 15%' },
      { key: 'llp_kyc', label: 'KYC of the authorised signatory', required: true, hint: AS },
      { key: 'llp_forms', label: 'Latest Form 8 and Form 11, or audited accounts', required: true },
      { key: 'llp_permit', label: 'Confirmation that the LLP Agreement permits the investment', required: true },
    ],
  },
  huf: {
    title: 'Hindu Undivided Family',
    docs: [
      { key: 'huf_pan', label: 'PAN of the HUF', required: true },
      { key: 'huf_deed', label: 'Deed of declaration of the HUF', required: false, hint: 'Only if one exists' },
      { key: 'huf_karta_kyc', label: 'KYC of the Karta', required: true, hint: AS },
      { key: 'huf_coparceners', label: 'List of coparceners', required: true, hint: 'Declared by the Karta' },
      { key: 'huf_karta_decl', label: 'Declaration by the Karta', required: true, hint: 'Funds are HUF funds, for the HUF, and the Karta is authorised' },
      { key: 'huf_bank', label: 'Bank account proof of the HUF', required: true, hint: 'Account in the name of the HUF, not the Karta' },
    ],
  },
  trust: {
    title: 'Trust, society or other body',
    docs: [
      { key: 'trust_deed', label: 'Trust deed, bye-laws or constitution', required: true, hint: 'Current version' },
      { key: 'trust_reg', label: 'Certificate of registration', required: true, hint: 'Registrar, Charity Commissioner or other authority' },
      { key: 'trust_pan', label: 'PAN of the trust or society', required: true },
      { key: 'trust_resolution', label: 'Resolution of trustees or governing body', required: true, hint: 'Authorising the investment and naming the signatory' },
      { key: 'trust_list', label: 'List of trustees or office bearers', required: true, hint: 'With KYC for each, as per the individual or NRI/OCI list' },
      { key: 'trust_bo', label: 'Beneficial ownership or list of beneficiaries', required: false, hint: 'Where determinate' },
      { key: 'trust_permit', label: 'Confirmation that the constitution permits the investment', required: true },
      { key: 'trust_tax', label: 'Tax exemption status', required: true, hint: 'Say whether registered under a tax-exemption provision' },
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
/** The communication address, following the address for service when "Same as above" is ticked. */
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

/** Every document that applies to this investor, in display order, with requiredness resolved. */
export function docsFor(data: KycData): DocDef[] {
  const cat = DOCS_BY_CATEGORY[data.category ?? 'ind'];
  const nominee = !!data.nomineeName?.trim();
  const catDocs = cat.docs.map((d) =>
    (d.key === 'ind_nom_pan' || d.key === 'ind_nom_id') && nominee ? { ...d, required: true } : d,
  );
  const bank = [DOC_BANK1, ...(data.b2?.same ? [] : [DOC_BANK2])];
  return [...DOCS_EVERY, ...catDocs, ...bank];
}

/** NRI / OCI investors receive into a sole NRO account only. */
export const b2TypesFor = (category?: string) => (category === 'nri' ? ['NRO'] : B2_TYPES);
/** Individual and NRI / OCI investors pay from and receive into sole accounts only. */
export const jointAllowed = (category?: string) => category !== 'ind' && category !== 'nri';
export const b2SameAllowed = (b1Type?: string, category?: string, b1SoleJoint?: string) =>
  category === 'nri'
    ? b1Type === 'NRO' && b1SoleJoint !== 'Joint'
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
    if (b.soleJoint === 'Joint' && !jointAllowed(d.category)) e['b1.soleJoint'] = 'Only a sole account is accepted';
    req('b1.ifsc', b.ifsc);
    req('b1.bank', b.bank);
    req('b1.account', b.account);
    req('b1.mode', b.mode);
    if (d.category === 'ind' && b.currency && b.currency !== 'INR') e['b1.currency'] = 'Individuals can only pay in INR';
    if (b.mode && !b1ModesFor(d.category).includes(b.mode)) e['b1.mode'] = 'Pick one of the listed modes of transfer';
    if (b.mode === 'Other') req('b1.modeOther', b.modeOther);
    const r = d.b2 ?? {};
    if (r.same) {
      if (!b2SameAllowed(b.type, d.category, b.soleJoint)) e['b2.same'] = d.category === 'nri' ? 'Only possible when the account above is a sole NRO account' : 'Only possible when the account above is a Resident or NRO account';
    } else {
      req('b2.type', r.type);
      if (r.type && !b2TypesFor(d.category).includes(r.type)) e['b2.type'] = 'Pick one of the listed account types';
      req('b2.soleJoint', r.soleJoint);
      if (r.soleJoint === 'Joint' && !jointAllowed(d.category)) e['b2.soleJoint'] = 'Only a sole account is accepted';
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
