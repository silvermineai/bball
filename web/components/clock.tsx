"use client";
import { useEffect, useState } from "react";
import { tipText } from "@shared/core";
/** Tip time in the reader's own time zone, filled in after load because the server cannot know it. */
export function Clock({ tip, tbd, final, initial }: { tip: string; tbd: boolean; final: boolean; initial: string }) {
  const [t, set] = useState(tbd ? initial : " ");
  useEffect(() => set(tipText({ tip, tbd, final })), [tip, tbd, final]);
  return <>{t}</>;
}
