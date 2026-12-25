"use client";

import { segThumb } from "@/components/studio/thumb";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { preconnect, preload } from "react-dom";
import Link from "next/link";
import {
  ArrowDown, ArrowUp, Bookmark, Check, Clapperboard, Copy, Layers, Merge, Mic, Music2, Pause, Play, Plus, Popcorn, Redo2, Scissors, Search, Square, Trash2, Undo2, Upload, Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SoundtrackPlayer } from "@/components/ratings/SoundtrackPlayer";
import { loadYouTube, ytThumb, type YTPlayer } from "@/components/clips/youtube";
import { EditEngine, decodeTrack, editLength, playMusic, segmentTimes } from "@/components/studio/engine";
import { detectBeats, editBeats, findDrop, type BeatGrid } from "@/components/studio/beats";
import { createEditAction, movieVideosAction, myIdAction, sceneSearchAction, searchStudioMoviesAction, vibeTracksAction } from "@/app/actions/recast";
import { createClient } from "@/lib/supabase/client";
import type { ClipTrack, ClipVideo } from "@/services/clip.service";
import { MAX_LAYERS, type ClipFx, type EditData, type EditLayer, type EditMusic, type EditSegment, type StudioMovie } from "@/services/studio.service";
import { cn } from "@/lib/utils";
import { TrimBar } from "@/components/studio/TrimBar";
import { claimSound } from "@/components/media/bus";
import { UploadPicker } from "@/components/studio/UploadPicker";
import { deleteSavedAction, popularClipsAction, popularSongsAction, saveItemAction, savedListAction } from "@/app/actions/studio-library";
import type { PopularClip, SavedItem } from "@/services/studio-library.service";
import { EditorTimeline } from "@/components/studio/EditorTimeline";
import { clearCurrent, currentDraftId, deleteDraft, listDrafts, loadVoice, saveDraft, saveVoice, type StudioDraft } from "@/components/studio/drafts";

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
type Fx = { rate: number; reverb: number; bass: number; volume: number; start: number };
const MAX = 180; // seconds per edit (and per voiceover)
const VIBES = [
  { label: "Remixes of hits", tag: "hits" },
  { label: "Edit classics", tag: "classics" },
  { label: "Romance", tag: "romance" },
  { label: "Hype", tag: "hype" },
  { label: "Emotional", tag: "emotional" },
  { label: "Cinematic", tag: "cinematic" },
  { label: "Happy", tag: "happy" },
  { label: "R&B", tag: "r&b" },
  { label: "Phonk", tag: "phonk" },
  { label: "Lo-fi", tag: "lofi" },
  { label: "Trap", tag: "trap" },
  { label: "Synthwave", tag: "synthwave" },
  { label: "Epic", tag: "epic" },
  { label: "Sad", tag: "sad" },
  { label: "Chill", tag: "chill" },
  { label: "Drill", tag: "drill" },
  { label: "Dark", tag: "dark" },
  { label: "Hip-hop", tag: "hip hop" },
  { label: "Slowed", tag: "slowed" },
  { label: "Funk", tag: "funk" },
  { label: "Sped up", tag: "sped up" },
  { label: "Jersey club", tag: "jersey club" },
  { label: "Edit audio", tag: "edit" },
];
const PRESETS: Array<{ label: string; rate: number; reverb: number; bass: number }> = [
  { label: "Original", rate: 1, reverb: 0, bass: 0 },
  { label: "Slowed + reverb", rate: 0.82, reverb: 0.7, bass: 3 },
  { label: "Sped up", rate: 1.25, reverb: 0, bass: 0 },
  { label: "Bass boosted", rate: 1, reverb: 0.1, bass: 10 },
  { label: "Dreamy", rate: 0.9, reverb: 0.9, bass: 0 },
];

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** FlicksPicks Studio: splice movie moments, change their speed, add music with effects and your voice. */
export function Studio({ signedIn }: { signedIn: boolean }) {
  // Start talking to YouTube and the music hosts right away, so the first clip and song load fast.
  preconnect("https://www.youtube.com");
  preconnect("https://i.ytimg.com");
  preconnect("https://api.audius.co");
  preload("https://www.youtube.com/iframe_api", { as: "script" });
  // ── Edit state ────────────────────────────────────────────────────────
  const [segments, setSegments] = useState<EditSegment[]>([]);
  const [track, setTrack] = useState<ClipTrack | null>(null);
  const [fx, setFx] = useState<Fx>({ rate: 1, reverb: 0, bass: 0, volume: 0.85, start: 0 });
  // The clips' own sound starts at full; turn it down to let your song or voiceover lead.
  const [clipVolume, setClipVolume] = useState(1);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [voiceVolume, setVoiceVolume] = useState(1);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [layers, setLayers] = useState<EditLayer[]>([]);

  // ── Saved clips and sounds (your library for other edits) ──
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const flash = (text: string) => {
    setNote(text);
    setTimeout(() => setNote((n) => (n === text ? null : n)), 2600);
  };
  useEffect(() => {
    if (signedIn) savedListAction().then((r) => setSaved(r.items));
  }, [signedIn]);
  const saveForLater = (seg: EditSegment) => {
    if (!signedIn) return flash("Sign in to save clips.");
    void saveItemAction("clip", seg).then((r) => {
      if (r.item) {
        setSaved((x) => [r.item!, ...x]);
        flash("Saved. Find it under Add clips → Saved.");
      } else flash(r.error ?? "Couldn't save that clip.");
    });
  };
  const removeSaved = (id: string) => {
    setSaved((x) => x.filter((y) => y.id !== id));
    void deleteSavedAction(id);
  };
  const savedSounds = saved.filter((x) => x.kind === "sound" && x.sound).map((x) => x.sound!);
  const toggleSaveSound = (t: ClipTrack) => {
    if (!signedIn) return flash("Sign in to save songs.");
    const have = saved.find((x) => x.kind === "sound" && x.sound?.audio === t.audio);
    if (have) return removeSaved(have.id);
    void saveItemAction("sound", t).then((r) => {
      if (r.item) {
        setSaved((x) => [r.item!, ...x.filter((y) => !(y.kind === "sound" && y.sound?.audio === t.audio))]);
        flash(`Saved "${t.name}". Find it under Saved in the song list.`);
      } else flash(r.error ?? "Couldn't save that song.");
    });
  };

  const [selected, setSelectedRaw] = useState<number | null>(null);
  // The song or a sound layer picked on the timeline (its controls stay highlighted until let go).
  const [soundSel, setSoundSel] = useState<"music" | number | null>(null);
  const setSelected = useCallback((v: number | null | ((prev: number | null) => number | null)) => {
    setSelectedRaw(v);
    setSoundSel(null);
  }, []);

  // ── Undo / redo (clips, song, effects, sound layers) ──
  type Snap = { segments: EditSegment[]; track: ClipTrack | null; fx: Fx; layers: EditLayer[] };
  const history = useRef<{ list: Snap[]; at: number; skip: boolean }>({ list: [], at: -1, skip: false });
  // What the buttons need to know, kept in state so render never reads the ref.
  const [undoState, setUndoState] = useState({ canUndo: false, canRedo: false });
  const bump = () => {
    const h = history.current;
    setUndoState({ canUndo: h.at > 0, canRedo: h.at < h.list.length - 1 });
  };
  useEffect(() => {
    const h = history.current;
    if (h.skip) {
      h.skip = false;
      return;
    }
    const t = setTimeout(() => {
      const snap: Snap = { segments, track, fx, layers };
      const last = h.list[h.at];
      if (last && JSON.stringify(last) === JSON.stringify(snap)) return;
      h.list = [...h.list.slice(0, h.at + 1), snap].slice(-60);
      h.at = h.list.length - 1;
      bump();
    }, 350);
    return () => clearTimeout(t);
  }, [segments, track, fx, layers]);
  const restore = (to: number) => {
    const h = history.current;
    const snap = h.list[to];
    if (!snap) return;
    h.at = to;
    h.skip = true;
    setSegments(snap.segments);
    setTrack(snap.track);
    setFx(snap.fx);
    setLayers(snap.layers);
    setSelected(null);
    bump();
  };
  const { canUndo, canRedo } = undoState;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      const h = history.current;
      if (e.shiftKey) restore(h.at + 1);
      else restore(h.at - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const music: EditMusic | null = track ? { track, ...fx } : null;
  const draft: EditData = useMemo(
    () => ({ title, segments, music, layers, voice: voiceUrl ? { url: voiceUrl, volume: voiceVolume } : null, clipVolume }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, segments, track, fx, layers, voiceUrl, voiceVolume, clipVolume]
  );
  const total = editLength(draft);

  // ── The song's beat, for beat markers and "Cut to the beat" ──
  const [grid, setGrid] = useState<{ audio: string; grid: BeatGrid | null; drop: number | null } | null>(null);
  useEffect(() => {
    const url = track?.audio;
    if (!url || grid?.audio === url) return;
    let off = false;
    const t = setTimeout(() => {
      try {
        const ctx = new OfflineAudioContext(1, 1, 44100);
        decodeTrack(ctx, url)
          .then((buf) => {
            if (off) return;
            const g = detectBeats(buf);
            setGrid({ audio: url, grid: g, drop: findDrop(buf, g) });
          })
          .catch(() => !off && setGrid({ audio: url, grid: null, drop: null }));
      } catch {
        /* no audio decoding here */
      }
    }, 400);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [track?.audio, grid?.audio]);
  const beatGrid = grid && grid.audio === track?.audio ? grid.grid : null;
  const drop = grid && grid.audio === track?.audio ? grid.drop : null;
  const beats = useMemo(() => (beatGrid ? editBeats(beatGrid, fx.start ?? 0, fx.rate, total) : []), [beatGrid, fx.start, fx.rate, total]);
  /**
   * Auto edit: chop the videos already in your edit into quick cuts, one every couple of beats, spread
   * across each video, starting the song at its drop. Undo brings your edit back.
   */
  const autoEdit = () => {
    if (!beatGrid) return flash("Add a song first. The auto edit cuts to its beat.");
    const sources = [...new Map(segments.filter((x) => x.kind !== "upload").map((x) => [x.key, x])).values()];
    if (!sources.length) return flash("Add a clip from a movie first. The auto edit cuts up its video.");
    const beat = beatGrid.period / fx.rate;
    // Each cut is a whole bar (or two) and at least ~3 seconds: YouTube needs a few seconds to get a
    // clip ready out of sight, so faster cuts would show its loading screen between them.
    let beats = 4;
    while (beat * beats < 3.2) beats += 4;
    const cut = beat * beats;
    const length = Math.min(MAX, Math.max(12, total));
    const count = Math.min(28, Math.max(4, Math.round(length / cut)));
    const next: EditSegment[] = [];
    for (let i = 0; i < count; i++) {
      const src = sources[i % sources.length];
      const dur = src.dur ?? Math.max(src.end + 25, 60);
      const lo = Math.min(8, dur * 0.08);
      const hi = Math.max(lo + 2, dur - 12);
      // Golden-ratio steps spread the cuts across the whole video without repeating.
      const start = r1(lo + (hi - lo) * (((i + 1) * 0.618034) % 1));
      next.push({ ...src, fx: undefined, speed: 1, start, end: Math.round((start + cut) * 100) / 100 });
    }
    setSegments(next);
    if (drop !== null) setFx({ ...fx, start: drop });
    setSelected(null);
    flash(`Auto edit: ${count} cuts on the beat (${beatGrid.bpm} BPM)${drop !== null ? ", song starts at the drop" : ""}. Undo to go back.`);
  };

  /** Snap every clip's length to the song's beat, so each cut lands on one. */
  const cutToBeat = () => {
    if (beats.length < 2) return flash("Add a song first. Cuts snap to its beat.");
    let t = 0;
    const next = segments.map((s) => {
      const dur = (s.end - s.start) / s.speed;
      const want = t + dur;
      const maxEnd = s.dur ?? Infinity;
      const ok = beats.filter((b) => b > t + 0.35 && s.start + (b - t) * s.speed <= maxEnd);
      if (!ok.length) {
        t = want;
        return s;
      }
      const b = ok.reduce((x, y) => (Math.abs(y - want) < Math.abs(x - want) ? y : x));
      const end = Math.round((s.start + (b - t) * s.speed) * 100) / 100;
      t = b;
      return { ...s, end };
    });
    setSegments(next);
    flash(`Every cut now lands on the beat (${beatGrid?.bpm} BPM). Undo to go back.`);
  };

  // ── Preview stage ─────────────────────────────────────────────────────
  const stage = useRef<HTMLDivElement | null>(null);
  const engine = useRef<EditEngine | null>(null);
  const [engState, setEngState] = useState<"idle" | "loading" | "playing" | "paused" | "ended">("idle");
  // Paused frame preview while you move the playhead.
  const [previewState, setPreviewState] = useState<"off" | "loading" | "hold" | "on">("off");
  const [time, setTime] = useState(0);
  const [curClip, setCurClip] = useState(0);
  const [trimming, setTrimming] = useState(false);
  const [effecting, setEffecting] = useState(false);
  const [voiceLength, setVoiceLength] = useState<number | null>(null);
  const playing = engState === "playing" || engState === "loading";
  // Keep the picked song/sound's controls outlined until it's let go.
  useEffect(() => {
    const ids = ["studio-music", ...Array.from({ length: 8 }, (_, k) => `studio-layer-${k}`)];
    for (const id of ids) document.getElementById(id)?.classList.remove("ring-2", "ring-primary");
    if (soundSel !== null) document.getElementById(soundSel === "music" ? "studio-music" : `studio-layer-${soundSel}`)?.classList.add("ring-2", "ring-primary");
  }, [soundSel]);
  useEffect(() => () => engine.current?.destroy(), []);
  const getEngine = () => {
    if (!engine.current && stage.current && segments.length) {
      engine.current = new EditEngine(stage.current, draft, { progress: (t) => setTime(t), state: setEngState, clip: setCurClip, preview: setPreviewState });
    }
    return engine.current;
  };
  // Keep the player in step with the edit as you change it.
  useEffect(() => {
    if (!segments.length) {
      engine.current?.destroy();
      engine.current = null;
      return;
    }
    if (engine.current) engine.current.update(draft);
    else void getEngine()?.preview(); // warm up the first clip so play starts right away
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, segments.length]);
  // Browsers only let video play after you've interacted with the page, so the warm-up starts
  // (or restarts) on your first tap or click anywhere.
  useEffect(() => {
    const warm = () => {
      const e = engine.current;
      if (e && !e.playing) void e.preview();
    };
    document.addEventListener("pointerdown", warm, { once: true, capture: true });
    return () => document.removeEventListener("pointerdown", warm, { capture: true });
  }, []);
  const togglePlay = () => {
    const e = getEngine();
    if (!e) return;
    if (e.playing) e.pause();
    else {
      // Starting the edit stops any other sound on the page (a song preview, the clip picker…).
      claimSound(() => getEngine()?.pause(), null, "studio-edit");
      void e.play();
    }
  };
  const seek = (t: number) => {
    setTime(t);
    void getEngine()?.seek(t);
  };
  useEffect(() => {
    if (!voiceUrl) return;
    const a = new Audio(voiceUrl);
    const done = () => setVoiceLength(Number.isFinite(a.duration) ? a.duration : null);
    a.addEventListener("loadedmetadata", done);
    return () => a.removeEventListener("loadedmetadata", done);
  }, [voiceUrl]);
  const setSeg = (i: number, patch: Partial<EditSegment>) => setSegments((x) => x.map((y, j) => (j === i ? { ...y, ...patch } : y)));
  /** Split the picked clip (or, with none picked, the clip under the playhead) at the playhead. */
  const splitAtPlayhead = () => {
    const times = segmentTimes({ segments });
    const at = selected ?? times.findIndex((sp) => time >= sp.from && time < sp.to);
    const span = times[at];
    const s = segments[at];
    if (!span || !s || time <= span.from + 0.3 || time >= span.to - 0.3) return flash("Move the playhead inside a clip to split it.");
    const cut = Math.round((s.start + (time - span.from) * s.speed) * 10) / 10;
    setSegments((x) => [...x.slice(0, at), { ...s, end: cut }, { ...s, start: cut }, ...x.slice(at + 1)]);
    setSelected(at + 1);
  };

  // Keyboard: Space play/pause, S split, D duplicate, Delete removes the picked clip, arrows nudge
  // the playhead (Shift for a second), Esc lets go (unless you're typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (k === "s") splitAtPlayhead();
      else if (k === "d" && selected !== null && segments[selected]) {
        setSegments((x) => [...x.slice(0, selected + 1), { ...x[selected] }, ...x.slice(selected + 1)]);
        setSelected(selected + 1);
      } else if ((k === "delete" || k === "backspace") && selected !== null) {
        e.preventDefault();
        setSegments((x) => x.filter((_, j) => j !== selected));
        setSelected(null);
      } else if (k === "arrowleft" || k === "arrowright") {
        e.preventDefault();
        const step = (e.shiftKey ? 1 : 0.1) * (k === "arrowleft" ? -1 : 1);
        seek(Math.min(editLength({ segments }), Math.max(0, r1(time + step))));
      } else if (k === "home") seek(0);
      else if (k === "escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ── Drafts: autosave on this device, so leaving the page never loses work ──
  const [draftId, setDraftId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<StudioDraft[]>([]);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const loaded = useRef(false);

  const openDraft = useCallback(async (d: StudioDraft | null) => {
    engine.current?.destroy();
    engine.current = null;
    setTime(0);
    setSelected(null);
    setDraftId(d?.id ?? crypto.randomUUID());
    setSegments(d?.segments ?? []);
    setTrack(d?.track ?? null);
    setFx({ start: 0, ...(d?.fx ?? { rate: 1, reverb: 0, bass: 0, volume: 0.85 }) });
    setLayers(d?.layers ?? []);
    setClipVolume(d?.clipVolume ?? 1);
    setVoiceVolume(d?.voiceVolume ?? 1);
    setTitle(d?.title ?? "");
    setCaption(d?.caption ?? "");
    const blob = d?.hasVoice ? await loadVoice(d.id) : null;
    setVoiceBlob(blob);
    setVoiceUrl(blob ? URL.createObjectURL(blob) : null);
    setSavedAt(d?.updatedAt ?? null);
  }, [setSelected]);

  // Reopen what you were working on (or start fresh) once, after mount.
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    const all = listDrafts();
    setDrafts(all);
    const cur = currentDraftId();
    void openDraft(all.find((d) => d.id === cur) ?? null);
  }, [openDraft]);

  const hasWork = segments.length > 0 || !!track || !!voiceBlob || !!title.trim() || !!caption.trim();
  const snapshot = useCallback(
    (): StudioDraft | null =>
      draftId && hasWork
        ? { id: draftId, updatedAt: Date.now(), title, caption, segments, track, fx, layers, clipVolume, voiceVolume, hasVoice: !!voiceBlob }
        : null,
    [draftId, hasWork, title, caption, segments, track, fx, layers, clipVolume, voiceVolume, voiceBlob],
  );
  // Save half a second after any change…
  useEffect(() => {
    const d = snapshot();
    if (!d) return;
    const t = setTimeout(() => {
      saveDraft(d);
      setSavedAt(d.updatedAt);
      setDrafts(listDrafts());
    }, 500);
    return () => clearTimeout(t);
  }, [snapshot]);
  // …and right away if the page is hidden, closed or navigated away from.
  useEffect(() => {
    const flush = () => {
      const d = snapshot();
      if (d) saveDraft(d);
    };
    const onHide = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [snapshot]);
  useEffect(() => {
    if (draftId) void saveVoice(draftId, voiceBlob);
  }, [draftId, voiceBlob]);

  // ── Publish ───────────────────────────────────────────────────────────
  const [posting, startPost] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [postedId, setPostedId] = useState<string | null>(null);
  const publish = () =>
    startPost(async () => {
      setError(null);
      engine.current?.pause();
      let voice: EditData["voice"] = null;
      if (voiceBlob) {
        const uid = await myIdAction();
        if (!uid) return setError("Sign in to post.");
        const type = voiceBlob.type || "audio/webm";
        const ext = type.includes("mpeg") ? "mp3" : type.includes("mp4") || type.includes("m4a") ? "m4a" : type.includes("wav") ? "wav" : type.includes("ogg") ? "ogg" : "webm";
        const path = `${uid}/${crypto.randomUUID()}.${ext}`;
        const supabase = createClient();
        const up = await supabase.storage.from("studio-audio").upload(path, voiceBlob, { contentType: type.split(";")[0] });
        if (up.error) return setError(`Couldn't upload your voiceover: ${up.error.message}`);
        voice = { url: supabase.storage.from("studio-audio").getPublicUrl(path).data.publicUrl, volume: voiceVolume };
      }
      const r = await createEditAction({ ...draft, voice }, caption);
      if (r.id) {
        if (draftId) deleteDraft(draftId);
        clearCurrent();
        setPostedId(r.id);
      }
      else setError(r.error ?? "Couldn't post your edit.");
    });

  if (postedId)
    return (
      <div className="mx-auto max-w-md space-y-3 rounded-2xl border p-8 text-center">
        <Popcorn className="mx-auto size-12 text-primary" />
        <p className="text-2xl font-bold">Your edit is live</p>
        <p className="text-sm text-muted-foreground">It&apos;s in the Lobby now. Go see what people think.</p>
        <div className="flex justify-center gap-2 pt-2">
          <Button asChild><Link href={`/r/${postedId}`}>See your post</Link></Button>
          <Button variant="outline" onClick={() => location.reload()}>Make another</Button>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      <DraftsBar
        drafts={drafts}
        currentId={draftId}
        savedAt={hasWork ? savedAt : null}
        onOpen={(d) => void openDraft(d)}
        onNew={() => {
          clearCurrent();
          void openDraft(null);
        }}
        onDelete={(id) => {
          deleteDraft(id);
          setDrafts(listDrafts());
          if (id === draftId) void openDraft(null);
        }}
      />
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      {/* Left: stage + timeline */}
      <div className="space-y-4">
        <div
          data-sound-group="studio-edit"
          className="relative aspect-video cursor-pointer overflow-hidden rounded-2xl bg-black ring-1 ring-white/10 [&_iframe]:pointer-events-none [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full"
          onClick={togglePlay}
        >
          <div ref={stage} className="absolute inset-0 isolate" />
          {!segments.length && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-white/60">
              <Clapperboard className="size-10" />
              <p className="text-sm">Add clips on the right to start your edit</p>
            </div>
          )}
          {/* Our own covers: nothing of YouTube's player chrome shows between clips or while paused. */}
          {segments.length > 0 && (engState === "idle" || engState === "ended") && (
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${segThumb(segments[0])})` }}>
              <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                <span className="flex size-16 items-center justify-center rounded-full bg-white/90 text-black shadow-2xl"><Play className="ml-1 size-7 fill-black" /></span>
              </div>
            </div>
          )}
          {engState === "loading" && segments[curClip] && (
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${segThumb(segments[curClip])})` }}>
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                <span className="size-9 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
              </div>
            </div>
          )}
          {engState === "paused" && segments[curClip] && previewState !== "on" && (
            <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${segThumb(segments[curClip])})` }}>
              <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                <span className="flex size-14 items-center justify-center rounded-full bg-white/90 text-black shadow-2xl"><Play className="ml-1 size-6 fill-black" /></span>
              </div>
              {previewState === "loading" && (
                <span className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/70 px-2.5 py-1 text-[11px] text-white">
                  <span className="size-3 animate-spin rounded-full border-2 border-white/30 border-t-white" /> Loading this frame…
                </span>
              )}
            </div>
          )}
          {engState === "paused" && previewState === "on" && (
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] text-white">
              <Play className="size-3 fill-white" /> Paused · {mmss(time)}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={togglePlay} disabled={!segments.length} size="icon" aria-label={playing ? "Pause" : "Play"} className="size-10 rounded-full">
            {playing ? <Pause className="size-5" /> : <Play className="ml-0.5 size-5" />}
          </Button>
          <Button onClick={() => seek(0)} disabled={!segments.length} size="sm" variant="ghost">⏮ Start</Button>
          <span className={cn("ml-auto text-xs tabular-nums", total > MAX ? "text-destructive" : "text-muted-foreground")}>
            {mmss(time)} / {mmss(total)} {total > MAX && "(max 3:00)"}
          </span>
        </div>

        {/* Timeline */}
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-muted-foreground"><Scissors className="size-4" /> Timeline</h2>
            <div className="ml-auto flex items-center gap-1">
              {segments.length > 0 && track && beatGrid && (
                <Button size="sm" variant="secondary" onClick={autoEdit} className="h-7 gap-1 px-2 text-xs" title="Chop your clips' videos into cuts on the beat">
                  <Wand2 className="size-3.5" /> Auto edit
                </Button>
              )}
              {segments.length > 0 && track && (
                <Button size="sm" variant="secondary" onClick={cutToBeat} disabled={!beatGrid} className="h-7 gap-1 px-2 text-xs" title={beatGrid ? `Snap every cut to the beat (${beatGrid.bpm} BPM)` : "Finding the beat…"}>
                  <Music2 className="size-3.5" /> {beatGrid ? "Cut to the beat" : "Finding the beat…"}
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={!canUndo} onClick={() => restore(history.current.at - 1)} className="h-7 gap-1 px-2 text-xs" title="Undo (⌘Z)"><Undo2 className="size-3.5" /> Undo</Button>
              <Button size="sm" variant="ghost" disabled={!canRedo} onClick={() => restore(history.current.at + 1)} className="h-7 px-2 text-xs" title="Redo (⇧⌘Z)" aria-label="Redo"><Redo2 className="size-3.5" /></Button>
            </div>
          </div>
          {note && <p className="rounded-md bg-primary/10 px-3 py-1.5 text-xs text-primary">{note}</p>}
          {!segments.length ? (
            <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">Your clips line up here, in order.</p>
          ) : (
            <EditorTimeline
              segments={segments}
              total={total}
              time={time}
              selected={selected}
              selectedSound={soundSel}
              musicLabel={track ? `${track.name} · ${track.artist}${fx.rate < 0.95 ? " (slowed)" : fx.rate > 1.05 ? " (sped up)" : ""}` : null}
              voiceLength={voiceUrl ? voiceLength : null}
              layers={layers.map((l) => ({ label: l.track.name, at: l.at, length: l.length }))}
              beats={beats}
              onEditSound={(which) => {
                if (soundSel === which) return setSoundSel(null);
                setSelectedRaw(null);
                setSoundSel(which);
                document.getElementById(which === "music" ? "studio-music" : `studio-layer-${which}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
              onSeek={seek}
              onSelect={setSelected}
              onMove={(from, to) => {
                setSegments((x) => {
                  const y = [...x];
                  const [m] = y.splice(from, 1);
                  y.splice(to, 0, m);
                  return y;
                });
                setSelected(to);
              }}
            />
          )}
          {selected !== null && segments[selected] && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 p-2 text-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={segThumb(segments[selected])} alt="" className="h-9 w-16 shrink-0 rounded object-cover" />
              <span className="min-w-0 flex-1 truncate font-medium">{segments[selected].movie_title}</span>
              <select
                value={segments[selected].speed}
                onChange={(e) => setSeg(selected, { speed: Number(e.target.value) })}
                className="rounded-md border bg-background px-2 py-1 text-xs"
                aria-label="Speed"
              >
                {SPEEDS.map((v) => (
                  <option key={v} value={v}>{v}x{v < 1 ? " slo-mo" : v > 1 ? " fast" : ""}</option>
                ))}
              </select>
              <Button size="sm" variant={trimming ? "default" : "secondary"} onClick={() => setTrimming((v) => !v)} className="gap-1">Trim</Button>
              <Button size="sm" variant={effecting ? "default" : "secondary"} onClick={() => setEffecting((v) => !v)} className="gap-1"><Wand2 className="size-3.5" /> Effects</Button>
              <Button size="sm" variant="secondary" onClick={splitAtPlayhead} className="gap-1"><Scissors className="size-3.5" /> Split <kbd className="ml-0.5 rounded bg-black/20 px-1 text-[10px]">S</kbd></Button>
              {(() => {
                // Unsplit: join this clip with the piece right after (or before) it from the same split.
                const joins = (a: EditSegment | undefined, b: EditSegment | undefined) => !!a && !!b && a.key === b.key && Math.abs(b.start - a.end) < 0.35;
                const withNext = joins(segments[selected], segments[selected + 1]);
                const withPrev = joins(segments[selected - 1], segments[selected]);
                if (!withNext && !withPrev) return null;
                const at = withNext ? selected : selected - 1;
                return (
                  <Button size="sm" variant="secondary" className="gap-1" onClick={() => {
                    setSegments((x) => [...x.slice(0, at), { ...x[at], end: x[at + 1].end }, ...x.slice(at + 2)]);
                    setSelected(at);
                  }}>
                    <Merge className="size-3.5" /> Join
                  </Button>
                );
              })()}
              <Button size="sm" variant="ghost" onClick={() => { setSegments((x) => [...x.slice(0, selected + 1), { ...x[selected] }, ...x.slice(selected + 1)]); setSelected(selected + 1); }} aria-label="Duplicate clip" title="Duplicate"><Copy className="size-3.5" /></Button>
              <Button size="sm" variant="ghost" onClick={() => saveForLater(segments[selected])} aria-label="Save this clip for other edits" title="Save for other edits"><Bookmark className="size-3.5" /></Button>
              <Button size="sm" variant="ghost" disabled={selected === 0} onClick={() => { setSegments((x) => { const y = [...x]; [y[selected - 1], y[selected]] = [y[selected], y[selected - 1]]; return y; }); setSelected(selected - 1); }} aria-label="Move left"><ArrowUp className="size-3.5 -rotate-90" /></Button>
              <Button size="sm" variant="ghost" disabled={selected === segments.length - 1} onClick={() => { setSegments((x) => { const y = [...x]; [y[selected + 1], y[selected]] = [y[selected], y[selected + 1]]; return y; }); setSelected(selected + 1); }} aria-label="Move right"><ArrowDown className="size-3.5 -rotate-90" /></Button>
              <Button size="sm" variant="ghost" onClick={() => { setSegments((x) => x.filter((_, j) => j !== selected)); setSelected(null); }} className="text-destructive" aria-label="Delete clip"><Trash2 className="size-4" /></Button>
            </div>
          )}
          {selected !== null && segments[selected] && effecting && (
            <ClipEffects fx={segments[selected].fx ?? {}} onChange={(fx) => setSeg(selected, { fx })} />
          )}
          {selected !== null && segments[selected] && trimming && (() => {
            const s = segments[selected];
            const span = segmentTimes({ segments })[selected];
            const videoAt = span ? Math.min(s.end, Math.max(s.start, s.start + (time - span.from) * s.speed)) : s.start;
            return (
              <ClipTrimmer
                key={`${selected}-${s.key}`}
                seg={s}
                playhead={videoAt}
                onChange={(a, b) => setSeg(selected, { start: Math.round(a * 10) / 10, end: Math.round(Math.max(b, a + 0.5) * 10) / 10 })}
                onSeek={(t) => {
                  if (!span) return;
                  const at = Math.min(s.end, Math.max(s.start, t));
                  seek(span.from + (at - s.start) / s.speed);
                }}
              />
            );
          })()}
        </section>

        {/* Publish */}
        <section className="space-y-2 rounded-2xl border p-4">
          <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder="Name your edit" className="w-full rounded-md border bg-background px-3 py-2 text-sm font-semibold" />
          <textarea value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 500))} placeholder="Caption" rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          {error && <p className="text-sm text-destructive">{error}</p>}
          {signedIn ? (
            <Button onClick={publish} disabled={posting || !segments.length || total > MAX} className="w-full">
              {posting ? "Posting…" : "Post to the Lobby"}
            </Button>
          ) : (
            <Button asChild className="w-full"><Link href="/login?next=/studio">Sign in to post your edit</Link></Button>
          )}
        </section>
      </div>

      {/* Right: tools */}
      <div className="space-y-4">
        <ClipPicker signedIn={signedIn} onAdd={(seg) => setSegments((x) => [...x, seg])} saved={saved} onSave={saveForLater} onDeleteSaved={removeSaved} />
        <MusicPanel drop={drop} bpm={beatGrid?.bpm ?? null} track={track} setTrack={setTrack} fx={fx} setFx={setFx} clipVolume={clipVolume} setClipVolume={setClipVolume} editSeconds={total} savedSounds={savedSounds} onToggleSave={toggleSaveSound} />
        <SoundLayers layers={layers} setLayers={setLayers} time={time} total={total} savedSounds={savedSounds} onToggleSave={toggleSaveSound} />
        <VoicePanel
          url={voiceUrl}
          volume={voiceVolume}
          setVolume={setVoiceVolume}
          onChange={(blob) => {
            if (voiceUrl) URL.revokeObjectURL(voiceUrl);
            setVoiceBlob(blob);
            setVoiceUrl(blob ? URL.createObjectURL(blob) : null);
          }}
        />
      </div>
    </div>
    </div>
  );
}

