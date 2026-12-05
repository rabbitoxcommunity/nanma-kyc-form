'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { I } from '@/components/Icons';
import { api } from '@/lib/client';
import { useToast } from '@/components/cms/Toast';

export function Tabs({ tabs }: { tabs: [string, string, React.ReactNode][] }) {
  const [on, setOn] = useState(tabs[0][0]);
  return (
    <>
      <div className="seg" role="tablist">{tabs.map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={on === k} className={on === k ? 'on' : ''} onClick={() => setOn(k)}>{l}</button>
      ))}</div>
      <div className="panes">{tabs.map(([k, , c]) => <div key={k} hidden={on !== k}>{c}</div>)}</div>
    </>
  );
}

export function NoteBox({ id, initial }: { id: string; initial: string }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const toast = useToast();
  const save = async () => {
    if (v === saved) return;
    try { await api(`/api/admin/invites/${id}/action`, 'POST', { action: 'note', note: v }); setSaved(v); toast('Note saved'); }
    catch (e) { toast((e as Error).message, 'error'); }
  };
  return <div className="f"><textarea aria-label="Internal note" placeholder="Only the LLP team sees this" value={v} onChange={(e) => setV(e.target.value)} onBlur={save} /></div>;
}

export function AskDocs({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const send = async () => {
    setBusy(true);
    try { const r = await api<{ message: string }>(`/api/admin/invites/${id}/action`, 'POST', { action: 'askdocs', message: msg }); toast(r.message); setOpen(false); setMsg(''); }
    catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };
  return (
    <>
      <button className="btn ghost" type="button" onClick={() => setOpen(true)}><I id="mail" />Ask for documents</button>
      {open ? (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Ask for documents" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="card pad">
            <h3 className="gtitle"><span className="n"><I id="mail" /></span>Ask {name} for documents</h3>
            <div className="f"><label htmlFor="ask">What should they send?</label>
              <textarea id="ask" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="For example: please send a clearer copy of your passport's address page." autoFocus /></div>
            <div className="actions"><button className="btn primary" type="button" disabled={busy || !msg.trim()} aria-busy={busy} onClick={send}><I id="send" />Send email</button>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Sends a submitted form back to the investor to correct, with a note saying what is wrong. */
export function ReturnForm({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const send = async () => {
    setBusy(true);
    try {
      const r = await api<{ message: string }>(`/api/admin/invites/${id}/action`, 'POST', { action: 'return', message: msg });
      toast(r.message); setOpen(false); setMsg(''); router.refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };
  return (
    <>
      <button className="btn ghost" type="button" onClick={() => setOpen(true)}><I id="back" />Return for correction</button>
      {open ? (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Return for correction" onClick={(e) => e.target === e.currentTarget && !busy && setOpen(false)}>
          <div className="card pad">
            <h3 className="gtitle"><span className="n"><I id="back" /></span>Return to {name} for correction</h3>
            <p className="muted" style={{ margin: '0 0 14px', fontSize: 13.5 }}>We&apos;ll email {name} a new link with your note. Their form opens with everything they filled in and uploaded, so they only change what&apos;s wrong and submit again. The current PDF stays here until then.</p>
            <div className="f"><label htmlFor="ret">What should they correct?</label>
              <textarea id="ret" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="For example: the PAN number doesn't match your PAN card. Please check it, and upload a clearer copy of the card." autoFocus /></div>
            <div className="actions"><button className="btn primary" type="button" disabled={busy || !msg.trim()} aria-busy={busy} onClick={send}><I id="send" />Return and email</button>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div>
          </div>
        </div>
      ) : null}
    </>
  );
}
