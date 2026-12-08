'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I } from '../Icons';
import { api } from '@/lib/client';
import {
  b1ModesFor, b1TypesFor, b2TypesFor, CAPACITIES, DECLARATIONS, DOCS_BY_CATEGORY, DOCS_EVERY, DOC_BANK1, DOC_BANK2,
  INCLUDE_RECEIVING_ACCOUNT_NUMBER, IFSC_RE, PAN_RE, RELATIONS, SOURCES, categoriesFor, residentialFor, b2SameAllowed, hasCommAddress, categoryLabel, docsFor,
  residentialLabel, validateStep, type CategoryKey, type KycData,
} from '@/lib/form-config';
import { STEPS } from '@/lib/status';
import { rupeesInWords } from '@/lib/format';
import { DocCard, type UFile } from './DocCard';
import { OtpInput } from './Otp';
import { Select } from '../ui/Select';
import { DownloadButton } from '../ui/DownloadButton';
import { useConfirm } from '../ui/Confirm';

type View = 'welcome' | 'verify' | 1 | 2 | 3 | 4 | 5 | 'done';
type Props = {
  token: string; name: string; first: string; maskedEmail: string; openUntil: string; left: string;
  verified: boolean; submitted: { reference: string } | null; returned?: { note: string; reference: string } | null; sign: { drawn: boolean; typed: boolean };
};

const indian = (v?: string) => (v ? Number(v).toLocaleString('en-IN') : '');
const todayLabel = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

