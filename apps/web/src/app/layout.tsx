import type { Metadata } from 'next';
import { Anton, Archivo } from 'next/font/google';
import { AppShell } from '@/components/app-shell';
import './globals.css';

const sans = Archivo({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const display = Anton({
  subsets: ['vietnamese', 'latin'],
  weight: '400',
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'FaxTech · Đồng phục & Áo đấu theo nhóm',
  description:
    'Áo lớp, áo đá bóng và áo bóng chuyền đặt theo nhóm — thiết kế cùng AI hoặc Designer thật, duyệt đủ 3 góc trước khi in.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${sans.variable} ${display.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
