import Link from "next/link";
export default function NotFound() { return <div className="rounded-xl bg-card p-8"><h1 className="wide text-3xl">Nothing here</h1><p className="mt-2">That game, team or player isn’t in this season’s data. <Link prefetch={false} href="/" className="font-semibold text-key underline">See the games</Link></p></div>; }
