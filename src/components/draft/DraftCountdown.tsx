"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { autoStartDraftAction } from "@/app/(app)/guilds/[guildId]/actions";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Live countdown to the draft. At zero it starts the draft (server checks it's really due) and refreshes. */
export function DraftCountdown({
  guildId,
  draftId,
  scheduledAt,
  compact = false,
}: {
  guildId: string;
  draftId: string;
  scheduledAt: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const target = new Date(scheduledAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const left = target - now;
  useEffect(() => {
    if (left > 0 || fired.current) return;
    fired.current = true;
    autoStartDraftAction(guildId, draftId).then(() => router.refresh());
  }, [left, guildId, draftId, router]);

  const { d, h, m, s } = parts(left);
  if (left <= 0) return <span className="font-semibold text-primary">Starting now…</span>;
  if (compact) {
    return (
      <span className="tabular-nums">
        {d > 0 ? `${d}d ` : ""}
        {h}h {m}m {d === 0 ? `${s}s` : ""}
      </span>
    );
  }
  return (
    <div className="flex justify-center gap-3">
      {[
        ["days", d],
        ["hrs", h],
        ["min", m],
        ["sec", s],
      ].map(([label, v]) => (
        <div key={label as string} className="w-16 rounded-lg border bg-muted/30 py-2 text-center">
          <div className="text-2xl font-bold tabular-nums">{String(v).padStart(2, "0")}</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
        </div>
      ))}
    </div>
  );
}

/** "Sat, Jan 10 · 8:00 PM EST" in the viewer's own time zone. */
const noopSubscribe = () => () => {};

export function LocalDateTime({ iso }: { iso: string }) {
  // Format only in the browser, so it's in the viewer's time zone (the server doesn't know it).
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!isClient) return <span>…</span>;
  return (
    <span>
      {new Date(iso).toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      })}
    </span>
  );
}
