/**
 * PostgREST filter for finding members by name or @username: "tyler", "@trahe19" and "Tyler R"
 * all work. Characters that would break the filter are dropped.
 */
export function userSearchFilter(q: string): string | null {
  const text = q.trim().replace(/^@+/, "").replace(/[%_,()*\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  if (text.length < 2) return null;
  return `display_name.ilike.%${text}%,username.ilike.%${text.replace(/\s/g, "")}%`;
}
