"use client"

import * as React from "react"
import * as AvatarPrimitive from "@radix-ui/react-avatar"
import { Clapperboard, Drama, Film, Popcorn, Projector, Ticket, Video, Camera } from "lucide-react"
import { cn } from "@/lib/utils"

/** No photo yet: a movie icon on a tinted circle, picked from the person's initials so it stays the same everywhere. */
const DEFAULTS = [
  { Icon: Clapperboard, tone: "bg-amber-400/20 text-amber-300" },
  { Icon: Popcorn, tone: "bg-rose-500/20 text-rose-300" },
  { Icon: Film, tone: "bg-sky-500/20 text-sky-300" },
  { Icon: Projector, tone: "bg-violet-500/20 text-violet-300" },
  { Icon: Ticket, tone: "bg-emerald-500/20 text-emerald-300" },
  { Icon: Drama, tone: "bg-orange-500/20 text-orange-300" },
  { Icon: Video, tone: "bg-cyan-500/20 text-cyan-300" },
  { Icon: Camera, tone: "bg-fuchsia-500/20 text-fuchsia-300" },
]

function pickDefault(seed: string) {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return DEFAULTS[h % DEFAULTS.length]
}

function Avatar({ className, ...props }: React.ComponentProps<typeof AvatarPrimitive.Root>) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      className={cn("relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full", className)}
      {...props}
    />
  )
}

function AvatarImage({ className, ...props }: React.ComponentProps<typeof AvatarPrimitive.Image>) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn("aspect-square h-full w-full object-cover", className)}
      {...props}
    />
  )
}

function AvatarFallback({ className, children, ...props }: React.ComponentProps<typeof AvatarPrimitive.Fallback>) {
  // Initials (a short string) become a movie-themed default picture.
  if (typeof children === "string" && children.trim().length <= 3) {
    const { Icon, tone } = pickDefault(children.trim() || "?")
    return (
      <AvatarPrimitive.Fallback
        data-slot="avatar-fallback"
        aria-label={children}
        className={cn("flex h-full w-full items-center justify-center rounded-full text-sm font-medium", className, tone)}
        {...props}
      >
        <Icon className="size-[55%]" strokeWidth={1.75} aria-hidden />
      </AvatarPrimitive.Fallback>
    )
  }
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "flex h-full w-full items-center justify-center rounded-full bg-muted text-muted-foreground text-sm font-medium",
        className
      )}
      {...props}
    >
      {children}
    </AvatarPrimitive.Fallback>
  )
}

export { Avatar, AvatarImage, AvatarFallback }
