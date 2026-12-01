
import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/components/theme-provider";
import { adsenseClientId } from "@/lib/ads/config";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "EM ROUNDS with PK | Emergency Medicine Education",
    template: "%s | EM ROUNDS with PK",
  },
  description:
    "A structured medical education platform for emergency medicine learning and practice.",
  applicationName: "EM ROUNDS with PK",
  manifest: "/site.webmanifest",
    // Lets Google verify site ownership. This is only a meta tag; it loads no ad script.
  other: adsenseClientId ? { "google-adsense-account": adsenseClientId } : undefined,
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f5f0" },
    { media: "(prefers-color-scheme: dark)", color: "#171713" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}