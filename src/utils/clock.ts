/**
 * Guild clocks. Real guilds live in real time; a simulation guild lives on its
 * own date (guilds.sim_date), which its owner moves forward from the sim bar.
 * Noon UTC keeps the date the same in every US time zone.
 */
export function clockFor(simDate?: string | null): Date {
  return simDate ? new Date(`${simDate.slice(0, 10)}T12:00:00Z`) : new Date();
}

export function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  return isoDay(new Date(new Date(`${day}T12:00:00Z`).getTime() + n * 86_400_000));
}
