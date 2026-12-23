import { teamPage, who } from "@/lib/db";
import { id, send } from "@/lib/api";
export async function GET(req: Request, c: { params: Promise<{ id: string }> }) { return send(req, teamPage((await who()).id, await id(c.params))); }
