import { ImageResponse } from "next/og";
import { getMovieDetail } from "@/services/movie-detail.service";
import { getMovieScores } from "@/services/ratings.service";
import { Frame, GOLD, OG_SIZE, Poster, img } from "@/components/og/frame";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A movie on FlicksPicks";

/** Link preview for a movie: poster, title, release date and the FlicksPicks score once there is one. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getMovieDetail(id).catch(() => null);
  if (!detail) {
    return new ImageResponse(<Frame><div style={{ display: "flex", fontSize: 64, fontWeight: 800, marginTop: 180 }}>FlicksPicks</div></Frame>, size);
  }
  const m = detail.movie;
  const score = (await getMovieScores([m.id])).get(m.id);
  const opens = m.release_date
    ? new Date(`${m.release_date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })
    : null;
  return new ImageResponse(
    <Frame backdrop={img(m.backdrop_url, "w1280")}>
      <Poster src={img(m.poster_url)} w={310} />
      <div style={{ display: "flex", flexDirection: "column", marginLeft: 56, flex: 1, paddingTop: 20 }}>
        <div style={{ display: "flex", fontSize: 64, fontWeight: 800, lineHeight: 1.05 }}>{m.title}</div>
        {opens && <div style={{ display: "flex", fontSize: 30, color: "rgba(244,239,230,0.7)", marginTop: 16 }}>{opens}</div>}
        {score && score.count > 0 ? (
          <div style={{ display: "flex", alignItems: "baseline", marginTop: 36 }}>
            <div style={{ display: "flex", fontSize: 100, fontWeight: 900, color: GOLD }}>{score.avg.toFixed(1)}</div>
            <div style={{ display: "flex", fontSize: 30, color: "rgba(244,239,230,0.6)", marginLeft: 14 }}>
              FlicksPicks score · {score.count} rating{score.count === 1 ? "" : "s"}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 32, color: GOLD, marginTop: 36 }}>Rate it on FlicksPicks</div>
        )}
      </div>
    </Frame>,
    size,
  );
}
