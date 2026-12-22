/** One color per regular-season month (April → December), like position colors on a fantasy draft board. */
export const MONTH_SHORT = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const COLORS: Record<number, string> = {
  4: "#5fd38d", // Apr
  5: "#3ec7c7", // May
  6: "#4aa3ff", // Jun
  7: "#8b7bff", // Jul
  8: "#d46bff", // Aug
  9: "#ff6fae", // Sep
  10: "#ff8a4c", // Oct
  11: "#f2c14e", // Nov
  12: "#e85d5d", // Dec
};

export function monthColor(month: number | null | undefined): string {
  return (month && COLORS[month]) || "#8a8f98";
}

/** Release month (1–12) of a YYYY-MM-DD date, or null. */
export function releaseMonth(iso: string | null | undefined): number | null {
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return null;
  return Number(iso.slice(5, 7));
}