export default function KycApp(p: Props) {
  const [view, setView] = useState<View>(p.submitted && p.verified ? 'done' : p.verified ? 1 : 'welcome');
  const [data, setData] = useState<KycData>({});
  const [files, setFiles] = useState<UFile[]>([]);
  const [email, setEmail] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [preset, setPreset] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [nav, setNav] = useState<number | null>(null);
  const [done, setDone] = useState<{ reference: string; pages?: number; size?: number; firstName?: string } | null>(p.submitted);
  const step = typeof view === 'number' ? view : 0;
  const dirty = useRef(false);
  const stepRef = useRef(1);

  /* ---------- load + save ---------- */
  // Changing view clears the banner, so a message meant for the next view is carried across the change.
  const carried = useRef('');
  const viewNow = useRef(view);
  viewNow.current = view;
  const showOn = useCallback((v: View, msg: string) => {
    if (viewNow.current === v) { setBanner(msg); return; }
    carried.current = msg; setView(v);
  }, []);
  const sessionEnded = useCallback(() => showOn('verify', 'Your session ended. Please confirm your email again to continue.'), [showOn]);

  const load = useCallback(async () => {
    try {
      const r = await api<{ data: KycData; files: UFile[]; step: number; email: string; categoryPreset: string }>(`/api/i/${p.token}/form`);
      // A form saved before entity types were removed starts again from the category choice.
      const known = (k?: string) => (k === 'ind' || k === 'nri' ? (k as CategoryKey) : undefined);
      const category = known(r.data.category) || known(r.categoryPreset);
      // NRI / OCI investors are always NRI or OCI, so start them on NRI.
      const residentialStatus = category === 'ind' ? 'resident'
        : category === 'nri' && !['nri', 'oci'].includes(r.data.residentialStatus || '') ? 'nri' : r.data.residentialStatus;
      setData({ ...r.data, category, residentialStatus });
      setFiles(r.files);
      setEmail(r.email);
      setPreset(r.categoryPreset || '');
      setLoaded(true);
      stepRef.current = Math.max(1, Math.min(5, r.step || 1));
      return stepRef.current;
    } catch (e) {
      if ((e as { status?: number }).status === 401) sessionEnded();
      else setBanner((e as Error).message);
      return null;
    }
  }, [p.token, sessionEnded]);

  useEffect(() => {
    if (p.verified && !p.submitted) load().then((s) => s && setView(s as View));
  }, [p.verified, p.submitted, load]);

  const save = useCallback(async (d: KycData, s: number) => {
    setSaving('saving');
    try {
      await api(`/api/i/${p.token}/form`, 'PUT', { data: d, step: s });
      dirty.current = false;
      setSaving('saved');
      return true;
    } catch (e) {
      setSaving('error');
      if ((e as { status?: number }).status === 401) sessionEnded();
      return false;
    }
  }, [p.token, sessionEnded]);

  useEffect(() => {
    if (!loaded || !dirty.current) return;
    const t = setTimeout(() => save(data, Math.max(stepRef.current, step || 1)), 1200);
    return () => clearTimeout(t);
  }, [data, loaded, save, step]);

  const set = useCallback((path: string, v: unknown) => {
    dirty.current = true;
    setData((d) => {
      const [a, b] = path.split('.');
      if (b) return { ...d, [a]: { ...((d as Record<string, any>)[a] || {}), [b]: v } };
      return { ...d, [a]: v };
    });
    setErrors((e) => { if (!e[path]) return e; const n = { ...e }; delete n[path]; return n; });
  }, []);
  const val = (path: string): any => { const [a, b] = path.split('.'); const x = (data as Record<string, any>)[a]; return b ? x?.[b] : x; };

  useEffect(() => { window.scrollTo(0, 0); setBanner(carried.current); carried.current = ''; }, [view]);

  // Step 4 starts with the investor's own name and "Self" for individuals.
  useEffect(() => {
    if (view !== 4 || !loaded) return;
    if (data.signName === undefined && data.name) set('signName', data.name);
    if (!data.capacity) set('capacity', 'Self');
  }, [view, loaded, data.signName, data.name, data.capacity, data.category, set]);

  // Individuals have only one account type, so pick it for them; clear a type that no longer applies.
  useEffect(() => {
    if (view !== 3 || !loaded) return;
    const opts = b1TypesFor(data.category);
    if (opts.length === 1 && data.b1?.type !== opts[0]) set('b1.type', opts[0]);
    else if (data.b1?.type && !opts.includes(data.b1.type)) set('b1.type', undefined);
    if (data.b1?.mode && !b1ModesFor(data.category).includes(data.b1.mode)) set('b1.mode', undefined);
    if (data.category === 'ind' && data.b1?.currency !== 'INR') set('b1.currency', 'INR');
    // Both accounts are always sole accounts.
    if (data.b1?.soleJoint !== 'Sole') set('b1.soleJoint', 'Sole');
    if (!data.b2?.same && data.b2?.soleJoint !== 'Sole') set('b2.soleJoint', 'Sole');
    // The receiving account has one allowed type per category (Resident or NRO), so pick it.
    const b2Opts = b2TypesFor(data.category);
    if (b2Opts.length === 1 && !data.b2?.same && data.b2?.type !== b2Opts[0]) set('b2.type', b2Opts[0]);
    if (data.b2?.same && !b2SameAllowed(data.b1?.type, data.category, data.b1?.soleJoint)) set('b2.same', false);
  }, [view, loaded, data.category, data.b1?.type, data.b1?.mode, data.b1?.currency, data.b1?.soleJoint, data.b2?.same, data.b2?.type, data.b2?.soleJoint, set]);

  const goStep = async (n: number) => {
    if (n > step && step) {
      let e: Record<string, string> = validateStep(step, data);
      if (step === 2) {
        const have = new Set(files.map((f) => f.docKey));
        const miss = docsFor(data).filter((d) => d.required && !d.key.startsWith('bank') && !have.has(d.key));
        e = Object.fromEntries(miss.map((m) => [`doc.${m.key}`, 'Required']));
        if (miss.length) setBanner(`Please add: ${miss.map((m) => m.label).join(', ')}.`);
      }
      if (step === 3) {
        const have = new Set(files.map((f) => f.docKey));
        if (!have.has('bank1')) e['doc.bank1'] = 'Add the statement';
        if (!data.b2?.same && !have.has('bank2')) e['doc.bank2'] = 'Add the statement';
      }
      if (Object.keys(e).length) {
        setErrors(e);
        if (step !== 2) setBanner('Please fill in the fields marked in red.');
        setTimeout(() => document.querySelector('.bad, .doc.need')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
        return;
      }
      stepRef.current = Math.max(stepRef.current, n);
    }
    setErrors({});
    setNav(n);
    const ok = await save(data, Math.max(stepRef.current, n));
    setNav(null);
    if (ok || n < step) setView(n as View);
  };

  /* ---------- header ---------- */
  const heads: Record<string, string> = { welcome: p.returned ? `Welcome back, ${p.first}` : `Welcome, ${p.first}`, verify: "Confirm it's you", done: 'Application received' };
  const header = (
    <header className="band"><div className="wrap">
      <div className="bar">
        <div className="logo"><svg><use href="#logo" /></svg><div><b>NANMA MALL</b><small>Thodupuzha LLP</small></div></div>
        <span className="htag">Investor KYC</span>
        <div className="hmid">{step ? (
        <nav className="stepper" aria-label={`Step ${step} of ${STEPS.length}`}><ol>
          {STEPS.map((s, i) => {
            const n = i + 1;
            const reached = Math.max(stepRef.current, step);
            const st = n === step ? 'on' : n < reached ? 'done' : 'todo';
            const inner = <><span className="dot">{st === 'done' ? <I id="check" /> : n}</span><span className="lbl">{s}</span></>;
            return (
              <li key={s} className={st} aria-current={st === 'on' ? 'step' : undefined}>
                {st === 'done'
                  ? <button type="button" className="sbtn" onClick={() => goStep(n)} disabled={nav !== null} aria-label={`${s}, done. Go to this step`}>{inner}</button>
                  : <span className="sbtn">{inner}</span>}
              </li>
            );
          })}
        </ol></nav>
      ) : <h1>{heads[view as string]}</h1>}</div>
        <div className={`secure${view === 'done' ? ' ok' : ''}`}><I id={view === 'done' ? 'check' : 'lock'} /><span>{view === 'done' ? 'Submitted' : 'Private link ·'}</span>{view === 'done' ? null : <b className="tnum">{p.left}</b>}</div>
      </div>
    </div></header>
  );

  const actions = (n: number, next: React.ReactNode = <>Continue <I id="arrow" /></>, onNext?: () => void, busy = false) => (
    <div className="actions sticky">
      <button type="button" className="btn ghost" aria-label="Back" onClick={() => (n === 1 ? undefined : goStep(n - 1))} disabled={n === 1 || nav !== null} aria-busy={nav === n - 1}><I id="back" /></button>
      <button type="button" className="btn primary" onClick={onNext ?? (() => goStep(n + 1))} disabled={busy || nav !== null} aria-busy={busy || nav === n + 1}>{next}</button>
    </div>
  );
  // Autosave status: a small toast in the bottom-right. "Saved" fades after a moment; errors stay until the next save works.
  const [saveShown, setSaveShown] = useState(false);
  useEffect(() => {
    if (saving === 'idle') return;
    setSaveShown(true);
    if (saving !== 'saved') return;
    const t = setTimeout(() => setSaveShown(false), 2500);
    return () => clearTimeout(t);
  }, [saving]);
  const saveToast = typeof view === 'number' && saving !== 'idle' ? (
    <div className={`savetoast s-${saving}${saveShown ? '' : ' out'}`} role="status" aria-live="polite">
      {saving === 'saving' ? <span className="spin" aria-hidden="true" /> : <I id={saving === 'error' ? 'clock' : 'check'} />}
      {saving === 'saving' ? 'Saving…' : saving === 'error' ? "Couldn't save. We'll try again." : 'Saved automatically'}
    </div>
  ) : null;
  // A form returned by the LLP keeps the LLP's note in view on every step until it is submitted again.
  const returnedEl = p.returned ? <ReturnedNote note={p.returned.note} /> : null;
  const bannerEl = <>{banner ? <div className="banner" role="alert">{banner}</div> : null}{returnedEl}</>;

  /* ---------- field helpers ---------- */
  const Err = ({ k }: { k: string }) => (errors[k] ? <span className="ferr">{errors[k]}</span> : null);
  const text = (k: string, label: string, o: { req?: boolean; hint?: React.ReactNode; full?: boolean; wide?: boolean; type?: string; mode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; ph?: string; upper?: boolean; ok?: React.ReactNode; auto?: string } = {}) => (
    <div className={`f${o.full ? ' full' : ''}${o.wide ? ' wide' : ''}`}>
      <label htmlFor={`f-${k}`}>{label} {o.req ? <i>*</i> : null}</label>
      <input id={`f-${k}`} className={errors[k] ? 'bad' : undefined} type={o.type || 'text'} inputMode={o.mode} placeholder={o.ph} autoComplete={o.auto || 'off'}
        value={val(k) || ''} onChange={(e) => set(k, o.upper ? e.target.value.toUpperCase() : e.target.value)}
        style={o.upper ? { textTransform: 'uppercase', letterSpacing: '.08em' } : undefined} />
      <Err k={k} />{!errors[k] && o.ok ? <span className="ok"><I id="check" />{o.ok}</span> : null}{!errors[k] && !o.ok && o.hint ? <span className="hint">{o.hint}</span> : null}
    </div>
  );
  const select = (k: string, label: string, opts: string[], o: { req?: boolean; ph?: string } = {}) => (
    <div className="f">
      <label htmlFor={`f-${k}`}>{label} {o.req ? <i>*</i> : null}</label>
      <Select id={`f-${k}`} invalid={!!errors[k]} value={val(k) || ''} onChange={(v) => set(k, v)} placeholder={o.ph || 'Choose…'}
        options={opts.map((x) => ({ value: x, label: x }))} />
      <Err k={k} />
    </div>
  );
  const seg = (k: string, label: string, opts: { key: string; label: string }[], o: { req?: boolean; hint?: string; full?: boolean } = {}) => (
    <div className={`f${o.full ? ' full' : ''}`}>
      <span className="lbl">{label} {o.req ? <i>*</i> : null}</span>
      <div className={`seg${errors[k] ? ' bad' : ''}`} role="radiogroup" aria-label={label}>{opts.map((x) => (
        <label key={x.key}><input type="radio" name={k} checked={val(k) === x.key} onChange={() => set(k, x.key)} />{x.label}</label>
      ))}</div>
      <Err k={k} />{!errors[k] && o.hint ? <span className="hint">{o.hint}</span> : null}
    </div>
  );
  const money = (k: string, label: string, o: { req?: boolean; prefix?: string; words?: boolean } = {}) => {
    const v = val(k) as string | undefined;
    const words = o.words && v ? rupeesInWords(Number(v)) : '';
    return (
      <div className="f">
        <label htmlFor={`f-${k}`}>{label} {o.req ? <i>*</i> : null}</label>
        <div className="prefix"><span>{o.prefix ?? '₹'}</span><input id={`f-${k}`} className={`tnum${errors[k] ? ' bad' : ''}`} inputMode="numeric" value={indian(v)}
          onChange={(e) => set(k, e.target.value.replace(/[^\d]/g, '').slice(0, 13))} /></div>
        <Err k={k} />{!errors[k] && words ? <span className="hint">{words}</span> : null}
      </div>
    );
  };

  /* ---------- IFSC lookup ---------- */
  const [ifscName, setIfscName] = useState<Record<string, string>>({});
  const lookup = async (k: 'b1' | 'b2') => {
    const code = (data[k]?.ifsc || '').toUpperCase();
    if (!IFSC_RE.test(code)) return;
    try {
      const r = await api<{ bank: string | null }>(`/api/ifsc/${code}`);
      if (r.bank) {
        setIfscName((x) => ({ ...x, [k]: r.bank! }));
        if (!data[k]?.bank) set(`${k}.bank`, r.bank.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase()));
      }
    } catch { /* lookup is optional */ }
  };

  /* ---------- views ---------- */
  let body: React.ReactNode = null;

  if (view === 'welcome') body = <Welcome p={p} onStart={() => setView('verify')} />;
  if (view === 'verify') body = <Verify p={p} banner={banner} onVerified={async () => { const s = await load(); if (s) setView(s as View); }} />;
  if (view === 'done' && done) body = <Done token={p.token} done={done} first={p.first} maskedEmail={p.maskedEmail} />;

  const cats = categoriesFor(preset);
  if (view === 1) body = (
    <div className="card">
      {bannerEl}
      <div className="group">
        <h3 className="gtitle"><span className="n">A</span>Who is investing?</h3>
        <div className={`choices three${errors.category ? ' bad' : ''}`} role="radiogroup" aria-label="Who is investing?">
          {cats.map((c) => (
            <label key={c.key} className="choice">
              <input type="radio" name="cat" checked={data.category === c.key} onChange={() => {
                set('category', c.key);
                if (c.key === 'nri' && !['nri', 'oci'].includes(data.residentialStatus || '')) set('residentialStatus', 'nri');
                else if (c.key === 'ind') set('residentialStatus', 'resident');
              }} /><I id={c.icon} />{c.short}<span className="tick" /></label>
          ))}
        </div>
        {errors.category ? <p className="ferr" style={{ margin: '8px 0 0' }}>{errors.category}</p> : null}
      </div>
      <div className="group">
        <h3 className="gtitle"><span className="n">B</span>Your details</h3>
        <div className="fields two cols3">
          {text('name', 'Name of investor, as on PAN', { req: true, auto: 'name' })}
          {text('pan', 'PAN', { req: true, upper: true, ok: data.pan && PAN_RE.test(data.pan) ? 'Format looks right' : undefined })}
          {text('dob', 'Date of birth', { req: true, type: 'date' })}
          <div className="f"><label htmlFor="f-email">Email</label><input id="f-email" value={email} readOnly /><span className="ok"><I id="check" />Verified</span></div>
          {text('mobile', 'Mobile number', { req: true, type: 'tel', mode: 'tel', hint: 'Include the country code.', auto: 'tel' })}
          {seg('residentialStatus', 'Residential status', residentialFor(data.category).map((r) => ({ key: r.key, label: r.label })), { req: true, hint: data.category === 'nri' ? 'Pick OCI if you hold an Overseas Citizen of India card.' : undefined })}
          <div className="f full"><label htmlFor="f-address">Permanent address <i>*</i></label>
            <textarea id="f-address" rows={2} className={errors.address ? 'bad' : undefined} value={data.address || ''} onChange={(e) => { set('address', e.target.value); if (data.commSame) set('commAddress', e.target.value); }} /><Err k="address" /></div>
          {hasCommAddress(data.category) ? (
            <div className="f full"><label htmlFor="f-comm">Communication address <i>*</i></label>
              <label className="tag" style={{ alignSelf: 'flex-start', marginBottom: 8 }}><input type="checkbox" checked={!!data.commSame} onChange={(e) => { set('commSame', e.target.checked); if (e.target.checked) set('commAddress', data.address || ''); }} />Same as above</label>
              <textarea id="f-comm" rows={2} className={errors.commAddress ? 'bad' : undefined} value={(data.commSame ? data.address : data.commAddress) || ''} readOnly={!!data.commSame} onChange={(e) => set('commAddress', e.target.value)} /><Err k="commAddress" /></div>
          ) : null}
        </div>
      </div>
      <div className="group">
        <h3 className="gtitle"><span className="n">C</span>Your investment</h3>
        <div className="fields two">
          {money('contribution', 'Proposed contribution', { req: true, words: true })}
          <div className="f"><label htmlFor="f-pius">Number of PIUs <i>*</i></label><input id="f-pius" className={`tnum${errors.pius ? ' bad' : ''}`} inputMode="numeric" value={data.pius || ''} onChange={(e) => set('pius', e.target.value.replace(/\D/g, '').slice(0, 5))} /><Err k="pius" /></div>
          <div className="f wide"><span className="lbl">Where is the money from? <i>*</i></span>
            <div className="tags">{SOURCES.map((s) => (
              <label key={s} className="tag"><input type="checkbox" checked={!!data.sources?.includes(s)} onChange={(e) => set('sources', e.target.checked ? [...(data.sources || []), s] : (data.sources || []).filter((x) => x !== s))} />{s}</label>
            ))}</div><Err k="sources" /></div>
          {data.sources?.includes('Other') ? text('sourceOther', 'If other, please specify', { wide: true, req: true, ph: 'e.g. maturity of fixed deposit' }) : null}
        </div>
      </div>
      <div className="group">
        <h3 className="gtitle"><span className="n">D</span>Nominee</h3>
        <div className="fields two">
          {text('nomineeName', 'Nominee name')}
          {select('nomineeRelation', 'Relationship', RELATIONS, { req: !!data.nomineeName?.trim() })}
          {text('nomineeEmail', 'Nominee email', { req: !!data.nomineeName?.trim(), type: 'email', mode: 'email' })}
          {text('nomineeMobile', 'Nominee mobile number', { req: !!data.nomineeName?.trim(), type: 'tel', mode: 'tel', hint: 'Include the country code.' })}
        </div>
      </div>
      {actions(1)}
    </div>
  );

  if (view === 2) {
    const have = new Map(files.map((f) => [f.docKey, f]));
    const cat = DOCS_BY_CATEGORY[data.category as CategoryKey] ?? DOCS_BY_CATEGORY.ind;
    const list = docsFor(data).filter((d) => !d.key.startsWith('bank'));
    const need = list.filter((d) => d.required || have.has(d.key)).length;
    const got = list.filter((d) => have.has(d.key)).length;
    const B = docsFor(data).filter((d) => cat.docs.some((c) => c.key === d.key));
    const card = (d: (typeof list)[number]) => (
      <div key={d.key} className={errors[`doc.${d.key}`] ? 'need' : undefined} style={{ display: 'contents' }}>
        <DocCard def={d} file={have.get(d.key)} token={p.token} onFiles={setFiles} onSession={sessionEnded} />
      </div>
    );
    body = (
      <div className="card">
        {bannerEl}
        <div className="meter">
          <svg className="ring" viewBox="0 0 46 46"><circle cx="23" cy="23" r="19" fill="none" stroke="#E1E7F1" strokeWidth="5" /><circle cx="23" cy="23" r="19" fill="none" stroke="#1A58D3" strokeWidth="5" strokeLinecap="round" strokeDasharray="119.4" strokeDashoffset={(119.4 * (1 - got / Math.max(1, need))).toFixed(1)} transform="rotate(-90 23 23)" /><text x="23" y="27.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="#131A2C" fontFamily="Plus Jakarta Sans, sans-serif">{got}/{need}</text></svg>
          <div><b>{got} of {need} documents added</b><small>We join them into one PDF for the LLP. PDF, JPG or PNG, max 3 MB each.</small></div>
        </div>
        <h3 className="gtitle"><span className="n">A</span>Every investor</h3>
        <div className="docs">{DOCS_EVERY.map(card)}</div>
        <div className="group">
          <h3 className="gtitle"><span className="n">B</span><span>{cat.title}</span></h3>
          <p className="catnote">Based on the category you picked in step 1. <a href="#" onClick={(e) => { e.preventDefault(); goStep(1); }}>Change</a></p>
          <div className="docs">{B.map(card)}</div>
        </div>
        {actions(2)}
      </div>
    );
  }

  if (view === 3) {
    const have = new Map(files.map((f) => [f.docKey, f]));
    const b1Types = b1TypesFor(data.category);
    const sameOk = b2SameAllowed(data.b1?.type, data.category, data.b1?.soleJoint);
    const cur = data.b1?.currency || 'INR';
    body = (
      <div className="card">
        {bannerEl}
        <div className="group">
          <h3 className="gtitle"><span className="n">A</span>Account you&apos;ll pay from</h3>
          <div className="fields two">
            {select('b1.type', 'Type of account', b1Types, { req: true })}
            {text('b1.holder', 'Account holder name(s)', { req: true })}
            {seg('b1.soleJoint', 'Sole or joint', [{ key: 'Sole', label: 'Sole' }], { req: true })}
            <div className="f"><label htmlFor="f-b1.ifsc">IFSC / SWIFT / BIC / IBAN <i>*</i></label>
              <input id="f-b1.ifsc" className={errors['b1.ifsc'] ? 'bad' : undefined} value={data.b1?.ifsc || ''} onChange={(e) => set('b1.ifsc', e.target.value.toUpperCase())} onBlur={() => lookup('b1')} />
              <Err k="b1.ifsc" />{!errors['b1.ifsc'] && ifscName.b1 && IFSC_RE.test(data.b1?.ifsc || '') ? <span className="ok"><I id="check" />{ifscName.b1}</span> : null}</div>
            {text('b1.bank', 'Bank name and branch', { req: true })}
            {text('b1.account', 'Account number', { req: true, mode: 'numeric' })}
            {text('b1.country', 'Country of bank', { ph: 'India' })}
            {data.category === 'ind'
              ? <div className="f"><label htmlFor="f-b1.currency">Currency</label><input id="f-b1.currency" value="INR" readOnly disabled /></div>
              : text('b1.currency', 'Currency', { upper: true, ph: 'INR' })}
            {money('b1.amount', 'Amount to transfer', { prefix: cur === 'INR' ? '₹' : cur })}
            {select('b1.mode', 'Mode of transfer', b1ModesFor(data.category), { req: true })}
            {data.category === 'ind' ? null : data.b1?.mode === 'Other' ? text('b1.modeOther', 'Other mode of transfer', { req: true }) : <div className="f"><label htmlFor="f-b1.modeOther">Other mode of transfer</label><input id="f-b1.modeOther" placeholder="Only if you picked Other" disabled /></div>}
            <div className={`f full${errors['doc.bank1'] ? ' need' : ''}`}><span className="lbl">Bank statement <i>*</i></span>
              <DocCard def={DOC_BANK1} file={have.get('bank1')} token={p.token} onFiles={setFiles} onSession={sessionEnded} wide />
              <Err k="doc.bank1" /></div>
          </div>
        </div>
        <div className="group">
          <h3 className="gtitle"><span className="n">B</span>Account you&apos;ll receive into</h3>
          <label className="decl" style={{ marginBottom: 18, opacity: sameOk ? 1 : 0.6 }}>
            <input type="checkbox" checked={!!data.b2?.same} disabled={!sameOk && !data.b2?.same} onChange={(e) => set('b2.same', e.target.checked)} />
            <span><b>Same as the account above</b><p>{data.category === 'nri' ? 'Only possible for a sole NRO account.' : 'Only possible for a resident savings / current account.'}</p></span></label>
          <Err k="b2.same" />
          {data.b2?.same ? null : (
            <div className="fields two">
              {seg('b2.type', 'Type of account', b2TypesFor(data.category).map((t) => ({ key: t, label: t })), { req: true })}
              {seg('b2.soleJoint', 'Sole or joint', [{ key: 'Sole', label: 'Sole' }], { req: true })}
              {text('b2.holder', 'Account holder name(s)', { req: true })}
              {text('b2.bank', 'Bank name and branch', { req: true })}
              <div className="f"><label htmlFor="f-b2.ifsc">IFSC <i>*</i></label>
                <input id="f-b2.ifsc" className={errors['b2.ifsc'] ? 'bad' : undefined} value={data.b2?.ifsc || ''} onChange={(e) => set('b2.ifsc', e.target.value.toUpperCase())} onBlur={() => lookup('b2')} />
                <Err k="b2.ifsc" />{!errors['b2.ifsc'] && ifscName.b2 && IFSC_RE.test(data.b2?.ifsc || '') ? <span className="ok"><I id="check" />{ifscName.b2}</span> : null}</div>
              {INCLUDE_RECEIVING_ACCOUNT_NUMBER ? text('b2.account', 'Account number', { req: true, mode: 'numeric' }) : null}
              <div className={`f full${errors['doc.bank2'] ? ' need' : ''}`}><span className="lbl">Bank statement <i>*</i></span>
                <DocCard def={DOC_BANK2} file={have.get('bank2')} token={p.token} onFiles={setFiles} onSession={sessionEnded} wide />
                <Err k="doc.bank2" /></div>
            </div>
          )}
        </div>
        {actions(3)}
      </div>
    );
  }

  if (view === 4) {
    body = (
      <div className="card">
        {bannerEl}
        <h2 className="h2">Please read and confirm</h2>
        <p className="sub">Tap each one to agree.</p>
        <div className="decls">{DECLARATIONS.map((x) => (
          <label key={x.key} className={`decl${errors[`decl.${x.key}`] ? ' bad' : ''}`}>
            <input type="checkbox" checked={!!data.decl?.[x.key]} onChange={(e) => set(`decl.${x.key}`, e.target.checked)} />
            <span><b>{x.title}</b><p>{x.text}</p></span></label>
        ))}</div>
        <div className="group">
          <div className="fields two">
            {text('place', 'Place', { req: true })}
            <div className="f"><label htmlFor="d-date">Date</label><input id="d-date" value={todayLabel()} readOnly /><span className="hint">Filled in when you submit.</span></div>
            {text('signName', 'Name of investor or authorised signatory', { req: true })}
            {select('capacity', 'Capacity / designation', CAPACITIES, { req: true })}
          </div>
        </div>
        {actions(4)}
      </div>
    );
  }

  if (view === 5) body = (
    <ReviewSign p={p} data={data} files={files} email={email} goStep={goStep} onSession={sessionEnded}
      onDone={(r) => { setDone(r); setView('done'); }} onError={(m, s) => (s && s !== 5 ? showOn(s as View, m) : setBanner(m))} banner={bannerEl} />
  );

  return (
    <>
      {header}
      <main className="wrap">{body ?? <div className="card center"><p className="sub" style={{ margin: 0 }}>Loading…</p></div>}</main>
      {saveToast}
      <footer className="wrap">Nanma Mall Thodupuzha LLP · Your details are used only for investor admission and KYC.</footer>
    </>
  );
}