/** Your saved edits: autosaved on this device, open one to keep working. */
function DraftsBar({
  drafts,
  currentId,
  savedAt,
  onOpen,
  onNew,
  onDelete,
}: {
  drafts: StudioDraft[];
  currentId: string | null;
  savedAt: number | null;
  onOpen: (d: StudioDraft) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [savedAt]);
  const others = drafts.filter((d) => d.id !== currentId);
  const ago = (t: number) => {
    const m = Math.max(0, Math.round((now - t) / 60000));
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} d ago`;
  };
  return (
    <div className="rounded-xl border bg-card/40 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-xs text-muted-foreground">{savedAt ? `Draft saved ${ago(savedAt)}` : "Drafts save automatically as you work"}</span>
        <div className="ml-auto flex items-center gap-2">
          {others.length > 0 && (
            <button onClick={() => setOpen((o) => !o)} className="rounded-full border px-3 py-1 text-xs font-medium hover:border-primary/60">
              Drafts ({others.length}) {open ? "▴" : "▾"}
            </button>
          )}
          <button onClick={onNew} className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
            + New edit
          </button>
        </div>
      </div>
      {open && others.length > 0 && (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((d) => (
            <li key={d.id} className="flex items-center gap-2 rounded-lg border bg-background/60 p-2">
              {d.segments[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={segThumb(d.segments[0])} alt="" className="aspect-video w-20 shrink-0 rounded object-cover" />
              ) : (
                <span className="flex aspect-video w-20 shrink-0 items-center justify-center rounded bg-muted"><Clapperboard className="size-4 text-muted-foreground" /></span>
              )}
              <button onClick={() => { onOpen(d); setOpen(false); }} className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm font-medium">{d.title.trim() || (d.segments[0] ? `${d.segments[0].movie_title} edit` : "Untitled edit")}</p>
                <p className="truncate text-[11px] text-muted-foreground">{d.segments.length} clip{d.segments.length === 1 ? "" : "s"} · {ago(d.updatedAt)}</p>
              </button>
              <button onClick={() => onDelete(d.id)} aria-label="Delete draft" className="rounded p-1 text-muted-foreground hover:text-destructive">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Find a movie, pick one of its videos, mark the moment, add it to the timeline. */
function ClipPicker({
  onAdd,
  signedIn,
  saved,
  onSave,
  onDeleteSaved,
}: {
  onAdd: (s: EditSegment) => void;
  signedIn: boolean;
  saved: SavedItem[];
  onSave: (s: EditSegment) => void;
  onDeleteSaved: (id: string) => void;
}) {
  const [mode, setMode] = useState<"movies" | "popular" | "saved" | "upload">("movies");
  const [popular, setPopular] = useState<PopularClip[] | null>(null);
  useEffect(() => {
    if (popular !== null) return;
    // Load Popular quietly a moment after the page opens, so the tab is instant.
    const t = setTimeout(() => popularClipsAction().then(setPopular), mode === "popular" ? 0 : 1500);
    return () => clearTimeout(t);
  }, [mode, popular]);
  // Open a popular clip in the trimmer.
  const openPopular = (c: PopularClip) => {
    setMovie({ tmdb_id: c.tmdb_id, title: c.movie_title || c.title, year: null, poster: null });
    setVideos([{ key: c.key, name: c.title, type: "Clip" }]);
    setScenes(null);
    setVideo({ key: c.key, name: c.title, type: "Clip" });
    setIn(0);
    setOut(4);
    setMode("movies");
  };
  const [q, setQ] = useState("");
  const [movies, setMovies] = useState<StudioMovie[]>([]);
  const [movie, setMovie] = useState<StudioMovie | null>(null);
  const [videos, setVideos] = useState<ClipVideo[]>([]);
  const [video, setVideo] = useState<ClipVideo | null>(null);
  const [inT, setIn] = useState(0);
  const [outT, setOut] = useState(4);
  const [speed, setSpeed] = useState(1);
  const [sceneQ, setSceneQ] = useState("");
  const [scenes, setScenes] = useState<ClipVideo[] | null>(null);
  const [sceneMsg, setSceneMsg] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const host = useRef<HTMLDivElement | null>(null);
  const player = useRef<YTPlayer | null>(null);
  const [duration, setDuration] = useState(0);
  const [playhead, setPlayhead] = useState(0);

  // Follow the video: its length (once known) and where it's playing, for the trim bar.
  useEffect(() => {
    if (!video) return;
    const t = setInterval(() => {
      const p = player.current;
      if (!p?.getDuration) return;
      const dur = p.getDuration();
      if (dur > 0) setDuration((x) => (x === dur ? x : dur));
      setPlayhead(p.getCurrentTime());
    }, 200);
    return () => clearInterval(t);
  }, [video]);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => searchStudioMoviesAction(q).then(setMovies), 300);
    return () => clearTimeout(t);
  }, [q]);

  // One picker player for the whole session: switching videos just swaps what it shows (much faster
  // than building a new YouTube player each time).
  const ready = useRef(false);
  const wantKey = useRef<string | null>(null);
  useEffect(() => {
    if (!video) return;
    wantKey.current = video.key;
    const p = player.current;
    if (p && ready.current) {
      p.cueVideoById?.({ videoId: video.key, startSeconds: 0 });
      return;
    }
    if (p) return; // still starting up; onReady picks up the current video
    let gone = false;
    loadYouTube().then((YT) => {
      if (gone || !host.current || player.current) return;
      const el = document.createElement("div");
      host.current.innerHTML = "";
      host.current.appendChild(el);
      player.current = new YT.Player(el, {
        videoId: video.key,
        width: "100%",
        height: "100%",
        playerVars: { controls: 1, modestbranding: 1, rel: 0, playsinline: 1 },
        events: {
          onReady: (e) => {
            ready.current = true;
            const want = wantKey.current;
            if (want && want !== video.key) e.target.cueVideoById?.({ videoId: want, startSeconds: 0 });
          },
        },
      });
    });
    return () => {
      gone = true;
    };
  }, [video]);
  useEffect(
    () => () => {
      player.current?.destroy();
      player.current = null;
      ready.current = false;
    },
    [],
  );

  const pickMovie = async (m: StudioMovie) => {
    setMovie(m);
    setMovies([]);
    setQ("");
    setVideo(null);
    setScenes(null);
    setSceneMsg(null);
    setSceneQ("");
    const v = await movieVideosAction(m.tmdb_id);
    setVideos(v);
    setVideo(v[0] ?? null);
    setIn(0);
    setOut(4);
  };
  const now = () => r1(player.current?.getCurrentTime() ?? 0);
  const findScene = async (text: string) => {
    if (!movie || !text.trim()) return;
    setSceneQ(text);
    setFinding(true);
    setSceneMsg(null);
    const r = await sceneSearchAction(movie.title, movie.year, text);
    setFinding(false);
    if (!r.configured) return setSceneMsg("Scene search isn't switched on yet. The official videos below still work.");
    if (r.problem === "quota") return setSceneMsg("Scene search is maxed out for today. It resets overnight; the official videos below still work.");
    if (r.problem) return setSceneMsg("Scene search can't reach YouTube right now. The official videos below still work.");
    setScenes(r.scenes);
    if (!r.scenes.length) return setSceneMsg("No scenes found for that. Try other words, like the line people quote or what happens.");
    setVideo(r.scenes[0]);
    setIn(0);
    setOut(4);
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold"><Clapperboard className="size-4 text-primary" /> Add clips</h2>
        <div className="flex rounded-full border p-0.5 text-xs">
          {(["movies", "popular", "saved", "upload"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={cn("rounded-full px-2 py-0.5", mode === m ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {m === "movies" ? "Movies" : m === "popular" ? "Popular" : m === "saved" ? "Saved" : "Your video"}
            </button>
          ))}
        </div>
      </div>
      {mode === "upload" && <UploadPicker signedIn={signedIn} maxLength={MAX} onAdd={onAdd} />}
      {mode === "popular" && (
        <div className="space-y-2">
          <p className="text-[11px] text-muted-foreground">What people are using in FlicksPicks edits, plus clips from the movies trending this week. Tap one to trim it.</p>
          {popular === null ? (
            <p className="text-xs text-muted-foreground">Loading…</p>
          ) : !popular.length ? (
            <p className="text-xs text-muted-foreground">Nothing trending right now. Search a movie instead.</p>
          ) : (
            <ul className="grid max-h-96 grid-cols-2 gap-2 overflow-y-auto pr-1">
              {popular.map((c) => (
                <li key={c.key}>
                  <button onClick={() => openPopular(c)} className="group block w-full text-left">
                    <span className="relative block aspect-video overflow-hidden rounded-md bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ytThumb(c.key)} alt="" className="size-full object-cover transition group-hover:scale-105" />
                      <span className="absolute left-1 top-1 rounded bg-black/75 px-1 py-0.5 text-[9px] font-semibold text-white">
                        {c.source === "flickspicks" ? `🔥 ${c.uses} edits` : "Trending movie"}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-[11px] font-medium">{c.title}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">{c.movie_title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {mode === "saved" && (
        <div className="space-y-2">
          {!signedIn ? (
            <p className="text-xs text-muted-foreground">Sign in to save clips for later edits.</p>
          ) : !saved.some((x) => x.kind === "clip") ? (
            <p className="text-xs text-muted-foreground">Trim a moment and tap Save (or the bookmark on a clip in your timeline) to keep it for other edits.</p>
          ) : (
            <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
              {saved.filter((x) => x.kind === "clip" && x.clip).map((x) => {
                const c = x.clip!;
                return (
                  <li key={x.id} className="flex items-center gap-2 rounded-lg bg-muted/30 p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={segThumb(c)} alt="" className="h-10 w-16 shrink-0 rounded object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">{c.movie_title}</span>
                      <span className="block text-[10px] text-muted-foreground">{r1((c.end - c.start) / c.speed)}s{c.speed !== 1 ? ` · ${c.speed}x` : ""}</span>
                    </span>
                    <Button size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={() => onAdd({ ...c })}><Plus className="size-3" /> Add</Button>
                    <Button size="sm" variant="ghost" className="h-7 px-1.5 text-destructive" onClick={() => onDeleteSaved(x.id)} aria-label="Remove saved clip"><Trash2 className="size-3.5" /></Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {mode === "movies" && (<>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={movie ? `Switch from ${movie.title}…` : "Search any movie"} className="w-full rounded-md border bg-background py-2 pl-8 pr-2 text-sm" />
        {q.trim().length >= 2 && movies.length > 0 && (
          <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-md border bg-popover p-1 shadow-xl">
            {movies.map((m) => (
              <li key={m.tmdb_id}>
                <button onClick={() => pickMovie(m)} onPointerEnter={() => void movieVideosAction(m.tmdb_id)} className="flex w-full items-center gap-2 rounded p-1.5 text-left text-sm hover:bg-accent">
                  {m.poster ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.poster} alt="" className="h-12 w-8 shrink-0 rounded object-cover" />
                  ) : (
                    <span className="h-12 w-8 shrink-0 rounded bg-muted" />
                  )}
                  <span className="min-w-0 truncate">{m.title} {m.year && <span className="text-muted-foreground">({m.year})</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {movie && (
        <div className="space-y-2 rounded-lg bg-white/[0.03] p-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              findScene(sceneQ);
            }}
            className="flex gap-2"
          >
            <input
              value={sceneQ}
              onChange={(e) => setSceneQ(e.target.value)}
              placeholder={`Find a scene in ${movie.title}: final scene, a famous line…`}
              className="min-w-0 flex-1 rounded-md border bg-background px-2.5 py-1.5 text-sm"
            />
            <Button size="sm" type="submit" disabled={finding || !sceneQ.trim()}>{finding ? "Finding…" : "Find"}</Button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {["Final scene", "Opening scene", "Best scene", "Fight scene", "Funniest scene", "Most iconic scene"].map((c) => (
              <button key={c} onClick={() => findScene(c)} className="rounded-full border px-2.5 py-0.5 text-[11px] text-muted-foreground hover:border-primary/60 hover:text-foreground">
                {c}
              </button>
            ))}
          </div>
          {sceneMsg && <p className="text-[11px] text-muted-foreground">{sceneMsg}</p>}
        </div>
      )}
      {movie && !videos.length && !scenes?.length && <p className="text-xs text-muted-foreground">No official videos for {movie.title}. Search for a scene above.</p>}
      {(scenes?.length ?? 0) > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Scenes</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {scenes!.map((v) => (
              <button key={v.key} onClick={() => { setVideo(v); setIn(0); setOut(4); }} className={cn("w-36 shrink-0 overflow-hidden rounded-md text-left ring-2", v.key === video?.key ? "ring-primary" : "ring-transparent opacity-70 hover:opacity-100")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ytThumb(v.key)} alt="" className="aspect-video w-full object-cover" />
                <span className="block truncate px-1 pt-0.5 text-[10px] font-medium">{v.name}</span>
                <span className="block truncate px-1 pb-0.5 text-[9px] text-muted-foreground">{v.type}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {videos.length > 0 && (
        <div className="space-y-1">
          {(scenes?.length ?? 0) > 0 && <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Official videos</p>}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {videos.map((v) => (
            <button key={v.key} onClick={() => { setVideo(v); setIn(0); setOut(4); }} className={cn("w-28 shrink-0 overflow-hidden rounded-md text-left ring-2", v.key === video?.key ? "ring-primary" : "ring-transparent opacity-70 hover:opacity-100")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ytThumb(v.key)} alt="" className="aspect-video w-full object-cover" />
              <span className="block truncate px-1 py-0.5 text-[10px]">{v.type}</span>
            </button>
          ))}
        </div>
        </div>
      )}
      {video && movie && (
        <>
          <div className="relative aspect-video overflow-hidden rounded-lg bg-black [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full">
            <div ref={host} data-sound-group="studio-picker" className="absolute inset-0" />
          </div>
          {duration > 0 ? (
            <TrimBar
              maxLength={MAX}
              duration={duration}
              start={inT}
              end={outT}
              playhead={playhead}
              onChange={(a, b) => {
                setIn(a);
                setOut(b);
              }}
              onSeek={(t) => {
                player.current?.seekTo(t, true);
                setPlayhead(t);
              }}
            />
          ) : (
            <div className="h-10 animate-pulse rounded-md bg-white/[0.06]" />
          )}
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="flex-1"
              onClick={() => {
                const p = player.current;
                if (!p) return;
                p.seekTo(inT, true);
                claimSound(() => player.current?.pauseVideo(), null, "studio-picker");
                p.playVideo();
                const stopAt = outT;
                const watch = setInterval(() => {
                  if ((player.current?.getCurrentTime() ?? 0) >= stopAt) {
                    player.current?.pauseVideo();
                    clearInterval(watch);
                  }
                }, 100);
                setTimeout(() => clearInterval(watch), (stopAt - inT + 3) * 1000);
              }}
            >
              Preview clip
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { const t = now(); setIn(t); setOut(r1(Math.min(t + Math.max(1, outT - inT), duration || t + 4))); }}>
              Start here
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded-md border bg-background px-2 py-1.5 text-xs" aria-label="Speed">
              {SPEEDS.map((v) => (
                <option key={v} value={v}>{v}x</option>
              ))}
            </select>
            <Button
              size="sm"
              className="flex-1 gap-1"
              onClick={() => onAdd({ tmdb_id: movie.tmdb_id, movie_title: movie.title, key: video.key, start: inT, end: Math.max(outT, inT + 0.5), speed, dur: duration || undefined })}
            >
              <Plus className="size-4" /> Add {r1((Math.max(outT, inT + 0.5) - inT) / speed)}s to timeline
            </Button>
            {signedIn && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1"
                title="Save this moment for other edits"
                onClick={() => onSave({ tmdb_id: movie.tmdb_id, movie_title: movie.title, key: video.key, start: inT, end: Math.max(outT, inT + 0.5), speed, dur: duration || undefined })}
              >
                <Bookmark className="size-3.5" /> Save
              </Button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">Drag the yellow handles to where the moment starts and ends, or drag the highlighted part to slide it. Tap the bar to jump around.</p>
        </>
      )}
      </>)}
    </section>
  );
}

/**
 * Trim a clip that's already in the edit. The bar starts zoomed in on the part you picked (it fills
 * most of the bar); drag toward an edge and it widens to show more of the video it came from.
 */
function ClipTrimmer({ seg, playhead, onChange, onSeek }: { seg: EditSegment; playhead: number; onChange: (a: number, b: number) => void; onSeek: (t: number) => void }) {
  const dur = seg.dur ?? Math.max(seg.end + 60, 120);
  const fit = (a: number, b: number): [number, number] => {
    const pad = Math.max(1, (b - a) * 0.2);
    return [Math.max(0, a - pad), Math.min(dur, b + pad)];
  };
  const [view, setView] = useState<[number, number]>(() => fit(seg.start, seg.end));
  const whole = view[0] <= 0 && view[1] >= dur;
  return (
    <div className="space-y-1 rounded-xl border bg-card/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Drag the handles to change where this clip starts and ends. Drag toward an edge to see more.</p>
        <button type="button" onClick={() => setView(whole ? fit(seg.start, seg.end) : [0, dur])} className="shrink-0 text-[11px] font-medium text-primary hover:underline">
          {whole ? "Zoom to clip" : "Whole video"}
        </button>
      </div>
      <TrimBar
        maxLength={MAX}
        duration={dur}
        start={seg.start}
        end={seg.end}
        view={view}
        playhead={playhead}
        onChange={(a, b) => {
          onChange(a, b);
          // Near an edge: open up more of the source video on that side.
          const w = view[1] - view[0];
          let [v0, v1] = view;
          if (a <= v0 + w * 0.04 && v0 > 0) v0 = Math.max(0, v0 - w * 0.25);
          if (b >= v1 - w * 0.04 && v1 < dur) v1 = Math.min(dur, v1 + w * 0.25);
          if (v0 !== view[0] || v1 !== view[1]) setView([v0, v1]);
        }}
        onSeek={onSeek}
      />
    </div>
  );
}

const FADES = [0, 0.5, 1, 2];
const LOOKS: Array<{ k: string; label: string }> = [
  { k: "none", label: "None" },
  { k: "bw", label: "B&W" },
  { k: "vintage", label: "Vintage" },
  { k: "vivid", label: "Vivid" },
  { k: "dramatic", label: "Dramatic" },
  { k: "cool", label: "Cool" },
  { k: "warm", label: "Warm" },
  { k: "dream", label: "Dreamy" },
];

/** CapCut-style effects for one clip: fades, a flash, a look, a slow zoom. */
function ClipEffects({ fx, onChange }: { fx: ClipFx; onChange: (fx: ClipFx) => void }) {
  const chip = (on: boolean) => cn("rounded-full border px-2.5 py-1 text-[11px] font-semibold", on ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60");
  const set = (patch: Partial<ClipFx>) => onChange({ ...fx, ...patch });
  return (
    <div className="space-y-2.5 rounded-xl border bg-card/40 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 text-muted-foreground">Fade in</span>
        {FADES.map((s) => (
          <button key={s} onClick={() => set({ fadeIn: s || undefined })} className={chip((fx.fadeIn ?? 0) === s)}>{s ? `${s}s` : "Off"}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 text-muted-foreground">Fade out</span>
        {FADES.map((s) => (
          <button key={s} onClick={() => set({ fadeOut: s || undefined })} className={chip((fx.fadeOut ?? 0) === s)}>{s ? `${s}s` : "Off"}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 text-muted-foreground">Look</span>
        {LOOKS.map((l) => (
          <button key={l.k} onClick={() => set({ filter: l.k === "none" ? undefined : l.k })} className={chip((fx.filter ?? "none") === l.k)}>{l.label}</button>
        ))}
      </div>
      <label className="flex items-center gap-1.5">
        <span className="w-16 text-muted-foreground">Text</span>
        <input
          value={fx.text ?? ""}
          onChange={(e) => set({ text: e.target.value.slice(0, 80) || undefined })}
          placeholder="Words on screen over this clip"
          className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-xs"
        />
      </label>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 text-muted-foreground">Motion</span>
        <button onClick={() => set({ zoom: undefined })} className={chip(!fx.zoom)}>None</button>
        <button onClick={() => set({ zoom: "in" })} className={chip(fx.zoom === "in")}>Zoom in</button>
        <button onClick={() => set({ zoom: "out" })} className={chip(fx.zoom === "out")}>Zoom out</button>
        <button onClick={() => set({ flash: fx.flash ? undefined : true })} className={chip(!!fx.flash)}>Flash in</button>
      </div>
    </div>
  );
}

/** Browse royalty-free songs by vibe or search; each row previews and has one clear add button. */
function TrackBrowser({
  actionLabel,
  activeId,
  onPick,
  saved = [],
  onToggleSave,
}: {
  actionLabel: string;
  activeId: string | null;
  onPick: (t: ClipTrack) => void;
  saved?: ClipTrack[];
  onToggleSave?: (t: ClipTrack) => void;
}) {
  const [q, setQ] = useState("");
  // "" = trending right now; "saved" = your saved songs and sounds.
  const [vibe, setVibe] = useState("");
  const [tracks, setTracks] = useState<ClipTrack[]>([]);
  const [configured, setConfigured] = useState(true);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const loadingSongs = loadedFor !== `${q}|${vibe}`;
  useEffect(() => {
    if (!q && vibe === "saved") return;
    const t = setTimeout(async () => {
      // Trending: songs FlicksPicks members use most come first, then what's trending on Audius.
      const [r, ours] = await Promise.all([vibeTracksAction(q, q ? "" : vibe), !q && !vibe ? popularSongsAction() : Promise.resolve([] as ClipTrack[])]);
      const seen = new Set(ours.map((x) => x.audio));
      setTracks([...ours, ...r.tracks.filter((x) => !seen.has(x.audio))]);
      setConfigured(r.configured);
      setLoadedFor(`${q}|${vibe}`);
    }, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [q, vibe]);
  if (!configured) return <p className="text-xs text-muted-foreground">Music is almost ready.</p>;
  const savedAudio = new Set(saved.map((x) => x.audio));
  const list = !q && vibe === "saved" ? saved : tracks;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {[{ label: "🔥 Hot right now", tag: "" }, ...(onToggleSave ? [{ label: "Saved", tag: "saved" }] : []), ...VIBES].map((v) => (
          <button key={v.tag || "trending"} onClick={() => { setVibe(v.tag); setQ(""); }} className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold", !q && vibe === v.tag ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60")}>
            {v.label}
          </button>
        ))}
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a song, artist, vibe or sound (whoosh, crowd…)" className="w-full rounded-md border bg-background py-1.5 pl-8 pr-2 text-sm" />
      </div>
      <ul className="max-h-60 space-y-1 overflow-y-auto rounded-lg border p-1">
        {list.map((t) => (
          <li key={t.id + t.audio} className={cn("flex items-center gap-2 rounded-md p-1", activeId === t.id && "bg-primary/10 ring-1 ring-primary/50")}>
            {t.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.image} alt="" className="size-8 shrink-0 rounded object-cover" />
            ) : (
              <span className="size-8 shrink-0 rounded bg-muted" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium">{t.name}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{t.of ? <>Remix of {t.of} · by {t.artist}</> : t.artist}</span>
            </span>
            <SoundtrackPlayer src={t.audio} size="sm" />
            {onToggleSave && (
              <button onClick={() => onToggleSave(t)} aria-label={savedAudio.has(t.audio) ? "Unsave" : "Save for later"} title={savedAudio.has(t.audio) ? "Saved" : "Save for later"} className={cn("rounded p-1", savedAudio.has(t.audio) ? "text-primary" : "text-muted-foreground hover:text-foreground")}>
                <Bookmark className={cn("size-3.5", savedAudio.has(t.audio) && "fill-current")} />
              </button>
            )}
            {activeId === t.id ? (
              <span className="flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"><Check className="size-3" /> Added</span>
            ) : (
              <button onClick={() => onPick(t)} className="flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90">
                <Plus className="size-3" /> {actionLabel}
              </button>
            )}
          </li>
        ))}
        {!list.length && (
          <li className="p-3 text-center text-xs text-muted-foreground">
            {!q && vibe === "saved" ? "Tap the bookmark on any song to save it here." : loadingSongs ? "Finding songs…" : "No songs found."}
          </li>
        )}
      </ul>
    </div>
  );
}

/** Extra sounds on top of the edit: a second song, a sound effect, placed on the timeline. */
function SoundLayers({
  layers,
  setLayers,
  time,
  total,
  savedSounds,
  onToggleSave,
}: {
  layers: EditLayer[];
  setLayers: (l: EditLayer[]) => void;
  time: number;
  total: number;
  savedSounds: ClipTrack[];
  onToggleSave: (t: ClipTrack) => void;
}) {
  const [adding, setAdding] = useState(false);
  const set = (k: number, patch: Partial<EditLayer>) => setLayers(layers.map((l, j) => (j === k ? { ...l, ...patch } : l)));
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold"><Layers className="size-4 text-primary" /> Sound layers</h2>
        {layers.length < MAX_LAYERS && !adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)} className="gap-1"><Plus className="size-3.5" /> Add a sound</Button>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">Stack extra sounds on top of your song: a second track, a whoosh, a crowd. Each one starts where you put it on the timeline.</p>
      {adding && (
        <div className="space-y-2 rounded-lg border p-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium">Add at {mmss(time)} (the playhead)</p>
            <button onClick={() => setAdding(false)} className="text-[11px] text-muted-foreground hover:text-foreground">Cancel</button>
          </div>
          <TrackBrowser
            actionLabel="Add here"
            activeId={null}
            saved={savedSounds}
            onToggleSave={onToggleSave}
            onPick={(t) => {
              setLayers([...layers, { track: t, at: r1(Math.min(time, Math.max(0, total - 1))), start: 0, length: r1(Math.min(8, Math.max(1, total - time))), volume: 0.8 }]);
              setAdding(false);
            }}
          />
        </div>
      )}
      {layers.map((l, k) => (
        <div key={k} id={`studio-layer-${k}`} className="space-y-2 rounded-lg bg-muted/30 p-2.5 text-[11px] transition-shadow">
          <div className="flex items-center gap-2">
            <SoundtrackPlayer src={l.track.audio} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-foreground">{l.track.name}</span>
              <span className="block text-muted-foreground">Plays {mmss(l.at)} to {mmss(Math.min(total, l.at + l.length))}</span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => setLayers(layers.filter((_, j) => j !== k))} aria-label="Remove sound" className="text-destructive"><Trash2 className="size-4" /></Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-14 text-muted-foreground">Starts at</span>
            <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => set(k, { at: r1(Math.max(0, l.at - 0.5)) })}>−0.5s</Button>
            <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => set(k, { at: r1(Math.min(Math.max(0, total - 0.5), l.at + 0.5)) })}>+0.5s</Button>
            <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => set(k, { at: r1(Math.min(time, Math.max(0, total - 0.5))) })}>Move to playhead</Button>
          </div>
          <label className="flex items-center gap-2 text-muted-foreground">
            <span className="w-14">Length</span>
            <input type="range" min={0.5} max={Math.max(1, Math.min(60, total))} step={0.5} value={l.length} onChange={(e) => set(k, { length: Number(e.target.value) })} className="flex-1 accent-[var(--primary)]" />
            <span className="w-10 text-right tabular-nums text-foreground">{l.length}s</span>
          </label>
          <label className="flex items-center gap-2 text-muted-foreground">
            <span className="w-14">From song</span>
            <input type="range" min={0} max={120} step={0.5} value={l.start} onChange={(e) => set(k, { start: Number(e.target.value) })} className="flex-1 accent-[var(--primary)]" />
            <span className="w-10 text-right tabular-nums text-foreground">{mmss(l.start)}</span>
          </label>
          <label className="flex items-center gap-2 text-muted-foreground">
            <span className="w-14">Volume</span>
            <input type="range" min={0} max={1} step={0.05} value={l.volume} onChange={(e) => set(k, { volume: Number(e.target.value) })} className="flex-1 accent-[var(--primary)]" />
            <span className="w-10 text-right tabular-nums text-foreground">{Math.round(l.volume * 100)}%</span>
          </label>
        </div>
      ))}
    </section>
  );
}

/** Royalty-free songs by vibe, with effects: slowed + reverb, sped up, bass boosted… */
function MusicPanel({
  drop, bpm, track, setTrack, fx, setFx, clipVolume, setClipVolume, editSeconds, savedSounds, onToggleSave,
}: {
  /** Where the song hits hardest (seconds), once found. */
  drop: number | null;
  bpm: number | null;
  track: ClipTrack | null;
  setTrack: (t: ClipTrack | null) => void;
  fx: Fx;
  setFx: (f: Fx) => void;
  clipVolume: number;
  setClipVolume: (v: number) => void;
  /** Length of the edit: how much of the song it uses. */
  editSeconds: number;
  savedSounds: ClipTrack[];
  onToggleSave: (t: ClipTrack) => void;
}) {
  // The song's length, so you can pick which part plays under the edit.
  const [songLength, setSongLength] = useState(0);
  useEffect(() => {
    if (!track) return;
    const a = new Audio();
    a.preload = "metadata";
    const done = () => setSongLength(Number.isFinite(a.duration) ? a.duration : 0);
    a.addEventListener("loadedmetadata", done);
    a.src = track.audio;
    return () => {
      a.removeEventListener("loadedmetadata", done);
      a.removeAttribute("src");
    };
  }, [track]);
  const used = Math.max(1, editSeconds * fx.rate);
  const ctx = useRef<AudioContext | null>(null);
  const stopTest = useRef<(() => void) | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => () => stopTest.current?.(), []);

  const test = async () => {
    if (!track) return;
    if (testing) {
      stopTest.current?.();
      setTesting(false);
      return;
    }
    ctx.current ??= new AudioContext();
    await ctx.current.resume();
    setTesting(true);
    claimSound(() => { stopTest.current?.(); setTesting(false); }, null, "studio-test");
    stopTest.current = await playMusic(ctx.current, { track, ...fx }, fx.start ?? 0).catch(() => null);
    setTimeout(() => { stopTest.current?.(); setTesting(false); }, 12000);
  };

  const [browsing, setBrowsing] = useState(false);
  const pickSong = (t: ClipTrack) => {
    setTrack(t);
    setSongLength(0);
    setFx({ ...fx, start: 0 });
    setBrowsing(false);
  };

  return (
    <section id="studio-music" className="space-y-3 rounded-2xl border p-4 transition-shadow">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold"><Music2 className="size-4 text-primary" /> Music</h2>
      {track && !browsing ? (
        <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 p-2">
          {track.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={track.image} alt="" className="size-10 shrink-0 rounded object-cover" />
          ) : (
            <span className="flex size-10 shrink-0 items-center justify-center rounded bg-muted"><Music2 className="size-4" /></span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-primary">In your edit</span>
            <span className="block truncate text-sm font-medium">{track.name}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{track.artist}</span>
          </span>
          <Button size="sm" variant="outline" onClick={() => setBrowsing(true)}>Change</Button>
          <Button size="sm" variant="ghost" onClick={() => setTrack(null)} aria-label="Remove song" className="text-destructive"><Trash2 className="size-4" /></Button>
        </div>
      ) : (
        <>
          {track && (
            <button onClick={() => setBrowsing(false)} className="text-xs text-muted-foreground hover:text-foreground">← Keep {track.name}</button>
          )}
          <TrackBrowser actionLabel="Add to edit" activeId={track?.id ?? null} onPick={pickSong} saved={savedSounds} onToggleSave={onToggleSave} />
        </>
      )}
      {track && (
        <div className="space-y-2 rounded-lg bg-muted/30 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold">Part of the song{bpm ? <span className="ml-1.5 font-normal text-muted-foreground">{bpm} BPM</span> : null}</p>
            {drop !== null && (
              <button
                type="button"
                onClick={() => setFx({ ...fx, start: Math.round(Math.min(drop, Math.max(0, songLength - used)) * 10) / 10 })}
                className={cn("rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", Math.abs((fx.start ?? 0) - drop) < 0.3 ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60")}
                title="Start the song where it hits hardest"
              >
                ⚡ Start at the drop
              </button>
            )}
          </div>
          {songLength > 0 ? (
            <>
              <TrimBar
                duration={songLength}
                start={Math.min(fx.start ?? 0, Math.max(0, songLength - used))}
                end={Math.min(songLength, (fx.start ?? 0) + used)}
                playhead={fx.start ?? 0}
                maxLength={songLength}
                onChange={(a, b) => {
                  // The part is as long as the edit: dragging either end slides it.
                  const from = Math.abs(a - (fx.start ?? 0)) > 0.05 ? a : b - used;
                  setFx({ ...fx, start: Math.round(Math.min(Math.max(0, from), Math.max(0, songLength - used)) * 10) / 10 });
                }}
                onSeek={(t) => setFx({ ...fx, start: Math.round(Math.min(Math.max(0, t), Math.max(0, songLength - used)) * 10) / 10 })}
              />
              <p className="text-[11px] text-muted-foreground">Slide the highlighted part to where the song should start. It&apos;s as long as your edit. &quot;Hear it with effects&quot; plays from there.</p>
            </>
          ) : (
            <div className="h-10 animate-pulse rounded-md bg-white/[0.06]" />
          )}
        </div>
      )}
      {track && (
        <div className="space-y-3 rounded-lg bg-muted/30 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold"><Wand2 className="size-3.5 text-primary" /> Song effects</p>
          <p className="text-[11px] text-muted-foreground">Changes go straight into your edit. Press play on the edit (or &quot;Hear it with effects&quot;) to hear them.</p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => {
              const on = fx.rate === p.rate && fx.reverb === p.reverb && fx.bass === p.bass;
              return (
                <button key={p.label} onClick={() => setFx({ ...fx, rate: p.rate, reverb: p.reverb, bass: p.bass })} className={cn("rounded-full border px-2.5 py-1 text-[11px] font-semibold", on ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60")}>
                  {p.label}
                </button>
              );
            })}
          </div>
          {([
            { k: "rate", label: "Speed", min: 0.6, max: 1.4, step: 0.01, show: (v: number) => `${v.toFixed(2)}x` },
            { k: "reverb", label: "Reverb", min: 0, max: 1, step: 0.05, show: (v: number) => `${Math.round(v * 100)}%` },
            { k: "bass", label: "Bass", min: 0, max: 12, step: 1, show: (v: number) => `+${v} dB` },
            { k: "volume", label: "Music volume", min: 0, max: 1, step: 0.05, show: (v: number) => `${Math.round(v * 100)}%` },
          ] as const).map((c) => (
            <label key={c.k} className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="w-20">{c.label}</span>
              <input type="range" min={c.min} max={c.max} step={c.step} value={fx[c.k]} onChange={(e) => setFx({ ...fx, [c.k]: Number(e.target.value) })} className="flex-1 accent-[var(--primary)]" />
              <span className="w-12 text-right tabular-nums text-foreground">{c.show(fx[c.k])}</span>
            </label>
          ))}
          <Button size="sm" variant="outline" onClick={test} className="w-full gap-1.5">
            {testing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />} {testing ? "Stop" : "Hear it with effects"}
          </Button>
        </div>
      )}
      <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <span className="w-20">Clip sound</span>
        <input type="range" min={0} max={1} step={0.05} value={clipVolume} onChange={(e) => setClipVolume(Number(e.target.value))} className="flex-1 accent-[var(--primary)]" />
        <span className="w-12 text-right tabular-nums text-foreground">{Math.round(clipVolume * 100)}%</span>
      </label>
    </section>
  );
}

/** Record a voiceover right here, or upload one you already made. */
function VoicePanel({ url, volume, setVolume, onChange }: { url: string | null; volume: number; setVolume: (v: number) => void; onChange: (b: Blob | null) => void }) {
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        onChange(new Blob(chunks, { type: r.mimeType || "audio/webm" }));
      };
      r.start();
      rec.current = r;
      setRecording(true);
      setSecs(0);
      timer.current = setInterval(() => setSecs((s) => {
        if (s + 1 >= MAX) stop();
        return s + 1;
      }), 1000);
    } catch {
      setError("Couldn't use your microphone. Check your browser's permission for this site.");
    }
  };
  const stop = () => {
    rec.current?.stop();
    rec.current = null;
    if (timer.current) clearInterval(timer.current);
    setRecording(false);
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold"><Mic className="size-4 text-primary" /> Voiceover</h2>
      <p className="text-[11px] text-muted-foreground">Give your take: talk over the edit. Up to a minute.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" variant={recording ? "destructive" : "secondary"} onClick={recording ? stop : start} className="gap-1.5">
          {recording ? <Square className="size-3.5" /> : <Mic className="size-3.5" />} {recording ? `Stop · ${secs}s` : url ? "Re-record" : "Record"}
        </Button>
        <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary/60">
          <Upload className="size-3.5" /> Upload
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 10 * 1024 * 1024) return setError("Keep voiceovers under 10 MB.");
              setError(null);
              onChange(f);
            }}
          />
        </label>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {url && (
        <div className="space-y-2">
          <audio src={url} controls className="h-9 w-full" />
          <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="w-20">Voice volume</span>
            <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="flex-1 accent-[var(--primary)]" />
            <span className="w-12 text-right tabular-nums text-foreground">{Math.round(volume * 100)}%</span>
          </label>
          <button onClick={() => onChange(null)} className="text-xs text-muted-foreground hover:text-destructive">Remove voiceover</button>
        </div>
      )}
    </section>
  );
}
