import 'server-only';
import { NextResponse } from 'next/server';
import { db } from './db';
import { currentAdmin } from './session';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const fail = (status: number, message: string) => { throw new HttpError(status, message); };
export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;
export function route<C>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      await db();
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  };
}

export async function requireAdmin() {
  const a = await currentAdmin();
  if (!a) fail(401, 'Please sign in again.');
  return a!;
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { fail(400, 'Bad request'); return {} as T; }
}

const s = (v: unknown, max = 300) => (typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F]/g, (c) => (c === '\n' ? '\n' : ' ')).trim().slice(0, max) : undefined);
export const str = s;
