import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Users } from "lucide-react";
import { getInvitationByToken } from "@/services/invitation.service";
import { getGuildById } from "@/services/guild.service";
import { createClient } from "@/lib/supabase/server";
import { acceptInvitation } from "@/services/invitation.service";

interface Props {
  params: Promise<{ token: string }>;
}

export default async function InvitePage({ params }: Props) {
  const { token } = await params;
  const invitation = await getInvitationByToken(token);

  if (!invitation) notFound();

  const guild = await getGuildById(invitation.guild_id);
  if (!guild) notFound();

  const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";
  let userId: string | null = null;

  if (!isMock) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  }

  async function acceptAction() {
    "use server";
    if (userId) {
      await acceptInvitation(token, userId);
      redirect(`/guilds/${guild!.id}`);
    } else {
      redirect(`/login?next=/invite/${token}`);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-background">
      <Card className="w-full max-w-sm card-glow">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 rounded-full bg-primary/10 p-3 w-fit">
            <Users className="size-6 text-primary" />
          </div>
          <CardTitle>Guild Invitation</CardTitle>
          <CardDescription>
            You&apos;ve been invited to join <strong>{guild.name}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {userId ? (
            <form action={acceptAction}>
              <Button type="submit" className="w-full">Accept Invitation</Button>
            </form>
          ) : (
            <Button asChild className="w-full">
              <Link href={`/login?next=/invite/${token}`}>
                Sign in to Accept
              </Link>
            </Button>
          )}
          <Button variant="outline" asChild className="w-full">
            <Link href="/">Back to Home</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
