"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Send, CheckCircle } from "lucide-react";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
});

type FormValues = z.infer<typeof schema>;

interface InviteFormProps {
  guildId: string;
}

export function InviteForm({ guildId }: InviteFormProps) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guild_id: guildId, invited_email: values.email }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Failed to send invitation");
      return;
    }
    setSent(true);
    reset();
    setTimeout(() => setSent(false), 4000);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="invite-email">Email Address</Label>
        <div className="flex gap-2">
          <Input
            id="invite-email"
            type="email"
            placeholder="friend@example.com"
            {...register("email")}
            className="flex-1"
          />
          <Button type="submit" size="sm" disabled={isSubmitting}>
            {isSubmitting ? "Sending…" : <><Send className="size-4 mr-1" />Invite</>}
          </Button>
        </div>
        {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
        {error && <p className="text-xs text-destructive">{error}</p>}
        {sent && (
          <p className="flex items-center gap-1 text-xs text-green-500">
            <CheckCircle className="size-3" /> Invitation sent!
          </p>
        )}
      </div>
    </form>
  );
}
