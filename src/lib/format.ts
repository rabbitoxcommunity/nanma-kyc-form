// Formatting shared by server and client. All dates show in India time.
export const TZ = 'Asia/Kolkata';
export const IST_OFFSET = '+05:30';

const d = (x: Date | string | number) => (x instanceof Date ? x : new Date(x));
export const fmtDate = (x?: Date | string | null) =>
  x ? d(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }) : '—';
export const fmtShort = (x: Date | string) => d(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: TZ });
export const fmtTime = (x: Date | string) =>
  d(x).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
export const fmtDateTime = (x?: Date | string | null) => (x ? `${fmtDate(x)}, ${fmtTime(x)}` : '—');
export const fmtLongToday = () =>
  new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });

/** "Today, 11:05 AM", "Yesterday, 5:40 PM", or "25 Nov, 11:59 PM". */
export function fmtRelative(x: Date | string) {
  const key = (t: Date) => t.toLocaleDateString('en-CA', { timeZone: TZ });
  const t = d(x), now = new Date(), y = new Date(now.getTime() - 86400000);
  const day = key(t) === key(now) ? 'Today' : key(t) === key(y) ? 'Yesterday' : fmtShort(t);
  return `${day}, ${fmtTime(t)}`;
}

/** IST calendar date as yyyy-mm-dd. */
export const istDateInput = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: TZ });

export const inr = (n?: number | string | null) => {
  const v = Number(n);
  return Number.isFinite(v) && n !== '' && n != null ? '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '—';
};
export function crore(n: number) {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(1)} Cr`;
  if (n >= 1e6) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1).replace(/\.0$/, '')} L`;
  return inr(n);
}
export const mb = (bytes?: number | null) => ((bytes || 0) < 1048576 ? `${Math.max(1, Math.round((bytes || 0) / 1024))} KB` : `${((bytes || 0) / 1048576).toFixed(1)} MB`);

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function two(n: number) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''); }
function three(n: number) { const h = Math.floor(n / 100), r = n % 100; return [h ? ONES[h] + ' hundred' : '', r ? two(r) : ''].filter(Boolean).join(' and '); }
/** 2500000 -> "Twenty-five lakh rupees" (Indian numbering). */
export function rupeesInWords(n: number) {
  n = Math.floor(n);
  if (!(n > 0)) return '';
  if (n >= 1e12) return '';
  const parts: string[] = [];
  const cr = Math.floor(n / 1e7); n %= 1e7;
  const lk = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1e3); n %= 1e3;
  if (cr) parts.push((cr >= 1000 ? rupeesInWords(cr).replace(/ rupees$/, '') : cr >= 100 ? three(cr) : two(cr)) + ' crore');
  if (lk) parts.push(two(lk) + ' lakh');
  if (th) parts.push(two(th) + ' thousand');
  if (n) parts.push(three(n));
  const s = parts.join(' ') + ' rupees';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const initials = (n: string) =>
  n.replace(/\(.*\)/, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export function maskEmail(e: string) {
  const [u, dom] = e.split('@');
  return `${u.slice(0, 2)}•••••@${dom}`;
}
export const firstName = (n: string) => n.trim().split(/\s+/)[0];

/** "today", "yesterday" or "on 25 Nov". */
export function relDay(x: Date | string) {
  const r = fmtRelative(x).split(',')[0];
  return r === 'Today' || r === 'Yesterday' ? r.toLowerCase() : `on ${r}`;
}