/* ================= Welcome ================= */
function ReturnedNote({ note }: { note: string }) {
  return (
    <div className="returned" role="note">
      <I id="pen" />
      <div><b>Nanma Mall Thodupuzha LLP asked you to correct:</b>
        <p>{note}</p>
        <small>Everything you filled in and uploaded is already here. Change what&apos;s needed, then submit again from the last step.</small></div>
    </div>
  );
}

function Welcome({ p, onStart }: { p: Props; onStart: () => void }) {
  if (p.returned) return (
    <section>
      <div className="card">
        <h2 className="h2">Your KYC needs a few corrections</h2>
        <p className="sub">The LLP team checked your application{p.returned.reference ? <> (<b>{p.returned.reference}</b>)</> : null} and sent it back to you.</p>
        <ReturnedNote note={p.returned.note} />
        <div className="actions"><button type="button" className="btn primary block" onClick={onStart}>Correct my KYC <I id="arrow" /></button></div>
        <p className="saved"><I id="lock" />Link open until {p.openUntil}. This link is only for {p.name}. Please don&apos;t forward it.</p>
      </div>
    </section>
  );
  return (
    <section>
      <div className="card">
        <div className="facts">
          <div className="fact"><small>Invited by</small><b>Nanma Mall LLP</b></div>
          <div className="fact"><small>Takes about</small><b>15 minutes</b></div>
          <div className="fact"><small>Link open until</small><b className="tnum">{p.openUntil}</b></div>
        </div>
        <div className="wgrid"><div>
        <h2 className="h2">Keep these ready</h2>
        <p className="sub">Clear phone photos are fine. You can stop and come back with the same link.</p>
        <ul className="need">
          <li><span className="ico"><I id="id" /></span><span><b>PAN card and one ID</b><small>Passport, driving licence, voter ID or Aadhaar</small></span></li>
          <li><span className="ico"><I id="cam" /></span><span><b>A recent photo and your signature</b><small>Photo of you, and your signature on white paper</small></span></li>
          <li><span className="ico"><I id="bank" /></span><span><b>Bank statements</b><small>For the account you will pay from and receive into</small></span></li>
          <li><span className="ico"><I id="user" /></span><span><b>Nominee details</b><small>Name, relationship, PAN and ID proof</small></span></li>
        </ul></div>
        <div className="group">
          <h2 className="h2" style={{ marginBottom: 10 }}>What happens</h2>
          <ol className="steplist"><li>Confirm your email with a code</li><li>Fill in your details and upload documents</li><li>Check your answers and submit</li><li>Download your KYC PDF, print and sign it</li></ol>
        </div></div>
        <div className="actions"><button type="button" className="btn primary block" onClick={onStart}>Start my KYC <I id="arrow" /></button></div>
        <p className="saved"><I id="lock" />This link is only for {p.name}. Please don&apos;t forward it.</p>
      </div>
    </section>
  );
}

