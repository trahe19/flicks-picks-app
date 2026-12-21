"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { GuildForm } from "@/components/guild/GuildForm";
import { Card, CardContent } from "@/components/ui/card";

export default function NewGuildPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleCreate(values: Parameters<React.ComponentProps<typeof GuildForm>["onSubmit"]>[0]) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/guilds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to create guild");
        return;
      }
      router.push(`/guilds/${data.id}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <PageHeader title="Create a Guild" description="Your private league: set it up, then invite friends with the code." />
      <Card>
        <CardContent className="pt-6">
          {error && <p className="text-sm text-destructive mb-4">{error}</p>}
          <GuildForm onSubmit={handleCreate} loading={loading} />
        </CardContent>
      </Card>
    </div>
  );
}
