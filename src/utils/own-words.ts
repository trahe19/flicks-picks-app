import type { ClipboardEvent, DragEvent } from "react";

/**
 * Captions on posts are typed, not pasted (reviews can be pasted, so people can bring theirs over): spread onto a textarea to block paste and
 * drag-and-drop of text. A short note appears under the box for a moment so it doesn't feel broken.
 */
function note(el: HTMLElement) {
  const id = "own-words-note";
  document.getElementById(id)?.remove();
  const n = document.createElement("p");
  n.id = id;
  n.textContent = "Captions have to be typed in your own words. Pasting is off.";
  n.setAttribute("role", "status");
  n.style.cssText = "margin-top:4px;font-size:11px;color:var(--primary)";
  el.insertAdjacentElement("afterend", n);
  setTimeout(() => n.remove(), 2600);
}

export const ownWords = {
  onPaste: (e: ClipboardEvent<HTMLElement>) => {
    e.preventDefault();
    note(e.currentTarget);
  },
  onDrop: (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    note(e.currentTarget);
  },
};
