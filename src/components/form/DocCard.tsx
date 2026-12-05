'use client';
import { useRef, useState } from 'react';
import { I } from '../Icons';
import type { DocDef } from '@/lib/form-config';
import { prepareFile, upload } from './image';

export type UFile = { id: string; docKey: string; name: string; size: number; mime: string };
const mb = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);

export function DocCard({ def, file, token, onFiles, onSession, wide }: {
  def: DocDef; file?: UFile; token: string; onFiles: (f: UFile[]) => void; onSession: () => void; wide?: boolean;
}) {
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ name: string; p: number } | null>(null);
  const [err, setErr] = useState<{ name: string; size?: number; msg: string } | null>(null);

  const go = async (f?: File | null) => {
    if (!f) return;
    setErr(null);
    setBusy({ name: f.name, p: 0 });
    try {
      const ready = await prepareFile(f);
      const form = new FormData();
      form.append('docKey', def.key);
      form.append('file', ready, ready.name);
      const r = await upload(`/api/i/${token}/files`, form, (p) => setBusy({ name: f.name, p }));
      onFiles(r.files);
    } catch (e) {
      if ((e as { status?: number }).status === 401) onSession();
      setErr({ name: f.name, size: f.size, msg: (e as Error).message });
    } finally {
      setBusy(null);
      if (cam.current) cam.current.value = '';
      if (pick.current) pick.current.value = '';
    }
  };

  const tpl = def.template ? (
    <a className="tpl" href={def.template.href} download aria-label={`${def.template.label} for ${def.label}`}><I id="download" />{def.template.label}</a>
  ) : null;

  const inputs = (
    <>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => go(e.target.files?.[0])} />
      <input ref={pick} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" hidden onChange={(e) => go(e.target.files?.[0])} />
    </>
  );
  const btns = (again = false) => (
    <div className="upbtns">
      <button type="button" className="iconbtn" aria-label={again ? `Take photo again for ${def.label}` : `Take photo of ${def.label}`} onClick={() => cam.current?.click()}><I id="cam" /></button>
      <button type="button" className="iconbtn" aria-label={again ? `Choose another file for ${def.label}` : `Choose file for ${def.label}`} onClick={() => pick.current?.click()}><I id="upload" /></button>
    </div>
  );

  if (busy) return (
    <div className="doc" style={wide ? { gridColumn: '1/-1' } : undefined}>{inputs}<div className="thumb"><I id="file" /></div>
      <div className="t"><b>{def.label}</b><small>Uploading {busy.name}…</small><div className="pbar"><i style={{ width: `${Math.max(6, busy.p * 100)}%` }} /></div></div></div>
  );
  if (err) return (
    <div className="doc err">{inputs}<div className="thumb"><I id="file" /></div>
      <div className="t"><b>{def.label}</b><small className="fn">{err.name}{err.size ? ` · ${mb(err.size)}` : ''}</small><small className="emsg">{err.msg}</small></div>{btns(true)}</div>
  );
  if (file) return (
    <div className="doc up" style={wide ? { gridColumn: '1/-1' } : undefined}>{inputs}<div className="thumb"><I id="file" /></div>
      <div className="t"><b>{def.label}</b><small className="fn">{file.name} · {mb(file.size)}</small>
        <button type="button" className="chg" onClick={() => pick.current?.click()}>Replace</button>{tpl}</div>
      <span className="done"><I id="check" /></span></div>
  );
  return (
    <div className="doc" style={wide ? { gridColumn: '1/-1' } : undefined}>{inputs}<div className="thumb"><I id="upload" /></div>
      <div className="t"><b>{def.label}{def.required ? <span className="req">REQUIRED</span> : null}</b>{def.hint ? <small>{def.hint}</small> : null}{tpl}<small className="lim">PDF, JPG or PNG · max 3 MB</small></div>
      {btns()}</div>
  );
}
