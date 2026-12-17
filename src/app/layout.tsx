import type { Metadata, Viewport } from "next";
import { BRAND_COLOR } from "./_components/appIcon";
import { Geist, Geist_Mono } from "next/font/google";
import { MARK_RECENT_SCRIPT } from "@/lib/recent";
import LibrarySync from "./_components/LibrarySync";
import SiteFooter from "./_components/SiteFooter";
import SiteNav from "./_components/SiteNav";
import Tutorial from "./_components/Tutorial";
import VisitCounter from "./_components/VisitCounter";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://viberapp.vercel.app"),
  title: "Viber",
  description: "Make playlists of real songs from a mood, songs, artists or a genre.",
  // Opened from an iPhone's home screen, Viber fills the screen like an app.
  appleWebApp: { title: "Viber", statusBarStyle: "default" },
};

// The browser's toolbar: the brand colour in light mode, the page's own dark paper in dark mode.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BRAND_COLOR },
    { media: "(prefers-color-scheme: dark)", color: "#121110" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the script below may mark <html> before React takes over the page.
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MARK_RECENT_SCRIPT }} />
      </head>
      <body>
        <SiteNav />
        {children}
        <SiteFooter />
        <Tutorial />
        <VisitCounter />
        <LibrarySync />
      </body>
    </html>
  );
}
