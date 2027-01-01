import { SynthwaveBackdrop } from "@/components/layout/SynthwaveBackdrop";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Monoton, Bricolage_Grotesque, Bebas_Neue } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { QueryProvider } from "@/providers/QueryProvider";
import { AuthProvider } from "@/providers/AuthProvider";
import { HelpWidget } from "@/components/help/HelpWidget";
import { PageViewTracker } from "@/components/analytics/PageViewTracker";
import { ErrorReporter } from "@/components/analytics/ErrorReporter";
import { AudioFocus } from "@/components/media/AudioFocus";
import { PullToRefresh } from "@/components/layout/PullToRefresh";
import { Nudges } from "@/components/layout/Nudges";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Editorial serif for page titles (think Letterboxd / Substack), Geist for everything else.
/** Striped retro lettering for section titles (matches the FP monogram and the wordmark). */
/** Everyday text: a grotesque with some indie-poster character (replaces stock Geist). */
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], display: "swap", variable: "--font-body" });
/** Big numbers (FlicksPoints, scores, box office): tall and condensed, like a marquee or a ticket. */
const bebas = Bebas_Neue({ weight: "400", subsets: ["latin"], display: "swap", variable: "--font-numbers" });

const monoton = Monoton({ weight: "400", subsets: ["latin"], display: "swap", variable: "--font-arcade" });


const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "FlicksPicks",
    template: "%s | FlicksPicks",
  },
  description:
    "Draft this year's movies, start your best each month, and score FlicksPoints from box office and reviews.",
  keywords: ["movies", "fantasy", "draft", "film", "box office"],
  // Add to Home Screen: full-screen app with its own icon (needed for iPhone notifications).
  appleWebApp: { capable: true, title: "FlicksPicks", statusBarStyle: "black" },
  icons: { apple: "/icons/apple-touch-icon.png?v=3" },
};

// "cover" lets iPhones report the notch and home-bar areas, so the header and the bottom tab bar
// can make room for them (from the Home Screen the app runs edge to edge).
export const viewport = { themeColor: "#000000", viewportFit: "cover" as const };

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${monoton.variable} ${bricolage.variable} ${bebas.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      {/* Pages start below an iPhone's status bar (clock, battery), and a solid strip sits behind it
          so nothing scrolls under it blurred. Zero everywhere else. */}
      <body className="isolate min-h-full flex flex-col bg-[#07060c] pt-[env(safe-area-inset-top)] text-foreground">
        <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[env(safe-area-inset-top)] bg-background" />
        <SynthwaveBackdrop />
        <div aria-hidden className="crt-overlay" />
        <div aria-hidden className="film-grain" />
        <ThemeProvider>
          <QueryProvider>
            <AuthProvider>
              <PullToRefresh />
              {children}
              <HelpWidget />
              <PageViewTracker />
              <ErrorReporter />
              <AudioFocus />
              <Nudges />
            </AuthProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
