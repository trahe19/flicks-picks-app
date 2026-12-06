export function TmdbAttribution() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>
        Movie data provided by{" "}
        <a
          href="https://www.themoviedb.org"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:opacity-100 opacity-70 transition-opacity"
        >
          TMDB
        </a>
        . This product uses the TMDB API but is not endorsed or certified by TMDB.
      </span>
    </span>
  );
}
