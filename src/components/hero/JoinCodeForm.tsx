"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function JoinCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    router.push(`/guilds/join?code=${encodeURIComponent(trimmed)}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full max-w-xs">
      <Input
        placeholder="Invite code (e.g. FILMS-4821)"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        autoComplete="off"
        className="h-9 text-sm bg-white/5 border-white/15 placeholder:text-muted-foreground/60"
      />
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={!code.trim()}
        className="shrink-0 border-[oklch(0.82_0.18_200)] text-[oklch(0.82_0.18_200)] hover:bg-[oklch(0.82_0.18_200)]/8"
      >
        <LogIn className="size-4" />
      </Button>
    </form>
  );
}
