"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { currentSeasonYear } from "@/utils/season";

const schema = z.object({
  name: z.string().min(3, "Name must be at least 3 characters").max(60),
  description: z.string().max(200).optional(),
  season_year: z.coerce.number().int().min(2024).max(2030),
  draft_format: z.enum(["snake", "linear", "auction"]),
  max_roster_size: z.coerce.number().int().min(4).max(20),
});

type FormValues = z.infer<typeof schema>;

interface GuildFormProps {
  onSubmit: (values: FormValues) => Promise<void>;
  loading?: boolean;
}

export function GuildForm({ onSubmit, loading }: GuildFormProps) {
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      season_year: currentSeasonYear(),
      draft_format: "snake",
      max_roster_size: 10,
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="name">Guild Name *</Label>
        <Input id="name" placeholder="The Reel Critics" {...register("name")} />
        {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <Input id="description" placeholder="A short description…" {...register("description")} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Draft Format</Label>
          <Select defaultValue="snake" onValueChange={(v) => setValue("draft_format", v as FormValues["draft_format"])}>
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
          <Label htmlFor="max_roster_size">Roster Size</Label>
          <Input id="max_roster_size" type="number" min={4} max={20} {...register("max_roster_size")} />
          {errors.max_roster_size && <p className="text-xs text-destructive">{errors.max_roster_size.message}</p>}
        </div>
      </div>

      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Creating…" : "Create Guild"}
      </Button>
    </form>
  );
}
