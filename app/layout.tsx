import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';

const jakarta = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  adjustFontFallback: true,
});

export const metadata: Metadata = {
  title: {
    default: 'TripSplit — Group Trip Planner & Fair Expense Splitter',
    template: '%s · TripSplit',
  },
  description:
    'Plan multi-stop routes, handle mid-trip joiners and leavers, track expenses in real time, and settle up with minimal transfers.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  openGraph: {
    title: 'TripSplit — Plan the route. Split fairly.',
    description:
      'Collaborative multi-stop trip planner with late-joiner-aware expense splitting and minimal-transfer settlements.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TripSplit — Group Trip Planner & Expense Splitter',
    description:
      'Collaborative multi-stop trip planner with late-joiner-aware expense splitting and minimal-transfer settlements.',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f7f5' },
    { media: '(prefers-color-scheme: dark)', color: '#091119' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
