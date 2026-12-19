import { NextResponse } from "next/server";
import { searchEverything } from "@/services/search.service";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 80) ?? "";
  const results = await searchEverything(q);
  return NextResponse.json(results);
}
