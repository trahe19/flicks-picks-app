import { Logo } from "@/components/brand/Logo";
import { FEATURE_VIDEO } from "@/content/site";

/**
 * Wide cinematic video banner for the homepage. Muted autoplay loop (browsers only
 * autoplay muted video); people can unmute with the player controls.
 */
export function FeatureVideo({ compact = false }: { compact?: boolean }) {
  const { youtubeId, title, caption } = FEATURE_VIDEO;
  const params = new URLSearchParams({
    autoplay: "1", mute: "1", loop: "1", playlist: youtubeId,
    controls: "1", modestbranding: "1", rel: "0", playsinline: "1",
  });

  return (
    <section aria-label={title} className={compact ? "mb-10" : "px-4 py-16 sm:px-6"}>
      <div className={compact ? "mx-auto max-w-5xl text-left" : "mx-auto max-w-6xl"}>
        {!compact && <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "var(--neon-cyan)" }}>
              Now showing
            </p>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{caption}</p>
          </div>
          <Logo width={150} className="hidden shrink-0 opacity-90 sm:block" />
        </div>}

        {/* Marquee frame */}
        <div className="relative rounded-2xl p-[2px] cinematic-glow"
          style={{ background: "linear-gradient(135deg, var(--neon-blue), var(--neon-magenta), var(--neon-gold))" }}>
          <div className="relative aspect-video overflow-hidden rounded-[14px] bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}?${params}`}
              title={title}
              className="absolute inset-0 size-full"
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
            {/* Logo bug, like a network watermark */}
            <div className="pointer-events-none absolute right-3 top-3 rounded-md bg-black/50 p-1 backdrop-blur-sm">
              <Logo width={90} className="opacity-80" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
