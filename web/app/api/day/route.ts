import { day, nearestDay, profile, who } from "@/lib/db";
import { send } from "@/lib/api";
import { today } from "@shared/core";
export async function GET(req: Request) {
  const u = await who(), q = new URL(req.url).searchParams.get("date");
  const date = q && /^\d{4}-\d\d-\d\d$/.test(q) ? q : nearestDay(today());
  return send(req, { ...day(u.id, date), profile: profile(u) });
}
