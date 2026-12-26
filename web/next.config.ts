import type { NextConfig } from "next";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const config: NextConfig = {
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  // Going back to a tab within a minute reuses what is already there. Picks and the division switch refresh it.
  experimental: { staleTimes: { dynamic: 60 } },
  headers: async () => [{ source: "/:path*", headers: [
    { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
    { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "same-origin" }] }],
  // Dev assets may be loaded through the tailnet hostname.
  allowedDevOrigins: ["*.ts.net"],
};
export default config;
