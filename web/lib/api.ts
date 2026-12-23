import "server-only";
import { createHash } from "node:crypto";

/** Small JSON with a validator, so a phone re-checking the same screen downloads nothing. */
export function send(req: Request, data: unknown) {
  if (data === null) return Response.json({ error: "Not found." }, { status: 404 });
  const body = JSON.stringify(data), etag = `W/"${createHash("sha1").update(body).digest("base64url").slice(0, 16)}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache", "Content-Type": "application/json" };
  return req.headers.get("if-none-match") === etag ? new Response(null, { status: 304, headers }) : new Response(body, { headers });
}
export const id = async (p: Promise<{ id: string }>) => { const n = Number((await p).id); return Number.isSafeInteger(n) ? n : -1; };
