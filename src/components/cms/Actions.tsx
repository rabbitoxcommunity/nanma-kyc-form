'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { useToast } from './Toast';

/** Posts an action for one investor, shows the result as a toast and refreshes the page data. */
export function ActionButton({ id, action, className = 'btn ghost sm', children, confirm: ask, payload }: {
  id: string; action: string; className?: string; children: React.ReactNode; confirm?: string; payload?: Record<string, unknown>;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const run = async () => {
    if (ask && !sure) { setSure(true); setTimeout(() => setSure(false), 4000); return; }
    setBusy(true);
    try {
      const r = await api<{ message: string }>(`/api/admin/invites/${id}/action`, 'POST', { action, ...payload });
      toast(r.message);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally { setBusy(false); setSure(false); }
  };
  return <button type="button" className={className} onClick={run} disabled={busy} aria-busy={busy}>{sure ? ask : children}</button>;
}
