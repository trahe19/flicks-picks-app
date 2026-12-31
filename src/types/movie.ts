import type { MovieRow, MovieStatsRow } from "./database";

export type Movie = MovieRow;
export type MovieStats = MovieStatsRow;

export interface MovieWithStats extends Movie {
  stats: MovieStats | null;
  /** Projected FlicksPoints for the season (draft pool only). */
  projected?: number;
}

/** Extensible draftable abstraction — actors and directors will implement this same interface. */
export interface Draftable {
  id: string;
  type: "movie" | "actor" | "director";
  displayName: string;
  imageUrl: string | null;
  description: string | null;
}

export function movieToDraftable(movie: Movie): Draftable {
  return {
    id: movie.id,
    type: "movie",
    displayName: movie.title,
    imageUrl: movie.poster_url,
    description: movie.overview,
  };
}

export interface TmdbSearchResult {
  id: number;
  title: string;
  release_date: string;
  poster_path: string | null;
  overview: string;
  genre_ids: number[];
  popularity?: number;
  vote_count?: number;
}

export interface OmdbResult {
  imdbID: string;
  Title: string;
  Year: string;
  Poster: string;
  imdbRating: string;
  Metascore: string;
  Ratings: Array<{ Source: string; Value: string }>;
  BoxOffice: string;
  Awards: string;
  Runtime: string;
}

/** TMDB-only scouting info for the draft-room movie card (the movie row itself is already loaded). */
export interface DraftMovieInfo {
  trailerUrl: string | null;
  cast: Array<{ name: string; character: string; photoUrl: string | null }>;
  directors: string[];
  studios: string[];
}
