'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { I } from '@/components/Icons';
import { api } from '@/lib/client';
import { useToast } from '@/components/cms/Toast';
import { CATEGORIES } from '@/lib/form-config';
import { istDateInput } from '@/lib/format';
import { Select } from '@/components/ui/Select';
import { LinkPending } from '@/components/ui/LinkPending';

const plus = (days: number) => istDateInput(new Date(Date.now() + days * 86400_000));
const nice = (date: string, time: string) => {
  const d = new Date(`${date}T${time}:00+05:30`);
  if (isNaN(+d)) return '';
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`;
};

export default function InviteForm({ used, max, defaultDays }: { used: number; max: number; defaultDays: number }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState('');
  const [v, setV] = useState<string>(String(defaultDays));
  const [date, setDate] = useState(plus(defaultDays));
  const [time, setTime] = useState('23:59');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');
  const linkRef = useRef<HTMLDivElement>(null);
  // Bring the new link into view at the top of the form.
  useEffect(() => { if (link) linkRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [link]);
  const left = Math.max(0, max - used);
  const C = 2 * Math.PI * 34;

  const pick = (x: string) => { setV(x); if (x !== 'custom') { setDate(plus(Number(x))); setTime('23:59'); } };
  const closes = useMemo(() => nice(date, time), [date, time]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr(''); setLink(null);
    try {
      const r = await api<{ link: string | null; error?: string }>('/api/admin/invites', 'POST', {
        name: f.get('name'), email: f.get('email'), mobile: f.get('mobile'), category: f.get('category'), date, time,
      });
      if (r.link) { setLink(r.link); setSentTo(String(f.get('email') || '')); toast('Link created and emailed to the investor'); }
      else setErr(r.error || 'Link created, but the email failed.');
      router.refresh();
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link!); toast('Link copied'); } catch { toast('Select the link to copy it', 'info'); }
  };

  return (
    <div className="two-col">
      <form className="card pad" onSubmit={submit}>
        {link ? (
          <div className="linkdone" ref={linkRef} role="status">
            <p><I id="check" /><span><b>Link created</b>{sentTo ? <> and emailed to {sentTo}</> : null}</span></p>
            <div className="linkbox"><code>{link}</code><button type="button" className="btn ghost sm" onClick={copy}><I id="copy" />Copy</button></div>
          </div>
        ) : null}
        <div>
          <h3 className="gtitle"><span className="n"><I id="user" /></span>Investor</h3>
          <div className="fields">
            <div className="f"><label htmlFor="c-name">Investor or entity name <i>*</i></label><input id="c-name" name="name" required value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="f"><label htmlFor="c-email">Email <i>*</i></label><input id="c-email" name="email" type="email" required /><span className="hint">The link and every OTP go here.</span></div>
            <div className="f"><label htmlFor="c-mob">Mobile number <i>*</i></label><input id="c-mob" name="mobile" type="tel" inputMode="tel" autoComplete="tel" required /><span className="hint">Include the country code, for example +91 98765 43210.</span></div>
            <div className="f"><label htmlFor="c-cat">Category</label><Select id="c-cat" name="category" defaultValue="" height={48}
              options={[{ value: '', label: 'Let investor choose' }, ...CATEGORIES.map((c) => ({ value: c.key, label: c.label }))]} /></div>
          </div>
        </div>
        <div className="group">
          <h3 className="gtitle"><span className="n"><I id="cal" /></span>Link validity</h3>
          <div className="tags">{['3', '7', '15', '30', 'custom'].map((x) => (
            <label className="tag" key={x}><input type="radio" name="v" checked={v === x} onChange={() => pick(x)} />{x === 'custom' ? 'Custom' : `${x} days`}</label>
          ))}</div>
          <div className="fields" style={{ marginTop: 16 }}>
            <div className="f"><label htmlFor="c-date">Expires on</label><input id="c-date" type="date" value={date} min={plus(0)} onChange={(e) => { setDate(e.target.value); setV('custom'); }} required /></div>
            <div className="f"><label htmlFor="c-time">At</label><input id="c-time" type="time" value={time} onChange={(e) => { setTime(e.target.value); setV('custom'); }} required /><span className="hint">India time (IST)</span></div>
          </div>
          <div className="note"><I id="lock" /><span>Works for one investor only. It&apos;s locked to this email, asks for a fresh OTP on every visit, and closes once the form is submitted.</span></div>
        </div>
        {err ? <p className="form-err" style={{ marginTop: 18 }} role="alert">{err}</p> : null}
        <div className="actions">
          <button className="btn primary" type="submit" disabled={busy || left === 0} aria-busy={busy}><I id="send" />{busy ? 'Sending…' : 'Create and send link'}</button>
          <Link className="btn ghost" href="/admin/investors"><LinkPending />Cancel</Link>
        </div>
      </form>
      <div className="stack">
        <div className="card pad">
          <h3 className="gtitle" style={{ marginBottom: 14 }}>Investor slots</h3>
          <div className="slotring">
            <svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="34" fill="none" stroke="#E1E7F1" strokeWidth="9" /><circle cx="42" cy="42" r="34" fill="none" stroke="#1A58D3" strokeWidth="9" strokeLinecap="round" strokeDasharray={C.toFixed(1)} strokeDashoffset={(C * (1 - Math.min(1, used / Math.max(1, max)))).toFixed(1)} transform="rotate(-90 42 42)" /></svg>
            <div><b className="tnum">{left} left</b><small>{used} of {max} used. Change the total in <Link href="/admin/settings" style={{ color: 'var(--accent-deep)', fontWeight: 700 }}>Settings</Link>.</small></div>
          </div>
        </div>
        <div className="card pad">
          <h3 className="gtitle" style={{ marginBottom: 14 }}>Email the investor gets</h3>
          <div className="mail">
            <div className="mh"><svg><use href="#logo" /></svg>Nanma Mall Thodupuzha LLP</div>
            <div className="mb"><p><b style={{ color: 'var(--ink)' }}>Complete your investor KYC</b></p>
              <p>Dear {name || 'investor'}, you&apos;ve been invited to submit your KYC as a proposed investor partner. Open your private link and confirm with the code we email you.</p>
              <span className="cta">Start my KYC</span>
              <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--muted)' }}>Open until {closes}. Only for you.</p></div>
          </div>
        </div>
      </div>
    </div>
  );
}
