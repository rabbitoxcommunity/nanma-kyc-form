'use client';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';

export type SignPadHandle = { isEmpty: () => boolean; toPng: () => string; clear: () => void };

/** Finger, stylus or mouse signature pad from the design. Exports a trimmed PNG. */
export const SignPad = forwardRef<SignPadHandle>(function SignPad(_, ref) {
  const cv = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<[number, number][][]>([]);
  const down = useRef(false);

  const setup = useCallback(() => {
    const c = cv.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    if (!r.width) return;
    const d = window.devicePixelRatio || 1;
    c.width = r.width * d; c.height = r.height * d;
    const x = c.getContext('2d')!;
    x.setTransform(d, 0, 0, d, 0, 0);
    x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#183c64';
    for (const s of strokes.current) { x.beginPath(); s.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); }
  }, []);

  useEffect(() => {
    setup();
    const ro = new ResizeObserver(setup);
    if (cv.current) ro.observe(cv.current);
    return () => ro.disconnect();
  }, [setup]);

  const pos = (e: React.PointerEvent): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  useImperativeHandle(ref, () => ({
    isEmpty: () => strokes.current.reduce((a, s) => a + s.length, 0) < 8,
    clear: () => { strokes.current = []; setup(); },
    toPng: () => {
      const pts = strokes.current.flat();
      const minX = Math.min(...pts.map((p) => p[0])) - 8, maxX = Math.max(...pts.map((p) => p[0])) + 8;
      const minY = Math.min(...pts.map((p) => p[1])) - 8, maxY = Math.max(...pts.map((p) => p[1])) + 8;
      const k = 3, w = Math.max(40, maxX - minX), h = Math.max(30, maxY - minY);
      const out = document.createElement('canvas');
      out.width = Math.round(w * k); out.height = Math.round(h * k);
      const x = out.getContext('2d')!;
      x.scale(k, k); x.translate(-minX, -minY);
      x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#183c64';
      for (const s of strokes.current) { x.beginPath(); s.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); if (s.length === 1) x.lineTo(s[0][0] + 0.1, s[0][1]); x.stroke(); }
      return out.toDataURL('image/png');
    },
  }), [setup]);

  return (
    <div className="pad">
      <canvas ref={cv} aria-label="Signature pad"
        onPointerDown={(e) => { down.current = true; cv.current!.setPointerCapture(e.pointerId); strokes.current.push([pos(e)]); }}
        onPointerMove={(e) => {
          if (!down.current) return;
          const s = strokes.current[strokes.current.length - 1], p = pos(e), l = s[s.length - 1];
          const x = cv.current!.getContext('2d')!;
          x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(p[0], p[1]); x.stroke();
          s.push(p);
        }}
        onPointerUp={() => (down.current = false)} onPointerCancel={() => (down.current = false)} />
      <span className="x">×</span><span className="base" />
      <button className="btn ghost sm clr" type="button" onClick={() => { strokes.current = []; setup(); }}>Clear</button>
    </div>
  );
});

/** Renders a typed name in the script font as a PNG, for the PDF. */
export async function typedToPng(name: string) {
  try { await document.fonts.load('600 96px "Dancing Script"'); } catch { /* fall back */ }
  const c = document.createElement('canvas');
  const x = c.getContext('2d')!;
  x.font = '600 96px "Dancing Script", "Brush Script MT", cursive';
  const w = Math.ceil(x.measureText(name).width) + 40;
  c.width = Math.min(2400, Math.max(200, w)); c.height = 160;
  x.font = '600 96px "Dancing Script", "Brush Script MT", cursive';
  x.fillStyle = '#183c64'; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.fillText(name, c.width / 2, 84, c.width - 20);
  return c.toDataURL('image/png');
}
