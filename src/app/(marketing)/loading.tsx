import { PageSkeleton } from "@/components/layout/PageSkeleton";

/** Shown the instant you tap a link, while the page's data loads (pages with their own skeleton use that). */
export default function Loading() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <PageSkeleton />
    </main>
  );
}
