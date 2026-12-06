import type { Draft, DraftPickWithMovie } from "@/types";

export interface BoardSlot {
  pickIndex: number;    // 0-based overall index
  round: number;        // 1-based
  pickInRound: number;  // 1-based position within the round
  criticId: string;
  pick?: DraftPickWithMovie;
  isCurrent: boolean;
  isCompleted: boolean;
  isUpcoming: boolean;
}

/**
 * Returns the 0-based overall pick index for a cell at (roundIndex, participantPos).
 * participantPos is the 0-based position in draft_order.
 * roundIndex is 0-based.
 * For snake: even rounds go L→R, odd rounds go R→L.
 */
export function getPickIndexForParticipant(
  participantPos: number,
  roundIndex: number,
  criticCount: number,
  format: string
): number {
  if (format === "snake") {
    return roundIndex % 2 === 0
      ? roundIndex * criticCount + participantPos
      : roundIndex * criticCount + (criticCount - 1 - participantPos);
  }
  return roundIndex * criticCount + participantPos;
}

/**
 * Returns the participant position (0-based in draft_order) who owns a given pickIndex.
 * Inverse of getPickIndexForParticipant.
 */
export function getParticipantPosForPickIndex(
  pickIndex: number,
  criticCount: number,
  format: string
): number {
  const roundIndex = Math.floor(pickIndex / criticCount);
  const posInRound = pickIndex % criticCount;
  if (format === "snake" && roundIndex % 2 === 1) {
    return criticCount - 1 - posInRound;
  }
  return posInRound;
}

/**
 * Builds the flat list of all board slots, in pick order.
 * Inlines the snake/linear calculation to avoid server-only imports in client components.
 */
export function buildBoardSlots(
  draft: Draft,
  picks: DraftPickWithMovie[],
  currentPickIndex: number
): BoardSlot[] {
  const { format, draft_order, rounds } = draft;
  const criticCount = draft_order.length;
  const totalPicks = rounds * criticCount;

  // pick_number in DB is 1-based; map to 0-based index
  const pickByIndex = new Map<number, DraftPickWithMovie>();
  for (const p of picks) {
    pickByIndex.set(p.pick_number - 1, p);
  }

  const slots: BoardSlot[] = [];
  for (let i = 0; i < totalPicks; i++) {
    const roundIndex = Math.floor(i / criticCount);
    const posInRound = i % criticCount;
    const participantPos =
      format === "snake" && roundIndex % 2 === 1
        ? criticCount - 1 - posInRound
        : posInRound;

    slots.push({
      pickIndex: i,
      round: roundIndex + 1,
      pickInRound: posInRound + 1,
      criticId: draft_order[participantPos],
      pick: pickByIndex.get(i),
      isCurrent: i === currentPickIndex && draft.status === "active",
      isCompleted: i < currentPickIndex,
      isUpcoming: i > currentPickIndex,
    });
  }
  return slots;
}

/** Groups a flat slot list into per-round arrays (index 0 = round 1). */
export function groupSlotsByRound(slots: BoardSlot[]): BoardSlot[][] {
  if (slots.length === 0) return [];
  const rounds: BoardSlot[][] = [];
  for (const slot of slots) {
    const idx = slot.round - 1;
    if (!rounds[idx]) rounds[idx] = [];
    rounds[idx].push(slot);
  }
  return rounds;
}

/**
 * Returns the next 0-based pick index for a critic starting from (and including) currentPickIndex.
 * Returns null if the critic has no more picks in this draft.
 */
export function getNextPickIndexForCritic(
  criticId: string,
  currentPickIndex: number,
  draft: Draft
): number | null {
  const { format, draft_order, rounds } = draft;
  const criticCount = draft_order.length;
  const totalPicks = rounds * criticCount;
  const participantPos = draft_order.indexOf(criticId);
  if (participantPos === -1) return null;

  for (let i = currentPickIndex; i < totalPicks; i++) {
    const roundIndex = Math.floor(i / criticCount);
    const posInRound = i % criticCount;
    const slotParticipant =
      format === "snake" && roundIndex % 2 === 1
        ? criticCount - 1 - posInRound
        : posInRound;
    if (slotParticipant === participantPos) return i;
  }
  return null;
}

/** Returns all picks made by a given critic. */
export function getPicksForCritic(
  criticId: string,
  picks: DraftPickWithMovie[]
): DraftPickWithMovie[] {
  return picks.filter((p) => p.critic_id === criticId);
}

/** Returns the 0-based current pick index for a critic id, or the overall current pick index. */
export function getCriticForPickIndex(
  pickIndex: number,
  draft: Draft
): string {
  const { format, draft_order } = draft;
  const criticCount = draft_order.length;
  const roundIndex = Math.floor(pickIndex / criticCount);
  const posInRound = pickIndex % criticCount;
  const participantPos =
    format === "snake" && roundIndex % 2 === 1
      ? criticCount - 1 - posInRound
      : posInRound;
  return draft_order[participantPos];
}

/**
 * Seconds left on the current pick clock, measured from the last pick
 * (or from when the draft started). Keeps the countdown consistent for
 * every critic and across page refreshes.
 */
export function getPickSecondsRemaining(
  draft: Draft,
  picks: DraftPickWithMovie[],
  now: number = Date.now()
): number {
  if (draft.status !== "active") return draft.time_per_pick_seconds;
  const lastPick = picks.reduce<DraftPickWithMovie | undefined>(
    (latest, p) => (!latest || p.pick_number > latest.pick_number ? p : latest),
    undefined
  );
  const clockStart = lastPick?.picked_at ?? draft.started_at;
  if (!clockStart) return draft.time_per_pick_seconds;
  const elapsed = Math.floor((now - new Date(clockStart).getTime()) / 1000);
  return Math.max(0, draft.time_per_pick_seconds - elapsed);
}
