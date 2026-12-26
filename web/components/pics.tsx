/* eslint-disable @next/next/no-img-element */
const px = (n: number) => ({ width: n, height: n });
/** School logo. Pass `on="dark"` when it sits on black or a school colour. */
export function Logo({ id, size = 28, on, className = "" }: { id: number; size?: number; on?: "dark"; className?: string }) {
  const img = <img src={`/img/${on ? "dark" : "logo"}/${id}`} alt="" {...px(size)} loading="lazy" decoding="async" className={`shrink-0 object-contain ${className}`} style={px(size)} />;
  return on ? img : <picture className="flex shrink-0"><source media="(prefers-color-scheme: dark)" srcSet={`/img/dark/${id}`} />{img}</picture>;
}
/** Round player photo on a school colour. */
export function Face({ id, color, size = 40 }: { id: number; color?: string; size?: number }) {
  return <span className="relative inline-block shrink-0 overflow-hidden rounded-full" style={{ ...px(size), background: color ? `color-mix(in oklab, #${color} 24%, var(--line))` : "var(--line)" }}>
    <img src={`/img/face/${id}`} alt="" loading="lazy" decoding="async" className="absolute bottom-0 left-1/2 h-[96%] max-w-none -translate-x-1/2" /></span>;
}
/** Photos only exist for Division I. Ids from hoops/ncaa.py start at a trillion. */
export const hasPhoto = (id: number) => id < 1e12;
/** Pass `lazy` for the large pictures that start below the fold. */
const later = (lazy?: boolean) => (lazy ? ({ loading: "lazy", decoding: "async" } as const) : {});
/** Large player photo with the background removed. */
export const Cutout = ({ id, className = "", lazy }: { id: number; className?: string; lazy?: boolean }) => !hasPhoto(id) ? null : <img src={`/img/cut/${id}`} alt="" width={600} height={436} {...later(lazy)} className={`pointer-events-none max-w-none object-contain object-bottom ${className}`} />;
export const BigLogo = ({ id, className = "", lazy }: { id: number; className?: string; lazy?: boolean }) => <img src={`/img/big/${id}`} alt="" width={500} height={500} {...later(lazy)} className={`pointer-events-none max-w-none object-contain ${className}`} />;
