"use client";

import { StageScrubber } from "@/components/studio/StageScrubber";
import { CoverPicker } from "@/components/studio/CoverPicker";
import { segThumb } from "@/components/studio/thumb";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { preconnect, preload } from "react-dom";
import Link from "next/link";
import {
  ArrowDown, ArrowUp, Bookmark, Check, CheckSquare, Clapperboard, Copy, Layers, Merge, Mic, Music2, Pause, Play, Plus, Popcorn, Redo2, Scissors, Search, Shuffle, Sparkles, Square, Trash2, Undo2, Upload, Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SoundtrackPlayer } from "@/components/ratings/SoundtrackPlayer";
import { loadYouTube, ytThumb, type YTPlayer } from "@/components/clips/youtube";
import { canCanvas, canRender, renderEdit, renderType } from "@/components/studio/render";
import { GiphyPicker } from "@/components/studio/GiphyPicker";
import { GiphyMark } from "@/components/studio/GiphyMark";
import { CanvasEngine } from "@/components/studio/canvas-engine";
import { StillsPicker } from "@/components/studio/StillsPicker";
import { CLIP_FILTERS, EditEngine, clipSoundBlocked, decodeTrack, editLength, playMusic, segmentTimes } from "@/components/studio/engine";
import { detectBeats, editBeats, findDrop, type BeatGrid } from "@/components/studio/beats";
import { createEditAction, movieVideosAction, myIdAction, sceneSearchAction, searchStudioMoviesAction, vibeTracksAction } from "@/app/actions/recast";
import { createClient } from "@/lib/supabase/client";
import type { ClipTrack, ClipVideo } from "@/services/clip.service";
import { MAX_LAYERS, type ClipFx, type EditData, type EditLayer, type EditMusic, type EditSegment, type StudioMovie } from "@/services/studio.service";
import { cn } from "@/lib/utils";
import { FullscreenButton, useFullscreen } from "@/components/media/fullscreen";
import { TrimBar } from "@/components/studio/TrimBar";
import { claimSound } from "@/components/media/bus";
import { UploadPicker } from "@/components/studio/UploadPicker";
import { deleteSavedAction, popularClipsAction, popularSongsAction, saveItemAction, savedListAction } from "@/app/actions/studio-library";
import type { PopularClip, SavedItem } from "@/services/studio-library.service";
import { EditorTimeline } from "@/components/studio/EditorTimeline";
import { clearCurrent, currentDraftId, deleteDraft, listDrafts, loadVoice, saveDraft, saveVoice, syncDrafts, type StudioDraft } from "@/components/studio/drafts";
import { ownWords } from "@/utils/own-words";
import { trackAction } from "@/app/actions/events";
import { deviceLabel } from "@/components/analytics/ErrorReporter";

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
  // What this device can do (recording, canvas effects, audio), once a visit: tells us why the
  // Studio misbehaves on a given phone without anyone having to describe it.
  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      const g = c.getContext("2d") as (CanvasRenderingContext2D & { filter?: string }) | null;
      void trackAction("studio_device", {
        path: "/studio",
        props: {
          device: deviceLabel(),
          record: renderType() ?? "none",
          capture: typeof (c as HTMLCanvasElement & { captureStream?: unknown }).captureStream === "function",
          canvasFx: !!g && "filter" in g,
          audio: typeof AudioContext !== "undefined",
          db: typeof indexedDB !== "undefined",
        },
      }).catch(() => {});
    } catch {}
  }, []);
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

  const stageBox = useRef<HTMLDivElement | null>(null);
  const stageFs = useFullscreen(stageBox);
  const [selected, setSelectedRaw] = useState<number | null>(null);
  // The song or a sound layer picked on the timeline (its controls stay highlighted until let go).
  const [soundSel, setSoundSel] = useState<"music" | number | null>(null);
  // More clips picked along with `selected` (Shift/⌘-click, or Select mode on phones).
  const [extra, setExtra] = useState<number[]>([]);
  const [multiMode, setMultiMode] = useState(false);
  const setSelected = useCallback((v: number | null | ((prev: number | null) => number | null)) => {
    setSelectedRaw(v);
    setExtra([]);
    setSoundSel(null);
  }, []);
  /** Every picked clip, in timeline order. */
  const picked = useMemo(() => (selected === null ? [] : [...new Set([...extra, selected])].sort((a, b) => a - b)), [extra, selected]);
  const togglePick = (i: number) => {
    setSoundSel(null);
    if (selected === null) return setSelectedRaw(i);
    if (i === selected) {
      if (!extra.length) return setSelectedRaw(null);
      setSelectedRaw(extra[extra.length - 1]);
      return setExtra(extra.slice(0, -1));
    }
    if (extra.includes(i)) return setExtra(extra.filter((x) => x !== i));
    setExtra([...extra.filter((x) => x !== selected), selected]);
    setSelectedRaw(i);
  };
  const pickAll = () => {
    if (!segments.length) return;
    setSoundSel(null);
    setSelectedRaw(segments.length - 1);
    setExtra(segments.map((_, i) => i).slice(0, -1));
  };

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
  const draftBase: EditData = useMemo(
    () => ({ title, segments, music, layers, voice: voiceUrl ? { url: voiceUrl, volume: voiceVolume } : null, clipVolume }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, segments, track, fx, layers, voiceUrl, voiceVolume, clipVolume]
  );
  const total = editLength(draftBase);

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
  // The edit as played and posted: with the song's beat on the edit's clock (for "on the beat" motion).
  const draft: EditData = useMemo(
    () => (beatGrid && track ? { ...draftBase, beat: { period: beatGrid.period / fx.rate, at: (beatGrid.offset - (fx.start ?? 0)) / fx.rate } } : draftBase),
    [draftBase, beatGrid, track, fx.rate, fx.start],
  );
  /**
   * Auto edit: chop the videos already in your edit into quick cuts, one every couple of beats, spread
   * across each video, starting the song at its drop. Undo brings your edit back.
   */
  const autoEdit = (only?: EditSegment[]) => {
    if (!beatGrid) return flash("Add a song first. The auto edit cuts to its beat.");
    // Instant edits (your clips and stills) can cut on every beat or two; YouTube clips need a few
    // seconds each to get ready out of sight, so they cut on whole bars of at least ~3 seconds.
    const base = only ?? segments;
    const fast = only ? only.every((x) => x.kind === "upload" || x.kind === "image" || x.kind === "giphy") : canCanvas(draftBase);
    const sources = [...new Map(base.filter((x) => (fast ? true : x.kind !== "upload")).map((x) => [`${x.key}|${x.url ?? ""}`, x])).values()];
    if (!sources.length) return flash("Add a clip from a movie first. The auto edit cuts up its video.");
    const beat = beatGrid.period / fx.rate;
    // YouTube: one trailer can cut faster (its clips load from the same video); several videos
    // need a bit longer each. If a clip is ever late, the one on screen keeps rolling a moment.
    const minCut = fast ? 0.7 : sources.length === 1 ? 1.8 : 2.6;
    let beats = fast ? 1 : 2;
    while (beat * beats < minCut) beats += fast ? 1 : 2;
    const cut = beat * beats;
    const length = Math.min(MAX, Math.max(12, total));
    const count = Math.min(28, Math.max(4, Math.round(length / cut)));
    const next: EditSegment[] = [];
    const group = crypto.randomUUID().slice(0, 8);
    for (let i = 0; i < count; i++) {
      const src = sources[i % sources.length];
      if (src.kind === "image") {
        // A still holds for the cut, with its own effects kept.
        next.push({ ...src, group, start: 0, end: Math.round(cut * 100) / 100 });
        continue;
      }
      const dur = src.dur ?? Math.max(src.end + 25, 60);
      const lo = Math.min(8, dur * 0.08);
      const hi = Math.max(lo + 2, dur - 12);
      // Golden-ratio steps spread the cuts across the whole video without repeating.
      const start = r1(lo + (hi - lo) * (((i + 1) * 0.618034) % 1));
      next.push({ ...src, group, fx: undefined, speed: 1, start, end: Math.round((start + cut) * 100) / 100 });
    }
    // A trailer auto-cut from the clip picker goes after what's already there; Auto edit on the
    // timeline re-cuts the whole edit.
    if (only) setSegments((x) => [...x, ...next]);
    else setSegments(next);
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
  // YouTube edits play through the live engine; edits of your own clips and stills through the
  // instant canvas player (the same drawing the posted video is recorded with).
  const engine = useRef<EditEngine | CanvasEngine | null>(null);
  const [engState, setEngState] = useState<"idle" | "loading" | "playing" | "paused" | "ended">("idle");
  // Paused frame preview while you move the playhead.
  const [previewState, setPreviewState] = useState<"off" | "loading" | "hold" | "on">("off");
  const [time, setTime] = useState(0);
  const [curClip, setCurClip] = useState(0);
  const [trimming, setTrimming] = useState(false);
  const [effecting, setEffecting] = useState(false);
  const [voiceLength, setVoiceLength] = useState<number | null>(null);
  const playing = engState === "playing" || engState === "loading";
  const [clipSound, setClipSound] = useState<null | "on" | "blocked">(null);
  // Keep the picked song/sound's controls outlined until it's let go.
  useEffect(() => {
    const ids = ["studio-music", ...Array.from({ length: 8 }, (_, k) => `studio-layer-${k}`)];
    for (const id of ids) document.getElementById(id)?.classList.remove("ring-2", "ring-primary");
    if (soundSel !== null) document.getElementById(soundSel === "music" ? "studio-music" : `studio-layer-${soundSel}`)?.classList.add("ring-2", "ring-primary");
  }, [soundSel]);
  useEffect(() => () => engine.current?.destroy(), []);
  // No YouTube clips: the instant canvas player (uploads, stills, GIPHY).
  const instant = canCanvas(draft);
  const getEngine = () => {
    // Switching between a YouTube edit and an instant one swaps the player.
    if (engine.current && (engine.current instanceof CanvasEngine) !== instant) {
      engine.current.destroy();
      engine.current = null;
      setEngState("idle");
      setPreviewState("off");
    }
    if (!engine.current && stage.current && segments.length) {
      const on = { progress: (t: number) => setTime(t), state: setEngState, clip: setCurClip, preview: setPreviewState };
      engine.current = instant ? new CanvasEngine(stage.current, draft, on) : new EditEngine(stage.current, draft, on);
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
    if (engine.current && (engine.current instanceof CanvasEngine) === instant) engine.current.update(draft);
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
  /** Add a shot. Stills can't share an edit with YouTube clips (YouTube can't be recorded into the video). */
  const addSegment = (seg: EditSegment) => {
    const isYt = (x: EditSegment) => x.kind !== "upload" && x.kind !== "image" && x.kind !== "giphy";
    const instantOnly = (x: EditSegment) => x.kind === "image" || x.kind === "giphy";
    if (instantOnly(seg) && segments.some(isYt)) return flash("Stills and GIPHY clips go with your own clips, not YouTube clips. Start a new edit, or remove the YouTube clips.");
    if (isYt(seg) && segments.some(instantOnly)) return flash("YouTube clips can't go in an edit with stills or GIPHY clips.");
    setSegments((x) => [...x, seg]);
  };
  const setSeg = (i: number, patch: Partial<EditSegment>) => setSegments((x) => x.map((y, j) => (j === i ? { ...y, ...patch } : y)));
  // ── Several clips at once ──
  const pickedSet = new Set(picked);
  const setPicked = (fn: (s: EditSegment) => Partial<EditSegment>) => setSegments((x) => x.map((y, j) => (pickedSet.has(j) ? { ...y, ...fn(y) } : y)));
  /** Effects changed on the picked clip: the same change goes to every picked clip (other settings stay theirs). */
  const fxToPicked = (before: ClipFx, after: ClipFx) => {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)] as Array<keyof ClipFx>);
    const changed = [...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    setPicked((y) => {
      const next: ClipFx = { ...(y.fx ?? {}) };
      for (const k of changed) {
        if (after[k] === undefined) delete next[k];
        else (next as Record<string, unknown>)[k] = after[k];
      }
      return { fx: Object.keys(next).length ? next : undefined };
    });
  };
  const deletePicked = () => {
    setSegments((x) => x.filter((_, j) => !pickedSet.has(j)));
    setSelected(null);
  };
  const duplicatePicked = () => {
    const copies = picked.map((j) => ({ ...segments[j] }));
    const after = picked[picked.length - 1];
    setSegments((x) => [...x.slice(0, after + 1), ...copies, ...x.slice(after + 1)]);
    setSelectedRaw(after + copies.length);
    setExtra(copies.map((_, k) => after + 1 + k).slice(0, -1));
  };
  /** Mix up the order of the picked clips (they keep their spots on the timeline). */
  const shufflePicked = () => {
    const order = [...picked].sort(() => Math.random() - 0.5);
    setSegments((x) => {
      const y = [...x];
      picked.forEach((slot, k) => (y[slot] = x[order[k]]));
      return y;
    });
  };
  /** Move the picked clips one spot left or right together. */
  const nudgePicked = (dir: -1 | 1) => {
    if (dir < 0 ? picked[0] === 0 : picked[picked.length - 1] === segments.length - 1) return;
    setSegments((x) => {
      const y = [...x];
      const list = dir < 0 ? picked : [...picked].reverse();
      for (const j of list) [y[j + dir], y[j]] = [y[j], y[j + dir]];
      return y;
    });
    setSelectedRaw((v) => (v === null ? v : v + dir));
    setExtra((e) => e.map((j) => j + dir));
  };
  const fxToEveryClip = (f: ClipFx) => setSegments((x) => x.map((y) => ({ ...y, fx: Object.keys(f).length ? { ...f } : undefined })));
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
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === "a") {
        e.preventDefault();
        return pickAll();
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (k === "s") splitAtPlayhead();
      else if (k === "d" && selected !== null && segments[selected]) duplicatePicked();
      else if ((k === "delete" || k === "backspace") && selected !== null) {
        e.preventDefault();
        deletePicked();
      } else if (k === "arrowleft" || k === "arrowright") {
        e.preventDefault();
        const step = (e.shiftKey ? 1 : 0.1) * (k === "arrowleft" ? -1 : 1);
        seek(Math.min(editLength({ segments }), Math.max(0, r1(time + step))));
      } else if (k === "home") seek(0);
      else if (k === "escape") {
        setSelected(null);
        setMultiMode(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ── Drafts: autosave on this device, so leaving the page never loses work ──
  const [draftId, setDraftId] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<StudioDraft[]>([]);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const loaded = useRef(false);
  /** Whether you've changed anything since this draft opened (only then does it save). */
  const editedRef = useRef(false);
  const sigRef = useRef<string | null>(null);
  const openedAt = useRef(0);
  const voiceElsewhere = useRef(false);

  const openDraft = useCallback(async (d: StudioDraft | null) => {
    editedRef.current = false;
    sigRef.current = null;
    openedAt.current = performance.now();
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
    setCover(d?.cover ?? null);
    const blob = d?.hasVoice ? await loadVoice(d.id) : null;
    // Recorded on another device: keep the flag so that device still finds its voiceover.
    voiceElsewhere.current = !!d?.hasVoice && !blob;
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
    const opened = all.find((d) => d.id === cur) ?? null;
    void openDraft(opened);
    // Then pull in drafts from your other devices. If the draft that's open was changed somewhere
    // else since, and you haven't touched it here yet, switch to the newer copy. With nothing open,
    // pick up where you left off on the other device.
    void syncDrafts().then((merged) => {
      setDrafts(merged);
      const fresh = opened ? merged.find((d) => d.id === opened.id) : merged[0];
      if (!fresh) return;
      const untouched = !editedRef.current;
      if (untouched && (!opened || fresh.updatedAt > opened.updatedAt)) void openDraft(fresh);
    });
  }, [openDraft]);
  // Coming back to the tab (say, after editing on your phone) brings in what changed.
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      void syncDrafts().then(setDrafts);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, []);

  const hasWork = segments.length > 0 || !!track || !!voiceBlob || !!title.trim() || !!caption.trim();
  const snapshot = useCallback(
    (): StudioDraft | null =>
      draftId && hasWork
        ? { id: draftId, updatedAt: Date.now(), title, caption, segments, track, fx, layers, clipVolume, voiceVolume, hasVoice: !!voiceBlob || voiceElsewhere.current, cover }
        : null,
    [draftId, hasWork, title, caption, segments, track, fx, layers, clipVolume, voiceVolume, voiceBlob, cover],
  );
  // Save half a second after any change…
  useEffect(() => {
    const d = snapshot();
    if (!d) return;
    // Only real changes save (and get a new time): opening a draft, here or synced from another
    // device, mustn't count as an edit or it would overwrite the newer copy.
    const sig = JSON.stringify({ ...d, updatedAt: 0 });
    if (sigRef.current === null || performance.now() - openedAt.current < 1500) {
      sigRef.current = sig;
      return;
    }
    if (sig === sigRef.current) return;
    const t = setTimeout(() => {
      sigRef.current = sig;
      editedRef.current = true;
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
      if (d && JSON.stringify({ ...d, updatedAt: 0 }) !== sigRef.current && sigRef.current !== null) {
        sigRef.current = JSON.stringify({ ...d, updatedAt: 0 });
        saveDraft(d);
      }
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
  // Making the video file (edits of your own clips): progress 0–1, or null when not rendering.
  const [rendering, setRendering] = useState<number | null>(null);
  const renderAbort = useRef<AbortController | null>(null);
  const publish = () =>
    startPost(async () => {
      setError(null);
      engine.current?.pause();
      // Your own clips: make the whole edit into one video file first, so it plays instantly in
      // the Lobby (like a TikTok or Reel).
      let rendered: EditData["rendered"] | undefined;
      if (canRender(draft)) {
        const uid = await myIdAction();
        if (!uid) return setError("Sign in to post.");
        const ac = new AbortController();
        renderAbort.current = ac;
        setRendering(0);
        try {
          const r = await renderEdit(draft, (p) => setRendering(p), ac.signal);
          setRendering(1);
          const path = `${uid}/render-${crypto.randomUUID()}.${r.ext}`;
          const supabase = createClient();
          const up = await supabase.storage.from("studio-video").upload(path, r.blob, { contentType: r.type });
          if (up.error) throw new Error(`Couldn't upload your video: ${up.error.message}`);
          rendered = { url: supabase.storage.from("studio-video").getPublicUrl(path).data.publicUrl, poster: r.poster, type: r.type };
        } catch (e) {
          setRendering(null);
          renderAbort.current = null;
          return setError(e instanceof Error ? e.message : "Couldn't make your video.");
        }
        setRendering(null);
        renderAbort.current = null;
      }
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
      const r = await createEditAction({ ...draft, voice, ...(rendered ? { rendered } : {}), ...(cover ? { cover } : {}) }, caption);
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
          ref={stageBox}
          data-sound-group="studio-edit"
          className={cn("relative aspect-video cursor-pointer overflow-hidden rounded-2xl bg-black ring-1 ring-white/10 [&_iframe]:pointer-events-none [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full", stageFs.boxClass)}
          style={stageFs.boxStyle}
          onClick={togglePlay}
        >
          {segments.length > 0 && <FullscreenButton full={stageFs.full} onToggle={stageFs.toggle} className={stageFs.full ? undefined : "bottom-auto top-3"} />}
          {segments.some((x) => x.kind === "giphy") && (
            <span className="absolute bottom-3 right-3 z-20 rounded bg-black/70 px-1.5 py-1">
              <GiphyMark />
            </span>
          )}
          <div ref={stage} className="absolute inset-0 isolate" />
          {/* iPhones play YouTube clips muted; this asks for clip sound with a real tap. */}
          {playing && !instant && draft.clipVolume > 0 && clipSound !== "on" && clipSoundBlocked() && (
            <button
              type="button"
              onClick={async (ev) => {
                ev.stopPropagation();
                const e = engine.current;
                const ok = e instanceof EditEngine ? await e.unlockClipSound() : false;
                setClipSound(ok ? "on" : "blocked");
              }}
              className="absolute right-3 top-3 z-30 flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-black shadow-lg"
            >
              {clipSound === "blocked" ? "iPhone blocked clip sound. Try again" : "Clip sound"}
            </button>
          )}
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
        <StageScrubber segments={segments} total={total} time={time} onSeek={seek} />
        <CoverPicker segments={segments} time={time} cover={cover} onPick={setCover} />

        {/* Timeline */}
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-muted-foreground"><Scissors className="size-4" /> Timeline</h2>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
              {segments.length > 1 && (
                <>
                  <Button
                    size="sm"
                    variant={multiMode ? "default" : "outline"}
                    onClick={() => setMultiMode((v) => !v)}
                    className="h-7 gap-1 px-2 text-xs"
                    title="Tap clips to pick several at once (or Shift/⌘-click)"
                  >
                    <CheckSquare className="size-3.5" /> {multiMode ? "Done picking" : "Select"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={pickAll} className="h-7 px-2 text-xs" title="Pick every clip (⌘A)">All</Button>
                </>
              )}
              {segments.length > 0 && track && beatGrid && (
                <Button size="sm" variant="secondary" onClick={() => autoEdit()} className="h-7 gap-1 px-2 text-xs" title="Chop your clips' videos into cuts on the beat">
                  <Wand2 className="size-3.5" /> Auto edit
                </Button>
              )}
              {segments.length > 0 && track && (
                <Button size="sm" variant="secondary" onClick={cutToBeat} disabled={!beatGrid} className="h-7 gap-1 px-2 text-xs" title={beatGrid ? `Snap every cut to the beat (${beatGrid.bpm} BPM)` : "Finding the beat…"}>
                  <Music2 className="size-3.5" /> {beatGrid ? "Cut to the beat" : "Finding the beat…"}
                </Button>
              )}
              {segments.length > 1 && (
                <Button size="sm" variant="ghost" onClick={() => { const n = segments.length; setSegments([]); setSelected(null); flash(`Cleared ${n} clips. Undo to bring them back.`); }} className="h-7 gap-1 px-2 text-xs text-destructive" title="Remove every clip from the timeline">
                  <Trash2 className="size-3.5" /> Clear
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
              picked={picked}
              multiMode={multiMode}
              onTogglePick={togglePick}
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
          {picked.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 p-2 text-sm">
              <span className="flex -space-x-3">
                {picked.slice(0, 4).map((j) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={j} src={segThumb(segments[j])} alt="" className="h-9 w-14 rounded object-cover ring-2 ring-background" />
                ))}
              </span>
              <span className="min-w-0 flex-1 font-semibold">{picked.length} clips picked</span>
              <select
                value={picked.every((j) => segments[j].speed === segments[picked[0]].speed) ? segments[picked[0]].speed : ""}
                onChange={(e) => setPicked(() => ({ speed: Number(e.target.value) }))}
                className="rounded-md border bg-background px-2 py-1 text-xs"
                aria-label="Speed for all picked clips"
              >
                <option value="" disabled>Mixed speeds</option>
                {SPEEDS.map((v) => (
                  <option key={v} value={v}>{v}x{v < 1 ? " slo-mo" : v > 1 ? " fast" : ""}</option>
                ))}
              </select>
              <Button size="sm" variant={effecting ? "default" : "secondary"} onClick={() => setEffecting((v) => !v)} className="gap-1"><Wand2 className="size-3.5" /> Effects</Button>
              <Button size="sm" variant="secondary" onClick={() => setPicked(() => ({ fx: undefined }))} title="Take every effect off the picked clips">Clear effects</Button>
              <Button size="sm" variant="ghost" onClick={shufflePicked} title="Mix up their order"><Shuffle className="size-3.5" /></Button>
              <Button size="sm" variant="ghost" onClick={duplicatePicked} aria-label="Duplicate picked clips" title="Duplicate (D)"><Copy className="size-3.5" /></Button>
              <Button size="sm" variant="ghost" onClick={() => picked.forEach((j) => saveForLater(segments[j]))} aria-label="Save picked clips for other edits" title="Save for other edits"><Bookmark className="size-3.5" /></Button>
              <Button size="sm" variant="ghost" disabled={picked[0] === 0} onClick={() => nudgePicked(-1)} aria-label="Move picked clips left"><ArrowUp className="size-3.5 -rotate-90" /></Button>
              <Button size="sm" variant="ghost" disabled={picked[picked.length - 1] === segments.length - 1} onClick={() => nudgePicked(1)} aria-label="Move picked clips right"><ArrowDown className="size-3.5 -rotate-90" /></Button>
              <Button size="sm" variant="ghost" onClick={deletePicked} className="text-destructive" aria-label="Delete picked clips" title="Delete (⌫)"><Trash2 className="size-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(null)} className="text-xs">Let go</Button>
            </div>
          )}
          {picked.length > 1 && effecting && selected !== null && segments[selected] && (
            <ClipEffects
              fx={segments[selected].fx ?? {}}
              count={picked.length}
              onChange={(next) => fxToPicked(segments[selected].fx ?? {}, next)}
              onApplyAll={() => fxToEveryClip(segments[selected].fx ?? {})}
            />
          )}
          {picked.length === 1 && selected !== null && segments[selected] && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 p-2 text-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={segThumb(segments[selected])} alt="" className="h-9 w-16 shrink-0 rounded object-cover" />
              <span className="min-w-0 flex-1 truncate font-medium">{segments[selected].movie_title}</span>
              {segments[selected].kind === "image" ? (
                <select
                  value={Math.round((segments[selected].end - segments[selected].start) * 10) / 10}
                  onChange={(e) => setSeg(selected, { start: 0, end: Number(e.target.value) })}
                  className="rounded-md border bg-background px-2 py-1 text-xs"
                  aria-label="How long this still shows"
                >
                  {[...new Set([0.4, 0.6, 0.8, 1, 1.5, 2, 2.5, 3, 4, 5, 6, Math.round((segments[selected].end - segments[selected].start) * 10) / 10])].sort((a, b) => a - b).map((v) => (
                    <option key={v} value={v}>{v}s</option>
                  ))}
                </select>
              ) : (
                <>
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
                </>
              )}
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
              {(() => {
                // Cuts made together, or (for older edits) every cut from the same video.
                const cur = segments[selected];
                const same = (y: EditSegment) => (cur.group ? y.group === cur.group : y.key === cur.key && (y.url ?? "") === (cur.url ?? ""));
                const n = segments.filter(same).length;
                if (n < 2) return null;
                return (
                  <Button size="sm" variant="ghost" className="gap-1 text-destructive" onClick={() => { setSegments((x) => x.filter((y) => !same(y))); setSelected(null); flash(`Removed all ${n} cuts. Undo to bring them back.`); }}>
                    <Trash2 className="size-3.5" /> Delete all {n} cuts
                  </Button>
                );
              })()}
            </div>
          )}
          {picked.length === 1 && selected !== null && segments[selected] && effecting && (
            <ClipEffects fx={segments[selected].fx ?? {}} onChange={(fx) => setSeg(selected, { fx: Object.keys(fx).length ? fx : undefined })} onApplyAll={segments.length > 1 ? () => fxToEveryClip(segments[selected].fx ?? {}) : undefined} />
          )}
          {picked.length === 1 && selected !== null && segments[selected] && segments[selected].kind !== "image" && trimming && (() => {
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
          <textarea {...ownWords} value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 500))} placeholder="Caption" rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          {error && <p className="text-sm text-destructive">{error}</p>}
          {rendering !== null && (
            <div className="space-y-1.5 rounded-lg bg-primary/10 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{rendering >= 1 ? "Uploading your video…" : "Making your video…"}</span>
                <span className="tabular-nums text-muted-foreground">{Math.round(rendering * 100)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round(rendering * 100)}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">
                It plays your edit through once to record it, so keep this tab open.{" "}
                {rendering < 1 && (
                  <button onClick={() => renderAbort.current?.abort()} className="underline underline-offset-2">Cancel</button>
                )}
              </p>
            </div>
          )}
          {signedIn ? (
            <Button onClick={publish} disabled={posting || !segments.length || total > MAX} className="w-full">
              {posting ? (rendering !== null ? "Making your video…" : "Posting…") : "Post to the Lobby"}
            </Button>
          ) : (
            <Button asChild className="w-full"><Link href="/login?next=/studio">Sign in to post your edit</Link></Button>
          )}
        </section>
      </div>

      {/* Right: tools */}
      <div className="space-y-4">
        <ClipPicker
          signedIn={signedIn}
          onAdd={addSegment}
          onAutoCut={(seg) => {
            if (!beatGrid) {
              addSegment(seg);
              return flash("Trailer added. Pick a song, then tap Auto edit to cut it to the beat.");
            }
            autoEdit([seg]);
          }} saved={saved} onSave={saveForLater} onDeleteSaved={removeSaved} />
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
  onAutoCut,
  signedIn,
  saved,
  onSave,
  onDeleteSaved,
}: {
  onAdd: (s: EditSegment) => void;
  /** Cut this whole video to the song's beat (replaces the edit; undo brings it back). */
  onAutoCut?: (s: EditSegment) => void;
  signedIn: boolean;
  saved: SavedItem[];
  onSave: (s: EditSegment) => void;
  onDeleteSaved: (id: string) => void;
}) {
  // Stills and your own video come first: those edits play instantly once posted.
  const [mode, setMode] = useState<"giphy" | "stills" | "upload" | "movies" | "popular" | "saved">("movies");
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
          {(mode === "giphy" || mode === "stills" ? (["movies", "popular", "upload", "saved", mode] as const) : (["movies", "popular", "upload", "saved"] as const)).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              title={m === "movies" ? "Official trailers and clips from YouTube" : undefined}
              className={cn("inline-flex items-center gap-0.5 rounded-full px-2 py-0.5", mode === m ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {m === "giphy" ? "GIPHY" : m === "stills" ? "Photos" : m === "upload" ? "Your clips" : m === "movies" ? "Movies" : m === "popular" ? "Popular" : "Saved"}
            </button>
          ))}
        </div>
      </div>
      <div className="-mt-1 flex justify-end gap-2 text-[11px] text-muted-foreground">
        <span>More:</span>
        <button onClick={() => setMode("giphy")} className={cn("hover:text-foreground", mode === "giphy" && "font-semibold text-primary")}>GIPHY</button>
        <button onClick={() => setMode("stills")} className={cn("hover:text-foreground", mode === "stills" && "font-semibold text-primary")}>Photos</button>
      </div>
      {mode === "giphy" && <GiphyPicker onAdd={onAdd} />}
      {mode === "stills" && <StillsPicker onAdd={onAdd} />}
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
                        {c.source === "flickspicks" ? `${c.uses} edits` : "Trending movie"}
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
            {onAutoCut && duration > 8 && (
              <Button
                size="sm"
                variant="secondary"
                className="gap-1"
                title="Cut this whole video into an edit on your song's beat"
                onClick={() => onAutoCut({ tmdb_id: movie.tmdb_id, movie_title: movie.title, key: video.key, start: 0, end: Math.min(duration, 6), speed: 1, dur: duration })}
              >
                <Wand2 className="size-4" /> Auto-cut
              </Button>
            )}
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
const LOOKS: Array<{ k: string; label: string; css: string }> = [
  ["none", "None"], ["blockbuster", "Blockbuster"], ["noir", "Noir"], ["bw", "B&W"], ["vintage", "Vintage"], ["retro", "Retro"],
  ["vivid", "Vivid"], ["dramatic", "Dramatic"], ["moody", "Moody"], ["golden", "Golden"], ["sunset", "Sunset"], ["warm", "Warm"],
  ["cool", "Cool"], ["arctic", "Arctic"], ["faded", "Faded"], ["pastel", "Pastel"], ["dream", "Dreamy"], ["neon", "Neon"],
  ["cyber", "Cyber"], ["matrix", "Matrix"], ["infrared", "Infrared"], ["chrome", "Chrome"],
].map(([k, label]) => ({ k, label, css: CLIP_FILTERS[k] ?? "" }));
const MOTIONS: Array<[string, string]> = [
  ["", "None"], ["in", "Zoom in"], ["out", "Zoom out"], ["punch", "Punch in"], ["beat", "Pulse on the beat"], ["pulse", "Pulse"],
  ["panL", "Pan left"], ["panR", "Pan right"], ["panUp", "Pan up"], ["panDown", "Pan down"], ["shake", "Camera shake"], ["drift", "Handheld drift"], ["tilt", "Tilt"],
];
const MOVES: Array<[string, string]> = [
  ["", "Cut"], ["zoom", "Zoom"], ["whip", "Whip"], ["blur", "Blur"], ["slideL", "Slide ←"], ["slideR", "Slide →"], ["slideUp", "Slide ↑"],
  ["spin", "Spin"], ["shake", "Shake"], ["glitch", "Glitch"], ["pop", "Pop"],
];
const OVERLAYS: Array<[string, string]> = [
  ["letterbox", "Cinema bars"], ["vignette", "Vignette"], ["grain", "Film grain"], ["vhs", "VHS lines"], ["glow", "Glow"], ["leak", "Light leak"], ["border", "White frame"],
];
const TEXT_STYLES: Array<[string, string]> = [
  ["classic", "Classic"], ["bold", "BOLD"], ["outline", "Outline"], ["box", "Boxed"], ["neon", "Neon"], ["typewriter", "Typewriter"], ["pop", "Pop in"], ["subtitle", "Subtitle"],
];
const TEXT_SWATCH: Record<string, string> = { white: "#fff", yellow: "#ffe14d", red: "#ff4d5e", cyan: "#4de8ff", pink: "#ff6ad5", lime: "#a6ff4d" };
/** One-tap styles: a look, motion, moves and overlays together (your words stay). */
const FX_PRESETS: Array<{ label: string; fx: ClipFx }> = [
  { label: "Trailer", fx: { filter: "blockbuster", overlays: ["letterbox", "vignette"], zoom: "in", fadeIn: 0.5 } },
  { label: "Hype", fx: { filter: "vivid", zoom: "beat", intro: "whip", flash: true, contrast: 0.2 } },
  { label: "Retro VHS", fx: { filter: "retro", overlays: ["vhs", "grain"], glitch: true } },
  { label: "Noir", fx: { filter: "noir", overlays: ["grain", "vignette"], zoom: "drift" } },
  { label: "Dreamy", fx: { filter: "dream", overlays: ["glow", "leak"], intro: "blur", fadeIn: 1 } },
  { label: "Glitch", fx: { filter: "cyber", glitch: true, intro: "glitch", outro: "glitch" } },
  { label: "Golden hour", fx: { filter: "golden", overlays: ["leak"], zoom: "drift", warmth: 0.3 } },
  { label: "Horror", fx: { filter: "moody", overlays: ["vignette", "grain"], zoom: "shake", bright: -0.25 } },
  { label: "Music video", fx: { filter: "neon", zoom: "pulse", overlays: ["glow"], intro: "pop" } },
  { label: "Action", fx: { filter: "dramatic", zoom: "punch", intro: "zoom", outro: "whip", flash: true } },
  { label: "Memory", fx: { filter: "faded", overlays: ["border", "grain"], zoom: "out", fadeOut: 1 } },
  { label: "Matrix", fx: { filter: "matrix", overlays: ["vhs"], intro: "glitch", zoom: "in" } },
];
const pickOf = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
/** A random style that still looks good together. */
function surprise(): ClipFx {
  const f: ClipFx = { filter: pickOf(LOOKS.slice(1)).k, zoom: pickOf(MOTIONS.slice(1))[0] };
  if (Math.random() < 0.6) f.intro = pickOf(MOVES.slice(1))[0];
  if (Math.random() < 0.3) f.outro = pickOf(MOVES.slice(1))[0];
  const ov = OVERLAYS.filter(() => Math.random() < 0.22).map((o) => o[0]);
  if (ov.length) f.overlays = ov.slice(0, 2);
  if (Math.random() < 0.25) f.flash = true;
  return f;
}
const STYLE_KEYS: Array<keyof ClipFx> = ["filter", "zoom", "intro", "outro", "overlays", "glitch", "strobe", "flash", "fadeIn", "fadeOut", "bright", "contrast", "sat", "warmth", "blur", "mirror"];

type FxTab = "styles" | "looks" | "adjust" | "motion" | "moves" | "overlays" | "text";
const FX_TABS: Array<[FxTab, string]> = [
  ["styles", "Styles"], ["looks", "Looks"], ["adjust", "Adjust"], ["motion", "Motion"], ["moves", "In & out"], ["overlays", "Overlays"], ["text", "Text"],
];

/** CapCut-style effects for a clip (or several picked clips): styles, looks, tuning, motion, transitions, overlays and text. */
function ClipEffects({ fx, onChange, count = 1, onApplyAll }: { fx: ClipFx; onChange: (fx: ClipFx) => void; count?: number; onApplyAll?: () => void }) {
  const [tab, setTab] = useState<FxTab>("styles");
  const chip = (on: boolean) => cn("rounded-full border px-2.5 py-1 text-[11px] font-semibold transition", on ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60");
  const set = (patch: Partial<ClipFx>) => {
    const next: ClipFx = { ...fx, ...patch };
    for (const k of Object.keys(next) as Array<keyof ClipFx>) if (next[k] === undefined || next[k] === false || (Array.isArray(next[k]) && !(next[k] as unknown[]).length)) delete next[k];
    onChange(next);
  };
  const applyStyle = (style: ClipFx) => {
    const clear = Object.fromEntries(STYLE_KEYS.map((k) => [k, undefined])) as Partial<ClipFx>;
    set({ ...clear, ...style });
  };
  const used = STYLE_KEYS.filter((k) => fx[k] !== undefined).length;
  const dial = (k: "bright" | "contrast" | "sat" | "warmth" | "blur", label: string, lo = -1) => (
    <label className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
      <input
        type="range"
        min={lo}
        max={1}
        step={0.05}
        value={fx[k] ?? 0}
        onChange={(e) => set({ [k]: Number(e.target.value) || undefined })}
        onDoubleClick={() => set({ [k]: undefined })}
        className="min-w-0 flex-1 accent-[var(--primary)]"
      />
      <span className="w-9 text-right tabular-nums text-muted-foreground">{Math.round((fx[k] ?? 0) * 100)}</span>
    </label>
  );
  const sample = (css: string, label: string, on: boolean, onClick: () => void) => (
    <button key={label} onClick={onClick} className={cn("group flex w-[72px] shrink-0 flex-col items-center gap-1 rounded-lg p-1 text-[10px] font-semibold", on ? "bg-primary/15 text-primary ring-1 ring-primary" : "hover:bg-white/5")}>
      <span className="block h-11 w-full overflow-hidden rounded-md bg-[linear-gradient(135deg,#f97316,#ec4899_35%,#6366f1_65%,#22d3ee)]" style={{ filter: css }}>
        <span className="block h-full w-full bg-[radial-gradient(circle_at_30%_35%,rgba(255,255,255,.7),transparent_35%),linear-gradient(transparent_60%,rgba(0,0,0,.55))]" />
      </span>
      {label}
    </button>
  );
  return (
    <div className="space-y-3 rounded-xl border bg-card/40 p-3 text-xs">
      <div className="flex items-center gap-2">
        <p className="font-semibold">{count > 1 ? `Effects for ${count} clips` : "Clip effects"}</p>
        {count > 1 && <span className="text-[11px] text-muted-foreground">Changes go to every picked clip</span>}
        <div className="ml-auto flex items-center gap-1">
          {used > 0 && (
            <button onClick={() => applyStyle({})} className="rounded-full px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground">Reset</button>
          )}
          {onApplyAll && (
            <button onClick={onApplyAll} className="rounded-full border px-2.5 py-1 text-[11px] font-semibold hover:border-primary/60" title="Copy these effects onto every clip in the edit">
              Apply to every clip
            </button>
          )}
        </div>
      </div>
      <div data-no-pull className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {FX_TABS.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold", tab === k ? "bg-foreground text-background" : "bg-white/5 text-muted-foreground hover:text-foreground")}>
            {label}
          </button>
        ))}
      </div>

      {tab === "styles" && (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          <button onClick={() => applyStyle(surprise())} className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-primary/60 bg-primary/5 px-2 py-2.5 font-semibold text-primary hover:bg-primary/10">
            <Sparkles className="size-4" /> Surprise me
          </button>
          {FX_PRESETS.map((p) => (
            <button key={p.label} onClick={() => applyStyle(p.fx)} className="flex flex-col items-center gap-1 rounded-xl border bg-white/[0.03] px-2 py-2.5 font-semibold hover:border-primary/60 hover:bg-white/5">
                            {p.label}
            </button>
          ))}
        </div>
      )}

      {tab === "looks" && (
        <div data-no-pull className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {LOOKS.map((l) => sample(l.css, l.label, (fx.filter ?? "none") === l.k, () => set({ filter: l.k === "none" ? undefined : l.k })))}
        </div>
      )}

      {tab === "adjust" && (
        <div className="space-y-2">
          {dial("bright", "Brightness")}
          {dial("contrast", "Contrast")}
          {dial("sat", "Saturation")}
          {dial("warmth", "Warmth")}
          {dial("blur", "Blur", 0)}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="w-20 text-muted-foreground">Flip</span>
            <button onClick={() => set({ mirror: !fx.mirror || undefined })} className={chip(!!fx.mirror)}>Mirror</button>
          </div>
          <p className="text-[11px] text-muted-foreground">Double-tap a slider to reset it.</p>
        </div>
      )}

      {tab === "motion" && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {MOTIONS.map(([k, label]) => (
              <button key={k || "none"} onClick={() => set({ zoom: k || undefined })} className={chip((fx.zoom ?? "") === k)}>{label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-muted-foreground">All through</span>
            <button onClick={() => set({ strobe: !fx.strobe || undefined })} className={chip(!!fx.strobe)}>Strobe</button>
            <button onClick={() => set({ glitch: !fx.glitch || undefined })} className={chip(!!fx.glitch)}>Glitch</button>
          </div>
          {fx.zoom === "beat" && <p className="text-[11px] text-muted-foreground">Hits on every beat of your song (add a song first).</p>}
        </div>
      )}

      {tab === "moves" && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-muted-foreground">In</span>
            {MOVES.map(([k, label]) => (
              <button key={k || "cut"} onClick={() => set({ intro: k || undefined })} className={chip((fx.intro ?? "") === k)}>{label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-muted-foreground">Out</span>
            {MOVES.map(([k, label]) => (
              <button key={k || "cut"} onClick={() => set({ outro: k || undefined })} className={chip((fx.outro ?? "") === k)}>{label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-muted-foreground">Fade in</span>
            {FADES.map((s) => (
              <button key={s} onClick={() => set({ fadeIn: s || undefined })} className={chip((fx.fadeIn ?? 0) === s)}>{s ? `${s}s` : "Off"}</button>
            ))}
            <button onClick={() => set({ flash: !fx.flash || undefined })} className={chip(!!fx.flash)}>White flash</button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-muted-foreground">Fade out</span>
            {FADES.map((s) => (
              <button key={s} onClick={() => set({ fadeOut: s || undefined })} className={chip((fx.fadeOut ?? 0) === s)}>{s ? `${s}s` : "Off"}</button>
            ))}
          </div>
        </div>
      )}

      {tab === "overlays" && (
        <div className="flex flex-wrap gap-1.5">
          {OVERLAYS.map(([k, label]) => {
            const on = !!fx.overlays?.includes(k);
            return (
              <button key={k} onClick={() => set({ overlays: on ? fx.overlays!.filter((x) => x !== k) : [...(fx.overlays ?? []), k] })} className={chip(on)}>
                {label}
              </button>
            );
          })}
        </div>
      )}

      {tab === "text" && (
        <div className="space-y-2.5">
          <input
            value={fx.text ?? ""}
            onChange={(e) => set({ text: e.target.value.slice(0, 80) || undefined })}
            placeholder="Words on screen over this clip"
            className="w-full rounded-md border bg-background px-2 py-1.5 text-xs"
          />
          <div className="flex flex-wrap gap-1.5">
            {TEXT_STYLES.map(([k, label]) => (
              <button key={k} onClick={() => set({ textStyle: k === "classic" ? undefined : k })} className={chip((fx.textStyle ?? "classic") === k)}>{label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 text-muted-foreground">Where</span>
            {(["top", "middle", "bottom"] as const).map((k) => (
              <button key={k} onClick={() => set({ textPos: k === "bottom" ? undefined : k })} className={chip((fx.textPos ?? "bottom") === k)}>{k[0].toUpperCase() + k.slice(1)}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-muted-foreground">Color</span>
            {Object.entries(TEXT_SWATCH).map(([k, c]) => (
              <button
                key={k}
                onClick={() => set({ textColor: k === "white" ? undefined : k })}
                aria-label={k}
                className={cn("size-6 rounded-full ring-2 ring-offset-2 ring-offset-background", (fx.textColor ?? "white") === k ? "ring-primary" : "ring-transparent")}
                style={{ background: c }}
              />
            ))}
          </div>
          {!fx.text && <p className="text-[11px] text-muted-foreground">Type something to see the styles.</p>}
        </div>
      )}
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
        {[{ label: "Hot right now", tag: "" }, ...(onToggleSave ? [{ label: "Saved", tag: "saved" }] : []), ...VIBES].map((v) => (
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

/**
 * What you hear in the edit: the song, the clips' own sound, or both, each with its own level.
 * Switching to one side remembers the other's level, so switching back restores it.
 */
function SoundMix({ hasMusic, music, setMusic, clip, setClip }: { hasMusic: boolean; music: number; setMusic: (v: number) => void; clip: number; setClip: (v: number) => void }) {
  const saved = useRef({ music: music || 1, clip: clip || 1 });
  useEffect(() => {
    if (music > 0) saved.current.music = music;
    if (clip > 0) saved.current.clip = clip;
  }, [music, clip]);
  const mode = !hasMusic || music <= 0 ? (clip > 0 ? "clip" : "none") : clip <= 0 ? "music" : "both";
  const choose = (m: "both" | "music" | "clip") => {
    setMusic(m === "clip" ? 0 : saved.current.music);
    setClip(m === "music" ? 0 : saved.current.clip);
  };
  const row = (label: string, v: number, set: (v: number) => void, off?: boolean) => (
    <label className={cn("flex items-center gap-2 text-[11px] text-muted-foreground", off && "opacity-40")}>
      <span className="w-20">{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={v} disabled={off} onChange={(e) => set(Number(e.target.value))} className="flex-1 accent-[var(--primary)]" />
      <span className="w-12 text-right tabular-nums text-foreground">{Math.round(v * 100)}%</span>
    </label>
  );
  return (
    <div className="space-y-2.5 border-t pt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold">Sound</p>
        <div className="flex gap-1 rounded-full border p-0.5 text-[11px] font-semibold">
          {([["both", "Both"], ["music", "Music only"], ["clip", "Clip only"]] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              disabled={!hasMusic && k !== "clip"}
              onClick={() => choose(k)}
              className={cn("rounded-full px-2.5 py-1 disabled:opacity-40", mode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {hasMusic && row("Music", music, setMusic)}
      {row("Clip sound", clip, setClip)}
      <p className="text-[11px] text-muted-foreground">On iPhone and iPad, YouTube clips play muted in the Lobby, so viewers there hear the music and voiceover only.</p>
    </div>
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
                Start at the drop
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
      <SoundMix hasMusic={!!track} music={fx.volume} setMusic={(v) => setFx({ ...fx, volume: v })} clip={clipVolume} setClip={setClipVolume} />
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
