import { asDivision, division, search } from "@/lib/db";
import { send } from "@/lib/api";
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams, div = s.has("div") ? asDivision(s.get("div")) : await division();
  const q = (s.get("q") ?? "").trim().slice(0, 40);
  return send(req, q.length < 2 ? { teams: [], players: [] } : search(q, div));
}
