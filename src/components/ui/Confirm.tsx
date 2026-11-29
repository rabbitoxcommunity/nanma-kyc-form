'use client';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';

export type ConfirmOptions = {
  title: string;
  body?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger = red button, for things that can't easily be undone. */
  tone?: 'primary' | 'danger';
  /** Runs while the dialog stays open with a spinner on the confirm button. Handle errors inside it. */
  action?: () => Promise<unknown>;
};
type Ask = (o: ConfirmOptions) => Promise<boolean>;

const Ctx = createContext<Ask>(async () => true);
/** `if (await confirm({ title: 'Sign out?' })) …`, or pass `action` to keep the dialog open until it finishes. */
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [o, setO] = useState<ConfirmOptions | null>(null);
  const [busy, setBusy] = useState(false);
  const done = useRef<(v: boolean) => void>(undefined);
  const back = useRef<HTMLElement | null>(null);
  const cancelBtn = useRef<HTMLButtonElement>(null);
  const okBtn = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();

  const ask = useCallback<Ask>((opts) => {
    back.current = document.activeElement as HTMLElement | null;
    setO(opts);
    return new Promise<boolean>((r) => { done.current = r; });
  }, []);

  const finish = useCallback((v: boolean) => {
    setO(null); setBusy(false);
    done.current?.(v); done.current = undefined;
    back.current?.focus?.();
  }, []);

  const ok = async () => {
    if (!o?.action) return finish(true);
    setBusy(true);
    try { await o.action(); finish(true); } catch { finish(false); }
  };

  useEffect(() => {
    if (!o) return;
    // Danger dialogs start on Cancel so Enter doesn't do the risky thing by accident.
    (o.tone === 'danger' ? cancelBtn : okBtn).current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) finish(false);
      if (e.key === 'Tab') { // keep focus on the two buttons
        const a = cancelBtn.current, b = okBtn.current;
        if (!a || !b) return;
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
        else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; };
  }, [o, busy, finish]);

  return (
    <Ctx.Provider value={ask}>
      {children}
      {o ? (
        <div className="cmodal" onMouseDown={(e) => e.target === e.currentTarget && !busy && finish(false)}>
          <div className={`cbox${o.tone === 'danger' ? ' danger' : ''}`} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={o.body ? bodyId : undefined}>
            <span className="cico" aria-hidden="true">{o.tone === 'danger'
              ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></svg>
              : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>}</span>
            <h2 id={titleId}>{o.title}</h2>
            {o.body ? <div id={bodyId} className="cbody">{o.body}</div> : null}
            <div className="cact">
              <button ref={cancelBtn} type="button" className="btn ghost" onClick={() => finish(false)} disabled={busy}>{o.cancelLabel || 'Cancel'}</button>
              <button ref={okBtn} type="button" className={`btn ${o.tone === 'danger' ? 'danger' : 'primary'}`} onClick={ok} disabled={busy} aria-busy={busy}>{o.confirmLabel || 'Confirm'}</button>
            </div>
          </div>
        </div>
      ) : null}
    </Ctx.Provider>
  );
}