/* ================= Verify ================= */
function Verify({ p, onVerified, banner }: { p: Props; onVerified: () => void; banner: string }) {
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const sent = useRef(false);

  const send = useCallback(async () => {
    setErr(''); setSending(true);
    try { const r = await api<{ wait: number }>(`/api/i/${p.token}/otp`, 'POST', {}); setWait(r.wait); }
    catch (e) { setErr((e as Error).message); }
    finally { setSending(false); }
  }, [p.token]);
  useEffect(() => { if (!sent.current) { sent.current = true; send(); } }, [send]);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const verify = async (c = code) => {
    if (c.length !== 6) { setErr('Enter the 6-digit code.'); return; }
    setBusy(true); setErr('');
    try { await api(`/api/i/${p.token}/verify`, 'POST', { code: c }); onVerified(); }
    catch (e) { setErr((e as Error).message); setCode(''); setBusy(false); }
  };
  return (
    <section>
      <div className="card center">
        {banner ? <div className="banner" role="alert" style={{ textAlign: 'left' }}>{banner}</div> : null}
        <div className="mailicon"><I id="mail" /></div>
        <h2 className="h2">Check your email</h2>
        <p className="sub" style={{ margin: 0 }}>Enter the 6-digit code we sent to<br /><b style={{ color: 'var(--ink)' }}>{p.maskedEmail}</b></p>
        <OtpInput value={code} onChange={setCode} autoFocus onComplete={(c) => !busy && verify(c)} />
        {err ? <p className="ferr" role="alert" style={{ margin: '-10px 0 16px' }}>{err}</p> : null}
        <button type="button" className="btn primary block" onClick={() => verify()} disabled={busy} aria-busy={busy}>{busy ? 'Checking…' : 'Verify and continue'}</button>
        <p style={{ margin: '18px 0 0', fontSize: 14, color: 'var(--muted)' }}>No code yet? {wait > 0
          ? <>Send again in <span className="tnum">{Math.floor(wait / 60)}:{String(wait % 60).padStart(2, '0')}</span></>
          : <button type="button" className="link" onClick={send} disabled={sending} aria-busy={sending}>{sending ? 'Sending…' : 'Send again'}</button>}</p>
        <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>The code works for 10 minutes. Check your spam folder too.</p>
      </div>
    </section>
  );
}

