/**
 * Site-wide marketing content. Edit here, not in the page files.
 */

/** Homepage feature video (YouTube id). Swap the id to change the video. */
export const FEATURE_VIDEO = {
  youtubeId: "76SN9gb9ekE",
  // TODO(grant): real title + one-line caption for the video
  title: "Now showing on FlicksPicks",
  caption: "Every release date is a game day.",
};

/** Wordmark files (white on transparent), same artwork as flickspicks.com. */
export const LOGO = {
  stacked: { path: "/fp-wordmark.png", width: 1300, height: 599 },
  wide: { path: "/fp-wordmark-wide.png", width: 1400, height: 170 },
} as const;
