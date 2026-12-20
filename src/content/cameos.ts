import { normalize } from "@/utils/fuzzy";

/**
 * Just for fun: FlicksPicks folks who were in real movies. Shown at the end of that
 * movie's cast, clearly tagged, linking to our About page.
 */
export interface Cameo {
  name: string;
  character: string;
  tag: string;
  href: string;
}

const CAMEOS: Array<{ title: string; year: number; cameo: Cameo }> = [
  { title: "The Alto Knights", year: 2025, cameo: { name: "Grant Geyer", character: "Extra", tag: "FlicksPicks co-founder", href: "/about" } },
];

export function cameosFor(title: string, year: number | null | undefined): Cameo[] {
  if (!year) return [];
  const t = normalize(title);
  return CAMEOS.filter((c) => normalize(c.title) === t && Math.abs(c.year - year) <= 1).map((c) => c.cameo);
}
