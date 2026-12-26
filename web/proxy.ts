import { NextResponse, type NextRequest } from "next/server";

/** The app answers to this machine and to its Tailscale name. Any other name means another site is
    trying to pass itself off as this one (DNS rebinding), so it gets nothing. */
export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  return host === "127.0.0.1" || host === "localhost" || host.endsWith(".ts.net") ? NextResponse.next() : new NextResponse(null, { status: 421 });
}
export const config = { matcher: "/((?!_next/static/).*)" };
