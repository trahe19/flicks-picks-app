import { ImageResponse } from "next/og";
import { createClient } from "@/lib/supabase/server";
import { getDraftRecap } from "@/services/draft-recap.service";

/** Your draft night card (1080×1350, made for posting): your picks, your grade, your guild. */
export async function GET(_req: Request, { params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Sign in", { status: 401 });
  const r = await getDraftRecap(guildId, user.id);
  if (!r) return new Response("Not found", { status: 404 });
  const gold = "#e8b64c";
  const posters = r.picks.slice(0, 12);
  const cols = posters.length > 9 ? 4 : 3;
  const pw = cols === 4 ? 210 : 280;
  return new ImageResponse(
    (
      <div style={{ width: 1080, height: 1350, display: "flex", flexDirection: "column", background: "#0d0c0b", color: "#f4efe6", padding: 72, fontFamily: "serif" }}>
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 8, color: gold }}>FLICKSPICKS · DRAFT NIGHT {r.season}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 28 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 76, lineHeight: 1.05 }}>{r.name}</div>
            <div style={{ display: "flex", fontSize: 30, color: "#a59d90", marginTop: 10 }}>{r.guildName}</div>
          </div>
          {r.grade && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <div style={{ display: "flex", fontSize: 150, lineHeight: 1, color: gold }}>{r.grade}</div>
              {r.rank && <div style={{ display: "flex", fontSize: 26, color: "#a59d90" }}>{`${r.rank} of ${r.of} drafts`}</div>}
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 56 }}>
          {posters.map((p, i) =>
            p.poster_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={p.poster_url} width={pw} height={pw * 1.5} style={{ borderRadius: 10, objectFit: "cover" }} alt="" />
            ) : (
              <div key={i} style={{ display: "flex", width: pw, height: pw * 1.5, borderRadius: 10, background: "#1c1a17", alignItems: "center", justifyContent: "center", padding: 16, fontSize: 24, textAlign: "center" }}>{p.title}</div>
            ),
          )}
        </div>
        {r.bestValue && <div style={{ display: "flex", marginTop: "auto", fontSize: 28, color: "#a59d90" }}>{`Steal of the draft: ${r.bestValue}`}</div>}
      </div>
    ),
    { width: 1080, height: 1350 },
  );
}
