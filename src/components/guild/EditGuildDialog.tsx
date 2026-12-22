"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { updateGuildSchema, type UpdateGuildFormValues } from "@/lib/schemas/guild.schema";
import { updateGuildAction } from "@/app/(app)/guilds/[guildId]/actions";
import type { Guild } from "@/types";

/** Edit the guild's name and description. Everything else is edited in its own section. */
export function EditGuildDialog({ guild }: { guild: Guild }) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<UpdateGuildFormValues>({
    resolver: zodResolver(updateGuildSchema),
    defaultValues: { name: guild.name, description: guild.description ?? "" },
  });

  async function onSubmit(values: UpdateGuildFormValues) {
    setServerError(null);
    const result = await updateGuildAction(guild.id, { name: values.name, description: values.description });
    if (result.error) return setServerError(result.error);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Pencil className="mr-1.5 size-4" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Name & description</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-name">Guild name</Label>
            <Input id="edit-name" {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-description">Description</Label>
            <Input id="edit-description" placeholder="A short description…" {...register("description")} />
          </div>
          {serverError && <p className="text-xs text-destructive">{serverError}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Saving…" : "Save"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
