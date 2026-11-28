import type { Metadata, Viewport } from "next";
// Self-hosted fonts (§10.4): bundled with the app, no Google Fonts request.
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/500.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "@fontsource/atkinson-hyperlegible-next/800.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "HushRound",
  description: "Anonymous, account-free classroom questions. The class decides which ones reach the professor.",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B1430",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="night" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
