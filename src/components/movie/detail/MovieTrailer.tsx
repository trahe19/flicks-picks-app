/** Only YouTube embeds are allowed into the iframe. */
function safeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
    if (!u.pathname.startsWith("/embed/")) return null;
    // enablejsapi lets the page pause the trailer when another sound starts.
    return `https://www.youtube-nocookie.com${u.pathname}?enablejsapi=1`;
  } catch {
    return null;
  }
}

export function MovieTrailer({ url, title }: { url: string | null; title: string }) {
  const src = url ? safeEmbedUrl(url) : null;
  if (!src) return null;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Trailer</h2>
      <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-black">
        <iframe
          src={src}
          title={`${title} trailer`}
          className="absolute inset-0 size-full"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    </section>
  );
}
