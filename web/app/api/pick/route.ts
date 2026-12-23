import { profile, savePick, who } from "@/lib/db";
export async function POST(req: Request) {
  // Requiring JSON forces a CORS preflight, so other sites cannot post picks for you.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "Send JSON." }, { status: 415 });
  const b = await req.json().catch(() => null);
  if (!b || !Number.isSafeInteger(b.game) || !["home", "away", null].includes(b.side)) return Response.json({ error: "Pick a game and a side." }, { status: 400 });
  const u = await who(), { status, ...r } = savePick(u.id, b.game, b.side);
  return Response.json({ ...r, profile: profile(u) }, { status });
}
