/** Profile soundtrack: shared between the server and the settings screen. */
export const MAX_THEME_SONGS = 12;

/** One song on a profile soundtrack. */
export interface ThemeSong {
  name: string;
  artist: string;
  preview: string;
  movie_id: string;
  movie_title: string;
  artwork: string | null;
}
