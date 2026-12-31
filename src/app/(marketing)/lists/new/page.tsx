import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NewListForm } from "@/components/lists/ListEditor";

export const metadata: Metadata = { title: "New list" };

export default async function NewListPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 py-8">
      <h1 className="display-title text-2xl">New list</h1>
      <NewListForm />
    </div>
  );
}
