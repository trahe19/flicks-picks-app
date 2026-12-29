import { ImageResponse } from "next/og";
import { getPost } from "@/services/lobby.service";
import { Frame, GOLD, OG_SIZE, Poster, img } from "@/components/og/frame";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A rating on FlicksPicks";

/** Link preview for a rating: the poster, who rated it, the score and the start of the review. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = /^[0-9a-f-]{36}$/.test(id) ? await getPost(id, null) : null;
  if (!post) {
    return new ImageResponse(<Frame><div style={{ display: "flex", fontSize: 64, fontWeight: 800, marginTop: 180 }}>A post on FlicksPicks</div></Frame>, size);
  }
  const what = post.role === "movie" ? post.movie.title : post.person_name ? `${post.person_name} in ${post.movie.title}` : post.movie.title;
  const review = post.review ? (post.review.length > 140 ? `${post.review.slice(0, 137)}…` : post.review) : null;
  return new ImageResponse(
    <Frame backdrop={post.still ? post.still.replace("/w780/", "/w1280/") : img(post.movie.backdrop_url, "w1280")}>
      <Poster src={img(post.movie.poster_url)} w={310} />
      <div style={{ display: "flex", flexDirection: "column", marginLeft: 56, flex: 1, paddingTop: 10 }}>
        <div style={{ display: "flex", fontSize: 30, color: "rgba(244,239,230,0.7)" }}>{post.user.name} rated</div>
        <div style={{ display: "flex", fontSize: 58, fontWeight: 800, lineHeight: 1.08, marginTop: 10 }}>{what}</div>
        <div style={{ display: "flex", alignItems: "baseline", marginTop: 24 }}>
          <div style={{ display: "flex", fontSize: 110, fontWeight: 900, color: GOLD }}>{post.score.toFixed(1)}</div>
          <div style={{ display: "flex", fontSize: 36, color: "rgba(244,239,230,0.5)", marginLeft: 10 }}>/ 10</div>
        </div>
        {review && <div style={{ display: "flex", fontSize: 28, lineHeight: 1.35, color: "rgba(244,239,230,0.85)", marginTop: 12 }}>&ldquo;{review}&rdquo;</div>}
      </div>
    </Frame>,
    size,
  );
}
