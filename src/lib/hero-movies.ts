export type HeroMovie = {
  id: string;
  title: string;
  genre: string;
  rating: number;
  status: "Draft" | "Watchlist" | "Scouted";
  posterSrc: string;
  /** Present only for real catalog movies — drives the hover card and the link to /movies/[id]. */
  details?: HeroMovieDetails;
};

export type HeroMovieDetails = {
  href: string;
  releaseDate: string | null;
  runtimeMinutes: number | null;
  genres: string[];
  anticipationRank: number;
  topCast: string[];
};

export const heroMovies: HeroMovie[] = [
  {
    id: "aurora",
    title: "Aurora Chronicles",
    genre: "Fantasy",
    rating: 95,
    status: "Draft",
    posterSrc: "/hero-posters/aurora.png",
  },
  {
    id: "neo-shadows",
    title: "Neo Shadows",
    genre: "Sci-Fi",
    rating: 84,
    status: "Scouted",
    posterSrc: "/hero-posters/neo-shadows.png",
  },
  {
    id: "ember-fall",
    title: "Ember Fall",
    genre: "Drama",
    rating: 87,
    status: "Watchlist",
    posterSrc: "/hero-posters/ember-fall.png",
  },
  {
    id: "silent-reverie",
    title: "Silent Reverie",
    genre: "Thriller",
    rating: 91,
    status: "Draft",
    posterSrc: "/hero-posters/silent-reverie.png",
  },
  {
    id: "rift-of-maridian",
    title: "Rift of Maridian",
    genre: "Action",
    rating: 88,
    status: "Scouted",
    posterSrc: "/hero-posters/rift-of-maridian.png",
  },
];