import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/lib/theme/ThemeProvider';
import { UserProvider } from '@/lib/auth/UserContext';
import { DataModeProvider } from '@/lib/data/use-aura-data';
import { AppShell } from '@/components/layout/AppShell';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'AuraOS — Business Operating System | Aura Built',
  description: 'Your Business. Your People. Your Operations.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" className={inter.variable} suppressHydrationWarning>
      <body className="font-interface antialiased">
        <ThemeProvider>
          <UserProvider>
            <DataModeProvider>
              <AppShell>{children}</AppShell>
            </DataModeProvider>
          </UserProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
