"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { updateGuildSchema, type UpdateGuildFormValues } from "@/lib/schemas/guild.schema";
import { updateGuildAction } from "@/app/(app)/guilds/[guildId]/actions";
import type { Guild } from "@/types";

interface EditGuildDialogProps {
  guild: Guild;
}

export function EditGuildDialog({ guild }: EditGuildDialogProps) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } =
    useForm<UpdateGuildFormValues>({
      resolver: zodResolver(updateGuildSchema),
      defaultValues: {
        name: guild.name,
        description: guild.description ?? "",
        draft_format: guild.draft_format as UpdateGuildFormValues["draft_format"],
        max_roster_size: guild.max_roster_size,
      },
    });

  async function onSubmit(values: UpdateGuildFormValues) {
    setServerError(null);
    const result = await updateGuildAction(guild.id, values);
    if (result.error) {
      setServerError(result.error);
      return;
    }
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Pencil className="size-4 mr-1.5" />
          Edit Guild
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Guild</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-name">Guild Name *</Label>
            <Input id="edit-name" {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-description">Description</Label>
            <Input id="edit-description" placeholder="A short description…" {...register("description")} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Draft Format</Label>
              <Select
                defaultValue={guild.draft_format}
                onValueChange={(v) => setValue("draft_format", v as UpdateGuildFormValues["draft_format"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="snake">Snake</SelectItem>
                  <SelectItem value="linear">Linear</SelectItem>
                  <SelectItem value="auction">Auction</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-roster-size">Roster Size</Label>
              <Input
                id="edit-roster-size"
                type="number"
                min={4}
                max={20}
                {...register("max_roster_size", { valueAsNumber: true })}
              />
              {errors.max_roster_size && (
                <p className="text-xs text-destructive">{errors.max_roster_size.message}</p>
              )}
            </div>
          </div>

          {serverError && (
            <p className="text-xs text-destructive">{serverError}</p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
