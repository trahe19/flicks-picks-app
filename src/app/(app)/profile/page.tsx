import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Mail } from "lucide-react";
import { SignOutButton } from "@/components/layout/SignOutButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AvatarUploader } from "@/components/profile/AvatarUploader";
import { Badge } from "@/components/ui/badge";
import { getProfileById, updateProfile } from "@/services/auth.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { getUserRatings } from "@/services/ratings.service";
import { getTopFour } from "@/services/library.service";
import { DeleteAccount, UsernameField } from "@/components/profile/AccountControls";
import { MusicSettings, PrivacyToggle, TopFourPicker } from "@/components/profile/ProfileExtras";
import { getMusicPrefs } from "@/services/music.service";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "My Profile" };

export default async function ProfilePage() {
  let userId = MOCK_USER_ID;
  let userEmail: string | null = null;
  if (!USE_MOCK) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
    userId = user.id;
    userEmail = user.email ?? null;
  }

  const profile = await getProfileById(userId);
  const [rated, topFour, music] = USE_MOCK
    ? [[], [null, null, null, null], { autoplay: true, themeMovieId: null }]
    : await Promise.all([getUserRatings(userId), getTopFour(userId), getMusicPrefs(userId)]);
  const themeTitle = music.themeMovieId
    ? ((await createAdminClient().from("movies").select("title").eq("id", music.themeMovieId).maybeSingle()).data?.title ?? null)
    : null;
  const ratedMovies = [...new Map(rated.filter((r) => r.role === "movie").map((r) => [r.movie.id, { id: r.movie.id, title: r.movie.title }])).values()].sort((a, b) => a.title.localeCompare(b.title));

  if (!profile) redirect("/login");

  const initials = profile.display_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

  async function handleUpdate(values: { display_name?: string; bio?: string; favorite_genre?: string }) {
    "use server";
    await updateProfile(userId, values);
    redirect("/profile");
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <PageHeader title="My Profile" />

      {/* Profile header */}
      <Card>
        <CardContent className="pt-6 flex items-start gap-4">
          <AvatarUploader src={profile.avatar_url} initials={initials} />
          <div className="flex-1 min-w-0">
            <p className="text-lg font-bold">{profile.display_name}</p>
            {userEmail && (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground mt-0.5">
                <Mail className="size-3.5 shrink-0" />
                {userEmail}
              </p>
            )}
            {profile.bio && <p className="text-sm text-muted-foreground mt-0.5">{profile.bio}</p>}
            <div className="flex items-center gap-2 mt-2">
              {profile.favorite_genre && (
                <Badge variant="secondary">{profile.favorite_genre}</Badge>
              )}
              {profile.is_admin && <Badge variant="gold">Admin</Badge>}
              {profile.is_admin && (
                <Link href="/admin/movies" className="text-xs text-primary underline underline-offset-2">
                  Admin tools
                </Link>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link href={`/u/${userId}`} className="rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary/60">View my profile</Link>
        <Link href="/wrapped" className="rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary/60">My Wrapped</Link>
        <Link href="/lobby" className="rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary/60">Find friends</Link>
      </div>

      <UsernameField initial={(profile as { username?: string | null }).username ?? null} />
      <PrivacyToggle initial={profile.is_public !== false} />
      <TopFourPicker options={ratedMovies} initial={topFour.map((m) => m?.id ?? null)} />
      <MusicSettings
        initialAutoplay={music.autoplay}
        initialTheme={music.themeMovieId ? { id: music.themeMovieId, title: themeTitle ?? "Your pick" } : null}
        numberOne={topFour[0] ? { id: topFour[0].id, title: topFour[0].title } : null}
        initialSong={music.themeTrack?.preview ?? null}
      />

      {/* Edit form */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Edit Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={profile} onSubmit={handleUpdate} />
        </CardContent>
      </Card>

      <div className="flex items-center justify-between rounded-xl border p-4">
        <div>
          <p className="text-sm font-medium">Signed in{userEmail ? ` as ${userEmail}` : ""}</p>
        </div>
        <SignOutButton />
      </div>

      <Card className="border-destructive/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Delete account</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground mb-3">
            Removes your profile, ratings, posts and rosters for good. Guilds you own pass to another member.
          </p>
          <DeleteAccount />
        </CardContent>
      </Card>
    </div>
  );
}
