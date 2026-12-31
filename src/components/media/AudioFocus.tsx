"use client";

import { useEffect } from "react";
import { installAudioSession } from "@/lib/audio-session";

/** Keeps other apps' music playing until FlicksPicks actually makes a sound (see lib/audio-session). */
export function AudioFocus() {
  useEffect(() => installAudioSession(), []);
  return null;
}
