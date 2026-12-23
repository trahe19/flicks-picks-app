import { NextResponse } from "next/server";
import { assist } from "@/services/assistant.service";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 300) ?? "";
  const answer = await assist(q).catch(() => null);
  return NextResponse.json({ answer });
}
