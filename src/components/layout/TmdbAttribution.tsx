export function TmdbAttribution() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <img
        src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"
        alt="TMDB"
        width={64}
        height={14}
        className="inline-block opacity-70"
      />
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
