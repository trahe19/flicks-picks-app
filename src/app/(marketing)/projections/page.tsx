import { redirect } from "next/navigation";

/** /projections → next month's projections (this month until the 20th). */
export default function ProjectionsIndex() {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + (now.getUTCDate() >= 20 ? 1 : 0), 1));
  redirect(`/projections/${d.toISOString().slice(0, 7)}`);
}
