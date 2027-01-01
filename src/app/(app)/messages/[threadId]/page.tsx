import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listThreads, getThread } from "@/services/dm.service";
import { Messenger } from "@/components/dm/Messenger";

export const metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

export default async function ThreadPage({ params }: { params: Promise<{ threadId: string }> }) {
  const { threadId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/messages/${threadId}`);
  const thread = await getThread(threadId, user.id).catch(() => null);
  if (!thread) redirect("/messages");
  const threads = await listThreads(user.id).catch(() => []);
  return <Messenger me={user.id} initialThreads={threads} activeId={threadId} initialThread={thread} />;
}