/* ================= Review & sign ================= */
function ReviewSign({ p, data, files, email, goStep, onDone, onError, onSession, banner }: {
  p: Props; data: KycData; files: UFile[]; email: string; goStep: (n: number) => Promise<void> | void; banner: React.ReactNode;
  onDone: (r: { reference: string; pages: number; size: number; firstName: string }) => void; onError: (m: string, step?: number) => void; onSession: () => void;
}) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [back, setBack] = useState(false);
  const confirm = useConfirm();

  const totalMb = useMemo(() => (files.reduce((a, f) => a + f.size, 0) / 1048576).toFixed(1), [files]);
  const relevant = docsFor(data).map((d) => d.key);
  const nFiles = files.filter((f) => relevant.includes(f.docKey)).length;
  const r2 = data.b2?.same ? data.b1 : data.b2;

  const submit = async () => {
    setErr('');
    const go = await confirm({
      title: 'Submit your application?',
      body: 'Your KYC form and documents go to Nanma Mall Thodupuzha LLP. You can’t change anything after this.',
      confirmLabel: 'Submit', cancelLabel: 'Check again',
    });
    if (!go) return;
    setBusy(true);
    try {
      const r = await api(`/api/i/${p.token}/submit`, 'POST', { method: 'manual' });
      onDone(r);
    } catch (e) {
      const x = e as Error & { status?: number; data?: { step?: number } };
      setBusy(false);
      if (x.status === 401) return onSession();
      if (x.data?.step && x.data.step !== 5) return onError(x.message, x.data.step);
      setErr(x.message);
    }
  };

  const sum = (title: string, step: number, rows: [string, React.ReactNode][]) => (
    <details>
      <summary><span className="ok"><I id="check" /></span>{title}<a className="edit" href="#" onClick={(e) => { e.preventDefault(); goStep(step); }}>Edit</a></summary>
      <dl>{rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}</dl>
    </details>
  );
  return (
    <section>
      <div className="card">
        {banner}
        <h2 className="h2">Check your answers</h2>
        <p className="sub">Tap a section to see it. You can&apos;t change anything after you submit.</p>
        <div className="review">
          {sum('Your details', 1, [['Name', data.name], ['Category', `${categoryLabel(data.category)}, ${residentialLabel(data.residentialStatus)}`], ['PAN', data.pan],
            ['Contribution', <span className="tnum" key="c">₹{indian(data.contribution)} · {data.pius} PIUs</span>], ['Nominee', data.nomineeName ? `${data.nomineeName}${data.nomineeRelation ? ` (${data.nomineeRelation})` : ''}` : '']])}
          {sum(`Documents · ${nFiles} files`, 2, [['Merged PDF', `${nFiles} files, ${totalMb} MB`]])}
          {sum('Bank accounts', 3, [['Pay from', `${data.b1?.bank || ''} ••${(data.b1?.account || '').slice(-4)}`], ['Receive into', `${r2?.bank || ''}${r2?.soleJoint ? ', ' + r2.soleJoint.toLowerCase() : ''}${data.b2?.same ? ' (same account)' : ''}`]])}
          {sum('Declarations', 4, [['Agreed', `All ${DECLARATIONS.length}`], ['Place', data.place], ['Signatory', `${data.signName || ''}${data.capacity ? ` (${data.capacity})` : ''}`]])}
        </div>
        {err ? <div className="banner" role="alert" style={{ marginTop: 18, marginBottom: 0 }}>{err}</div> : null}
        <div className="actions sticky">
          <button type="button" className="btn ghost" aria-label="Back" disabled={busy || back} aria-busy={back} onClick={async () => { setBack(true); try { await goStep(4); } finally { setBack(false); } }}><I id="back" /></button>
          <button type="button" className="btn primary" onClick={submit} disabled={busy || back} aria-busy={busy}>{busy ? 'Submitting… this can take a minute' : 'Submit application'}</button>
        </div>
      </div>
    </section>
  );
}

