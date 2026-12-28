import { PageSkeleton } from "@/components/layout/PageSkeleton";

/** Shown the instant you tap a link, while the page's data loads (pages with their own skeleton use that). */
export default function Loading() {
  return <PageSkeleton />;
}
