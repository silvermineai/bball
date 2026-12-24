import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { duel, FRESH, hexAt, inkOn, radarPoint, levelOf, nextShot, pays, pct, rateFive, spreadText, type Player } from "./core.ts";

const file = new URL("../data/hoops.sqlite3", import.meta.url).pathname;
const team = (abbr: string) => ({ abbr }) as any;

test("underdogs pay more, within limits", () => {
  assert.equal(pays(0.5), 20); assert.equal(pays(0.95), 11); assert.equal(pays(0.01), 100);
  assert.ok(pays(0.2) > pays(0.6));
});
test("levels always leave points to earn", () => { for (const xp of [0, 39, 40, 500, 9999]) { const l = levelOf(xp); assert.ok(l.floor <= xp && xp < l.next); } });
test("words", () => { assert.equal(spreadText(-6.5, team("DUKE"), team("UNC")), "UNC by 6.5"); assert.equal(spreadText(0, team("A"), team("B")), "Even"); assert.equal(pct(0.997), ">99%"); });
test("bars never put two similar colours together", () => {
  const c = duel({ color: "003087", alt: "ffffff" }, { color: "00356b", alt: "ffffff" });
  assert.notEqual(c.home, c.away); assert.equal(inkOn("ffffff"), "#0c0d0f");
});

test("shapes sit where they should", () => {
  assert.deepEqual(hexAt(0), [-25, -5.25]); assert.equal(hexAt(64)[0], -24); // odd rows shift half a cell, as in hoops/shots.py
  assert.deepEqual(radarPoint(0, 6, 100).map(Math.round), [0, -100]);
});

test("app math matches the Python models", { skip: !existsSync(file) }, () => {
  const db = new DatabaseSync(file, { readOnly: true });
  const meta = (k: string) => JSON.parse((db.prepare("SELECT json FROM meta WHERE key=?").get(k) as any).json);
  const players = new Map((db.prepare("SELECT id, data FROM players").all() as any[]).map((r) => [r.id, JSON.parse(r.data) as Player]));
  const centre = meta("centre"), fitCoef = meta("lineups").fit_coef;
  let checked = 0;
  for (const u of db.prepare("SELECT * FROM units WHERE kind='best'").all() as any[]) {
    const five = JSON.parse(u.p).map((i: number) => players.get(i));
    if (five.some((p: Player) => !p?.fit)) continue;
    assert.ok(Math.abs(rateFive(five, { centre: centre[u.team], fitCoef }) - u.proj) < 0.06, `team ${u.team}: ${u.proj}`);
    checked++;
  }
  assert.ok(checked > 1000);
  const s = meta("shots"), p = [...players.values()].find((x) => x.shots)!;
  const q = nextShot(s, p.shots!.share, null, FRESH);
  assert.ok(Math.abs(q.reduce((a, b) => a + b, 0) - 1) < 1e-9 && q.every((v) => v > 0));
});
