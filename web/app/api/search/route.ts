import { search } from "@/lib/db";
import { send } from "@/lib/api";
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  return send(req, q.length < 2 ? { teams: [], players: [] } : search(q));
}
