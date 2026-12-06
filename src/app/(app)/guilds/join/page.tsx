import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertCircle, CheckCircle, XCircle, Film } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { joinGuildByInviteCode } from "@/services/guild.service";

export const metadata: Metadata = { title: "Join Guild — Flicks Picks" };

interface Props {
  searchParams: Promise<{ code?: string }>;
}

function StatusCard({
  icon: Icon,
  iconClass,
  title,
  body,
  actions,
}: {
  icon: React.ElementType;
  iconClass: string;
  title: string;
  body: string | React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border bg-card p-8 text-center space-y-5 shadow-sm">
      <div className="flex flex-col items-center gap-4">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Film className="size-4" />
          <span className="text-xs font-semibold tracking-widest uppercase">Flicks Picks</span>
        </div>
        <div className={`size-12 rounded-full flex items-center justify-center ${iconClass}`}>
          <Icon className="size-6" />
        </div>
      </div>
      <div className="space-y-2">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
      </div>
      {actions && <div className="flex flex-col gap-2">{actions}</div>}
    </div>
  );
}

export default async function JoinGuildPage({ searchParams }: Props) {
  const { code } = await searchParams;

  if (!code) {
    redirect("/guilds");
  }

  // Auth check
  let userId: string;
  if (USE_MOCK) {
    userId = MOCK_USER_ID;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect(`/login?next=/guilds/join?code=${encodeURIComponent(code)}`);
    }

    userId = user.id;
  }

  const result = await joinGuildByInviteCode(userId, code.trim().toUpperCase());

  if ("error" in result) {
    const isAlreadyMember = result.error.includes("already a member");
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="w-full max-w-sm">
          <StatusCard
            icon={isAlreadyMember ? AlertCircle : XCircle}
            iconClass={
              isAlreadyMember
                ? "bg-amber-500/10 text-amber-500"
                : "bg-destructive/10 text-destructive"
            }
            title={isAlreadyMember ? "Already a member" : "Couldn't join guild"}
            body={result.error}
            actions={
              <Button asChild className="w-full">
                <Link href="/guilds">View My Guilds</Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  // Success — redirect to the guild
  redirect(`/guilds/${result.guild.id}`);
}
