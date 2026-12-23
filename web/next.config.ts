import type { NextConfig } from "next";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const config: NextConfig = {
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  // Dev assets may be loaded through the tailnet hostname.
  allowedDevOrigins: ["*.ts.net"],
};
export default config;
