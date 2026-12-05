import { notFound } from 'next/navigation';
import { I } from '@/components/Icons';
import { Head, Page } from '@/components/cms/Page';
import { ActionButton } from '@/components/cms/Actions';
import { db } from '@/lib/server/db';
import { Event, Invite } from '@/lib/server/models';
import { STATUS_LABEL, STATUS_TINT, STEPS, statusOf } from '@/lib/status';
import { DECLARATIONS, INCLUDE_RECEIVING_ACCOUNT_NUMBER, categoryLabel, commAddressOf, hasCommAddress, receivingAccount, residentialLabel, type KycData } from '@/lib/form-config';
import { fmtDate, fmtDateTime, inr, initials, mb } from '@/lib/format';
import { AskDocs, NoteBox, ReturnForm, Tabs } from './Client';

export const dynamic = 'force-dynamic';

const Kv = ({ icon, title, rows }: { icon: string; title: string; rows: [string, React.ReactNode][] }) => (
  <div className="panel"><p className="ptitle"><I id={icon} />{title}</p>
    <dl className="kv">{rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}</dl></div>
);

export default async function InvestorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) notFound();
  await db();
  const inv = await Invite.findById(id, { otp: 0, otpSends: 0, tokenHash: 0 }).lean();
  if (!inv) notFound();
  const events = await Event.find({ invite: inv._id }).sort({ at: 1 }).lean();
  const st = statusOf(inv);
  const done = st === 'done';
  const d = (inv.data || {}) as KycData;
  const t = STATUS_TINT[st];
  const badge = inv.verifiedAt ? <span className="badge b-done">Verified</span> : <span className={`badge ${STATUS_LABEL[st][0]}`}>{STATUS_LABEL[st][1]}</span>;
  const cat = categoryLabel(d.category || inv.categoryPreset || undefined);
  const step = Math.max(1, inv.step || 1);

  const overview = done ? (
    <div className="pcols">
      <Kv icon="user" title="Investor" rows={[['Name', d.name], ['Category', cat], ['PAN', d.pan], ['Date of birth', d.dob ? fmtDate(d.dob) : ''], ['Email', inv.email], ['Mobile', d.mobile || inv.mobile], ['Permanent address', d.address], ...(hasCommAddress(d.category) ? [['Communication address', commAddressOf(d)] as [string, string | undefined]] : []), ['Residence', residentialLabel(d.residentialStatus)]]} />
      <Kv icon="bank" title="Contribution" rows={[['Amount', <span className="tnum" key="a">{inr(d.contribution)}</span>], ['PIUs', d.pius], ['Source of funds', (d.sources || []).map((s) => (s === 'Other' && d.sourceOther ? `Other (${d.sourceOther})` : s)).join(', ')], ['Nominee', d.nomineeName ? `${d.nomineeName}${d.nomineeRelation ? ` (${d.nomineeRelation})` : ''}` : ''], ['Nominee email', d.nomineeEmail], ['Nominee mobile', d.nomineeMobile]]} />
      {inv.signature?.file ? (
        <div className="panel"><p className="ptitle"><I id="pen" />Signature · {inv.signature?.method === 'typed' ? 'Typed name + OTP' : 'Drawn signature'}</p>
          <div className="sig">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/api/admin/invites/${id}/signature`} alt={`Signature of ${d.signName || inv.name}`} style={{ maxHeight: 84, maxWidth: '90%' }} /></div>
          <p className="muted" style={{ margin: '10px 0 0', fontSize: 12.5 }}>Signed {fmtDateTime(inv.signature?.signedAt)} at {d.place || '—'} by {d.signName} ({d.capacity}). Email verified by OTP.</p></div>
      ) : (
        <div className="panel"><p className="ptitle"><I id="pen" />Signature · By hand</p>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Submitted {fmtDateTime(inv.signature?.signedAt || inv.submittedAt)} at {d.place || '—'} by {d.signName} ({d.capacity}). Email verified by OTP. The printed KYC form is to be signed by hand.</p></div>
      )}
      <div className="panel"><p className="ptitle"><I id="shield" />Declarations</p>
        <ul className="docs">{DECLARATIONS.map((x) => <li key={x.key}><span className="ck"><I id="check" /></span><span>{x.short}</span></li>)}</ul></div>
    </div>
  ) : (
    <div className="pcols">
      <Kv icon="link" title="Invite" rows={[['Email', inv.email], ['Mobile', inv.mobile], ['Category', inv.categoryPreset ? categoryLabel(inv.categoryPreset) : 'Investor chooses'], ['Expires', fmtDateTime(inv.expiresAt)], ['Use', 'One investor only']]} />
      <div className="panel"><p className="ptitle"><I id="clock" />Progress</p>
        {st === 'ret' ? <>
          <b>Returned for correction{inv.returnCount && inv.returnCount > 1 ? ` (${inv.returnCount} times)` : ''}</b>
          <p className="muted" style={{ margin: '6px 0 10px' }}>Sent back {fmtDateTime(inv.returnedAt)}. {inv.lastVerifiedAt && inv.returnedAt && new Date(inv.lastVerifiedAt) > new Date(inv.returnedAt) ? 'The investor has opened the form again.' : 'The investor hasn\u2019t opened it yet.'}</p>
          <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{inv.returnNote}</p>
        </> : st === 'prog' ? <>
          <b>Step {step} of 5 · {STEPS[step - 1]}</b>
          <div className="progress"><i style={{ width: `${step * 20 - 10}%` }} /></div>
          <ol className="stepdots">{STEPS.map((s, i) => <li key={s} className={i + 1 < step ? 'd' : i + 1 === step ? 'o' : ''}>{s}</li>)}</ol>
        </> : <>
          <b>{st === 'exp' ? (inv.emailVerifiedAt ? `Link expired at step ${step} of 5` : 'Link expired before it was opened') : st === 'rev' ? 'Link revoked' : 'Not opened yet'}</b>
          <p className="muted" style={{ margin: '6px 0 0' }}>{st === 'exp' || st === 'rev' ? 'Send a new link to try again. Anything they already filled in is kept.' : "The investor has the email but hasn't verified yet."}</p>
        </>}
      </div>
    </div>
  );

  const docs = done ? (
    <div className="panel"><p className="ptitle"><I id="stack" />{inv.files.length} uploaded</p>
      <ul className="docs big">{inv.files.map((f) => (
        <li key={String(f._id)}><span className="ck"><I id="check" /></span><span>{f.label}<small className="muted" style={{ display: 'block', fontSize: 12 }}>{f.originalName}</small></span><em>{mb(f.size)}</em>
          <a className="btn ghost sm" href={`/api/admin/invites/${id}/file/${f._id}`} target="_blank" rel="noopener">View</a></li>
      ))}</ul></div>
  ) : <div className="panel muted">Documents appear here once the investor submits. Uploads are mandatory, so every submission comes with a complete merged PDF.</div>;

  const r = receivingAccount(d);
  const b = d.b1 || {};
  const bank = done ? (
    <div className="pcols">
      <Kv icon="bank" title="5.1 Pays from" rows={[['Type', b.type === 'Other' ? `Other (${b.typeOther})` : b.type], ['Holder', b.holder], ['Sole / joint', b.soleJoint], ['Bank', b.bank], ['Country', b.country], ['Account', b.account], ['IFSC / SWIFT', b.ifsc], ['Currency', b.currency], ['Amount', b.amount ? (b.currency && b.currency !== 'INR' ? `${b.currency} ${Number(b.amount).toLocaleString('en-IN')}` : inr(b.amount)) : ''], ['Mode', b.mode === 'Other' ? `Other (${b.modeOther})` : b.mode]]} />
      <Kv icon="bank" title={`5.2 Receives into${r.same ? ' · same as 5.1' : ''}`} rows={[['Type', r.type], ['Holder', r.holder], ['Sole / joint', r.soleJoint], ['Bank', r.bank], ['IFSC', r.ifsc], ...(INCLUDE_RECEIVING_ACCOUNT_NUMBER ? [['Account', r.account] as [string, string | undefined]] : [])]} />
    </div>
  ) : <div className="panel muted">Bank details show here once the investor submits.</div>;

  const activity = (
    <div className="panel">{events.length ? <ul className="timeline">{events.map((e) => <li key={String(e._id)}>{e.message}<small>{fmtDateTime(e.at)}</small></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>No activity yet.</p>}</div>
  );

  const aside = done ? (
    <div className="pdfcard">
      <div><span className="ico">PDF</span><b>Merged documents</b><small>{inv.files.length} files · {mb(inv.pdf?.docsSize)} · one PDF</small></div>
      <div>
        <a className="btn gold" href={`/api/admin/invites/${id}/pdf/docs`} target="_blank" rel="noopener" style={{ width: '100%' }}><I id="stack" />Open PDF</a>
        <a className="btn" href={`/api/admin/invites/${id}/pdf/kyc`} target="_blank" rel="noopener" style={{ background: 'rgba(255,255,255,.1)', color: '#fff', marginTop: 8, width: '100%' }}><I id="file" />KYC form</a>
      </div>
    </div>
  ) : st === 'ret' && inv.pdf?.kyc ? (
    <div className="card pad"><p className="ptitle"><I id="stack" />Last submitted</p>
      <p className="muted" style={{ margin: '0 0 12px' }}>The version that was returned. It&apos;s replaced when the investor submits again.</p>
      <div style={{ display: 'grid', gap: 8 }}>
        <a className="btn ghost" href={`/api/admin/invites/${id}/pdf/kyc`} target="_blank" rel="noopener"><I id="file" />KYC form</a>
        {inv.pdf?.docs ? <a className="btn ghost" href={`/api/admin/invites/${id}/pdf/docs`} target="_blank" rel="noopener"><I id="stack" />Merged documents</a> : null}
      </div></div>
  ) : <div className="card pad"><p className="ptitle"><I id="stack" />Documents PDF</p><p className="muted" style={{ margin: 0 }}>The merged PDF appears here once the investor submits.</p></div>;

  const head = (
    <Head
      lead={<span className="ini lg" style={{ background: t[0], color: t[1] }}>{initials(inv.name)}</span>}
      crumbs={[{ label: 'Investors', href: '/admin/investors' }, { label: inv.name }]}
      title={<>{inv.name} {badge}</>}
      actions={done ? <>
        <ReturnForm id={id} name={inv.name} />
        <AskDocs id={id} name={inv.name} />
        {inv.verifiedAt
          ? <ActionButton id={id} action="unverify" name={inv.name} className="btn ghost"><I id="check" />Verified {fmtDate(inv.verifiedAt)}</ActionButton>
          : <ActionButton id={id} action="verify" name={inv.name} className="btn primary"><I id="check" />Mark verified</ActionButton>}
      </> : st === 'exp' || st === 'rev' ? <ActionButton id={id} action="resend" name={inv.name} className="btn primary"><I id="send" />Send new link</ActionButton>
        : <ActionButton id={id} action="remind" name={inv.name} className="btn primary"><I id="send" />Send reminder</ActionButton>}
    />
  );

  return (
    <Page head={head}>
      <section>
        <div className="dlayout">
          <div className="card pad" style={{ minWidth: 0 }}>
            <Tabs tabs={[['ov', 'Overview', overview], ['docs', 'Documents', docs], ['bank', 'Bank accounts', bank], ['act', 'Activity', activity]]} />
          </div>
          <div className="stack">
            {aside}
            <div className="card pad"><p className="ptitle"><I id="link" />Link</p>
              <dl className="kv"><dt>Status</dt><dd>{done ? 'Closed after submit' : st === 'exp' ? 'Expired' : st === 'rev' ? 'Revoked' : 'Open'}</dd><dt>Expires</dt><dd>{fmtDateTime(inv.expiresAt)}</dd><dt>Use</dt><dd>One investor, one device</dd><dt>Device</dt><dd>{inv.deviceHash ? `Locked ${fmtDateTime(inv.deviceLockedAt)}` : 'Not locked yet'}</dd>{inv.reference ? <><dt>Reference</dt><dd>{inv.reference}</dd></> : null}</dl>
              {!done ? <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
                <ActionButton id={id} action="resend" name={inv.name}><I id="send" />{st === 'exp' || st === 'rev' ? 'Send new link' : 'Resend link'}</ActionButton>
                {st !== 'rev' ? <ActionButton id={id} action="extend" name={inv.name}><I id="cal" />Extend 7 days</ActionButton> : null}
                {inv.deviceHash && st !== 'rev' ? <ActionButton id={id} action="resetdevice" name={inv.name}><I id="shield" />Reset device</ActionButton> : null}
                {st !== 'rev' ? <ActionButton id={id} action="revoke" name={inv.name}><I id="lock" />Revoke link</ActionButton> : null}
              </div> : null}
            </div>
            <div className="card pad"><p className="ptitle"><I id="pen" />Internal note</p><NoteBox id={id} initial={inv.note || ''} /></div>
          </div>
        </div>
      </section>
    </Page>
  );
}
