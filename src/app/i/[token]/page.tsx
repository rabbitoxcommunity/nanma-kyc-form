import '@/styles/form.css';
import { IconSprite, I } from '@/components/Icons';
import { db } from '@/lib/server/db';
import { Invite, getSettings } from '@/lib/server/models';
import { hashToken } from '@/lib/server/crypto';
import { deviceAllowed, investorSession } from '@/lib/server/session';
import { statusOf } from '@/lib/status';
import { fmtDate, fmtDateTime, firstName, maskEmail } from '@/lib/format';
import KycApp from '@/components/form/KycApp';
import { ConfirmProvider } from '@/components/ui/Confirm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Nanma Mall KYC', referrer: 'no-referrer' };

function Shell({ children, pill }: { children: React.ReactNode; pill?: string }) {
  return (
    <>
      <IconSprite />
      <header className="band"><div className="wrap"><div className="bar">
        <div className="logo"><svg><use href="#logo" /></svg><div><b>NANMA MALL</b><small>Thodupuzha LLP</small></div></div>
        {pill ? <div className="secure"><I id="lock" /><span>{pill}</span></div> : null}
      </div></div></header>
      <main className="wrap">{children}</main>
      <footer className="wrap">Nanma Mall Thodupuzha LLP · Your details are used only for investor admission and KYC.</footer>
    </>
  );
}

function Notice({ icon, title, text }: { icon: string; title: string; text: React.ReactNode }) {
  return <Shell><div className="card center"><div className="mailicon"><I id={icon} /></div><h2 className="h2">{title}</h2><p className="sub" style={{ margin: 0 }}>{text}</p></div></Shell>;
}

export default async function InvestorLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ok = /^[A-Za-z0-9_-]{20,64}$/.test(token);
  await db();
  const th = ok ? hashToken(token) : '';
  const inv = ok ? await Invite.findOne({ tokenHash: th }, { name: 1, email: 1, expiresAt: 1, submittedAt: 1, revokedAt: 1, emailVerifiedAt: 1, reference: 1, deviceHash: 1, returnedAt: 1, returnNote: 1 }).lean() : null;
  const st = inv ? statusOf(inv) : 'rev';
  const verified = inv ? (await investorSession(th)) === String(inv._id) : false;

  if (!inv || st === 'rev') return <Notice icon="lock" title="This link isn't valid" text="Please open the latest link from your invitation email. If it still doesn't work, contact Nanma Mall Thodupuzha LLP for a new one." />;
  if (st === 'exp') return <Notice icon="clock" title="This link has expired" text={<>It closed on {fmtDateTime(inv.expiresAt)}. Please ask Nanma Mall Thodupuzha LLP for a new link. Anything you already filled in is kept.</>} />;
  if (st === 'done' && !verified) return <Notice icon="check" title="Already submitted" text={<>Your KYC application{inv.reference ? <> (<b>{inv.reference}</b>)</> : null} was submitted on {fmtDate(inv.submittedAt)}. This link is now closed. The LLP team will contact you by email if anything else is needed.</>} />;

  if (!(await deviceAllowed(inv))) return <Notice icon="lock" title="This link is open on another device" text="For your security, a KYC link works on one device only, the one where it was first verified. Please continue on that device. If you've changed device or cleared your browser, ask Nanma Mall Thodupuzha LLP to reset the link." />;

  const s = await getSettings();
  const msLeft = new Date(inv.expiresAt).getTime() - Date.now();
  const days = Math.floor(msLeft / 86400000);
  return (
    <>
      <IconSprite />
      <ConfirmProvider>
      <KycApp
        token={token}
        name={inv.name}
        first={firstName(inv.name)}
        maskedEmail={maskEmail(inv.email)}
        openUntil={fmtDate(inv.expiresAt)}
        left={msLeft < 86400000 ? `${Math.max(1, Math.ceil(msLeft / 3600000))} hours left` : `${days} day${days === 1 ? "" : "s"} left`}
        verified={verified}
        submitted={st === 'done' ? { reference: inv.reference || '' } : null}
        returned={st === 'ret' ? { note: inv.returnNote || '', reference: inv.reference || '' } : null}
        sign={{ drawn: s.signDrawn, typed: s.signTyped }}
      />
      </ConfirmProvider>
    </>
  );
}
