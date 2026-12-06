"use client";

import { useState } from "react";
import { Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { deleteGuildAction } from "@/app/(app)/guilds/[guildId]/actions";

interface DeleteGuildDialogProps {
  guildId: string;
  guildName: string;
}

export function DeleteGuildDialog({ guildId, guildName }: DeleteGuildDialogProps) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmed = confirmation.trim() === guildName;

  async function handleDelete() {
    if (!confirmed) return;
    setLoading(true);
    setError(null);
    const result = await deleteGuildAction(guildId);
    // deleteGuildAction redirects on success — only reaches here on error
    if (result?.error) {
      setError(result.error);
      setLoading(false);
    }
  }

  function handleOpenChange(next: boolean) {
    if (loading) return;
    setOpen(next);
    if (!next) {
      setConfirmation("");
      setError(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="destructive">
          <Trash2 className="size-4 mr-1.5" />
          Delete Guild
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-5 text-destructive" />
            Delete Guild
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <p className="text-sm text-muted-foreground">
            This will permanently delete <span className="font-semibold text-foreground">{guildName}</span> and all of its data, including drafts, picks, and standings. This cannot be undone.
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="delete-confirm">
              Type <span className="font-mono font-semibold text-foreground">{guildName}</span> to confirm
            </Label>
            <Input
              id="delete-confirm"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder={guildName}
              autoComplete="off"
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              disabled={!confirmed || loading}
            >
              {loading ? "Deleting…" : "Delete Guild"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
