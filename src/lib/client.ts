'use client';
/** JSON fetch helper for the browser. Throws an Error with the server's message. */
export async function api<T = any>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data.error || 'Something went wrong. Please try again.') as Error & { status: number; data: any };
    e.status = r.status;
    e.data = data;
    throw e;
  }
  return data as T;
}
