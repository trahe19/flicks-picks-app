import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listThreads } from "@/services/dm.service";
import { Messenger } from "@/components/dm/Messenger";

export const metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

export default async function MessagesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/messages");
  const threads = await listThreads(user.id).catch(() => []);
  return <Messenger me={user.id} initialThreads={threads} />;
}
