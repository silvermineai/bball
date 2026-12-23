import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import { Nav, Search } from "@/components/chrome";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
export const metadata: Metadata = {
  title: { default: "Silvermine Hoops", template: "%s | Silvermine Hoops" },
  description: "Pick college basketball games against the model and Vegas, and scout every matchup.",
  appleWebApp: { capable: true, title: "Hoops", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#eaeef7" }, { media: "(prefers-color-scheme: dark)", color: "#151a31" }], viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body className="pb-24 md:pb-10">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:p-3">Skip to content</a>
        <header className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-4 pb-4 pt-5">
          <Link prefetch={false} href="/" className="wide text-xl">Silvermine Hoops</Link>
          <Nav />
          <Search />
        </header>
        <main id="main" className="mx-auto max-w-6xl px-4">{children}</main>
      </body>
    </html>
  );
}
