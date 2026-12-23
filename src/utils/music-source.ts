/** Where a clip/edit song streams from, shared by server and browser code. */
export interface TrackRef {
  audio: string;
  source?: "audius" | "jamendo";
}
/** Song URLs we'll play: Jamendo files, or Audius streams. */
export const TRACK_URL = /^https:\/\/([\w.-]*jamendo\.com\/|api\.audius\.co\/v1\/tracks\/[A-Za-z0-9]{1,20}\/stream\?app_name=FlicksPicks$)/;
export const trackSource = (t: TrackRef) => t.source ?? (t.audio.includes("audius.co") ? "audius" : "jamendo");
export const sourceLabel = (t: TrackRef) => (trackSource(t) === "audius" ? "Audius" : "Jamendo");
