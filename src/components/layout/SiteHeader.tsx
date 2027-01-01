import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { SiteNav } from "@/components/layout/SiteNav";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { Clapperboard } from "lucide-react";
import { UserMenu } from "@/components/layout/UserMenu";
import { createClient } from "@/lib/supabase/server";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { MessagesLink } from "@/components/dm/MessagesLink";
import { LogMovieButton } from "@/components/ratings/LogMovieButton";
import { unreadCount } from "@/services/notifications.service";
import { after } from "next/server";
import { getVisitStreak, recordVisit } from "@/services/visit-streak.service";
import { StreakCelebration } from "@/components/daily/StreakCelebration";

/**
 * One header for the whole site: logo, 4 destinations, search, and an avatar
 * menu for everything personal. Phones get a bottom tab bar instead of links.
 * Destinations live in config/navigation.ts.
 */
export async function SiteHeader() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let name = "";
  let avatar: string | null = null;
  let premium = false;
  let admin = false;
  // Both at once (they don't depend on each other).
  const [unread, prof, streak] = user
    ? await Promise.all([
        unreadCount(user.id).catch(() => 0),
        supabase.from("profiles").select("display_name, avatar_url, is_premium, is_admin").eq("id", user.id).maybeSingle(),
        getVisitStreak(user.id),
      ])
    : [0, null, null];
  // Cinematic streak: today counts as soon as you open any page.
  if (user) after(() => recordVisit(user.id).catch(() => {}));
  if (user) {
    const data = prof?.data;
    name = data?.display_name ?? user.email ?? "";
    avatar = data?.avatar_url ?? null;
    premium = !!data?.is_premium;
    admin = !!data?.is_admin;
  }
  const initials = name.split(" ").map((n) => n[0] ?? "").join("").slice(0, 2).toUpperCase() || "?";

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-40 w-full border-b border-white/8 bg-background">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
          <Link href={user ? "/dashboard" : "/"} className="mr-1 flex shrink-0 items-center sm:mr-4" aria-label="FlicksPicks home">
            <Logo width={78} priority />
          </Link>
          <SiteNav signedIn={!!user} />
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <GlobalSearch />
            {user ? (
              <>
                <Link href="/studio" aria-label="Studio" title="Studio" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 px-2.5 text-sm font-medium text-foreground/90 transition hover:border-primary/60 hover:text-primary">
                  <Clapperboard className="size-4" />
                  <span className="hidden lg:inline">Studio</span>
                </Link>
                <LogMovieButton />
                <MessagesLink />
                <NotificationBell initialUnread={unread} />
                <UserMenu name={name} avatar={avatar} initials={initials} premium={premium} userId={user.id} admin={admin} streak={streak?.current ?? 0} />
                {streak && <StreakCelebration days={streak.current} />}
              </>
            ) : (
              <>
                <Link href="/login" className="text-sm font-medium text-muted-foreground hover:text-foreground">Sign in</Link>
                <Button size="sm" asChild className="font-semibold">
                  <Link href="/login?mode=signup">Create account</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
      <MobileTabBar signedIn={!!user} avatar={avatar} />
    </>
  );
}
