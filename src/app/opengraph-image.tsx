import { ImageResponse } from "next/og";
import { createAdminClient } from "@/lib/supabase/admin";
import { Frame, GOLD, OG_SIZE, Poster, img } from "@/components/og/frame";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "FlicksPicks: the fantasy movie league";
export const revalidate = 86400;

/** Link preview for the site itself (invites, the home page): the pitch over this year's biggest movies. */
export default async function Image() {
  const year = new Date().getUTCFullYear();
  const { data } = await createAdminClient()
    .from("movies")
    .select("poster_url")
    .gte("release_date", `${year}-01-01`)
    .lte("release_date", `${year}-12-31`)
    .not("poster_url", "is", null)
    .order("popularity", { ascending: false })
    .limit(5);
  const posters = (data ?? []).map((m) => img(m.poster_url, "w342"));
  return new ImageResponse(
    <Frame>
      <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 800, lineHeight: 1 }}>The fantasy movie league</div>
        <div style={{ display: "flex", fontSize: 32, color: "rgba(244,239,230,0.75)", marginTop: 18 }}>
          Draft this year&apos;s movies with friends. The hits score <span style={{ color: GOLD, marginLeft: 10 }}>FlicksPoints.</span>
        </div>
        <div style={{ display: "flex", gap: 22, marginTop: 40 }}>
          {posters.map((p, i) => (
            <Poster key={i} src={p} w={176} />
          ))}
        </div>
      </div>
    </Frame>,
    size,
  );
}
