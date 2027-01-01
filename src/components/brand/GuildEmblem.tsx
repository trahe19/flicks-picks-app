import { Clapperboard, Film, Popcorn, Ticket, Star, Glasses, Rocket, Ghost, Skull, Zap, Radio, Gamepad2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Emblems a commissioner can pick for their guild (stored as the key). */
export const GUILD_EMBLEMS: Record<string, { icon: LucideIcon; label: string }> = {
  reel: { icon: Film, label: "Film reel" },
  clapper: { icon: Clapperboard, label: "Clapperboard" },
  popcorn: { icon: Popcorn, label: "Popcorn" },
  ticket: { icon: Ticket, label: "Ticket" },
  star: { icon: Star, label: "Star" },
  glasses: { icon: Glasses, label: "3D glasses" },
  rocket: { icon: Rocket, label: "Rocket" },
  ghost: { icon: Ghost, label: "Ghost" },
  skull: { icon: Skull, label: "Skull" },
  bolt: { icon: Zap, label: "Lightning" },
  radio: { icon: Radio, label: "Walkie-talkie" },
  arcade: { icon: Gamepad2, label: "Arcade" },
};

/** Until a commissioner picks one, each guild gets its own emblem from its id. */
export function defaultEmblem(seed: string): string {
  const keys = Object.keys(GUILD_EMBLEMS);
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return keys[h % keys.length];
}

/** A guild's mark: its emblem in a neon sign tube. The same mark everywhere a guild appears. */
export function GuildEmblem({ emblem, seed, className }: { emblem?: string | null; seed: string; className?: string }) {
  const key = emblem && GUILD_EMBLEMS[emblem] ? emblem : defaultEmblem(seed);
  const Icon = GUILD_EMBLEMS[key].icon;
  return (
    <span
      className={cn(
        "relative flex size-14 shrink-0 items-center justify-center rounded-2xl border-2 border-primary bg-black/70 text-primary shadow-[0_0_14px_-2px_var(--primary),inset_0_0_12px_-4px_var(--primary)]",
        className,
      )}
    >
      <Icon className="size-[52%] drop-shadow-[0_0_6px_var(--primary)]" strokeWidth={1.75} />
    </span>
  );
}
