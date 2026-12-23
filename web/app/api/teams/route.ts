import { teams } from "@/lib/db";
import { send } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(req: Request) { return send(req, teams()); }
