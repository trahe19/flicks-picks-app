"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { uploadAvatar } from "@/services/avatar.service";

export async function uploadAvatarAction(formData: FormData): Promise<{ url?: string; error?: string }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Sign in to change your photo.");

    const file = formData.get("photo");
    if (!(file instanceof File) || file.size === 0) throw new Error("Pick a photo first.");

    const url = await uploadAvatar(user.id, file);
    revalidatePath("/", "layout");
    return { url };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed." };
  }
}
