import type { Metadata, Viewport } from "next";
import { Instrument_Serif } from "next/font/google";
import { Providers } from "@/components/app/providers";
import "./globals.css";

// The only web font: the wordmark. Everything else uses the system font.
const wordmark = Instrument_Serif({ variable: "--font-wordmark", subsets: ["latin"], weight: "400", style: "italic" });

export const metadata: Metadata = {
  title: { default: "Evenly", template: "%s · Evenly" },
  description: "Shared money, settled.",
  appleWebApp: { capable: true, title: "Evenly", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f0d" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${wordmark.variable} antialiased`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
