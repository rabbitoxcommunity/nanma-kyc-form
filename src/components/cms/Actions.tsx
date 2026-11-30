'use client';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { useConfirm, type ConfirmOptions } from '@/components/ui/Confirm';
import { useToast } from './Toast';

type Action = 'verify' | 'unverify' | 'remind' | 'resend' | 'extend' | 'revoke' | 'resetdevice';

/** What the confirmation dialog says for each investor action. */
const COPY = (a: Action, who: string): Omit<ConfirmOptions, 'action'> => {
  switch (a) {
    case 'verify': return { title: `Mark ${who} as verified?`, body: 'This records that the LLP team has checked their application and documents. You can undo it later.', confirmLabel: 'Mark verified' };
    case 'unverify': return { title: 'Remove verification?', tone: 'danger', body: <><b>{who}</b> will show as submitted but not verified.</>, confirmLabel: 'Remove' };
    case 'remind': return { title: `Send a reminder to ${who}?`, body: 'We’ll email them a fresh link. Their previous link stops working, but everything they’ve filled in stays saved.', confirmLabel: 'Send reminder' };
    case 'resend': return { title: `Send a new link to ${who}?`, body: 'We’ll email them a fresh link. Their previous link stops working, but everything they’ve filled in stays saved.', confirmLabel: 'Send link' };
    case 'extend': return { title: 'Extend the link by 7 days?', body: <><b>{who}</b>’s link stays open 7 days longer. No email is sent.</>, confirmLabel: 'Extend' };
    case 'resetdevice': return { title: `Reset ${who}’s device?`, body: <>The link is locked to the device where <b>{who}</b> first verified. After a reset, it locks to the next device that verifies with the email code. Their saved answers stay.</>, confirmLabel: 'Reset device' };
    case 'revoke': return { title: `Revoke ${who}’s link?`, tone: 'danger', body: 'The link stops working straight away and the investor slot is freed. You can send a new link later.', confirmLabel: 'Revoke link' };
  }
};

/** Asks for confirmation, posts the action for one investor, shows the result as a toast and refreshes the page data. */
export function ActionButton({ id, action, name, className = 'btn ghost sm', children }: {
  id: string; action: Action; name: string; className?: string; children: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const run = () => confirm({
    ...COPY(action, name),
    action: async () => {
      try {
        const r = await api<{ message: string }>(`/api/admin/invites/${id}/action`, 'POST', { action });
        toast(r.message);
        router.refresh();
      } catch (e) { toast((e as Error).message, 'error'); }
    },
  });
  return <button type="button" className={className} onClick={run}>{children}</button>;
}
