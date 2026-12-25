"use client";

/**
 * Finds a song's beat: tempo and where the first beat lands, from its decoded audio. Simple and
 * fast (a second or so for a 3-minute song): onset strength from short-window energy, tempo from
 * autocorrelation, phase from the best-fitting beat grid.
 */
export interface BeatGrid {
  bpm: number;
  /** Seconds between beats. */
  period: number;
  /** Song time of a beat (the grid is offset + k * period). */
  offset: number;
}

const HOP = 512;

export function detectBeats(buf: AudioBuffer): BeatGrid | null {
  const rate = buf.sampleRate;
  // Analyze up to 90 seconds from 20% in (skips quiet intros).
  const startSample = Math.floor(Math.min(buf.length * 0.2, rate * 30));
  const n = Math.min(buf.length - startSample, rate * 90);
  if (n < rate * 8) return null;
  const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
  const frames = Math.floor(n / HOP);
  const energy = new Float32Array(frames);
  // Low-passed energy (a one-pole filter keeps kicks and bass, the strongest beat cue).
  let lp = 0;
  const a = Math.exp((-2 * Math.PI * 180) / rate);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const base = startSample + f * HOP;
    for (let i = 0; i < HOP; i++) {
      let x = 0;
      for (const ch of chans) x += ch[base + i];
      lp = a * lp + (1 - a) * x;
      e += lp * lp;
    }
    energy[f] = Math.log1p(e * 100);
  }
  // Onset strength: how much the energy rises, minus a local average.
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) onset[f] = Math.max(0, energy[f] - energy[f - 1]);
  const avg = new Float32Array(frames);
  const W = 16;
  let run = 0;
  for (let f = 0; f < frames; f++) {
    run += onset[f] - (f >= W ? onset[f - W] : 0);
    avg[f] = run / Math.min(W, f + 1);
  }
  for (let f = 0; f < frames; f++) onset[f] = Math.max(0, onset[f] - avg[f]);

  // Tempo: autocorrelation over 70–180 BPM, favoring the usual 90–140 range.
  const fps = rate / HOP;
  let best = 0;
  let bestLag = 0;
  const minLag = Math.floor((60 / 180) * fps);
  const maxLag = Math.ceil((60 / 70) * fps);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let f = lag; f < frames; f++) s += onset[f] * onset[f - lag];
    const bpm = (60 * fps) / lag;
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 118) / 0.6, 2));
    s *= prior;
    if (s > best) {
      best = s;
      bestLag = lag;
    }
  }
  if (!bestLag || best <= 0) return null;
  // Refine the period with a parabolic fit around the best lag.
  const ac = (lag: number) => {
    let s = 0;
    for (let f = lag; f < frames; f++) s += onset[f] * onset[f - lag];
    return s;
  };
  const y0 = ac(bestLag - 1);
  const y1 = ac(bestLag);
  const y2 = ac(bestLag + 1);
  const d = y0 - 2 * y1 + y2;
  const lagF = bestLag + (d ? (0.5 * (y0 - y2)) / d : 0);
  const period = lagF / fps;

  // Phase: the grid offset that lands on the most onset energy.
  const steps = Math.max(1, Math.round(lagF));
  let bestPhase = 0;
  let bestScore = -1;
  for (let p = 0; p < steps; p++) {
    let s = 0;
    for (let t = p; t < frames; t += lagF) {
      const i = Math.round(t);
      s += onset[i] + 0.5 * (onset[i - 1] ?? 0) + 0.5 * (onset[i + 1] ?? 0);
    }
    if (s > bestScore) {
      bestScore = s;
      bestPhase = p;
    }
  }
  const firstBeat = (startSample + bestPhase * HOP) / rate;
  const offset = ((firstBeat % period) + period) % period;
  return { bpm: Math.round((60 / period) * 10) / 10, period, offset };
}

/** Beat times on the edit's timeline (seconds), for a song that starts at `start` and plays at `rate`. */
export function editBeats(grid: BeatGrid, start: number, rate: number, total: number): number[] {
  const out: number[] = [];
  const songAt = (t: number) => start + t * rate;
  let k = Math.ceil((songAt(0) - grid.offset) / grid.period);
  for (;;) {
    const t = (grid.offset + k * grid.period - start) / rate;
    if (t > total + 0.01) break;
    if (t >= -0.01) out.push(Math.max(0, t));
    k++;
    if (out.length > 2000) break;
  }
  return out;
}

/**
 * Where the song hits hardest: the start of its loudest stretch (the drop or the chorus), snapped
 * to the beat. Skips the first few seconds so intros don't win.
 */
export function findDrop(buf: AudioBuffer, grid: BeatGrid | null, window = 8): number | null {
  const rate = buf.sampleRate;
  const step = Math.floor(rate / 4); // quarter-second blocks
  const blocks = Math.floor(buf.length / step);
  if (blocks < window * 4 + 8) return null;
  const ch = buf.getChannelData(0);
  const e = new Float32Array(blocks);
  for (let b = 0; b < blocks; b++) {
    let s = 0;
    for (let i = b * step; i < (b + 1) * step; i += 4) s += ch[i] * ch[i];
    e[b] = s;
  }
  const w = window * 4;
  let best = -1;
  let at = 0;
  let run = 0;
  for (let b = 0; b < blocks; b++) {
    run += e[b] - (b >= w ? e[b - w] : 0);
    const startBlock = b - w + 1;
    // Reward a stretch that's loud AND louder than what came just before it (a drop).
    if (startBlock >= 16) {
      let before = 0;
      for (let k = Math.max(0, startBlock - 8); k < startBlock; k++) before += e[k];
      const score = run / w + Math.max(0, run / w - before / 8) * 0.8;
      if (score > best) {
        best = score;
        at = startBlock / 4;
      }
    }
  }
  if (!grid) return Math.round(at * 10) / 10;
  const k = Math.round((at - grid.offset) / grid.period);
  return Math.max(0, Math.round((grid.offset + k * grid.period) * 100) / 100);
}
