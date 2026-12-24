import { radarPath, radarPoint, SKILLS } from "@shared/core";

/** Six skills on one shape, each out of 100. The dashed ring is 50, the middle of the pack. */
export function Radar({ skill, color, name }: { skill: number[]; color: string; name: string }) {
  const R = 100, n = skill.length, ring = (v: number) => radarPath(skill.map(() => v), R);
  return (
    <svg viewBox="-172 -156 344 318" className="school mx-auto w-full max-w-xl" style={{ "--c": color } as React.CSSProperties} role="img" aria-label={`${name} out of 100: ${skill.map((v, i) => `${SKILLS[i]} ${v}`).join(", ")}.`}>
      {[100, 75, 25].map((v) => <path key={v} d={ring(v)} fill={v === 100 ? "var(--floor)" : "none"} stroke="var(--line)" strokeWidth={v === 100 ? 1.5 : 1} />)}
      {skill.map((_, i) => { const [x, y] = radarPoint(i, n, R); return <path key={i} d={`M0,0L${x},${y}`} stroke="var(--line)" />; })}
      <path d={ring(50)} fill="none" stroke="var(--soft)" strokeDasharray="3 4" opacity=".7" />
      <g className="radar"><path d={radarPath(skill, R)} fill="currentColor" fillOpacity=".32" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        {skill.map((v, i) => { const [x, y] = radarPoint(i, n, (Math.max(v, 2) / 100) * R); return <circle key={i} cx={x} cy={y} r="4" fill="currentColor" stroke="var(--card)" strokeWidth="1.5" />; })}</g>
      {skill.map((v, i) => { const [x, y] = radarPoint(i, n, R + 12), side = Math.abs(x) < 1 ? "middle" : x > 0 ? "start" : "end", dy = side === "middle" ? (y < 0 ? -18 : 20) : 0;
        return <g key={i} transform={`translate(${x},${y + dy})`} textAnchor={side} fill="var(--ink)"><text className="num" fontSize="27">{v}</text><text y="14" fontSize="12" fill="var(--soft)">{SKILLS[i]}</text></g>; })}
    </svg>
  );
}
