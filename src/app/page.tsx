import '@/styles/form.css';
import { IconSprite, I } from '@/components/Icons';

export default function Home() {
  return (
    <>
      <IconSprite />
      <header className="band"><div className="wrap"><div className="bar">
        <div className="logo"><svg><use href="#logo" /></svg><div><b>NANMA MALL</b><small>Thodupuzha LLP</small></div></div>
      </div></div></header>
      <main className="wrap">
        <div className="card center">
          <div className="mailicon"><I id="lock" /></div>
          <h2 className="h2">Investor KYC</h2>
          <p className="sub" style={{ margin: 0 }}>This site is for investors invited by Nanma Mall Thodupuzha LLP. Please open the private link from your invitation email.</p>
        </div>
      </main>
    </>
  );
}
