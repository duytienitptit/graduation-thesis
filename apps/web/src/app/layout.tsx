import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Saira_Condensed } from 'next/font/google';
import { AppShell } from '@/components/app-shell';
import './globals.css';

const body = Be_Vietnam_Pro({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
});

const display = Saira_Condensed({
  subsets: ['vietnamese', 'latin'],
  weight: ['800'],
  variable: '--font-display',
});

export const metadata: Metadata = {
  title: 'FaxTech · Áo in theo ý bạn',
  description: 'Thiết kế áo in cùng AI hoặc designer, đặt in và theo dõi đơn hàng.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
