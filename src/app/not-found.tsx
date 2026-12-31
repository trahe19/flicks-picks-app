import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Mascot } from "@/components/brand/Logo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-4 text-foreground">
      <Mascot width={300} open />
      <div className="space-y-2 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold">Cut from the final edit</h1>
        <p className="text-muted-foreground">This page doesn&apos;t exist.</p>
      </div>
      <Button asChild variant="outline">
        <Link href="/">Back to Home</Link>
      </Button>
    </div>
  );
}
