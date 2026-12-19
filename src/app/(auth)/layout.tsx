import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { getUpcomingPosterMovies } from "@/services/movie.service";

/** Sign-in: a dim wall of upcoming posters behind the card, so the first screen already feels like movies. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const posters = (await getUpcomingPosterMovies(24).catch(() => [])).filter((m) => m.poster_url);
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4 py-12">
      {posters.length > 0 && (
        <div aria-hidden className="pointer-events-none absolute inset-0 grid -rotate-6 scale-125 grid-cols-4 gap-3 opacity-25 sm:grid-cols-6 lg:grid-cols-8">
          {[...posters, ...posters].slice(0, 48).map((m, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${m.id}-${i}`} src={m.poster_url!} alt="" className="aspect-[2/3] w-full rounded-lg object-cover" />
          ))}
        </div>
      )}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,oklch(0.1_0_0/0.75),oklch(0.1_0_0)_70%)]" />
      <div className="relative w-full max-w-sm">
        <Link href="/" className="mb-6 flex justify-center" aria-label="FlicksPicks home">
          <Logo variant="stacked" width={200} glow />
        </Link>
        {children}
        <p className="mt-6 text-center text-sm text-muted-foreground">Draft movies. Beat your friends. Every release date is a game day.</p>
      </div>
    </div>
  );
}
