'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { I } from '@/components/Icons';
import { api } from '@/lib/client';

export default function LoginForm() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr('');
    try {
      await api('/api/admin/login', 'POST', { email: f.get('email'), password: f.get('password'), remember: f.get('remember') === 'on' });
      router.replace('/admin');
      router.refresh();
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  };
  return (
    <form className="auth-card" onSubmit={submit}>
      <h1>Sign in</h1>
      <p className="auth-sub">Use your LLP admin account.</p>
      <div className="f"><label htmlFor="a-email">Email</label><input id="a-email" name="email" type="email" autoComplete="username" required /></div>
      <div className="f"><label htmlFor="a-pass">Password</label>
        <div className="pw"><input id="a-pass" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required />
          <button type="button" className="pwbtn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><I id="eye" /></button></div></div>
      <label className="remember"><input type="checkbox" name="remember" defaultChecked />Keep me signed in on this device</label>
      {err ? <p className="form-err" role="alert">{err}</p> : null}
      <button className="btn primary full" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}
