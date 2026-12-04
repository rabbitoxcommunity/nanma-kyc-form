import 'server-only';
import { CATEGORIES, SOURCES, type KycData } from '../form-config';
import { str } from './api';

const pick = <T extends string>(v: unknown, allowed: readonly T[]) => (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : undefined);
const digits = (v: unknown, max = 15) => { const x = str(v, 40)?.replace(/[^\d.]/g, ''); return x ? x.slice(0, max) : x; };
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);

/** Keeps only known fields, trims and caps every value. Unknown keys are dropped. */
export function cleanData(raw: unknown): KycData {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const b1 = (r.b1 && typeof r.b1 === 'object' ? r.b1 : {}) as Record<string, unknown>;
  const b2 = (r.b2 && typeof r.b2 === 'object' ? r.b2 : {}) as Record<string, unknown>;
  const decl = (r.decl && typeof r.decl === 'object' ? r.decl : {}) as Record<string, unknown>;
  return {
    category: pick(r.category, CATEGORIES.map((c) => c.key)),
    name: str(r.name, 200),
    pan: str(r.pan, 10)?.toUpperCase(),
    dob: /^\d{4}-\d{2}-\d{2}$/.test(r.dob || '') ? r.dob : undefined,
    mobile: str(r.mobile, 30),
    address: str(r.address, 600),
    commSame: r.commSame === true ? true : undefined,
    commAddress: r.commSame === true ? str(r.address, 600) : str(r.commAddress, 600),
    residentialStatus: pick(r.residentialStatus, ['resident', 'nri', 'oci', 'entity'] as const),
    contribution: digits(r.contribution),
    pius: digits(r.pius, 6),
    sources: Array.isArray(r.sources) ? r.sources.filter((x: unknown) => SOURCES.includes(x as string)) : undefined,
    sourceOther: str(r.sourceOther, 200),
    nomineeName: str(r.nomineeName, 200),
    nomineeRelation: str(r.nomineeRelation, 40),
    nomineeEmail: str(r.nomineeEmail, 200)?.toLowerCase(),
    nomineeMobile: str(r.nomineeMobile, 30),
    b1: {
      type: str(b1.type, 60), typeOther: str(b1.typeOther, 100), holder: str(b1.holder, 200), soleJoint: pick(b1.soleJoint, ['Sole', 'Joint'] as const),
      ifsc: str(b1.ifsc, 40)?.toUpperCase(), bank: str(b1.bank, 200), account: str(b1.account, 40), country: str(b1.country, 80),
      currency: str(b1.currency, 10)?.toUpperCase(), amount: digits(b1.amount), mode: str(b1.mode, 60), modeOther: str(b1.modeOther, 100),
    },
    b2: {
      same: bool(b2.same), type: pick(b2.type, ['Resident', 'NRO'] as const), soleJoint: pick(b2.soleJoint, ['Sole', 'Joint'] as const),
      holder: str(b2.holder, 200), bank: str(b2.bank, 200), ifsc: str(b2.ifsc, 20)?.toUpperCase(), account: str(b2.account, 40),
    },
    decl: { funds: bool(decl.funds), residence: bool(decl.residence), consent: bool(decl.consent), accurate: bool(decl.accurate) },
    place: str(r.place, 100),
    signName: str(r.signName, 200),
    capacity: str(r.capacity, 60),
  };
}
