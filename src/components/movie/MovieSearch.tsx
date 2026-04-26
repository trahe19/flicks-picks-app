"use client";

import { useState, useCallback } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { MovieWithStats } from "@/types";

interface MovieSearchProps {
  onSelect: (movie: MovieWithStats) => void;
  excludeIds?: string[];
  placeholder?: string;
}

export function MovieSearch({ onSelect, excludeIds = [], placeholder = "Search movies…" }: MovieSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MovieWithStats[]>([]);
  const [loading, setLoading] = useState(false);

  const search = useCallback(async (q: string) => {
    if (q.trim().length < 2) { setResults([]); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/movies/search?q=${encodeURIComponent(q)}`);
      const data: MovieWithStats[] = await res.json();
      setResults(data.filter((m) => !excludeIds.includes(m.id)));
    } finally {
      setLoading(false);
    }
  }, [excludeIds]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setQuery(val);
    search(val);
  }

  function handleSelect(movie: MovieWithStats) {
    onSelect(movie);
    setQuery("");
    setResults([]);
  }

  return (
    <div className="relative w-full">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder={placeholder}
          value={query}
          onChange={handleChange}
        />
      </div>

      {(loading || results.length > 0) && (
        <div className="absolute top-full mt-1 w-full z-50 rounded-lg border bg-popover shadow-lg overflow-hidden">
          {loading ? (
            <div className="space-y-2 p-3">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <ul className="max-h-64 overflow-y-auto py-1">
              {results.map((movie) => (
                <li
                  key={movie.id}
                  role="option"
                  aria-selected={false}
                  className="flex items-center gap-3 px-3 py-2 hover:bg-accent cursor-pointer text-sm"
                  onClick={() => handleSelect(movie)}
                >
                  <span className="font-medium">{movie.title}</span>
                  {movie.release_year && (
                    <span className="text-muted-foreground ml-auto shrink-0">{movie.release_year}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
