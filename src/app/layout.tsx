import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { StudySource } from "@/components/planner/study-source";
import { Header, Footer } from "@/components/layout/chrome";
import "./globals.css";
import "@/components/calculator/calculator.css";
import "@/components/history/history.css";
import "@/components/analytics/analytics.css";

export const metadata: Metadata = {
  title: "PlaylistIQ · YouTube Playlist Calculator",
  description: "Explore playlist duration, compare playback speeds, and estimate study time with the PlaylistIQ calculator.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
const themeInit = `(() => { let theme; try { theme = localStorage.getItem('playlistiq.theme'); } catch {} document.documentElement.classList.toggle('dark', theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)); })();`;

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
    <body><a href="#content" className="skip-link">Skip to content</a><Header />
      <main id="content" className="shell"><StudySource>{children}</StudySource></main><Footer />
      <SpeedInsights />
    </body></html>;
}
