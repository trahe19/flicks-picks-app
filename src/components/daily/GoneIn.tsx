"use client";

import { useEffect, useState } from "react";

/** Minutes left until midnight US Eastern. */
function minutesLeft(): number {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  return 24 * 60 - (now.getHours() * 60 + now.getMinutes());
}

/** "Gone in 9h 12m", ticking each minute (blank until mounted, so server and browser agree). */
export function GoneIn() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(minutesLeft());
    tick();
    const iv = setInterval(tick, 30_000);
    return () => clearInterval(iv);
  }, []);
  if (left === null) return null;
  const h = Math.floor(left / 60);
  const m = left % 60;
  return <span>Gone in {h ? `${h}h ` : ""}{m}m</span>;
}
