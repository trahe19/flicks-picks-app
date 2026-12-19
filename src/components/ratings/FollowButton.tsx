"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { followAction } from "@/app/actions/ratings";

export function FollowButton({ userId, following, size = "sm" }: { userId: string; following: boolean; size?: "sm" | "default" }) {
  const [on, setOn] = useState(following);
  const [pending, start] = useTransition();
  return (
    <Button
      size={size}
      variant={on ? "outline" : "default"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await followAction(userId, !on);
          if (!r.error) setOn(!on);
        })
      }
    >
      {on ? "Following" : "Follow"}
    </Button>
  );
}
