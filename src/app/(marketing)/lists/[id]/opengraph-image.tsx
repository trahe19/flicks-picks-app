import { ImageResponse } from "next/og";
import { getList } from "@/services/lists.service";
import { Frame, OG_SIZE, Poster, img } from "@/components/og/frame";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A list on FlicksPicks";

/** Link preview for a list (top 10, tier list): its title, who made it, and its first posters in order. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const list = /^[0-9a-f-]{36}$/.test(id) ? await getList(id, null) : null;
  if (!list) {
    return new ImageResponse(<Frame><div style={{ display: "flex", fontSize: 64, fontWeight: 800, marginTop: 180 }}>A list on FlicksPicks</div></Frame>, size);
  }
  const items = [...list.items].sort((a, b) => a.position - b.position).slice(0, 5);
  return new ImageResponse(
    <Frame backdrop={null}>
      <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
        <div style={{ display: "flex", fontSize: 28, color: "rgba(244,239,230,0.7)" }}>A list by {list.owner}</div>
        <div style={{ display: "flex", fontSize: 60, fontWeight: 800, marginTop: 6, lineHeight: 1.05 }}>{list.title}</div>
        <div style={{ display: "flex", gap: 22, marginTop: 34 }}>
          {items.map((it, i) => (
            <div key={it.movie_id} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <Poster src={img(it.poster_url, "w342")} w={196} />
              <div style={{ display: "flex", fontSize: 26, fontWeight: 800, marginTop: 8, color: "rgba(244,239,230,0.8)" }}>{i + 1}</div>
            </div>
          ))}
        </div>
      </div>
    </Frame>,
    size,
  );
}
