import { matchup, who } from "@/lib/db";
import { id, send } from "@/lib/api";
export async function GET(req: Request, c: { params: Promise<{ id: string }> }) { return send(req, matchup((await who()).id, await id(c.params))); }
