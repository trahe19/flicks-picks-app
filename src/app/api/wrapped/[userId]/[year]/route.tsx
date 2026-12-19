import { ImageResponse } from "next/og";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { buildWrapped, isWrappedOut } from "@/services/wrapped.service";

/**
 * The shareable Wrapped image. ?format=story (1080×1920, default) for Instagram /
 * TikTok stories, ?format=og (1200×630) for link previews.
 */
export async function GET(req: Request, { params }: { params: Promise<{ userId: string; year: string }> }) {
  const { userId, year: y } = await params;
  const year = Number(y);
  const url = new URL(req.url);
  const og = url.searchParams.get("format") === "og";
  let preview = false;
  if (!isWrappedOut(year)) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !(await getProfileById(user.id))?.is_admin) return new Response("Not out yet", { status: 404 });
    preview = true;
  }
  const w = await buildWrapped(userId, year, { preview });
  if (!w) return new Response("Not found", { status: 404 });

  const W = og ? 1200 : 1080;
  const H = og ? 630 : 1920;
  const s = og ? 0.55 : 1; // scale type for the small card
  const top = w.topMovies.slice(0, og ? 3 : 5);
  const bg = "linear-gradient(160deg, #04111f 0%, #0a2a4a 45%, #0e6e86 100%)";
  const cyan = "#7ee8fa";

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: bg, color: "white", padding: 72 * s + 8, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 34 * s + 6, letterSpacing: 6, color: cyan, fontWeight: 700 }}>FLICKSPICKS WRAPPED {year}</div>
        <div style={{ display: "flex", fontSize: 84 * s + 10, fontWeight: 800, marginTop: 24 * s, lineHeight: 1.05 }}>{w.user.name}</div>
        <div style={{ display: "flex", fontSize: 46 * s + 6, marginTop: 12 * s, color: "#cfefff" }}>{w.personality.title}</div>

        <div style={{ display: "flex", gap: 48 * s, marginTop: 56 * s }}>
          {[
            [String(w.movieCount), "movies rated"],
            [String(w.hours), "hours watched"],
            [w.avgScore != null ? w.avgScore.toFixed(1) : "–", "average score"],
          ].map(([n, label]) => (
            <div key={label} style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 96 * s + 8, fontWeight: 800, color: cyan }}>{n}</div>
              <div style={{ display: "flex", fontSize: 30 * s + 4, color: "#cfefff" }}>{label}</div>
            </div>
          ))}
        </div>

        {!og && (
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, marginTop: 80 }}>My top movies</div>
        )}
        <div style={{ display: "flex", flexDirection: og ? "row" : "column", gap: og ? 24 : 26, marginTop: og ? 36 : 28 }}>
          {top.map((m, i) => (
            <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 24 * s + 4 }}>
              <div style={{ display: "flex", fontSize: 44 * s + 6, fontWeight: 800, width: 50 * s + 6, color: cyan }}>{i + 1}</div>
              {m.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.image} width={og ? 60 : 96} height={og ? 90 : 144} style={{ borderRadius: 10, objectFit: "cover" }} alt="" />
              ) : (
                <div style={{ display: "flex", width: og ? 60 : 96, height: og ? 90 : 144, borderRadius: 10, background: "#ffffff22" }} />
              )}
              {!og && (
                <div style={{ display: "flex", flexDirection: "column", maxWidth: 640 }}>
                  <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>{m.title.length > 28 ? m.title.slice(0, 27) + "…" : m.title}</div>
                  <div style={{ display: "flex", fontSize: 32, color: cyan }}>{m.score.toFixed(1)}</div>
                </div>
              )}
            </div>
          ))}
        </div>

        {!og && (w.topActors[0] || w.topDirectors[0]) && (
          <div style={{ display: "flex", gap: 40, marginTop: 64 }}>
            {w.topActors[0] && (
              <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                <div style={{ display: "flex", fontSize: 28, color: "#cfefff" }}>Performance of the year</div>
                <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>{w.topActors[0].title}</div>
                <div style={{ display: "flex", fontSize: 28, color: cyan }}>{w.topActors[0].detail}</div>
              </div>
            )}
            {w.topDirectors[0] && (
              <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                <div style={{ display: "flex", fontSize: 28, color: "#cfefff" }}>Director of the year</div>
                <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>{w.topDirectors[0].title}</div>
                <div style={{ display: "flex", fontSize: 28, color: cyan }}>{w.topDirectors[0].detail}</div>
              </div>
            )}
          </div>
        )}

        <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", alignItems: "flex-end", fontSize: 30 * s + 4, color: "#cfefff" }}>
          <div style={{ display: "flex" }}>{w.topGenre ? `Top genre: ${w.topGenre.name}` : ""}</div>
          <div style={{ display: "flex", fontWeight: 700, color: "white" }}>flickspicks</div>
        </div>
      </div>
    ),
    { width: W, height: H, headers: { "Cache-Control": preview ? "private, no-store" : "public, max-age=3600" } }
  );
}
