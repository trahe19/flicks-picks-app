/**
 * The iPhone audio session (Safari 17+; ignored elsewhere). While nothing of ours is audible it's
 * "ambient", so opening the app never stops someone's Spotify or podcast. The moment the app
 * actually plays sound (an edit's song, a soundtrack, a clip with sound on) it becomes "playback":
 * that takes over from other apps, like any video app, and plays even with the silent switch on.
 */
function setSession(type: "ambient" | "playback") {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== type) session.type = type;
  } catch {
    /* older browsers */
  }
}

/** Web Audio songs playing right now (the Studio engine's), and whether each is audible. */
const voices = new Map<object, boolean>();

/** An audio or video element of ours playing with sound. */
function mediaAudible(): boolean {
  if (typeof document === "undefined") return false;
  for (const el of document.querySelectorAll<HTMLMediaElement>("audio, video")) {
    if (!el.paused && !el.ended && !el.muted && el.volume > 0) return true;
  }
  return false;
}

export function refreshAudioSession() {
  if (typeof navigator === "undefined") return;
  setSession([...voices.values()].some(Boolean) || mediaAudible() ? "playback" : "ambient");
}

export function addVoice(voice: object, audible: boolean) {
  voices.set(voice, audible);
  refreshAudioSession();
}
export function removeVoice(voice: object) {
  voices.delete(voice);
  refreshAudioSession();
}
/** Call when a playing song is muted or unmuted. */
export function setVoiceAudible(voice: object | null | undefined, audible: boolean) {
  if (!voice || !voices.has(voice)) return;
  voices.set(voice, audible);
  refreshAudioSession();
}

let installed = false;
/** Start ambient, and follow every audio/video element on the page as it plays, pauses or (un)mutes. */
export function installAudioSession() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  setSession("ambient");
  const update = () => refreshAudioSession();
  for (const ev of ["play", "playing", "pause", "ended", "volumechange", "emptied"]) document.addEventListener(ev, update, true);
}
