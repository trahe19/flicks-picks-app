/**
 * A new version of the site went live while this page was open: the page asks for code files or
 * server actions that no longer exist. A single reload fixes it.
 */
export function isStaleBuildError(message: string | undefined | null, name?: string): boolean {
  if (name === "ChunkLoadError") return true;
  return /ChunkLoadError|Loading chunk .* failed|Failed to load chunk|Failed to fetch dynamically imported module|server action .* was not found on the server|failed to find server action/i.test(message ?? "");
}

/** Reload once per visit (never in a loop). Returns true if it reloaded. */
export function reloadOnceForUpdate(): boolean {
  try {
    if (sessionStorage.getItem("fp-reloaded-for-update")) return false;
    sessionStorage.setItem("fp-reloaded-for-update", "1");
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/** True if this visit hasn't used its one update-reload yet. */
export function canReloadForUpdate(): boolean {
  try {
    return typeof sessionStorage !== "undefined" && !sessionStorage.getItem("fp-reloaded-for-update");
  } catch {
    return false;
  }
}
