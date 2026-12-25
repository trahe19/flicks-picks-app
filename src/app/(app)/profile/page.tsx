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
import { NudgeSetting } from "@/components/layout/Nudges";
import { getMusicPrefs } from "@/services/music.service";
import { PushSettings } from "@/components/push/PushSettings";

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
    ? [[], [null, null, null, null], { autoplay: true, themeMovieId: null, themeSongs: [] }]
    : await Promise.all([getUserRatings(userId), getTopFour(userId), getMusicPrefs(userId)]);
  const ratedMovies = [...new Map(rated.filter((r) => r.role === "movie").map((r) => [r.movie.id, { id: r.movie.id, title: r.movie.title }])).values()].sort((a, b) => a.title.localeCompare(b.title));

  if (!profile) redirect("/login");

  const initials = profile.display_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

  const username = (profile as { username?: string | null }).username ?? null;

  async function handleUpdate(values: { display_name?: string; bio?: string; favorite_genre?: string }) {
    "use server";
    // A name is optional: left blank, your username stands in for it (and the name line is hidden).
    const name = values.display_name?.trim() ?? "";
    await updateProfile(userId, { ...values, display_name: name || username || profile!.display_name });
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

      {/* Who you are: your @username leads your profile; a name is optional. */}
      <UsernameField initial={username} />
      <Card id="edit-profile" className="scroll-mt-20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Edit Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={profile} username={username} onSubmit={handleUpdate} />
        </CardContent>
      </Card>

      <PushSettings />
      <div id="music" className="scroll-mt-20">
        <MusicSettings
          initialAutoplay={music.autoplay}
          initialSongs={music.themeSongs}
          numberOne={topFour[0] ? { id: topFour[0].id, title: topFour[0].title } : null}
        />
      </div>
      <div id="top-movies" className="scroll-mt-20">
        <TopFourPicker options={ratedMovies} initial={topFour.map((m) => m?.id ?? null)} />
      </div>
      <PrivacyToggle initial={profile.is_public !== false} />
      <NudgeSetting />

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
