import { profile, report, who } from "@/lib/db";
import { send } from "@/lib/api";
export async function GET(req: Request) { return send(req, { ...report(), profile: profile(await who()) }); }
