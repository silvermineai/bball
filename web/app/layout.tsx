import type { Metadata, Viewport } from "next";
import { Sofia_Sans_Extra_Condensed } from "next/font/google";
import { Suspense } from "react";
import { DivisionSwitch, Nav, Search, Wordmark } from "@/components/chrome";
import { Strip } from "@/components/strip";
import { division, meta } from "@/lib/db";
import { dayText } from "@shared/core";
import "./globals.css";

const poster = Sofia_Sans_Extra_Condensed({ subsets: ["latin"], variable: "--font-poster", display: "swap" });
export const metadata: Metadata = {
  title: { default: "Silvermine Hoops", template: "%s | Silvermine Hoops" },
  description: "Pick college basketball games against the model and Vegas, and scout every matchup.",
  appleWebApp: { capable: true, title: "Hoops", statusBarStyle: "black" },
};
export const viewport: Viewport = { themeColor: "#000000", viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const div = await division();
  return (
    <html lang="en" className={poster.variable}>
      <body className="pb-20 md:pb-0">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:p-3">Skip to content</a>
        <Suspense fallback={<div className="h-19 bg-black" />}><Strip div={div} /></Suspense>
        <header className="sticky top-0 z-40 bg-black text-white">
          <div className="wrap flex h-15 items-center gap-3 md:h-16 md:gap-5"><Wordmark /><Nav /><Search /><DivisionSwitch div={div} /></div>
        </header>
        <main id="main">{children}</main>
        <footer className="mt-16 bg-black py-10 text-white/70"><div className="wrap flex flex-wrap items-end justify-between gap-6 text-sm"><Wordmark /><p className="max-w-prose">Scores through {dayText(meta("scores_through"))}. Data from <a className="text-white underline" href="https://github.com/sportsdataverse/sportsdataverse-data">SportsDataverse</a> and <a className="text-white underline" href="https://www.ncaa.com/scoreboard/basketball-men/d2">NCAA.com</a>, lines from DraftKings. Team ranks are the model’s, not the AP poll. Predictions are for scouting and pick’em, not betting.</p></div></footer>
      </body>
    </html>
  );
}
