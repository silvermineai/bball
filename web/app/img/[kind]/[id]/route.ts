import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { DATA, imageOwner } from "@/lib/db";
import { inkOn } from "@shared/core";

sharp.concurrency(1);
// School logos and player photos. Division I comes from ESPN; the other divisions' logos come from NCAA.com, which has no player photos.
// Each is fetched once, shrunk, and kept on this machine.
const ESPN = "https://a.espncdn.com/i";
const KINDS: Record<string, { src: (id: number) => string; w: number; team: boolean }> = {
  logo: { src: (i) => `${ESPN}/teamlogos/ncaa/500/${i}.png`, w: 144, team: true },
  dark: { src: (i) => `${ESPN}/teamlogos/ncaa/500-dark/${i}.png`, w: 144, team: true },
  big: { src: (i) => `${ESPN}/teamlogos/ncaa/500-dark/${i}.png`, w: 500, team: true },
  face: { src: (i) => `${ESPN}/headshots/mens-college-basketball/players/full/${i}.png`, w: 200, team: false },
  cut: { src: (i) => `${ESPN}/headshots/mens-college-basketball/players/full/${i}.png`, w: 600, team: false },
};
const NCAA = "https://www.ncaa.com/sites/default/files/images/logos/schools";
/** Player ids at or above this were made here (see hoops/ncaa.py), so ESPN has no photo for them. */
const OURS = 1e12;
const LARGEST = 5e6, PIXELS = 25e6; // more than any real logo or photo
const RETRY = 7 * 864e5;
const pending = new Map<string, Promise<Buffer | null>>();

async function load(kind: string, id: number, slug: string | null): Promise<Buffer | null> {
  if (KINDS[kind].team ? id >= 1e9 && !slug : id >= OURS) return null;
  const k = KINDS[kind], dir = path.join(DATA, "img", kind), file = path.join(dir, `${id}.webp`);
  const saved = await stat(file).catch(() => null);
  if (saved?.size) return readFile(file);
  if (saved && Date.now() - saved.mtimeMs < RETRY) return null;
  const r = await fetch(slug ? `${NCAA}/${kind === "logo" ? "bgl" : "bgd"}/${encodeURIComponent(slug)}.svg` : k.src(id), { signal: AbortSignal.timeout(6000), cache: "no-store" }).catch(() => null);
  if (!r || (!r.ok && r.status !== 404)) return null; // a network problem, so try again next time
  const body = r.ok && !(Number(r.headers.get("content-length")) > LARGEST) ? await r.arrayBuffer() : null;
  const out = body && body.byteLength <= LARGEST ? await sharp(Buffer.from(body), { limitInputPixels: PIXELS, ...(slug && { density: 300 }) }).resize({ width: k.w, height: k.w, fit: "inside", withoutEnlargement: !slug }).webp({ quality: 82 }).toBuffer() : Buffer.alloc(0);
  await mkdir(dir, { recursive: true });
  await writeFile(file, out);
  return out.length ? out : null;
}

const initials = (n: string) => { const w = n.replace(/ (Jr\.?|Sr\.?|I{2,3}|IV)$/i, "").split(" "); return (w[0][0] + (w.length > 1 ? w.at(-1)![0] : "")).toUpperCase(); };
const esc = (s: string) => s.replace(/[<>&"]/g, "");
export async function GET(_: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id: raw } = await params, id = Number(raw), k = KINDS[kind];
  const owner = k && Number.isSafeInteger(id) ? imageOwner(id, k.team) : null;
  if (!owner) return new Response(null, { status: 404 });
  const key = `${kind}/${id}`;
  if (!pending.has(key)) pending.set(key, load(kind, id, owner.slug).catch(() => null).finally(() => pending.delete(key)));
  const img = await pending.get(key)!;
  if (img) return new Response(new Uint8Array(img), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=2592000, stale-while-revalidate=31536000" } });
  const svg = k.team
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#${esc(owner.color)}"/><text x="50" y="62" font-family="Arial Narrow,Arial" font-weight="900" font-size="34" text-anchor="middle" fill="${inkOn(owner.color)}">${esc(owner.abbr.slice(0, 4))}</text></svg>`
    : kind === "face" ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>text{fill:#3d424b}@media(prefers-color-scheme:dark){text{fill:#d5d8dd}}</style><text x="50" y="64" font-family="Arial Narrow,Arial" font-weight="900" font-size="42" text-anchor="middle">${esc(initials(owner.name))}</text></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 436"><g fill="#8b9099" fill-opacity=".55"><circle cx="300" cy="170" r="92"/><path d="M110 436c0-108 84-160 190-160s190 52 190 160z"/></g></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=3600" } });
}
