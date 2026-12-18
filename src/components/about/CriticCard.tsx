import Image from "next/image";
import type { Critic } from "@/content/about";

const ACCENTS = ["var(--neon-cyan)", "var(--neon-magenta)", "var(--neon-gold)", "var(--neon-blue)"];

/** Founder card. Shows a photo when one is set in content/about.ts, else a neon initials badge. */
export function CriticCard({ critic, index }: { critic: Critic; index: number }) {
  const accent = ACCENTS[index % ACCENTS.length];
  return (
    <div className="glass-card flex flex-col items-center rounded-xl p-6 text-center transition-transform hover:scale-[1.02]">
      <div className="relative size-24 overflow-hidden rounded-full border-2" style={{ borderColor: accent, boxShadow: `0 0 24px color-mix(in oklch, ${accent} 35%, transparent)` }}>
        {critic.photo ? (
          <Image src={critic.photo} alt={critic.name} fill sizes="96px" className="object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center bg-white/5 text-2xl font-extrabold" style={{ color: accent }}>
            {critic.initials}
          </div>
        )}
      </div>
      <h3 className="mt-4 font-bold">{critic.name}</h3>
      <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: accent }}>{critic.role}</p>
      {critic.badge && (
        <span className="mt-2 rounded-full border border-[var(--neon-gold)]/40 bg-[var(--neon-gold)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--neon-gold)]">
          {critic.badge}
        </span>
      )}
      <p className="mt-3 text-sm text-muted-foreground">{critic.blurb}</p>
    </div>
  );
}
