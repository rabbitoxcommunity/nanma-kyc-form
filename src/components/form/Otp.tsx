'use client';
import { useRef } from 'react';

/** Six single-digit boxes. Supports typing, backspace and pasting the whole code. */
export function OtpInput({ value, onChange, className = 'otp', autoFocus, onComplete }: {
  value: string; onChange: (v: string) => void; className?: string; autoFocus?: boolean; onComplete?: (v: string) => void;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');
  const set = (v: string) => { const c = v.replace(/\D/g, '').slice(0, 6); onChange(c); if (c.length === 6) onComplete?.(c); };
  return (
    <div className={className}>
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={6}
          aria-label={`Digit ${i + 1}`} value={d} autoFocus={autoFocus && i === 0}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '');
            if (v.length > 1) { set(v); refs.current[Math.min(5, v.length - 1)]?.focus(); return; }
            const next = digits.slice(); next[i] = v; set(next.join(''));
            if (v && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !d && i > 0) refs.current[i - 1]?.focus(); }}
          onPaste={(e) => { e.preventDefault(); const v = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6); set(v); refs.current[Math.min(5, v.length)]?.focus(); }}
        />
      ))}
    </div>
  );
}
