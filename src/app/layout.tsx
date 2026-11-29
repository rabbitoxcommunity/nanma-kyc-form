import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Nanma Mall KYC',
  robots: { index: false, follow: false },
  icons: { icon: '/brand/nanma-mark.svg' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
