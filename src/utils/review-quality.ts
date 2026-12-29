import { CERTIFIED_RULES } from "@/utils/certified";

/**
 * Whether a review is real writing that counts toward Certified Critic: long enough, made of real
 * words, and not padding ("good good good…"), keyboard mashing, one character held down, or
 * mostly symbols. Shared by the server (certification) and the review box (its hint).
 */
export function reviewProblem(text: string | null | undefined): "short" | "junk" | null {
  const t = (text ?? "").trim();
  if (t.length < CERTIFIED_RULES.reviewMinChars) return "short";
  const words = t.toLowerCase().match(/\p{L}[\p{L}'’-]*/gu) ?? [];
  if (words.length < 15) return "junk";
  // Mostly letters (not emoji, symbols or numbers).
  const visible = t.replace(/\s/g, "");
  const letters = (visible.match(/\p{L}/gu) ?? []).length;
  if (letters / visible.length < 0.7) return "junk";
  // The same character held down.
  if (/(.)\1{5,}/u.test(t)) return "junk";
  // Padding: too few different words.
  if (new Set(words).size / words.length < 0.45) return "junk";
  // Keyboard mashing: words with no vowels, or absurdly long "words".
  const latin = words.filter((w) => /^[a-z'’-]+$/.test(w) && w.length > 3);
  if (latin.length >= 5 && latin.filter((w) => !/[aeiouy]/.test(w)).length / latin.length > 0.25) return "junk";
  if (words.some((w) => w.length > 25)) return "junk";
  return null;
}

/** The text with case, spacing and punctuation stripped, so the same review pasted twice counts once. */
export function reviewFingerprint(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}
