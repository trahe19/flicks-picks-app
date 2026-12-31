import type { ReactNode } from "react";

/**
 * FlicksPicks' own nav icons (picked in the design studio: F2, L2, M3, N1; the Arcade keeps the controller).
 * Same 24px grid and stroke as the rest of the app; `filled` adds a soft gold fill for the selected tab.
 */
export type NavIcon = (props: { className?: string; filled?: boolean }) => ReactNode;

const FILL = { fill: "currentColor", fillOpacity: 0.35 } as const;

function make(draw: (fill: object) => ReactNode): NavIcon {
  return function Icon({ className, filled }) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
        {draw(filled ? FILL : {})}
      </svg>
    );
  };
}

/** Fantasy: the championship cup. */
export const CupIcon = make((f) => (
  <>
    <path d="M6 3h12l-.8 5.5a5.2 5.2 0 0 1-10.4 0z" {...f} />
    <path d="M6.4 5.5C3.5 5.5 3.5 10 7.4 10.6M17.6 5.5c2.9 0 2.9 4.5-1 5.1M12 13.7V17M8 21h8l-1-4H9z" />
  </>
));

/** Lobby: a chat bubble with a play button. */
export const LobbyIcon = make((f) => (
  <>
    <path d="M12 3.5c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-1.9-.1-2.8-.4L4.5 19.5l1.3-3.6C4.4 14.6 3.5 12.6 3.5 10.5c0-3.9 3.8-7 8.5-7z" {...f} />
    <path d="M10.5 8v5l4-2.5z" />
  </>
));

/** Movies: a clapperboard. */
export const ClapperIcon = make((f) => (
  <>
    <path d="M4 10.5h16V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" {...f} />
    <path d="M4 10.5l-.6-3.3 15.8-2.8.6 3.3zM8.3 6.4l2.1 3.1M12.9 5.6l2.1 3.1" />
  </>
));

/** Arcade: the controller. */
export const ControllerIcon = make((f) => (
  <>
    <path d="M17.32 5H6.68a4 4 0 0 0-3.98 3.59C2.6 9.42 2 14.46 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.41-1.41A2 2 0 0 1 9.83 16h4.34a2 2 0 0 1 1.41.59L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.54-.6-6.58-.69-7.26A4 4 0 0 0 17.32 5z" {...f} />
    <path d="M6 11h4M8 9v4M15 12h.01M18 10h.01" />
  </>
));

/** News: a newspaper. */
export const NewspaperIcon = make((f) => (
  <>
    <path d="M4 5h12v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z" {...f} />
    <path d="M16 9h4v9a2 2 0 0 1-2 2M7 8.5h6M7 12h6M7 15.5h4" />
  </>
));

/** How to play (signed-out nav). */
export const InfoIcon = make(() => (
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 16v-4.5M12 8h.01" />
  </>
));
