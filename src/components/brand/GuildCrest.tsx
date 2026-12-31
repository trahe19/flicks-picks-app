import { cn } from "@/lib/utils";

export function guildInitials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "G").slice(0, 2)).toUpperCase();
}

/** A guild's crest: a shield outlined in gold with its initials. The same mark everywhere a guild appears. */
export function GuildCrest({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("relative flex size-14 shrink-0 items-center justify-center", className)}>
      <svg viewBox="0 0 56 64" aria-hidden className="absolute inset-0 size-full">
        <path d="M28 2 52 10v20c0 16-10.5 26-24 32C14.5 56 4 46 4 30V10Z" className="fill-background/80 stroke-primary" strokeWidth="2" />
        <path d="M28 8 46 14v16c0 12-7.8 20-18 25C17.8 50 10 42 10 30V14Z" className="fill-none stroke-primary/30" strokeWidth="1" />
      </svg>
      <span className="num relative -mt-1 text-[1.35em] text-primary">{guildInitials(name)}</span>
    </span>
  );
}
