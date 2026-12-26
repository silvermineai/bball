"use client";
import Link from "next/link";
import { signed } from "@shared/core";
import { Logo } from "./pics";

/** id, name, conference, wins, losses, rank, then strength, offense, defense and pace. Kept as bare
    lists because every row is sent to the phone once as HTML and once as data. */
export type RankRow = [number, string, string | null, number, number, number, number, number, number, number];
export function Ranking({ rows }: { rows: RankRow[] }) {
  return (
    <table className="w-full"><thead className="text-xs text-soft"><tr>{["", "Team", "Record", "Strength", "Offense", "Defense", "Pace"].map((h, i) => <th key={i} className={`px-1.5 py-3 font-normal ${i < 2 ? "text-left" : "text-right"} ${i > 3 ? "hidden sm:table-cell" : ""}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(([id, name, conf, w, l, rank, em, ...rest]) => <tr key={id} className="border-t border-line hover:bg-floor"><td className="num w-11 text-xl text-soft">{rank}</td><td className="py-2.5"><Link prefetch={false} href={`/team/${id}`} className="flex items-center gap-3 hover:underline"><Logo id={id} size={30} /><span><b className="block leading-tight">{name}</b><span className="hidden text-xs text-soft md:block">{conf}</span></span></Link></td><td className="px-1.5 text-right">{w}–{l}</td><td className="num px-1.5 text-right text-2xl">{signed(em)}</td>{rest.map((v, i) => <td key={i} className="hidden px-1.5 text-right sm:table-cell">{signed(v)}</td>)}</tr>)}</tbody></table>
  );
}
