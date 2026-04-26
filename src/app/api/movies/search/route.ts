import { NextResponse } from "next/server";
import { searchMovies } from "@/services/movie.service";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";

  if (q.length < 2) {
    return NextResponse.json([]);
  }

  const movies = await searchMovies(q);
  // Return movies with null stats for search results
  return NextResponse.json(movies.map((m) => ({ ...m, stats: null })));
}
