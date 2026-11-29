'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { I } from '@/components/Icons';
import { api } from '@/lib/client';
import { useToast } from '@/components/cms/Toast';

type S = { maxInvestors: number; defaultValidityDays: number; signDrawn: boolean; signTyped: boolean };

export function SettingsForm({ initial, used }: { initial: S; used: number }) {
  const [s, setS] = useState(initial);
  const [hint, setHint] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const toggle = (k: 'signDrawn' | 'signTyped') => {
    const next = { ...s, [k]: !s[k] };
    if (!next.signDrawn && !next.signTyped) { setHint(true); return; }
    setS(next);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api('/api/admin/settings', 'PUT', s); toast('Settings saved'); router.refresh(); }
    catch (x) { toast((x as Error).message); }
  };
  return (
    <form className="stack" id="settingsForm" onSubmit={save}>
      <div className="card pad">
        <h3 className="gtitle"><span className="n"><I id="link" /></span>Invite links</h3>
        <div className="setrow"><div className="t"><b>Maximum investors</b><small>Total single-use links the LLP can send. {used} used.</small></div>
          <input type="number" min={1} max={10000} value={s.maxInvestors} onChange={(e) => setS({ ...s, maxInvestors: Number(e.target.value) })} aria-label="Maximum investors" /></div>
        <div className="setrow"><div className="t"><b>Default link validity</b><small>You can still change it on each link.</small></div>
          <select value={s.defaultValidityDays} onChange={(e) => setS({ ...s, defaultValidityDays: Number(e.target.value) })} aria-label="Default link validity">
            {[3, 7, 15, 30].map((d) => <option key={d} value={d}>{d} days</option>)}</select></div>
      </div>
      <div className="card pad">
        <h3 className="gtitle"><span className="n"><I id="pen" /></span>Signature</h3>
        <div className="setrow"><div className="t"><b>Drawn e-signature</b><small>Investor signs with a finger, stylus or mouse.</small></div>
          <label className="toggle"><input type="checkbox" checked={s.signDrawn} onChange={() => toggle('signDrawn')} aria-label="Drawn e-signature" /><span /></label></div>
        <div className="setrow"><div className="t"><b>Typed name with OTP</b><small>Investor types their name and confirms with a new email code.</small></div>
          <label className="toggle"><input type="checkbox" checked={s.signTyped} onChange={() => toggle('signTyped')} aria-label="Typed name with OTP" /><span /></label></div>
        <p className="hint" style={{ margin: '12px 0 0', fontSize: 12.5, color: hint ? 'var(--accent-deep)' : 'var(--muted)' }}>
          {hint ? 'At least one signing method must stay on.' : s.signDrawn && s.signTyped ? 'Both on: the investor chooses. Keep at least one on.' : 'Only this method is offered to investors. Keep at least one on.'}</p>
      </div>
      <button type="submit" hidden>Save</button>
    </form>
  );
}

export function PasswordForm() {
  const toast = useToast();
  const [err, setErr] = useState('');
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setErr('');
    try {
      await api('/api/admin/password', 'POST', { current: f.get('current'), next: f.get('next'), confirm: f.get('confirm') });
      form.reset();
      toast('Password updated');
    } catch (x) { setErr((x as Error).message); }
  };
  return (
    <form className="card pad" onSubmit={submit}>
      <h3 className="gtitle"><span className="n"><I id="lock" /></span>Change password</h3>
      <div className="f" style={{ marginBottom: 16 }}><label htmlFor="s-cur">Current password</label><input id="s-cur" name="current" type="password" autoComplete="current-password" required /></div>
      <div className="f" style={{ marginBottom: 16 }}><label htmlFor="s-new">New password</label><input id="s-new" name="next" type="password" autoComplete="new-password" minLength={8} required /><span className="hint">At least 8 characters.</span></div>
      <div className="f"><label htmlFor="s-new2">Confirm new password</label><input id="s-new2" name="confirm" type="password" autoComplete="new-password" required /></div>
      {err ? <p className="form-err" style={{ marginTop: 16 }} role="alert">{err}</p> : null}
      <div className="actions"><button className="btn primary" type="submit" style={{ width: '100%' }}>Update password</button></div>
    </form>
  );
}
