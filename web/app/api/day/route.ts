import { asDivision, day, nearestDay, profile, who } from "@/lib/db";
import { send } from "@/lib/api";
import { today } from "@shared/core";
export async function GET(req: Request) {
  const u = await who(), s = new URL(req.url).searchParams, q = s.get("date"), div = asDivision(s.get("div"));
  const date = q && /^\d{4}-\d\d-\d\d$/.test(q) ? q : nearestDay(today(), div);
  return send(req, { ...day(u.id, date, div), profile: profile(u) });
}
