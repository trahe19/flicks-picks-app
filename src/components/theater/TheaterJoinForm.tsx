"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Invite-code box styled for the cream "theater" look (the shared JoinCodeForm is dark-themed). */
export function TheaterJoinForm() {
  const router = useRouter();
  const [code, setCode] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (trimmed) router.push(`/guilds/join?code=${encodeURIComponent(trimmed)}`);
  }

  return (
    <form onSubmit={submit} className="flex max-w-sm items-stretch border-b-2 border-[#1a1512]">
      <label htmlFor="invite-code" className="sr-only">Invite code</label>
      <input
        id="invite-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Got an invite code?"
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent py-2 font-[family-name:var(--font-theater-marquee)] text-xl tracking-wider text-[#1a1512] placeholder:text-[#1a1512]/45 focus:outline-none"
      />
      <button type="submit" className="px-2 text-sm font-semibold text-[#a3201a] hover:underline">
        Join →
      </button>
    </form>
  );
}
