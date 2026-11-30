'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { I } from '../Icons';

export type ToastKind = 'success' | 'error' | 'info';
type Show = (message: string, kind?: ToastKind) => void;
type T = { id: number; message: string; kind: ToastKind; leaving?: boolean };

const Ctx = createContext<Show>(() => {});
/** `toast('Saved')` for success, `toast(err.message, 'error')` for failures. */
export const useToast = () => useContext(Ctx);

const LIFE: Record<ToastKind, number> = { success: 3500, info: 3500, error: 6000 };
const TITLE: Record<ToastKind, string> = { success: 'Done', info: 'Note', error: "Something's wrong" };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<T[]>([]);
  const next = useRef(0);

  const close = useCallback((id: number) => {
    setList((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 200);
  }, []);
  const show = useCallback<Show>((message, kind = 'success') => {
    const id = ++next.current;
    // Keep at most three on screen; the newest goes on top.
    setList((l) => [{ id, message, kind }, ...l].slice(0, 3));
  }, []);

  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {list.map((t) => <Toast key={t.id} t={t} onClose={() => close(t.id)} />)}
      </div>
    </Ctx.Provider>
  );
}

function Toast({ t, onClose }: { t: T; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(LIFE[t.kind]);
  const started = useRef(0);
  useEffect(() => {
    if (paused || t.leaving) return;
    started.current = Date.now();
    const h = setTimeout(onClose, left.current);
    return () => { clearTimeout(h); left.current -= Date.now() - started.current; };
  }, [paused, t.leaving, onClose]);

  return (
    <div className={`toast t-${t.kind}${t.leaving ? ' out' : ''}${paused ? ' paused' : ''}`} role={t.kind === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <span className="tico">{t.kind === 'error'
        ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 7v6M12 17h.01" /></svg>
        : <I id={t.kind === 'info' ? 'bell' : 'check'} />}</span>
      <span className="tmsg"><b>{TITLE[t.kind]}</b>{t.message}</span>
      <button type="button" className="tx" aria-label="Dismiss" onClick={onClose}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      <i className="tbar" style={{ animationDuration: `${LIFE[t.kind]}ms` }} />
    </div>
  );
}
