"use client";

import { REVIEW_MAX } from "@/utils/review-limit";
import { CERTIFIED_RULES } from "@/utils/certified";
import { reviewProblem } from "@/utils/review-quality";

/** Under a review box: whether this review counts toward Certified Critic. Quiet until you type. */
export function ReviewHint({ text }: { text: string }) {
  const t = text.trim();
  if (!t) return null;
  const problem = reviewProblem(t);
  const min = CERTIFIED_RULES.reviewMinChars;
  return (
    <p className="flex justify-between gap-3 text-[11px] text-muted-foreground">
      <span>
      {problem === "short"
        ? `${t.length}/${min} characters to count toward Certified Critic`
        : problem === "junk"
          ? "Write it out in real sentences to count toward Certified Critic"
          : <span className="text-primary">Counts toward Certified Critic</span>}
      </span>
      {t.length > min && (
        <span className={text.length >= REVIEW_MAX ? "text-primary" : undefined}>
          {text.length >= REVIEW_MAX ? `Limit reached · ${REVIEW_MAX.toLocaleString()}` : `${text.length.toLocaleString()} / ${REVIEW_MAX.toLocaleString()}`}
        </span>
      )}
    </p>
  );
}
