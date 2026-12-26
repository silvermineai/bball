import { profile, savePick, who } from "@/lib/db";
export async function POST(req: Request) {
  // Requiring JSON forces a CORS preflight, so other sites cannot post picks for you.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "Send JSON." }, { status: 415 });
  // Browsers say where a request came from; the phone app sends nothing here.
  const from = req.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return Response.json({ error: "Picks can only be made in the app." }, { status: 403 });
  const size = Number(req.headers.get("content-length"));
  if (!(size > 0 && size <= 1024)) return Response.json({ error: "Pick a game and a side." }, { status: 413 });
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object" || !Number.isSafeInteger(b.game) || !["home", "away", null].includes(b.side)) return Response.json({ error: "Pick a game and a side." }, { status: 400 });
  const u = await who(), { status, ...r } = savePick(u.id, b.game, b.side);
  return Response.json({ ...r, profile: profile(u) }, { status });
}
