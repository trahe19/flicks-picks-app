import Link from "next/link";
import { Film } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Link href="/" className="flex items-center gap-2 font-bold text-xl mb-8">
        <Film className="size-6 text-primary" />
        Flicks Picks
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