/* ================= Done ================= */
function Done({ token, done, first, maskedEmail }: { token: string; done: { reference: string; pages?: number; size?: number; firstName?: string }; first: string; maskedEmail: string }) {
  return (
    <section>
      <div className="card center" style={{ marginTop: 64 }}>
        <div className="burst"><I id="check" /></div>
        <h2 className="h2" style={{ fontSize: 22 }}>You&apos;re all done, {done.firstName || first}</h2>
        <p className="sub" style={{ margin: 0 }}>Nanma Mall Thodupuzha LLP has your application and documents.</p>
        <div className="ref"><small>Reference</small><b className="tnum">{done.reference}</b></div>
        <div className="pdfrow"><span className="pdf">PDF</span>
          <span className="t"><b>Your KYC form</b><small>{done.reference}.pdf{done.pages ? ` · ${done.pages} pages` : ''}</small></span>
          <DownloadButton className="btn primary sm" href={`/api/i/${token}/pdf`}><I id="download" />Download</DownloadButton></div>
        <div className="next">
          <h3 className="gtitle" style={{ margin: '0 0 10px' }}>What happens next</h3>
          <ul style={{ paddingLeft: 18, margin: 0 }}>
            <li>We&apos;ve emailed a confirmation to {maskedEmail}{done.size && done.size <= 8 * 1048576 ? ', with a copy of the PDF' : ''}.</li>
            <li>The LLP team checks your documents, usually within 5 working days.</li>
            <li>You&apos;ll hear from them by email if anything else is needed.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
