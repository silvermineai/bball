import { playerPage } from "@/lib/db";
import { id, send } from "@/lib/api";
export async function GET(req: Request, c: { params: Promise<{ id: string }> }) { return send(req, playerPage(await id(c.params))); }
