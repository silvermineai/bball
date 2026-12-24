import { asDivision, teams } from "@/lib/db";
import { send } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(req: Request) { return send(req, teams(asDivision(new URL(req.url).searchParams.get("div")))); }
