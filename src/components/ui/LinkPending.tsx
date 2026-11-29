'use client';
import { useLinkStatus } from 'next/link';

/** Put inside a button-styled <Link>: shows the spinner while the next page loads. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="spin" aria-hidden="true" /> : null;
}
