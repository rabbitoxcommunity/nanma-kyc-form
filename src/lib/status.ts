export type Status = 'done' | 'ret' | 'prog' | 'sent' | 'exp' | 'rev';

export function statusOf(i: { submittedAt?: Date | null; revokedAt?: Date | null; expiresAt: Date; emailVerifiedAt?: Date | null; returnedAt?: Date | null }): Status {
  if (i.submittedAt) return 'done';
  if (i.revokedAt) return 'rev';
  if (new Date(i.expiresAt).getTime() < Date.now()) return 'exp';
  if (i.returnedAt) return 'ret';
  if (i.emailVerifiedAt) return 'prog';
  return 'sent';
}

export const STATUS_LABEL: Record<Status, [string, string]> = {
  done: ['b-done', 'Submitted'],
  ret: ['b-ret', 'Returned'],
  prog: ['b-prog', 'In progress'],
  sent: ['b-sent', 'Link sent'],
  exp: ['b-exp', 'Expired'],
  rev: ['b-exp', 'Revoked'],
};
export const STATUS_TINT: Record<Status, [string, string]> = {
  done: ['#EAF0FC', '#1446AE'],
  ret: ['#f3ecfb', '#7a3fb8'],
  prog: ['#fdf3e2', '#c9811a'],
  sent: ['#EEF0F5', '#5B6478'],
  exp: ['#fcebea', '#cf4038'],
  rev: ['#fcebea', '#cf4038'],
};

export const STEPS = ['Your details', 'Documents', 'Bank accounts', 'Declarations', 'Review & submit'];

/** "5 days left", "Closed", "4 days ago". */
export function leftLabel(i: Parameters<typeof statusOf>[0]) {
  const s = statusOf(i);
  if (s === 'done') return 'Closed';
  if (s === 'rev') return 'Revoked';
  const ms = new Date(i.expiresAt).getTime() - Date.now();
  if (ms < 0) { const ago = Math.ceil(-ms / 86400000); return ago <= 1 ? 'Yesterday' : `${ago} days ago`; }
  const days = Math.floor(ms / 86400000);
  const hours = Math.ceil(ms / 3600000);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} left`;
  return `${days} day${days === 1 ? '' : 's'} left`;
}
