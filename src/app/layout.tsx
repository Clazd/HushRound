import type { Metadata, Viewport } from "next";
// Self-hosted fonts (§10.4): bundled with the app, no Google Fonts request.
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "HushRound — Say it straight. Stay unseen.",
  description: "Anonymous, account-free classroom feedback.",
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
