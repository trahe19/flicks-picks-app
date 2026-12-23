import { ytThumb } from "@/components/clips/youtube";
import type { EditSegment } from "@/services/studio.service";

/** A clip's picture: its own frame for uploads, YouTube's thumbnail otherwise. */
export const segThumb = (s: Pick<EditSegment, "key" | "thumb">) => s.thumb || ytThumb(s.key);
export const isUpload = (s: Pick<EditSegment, "kind">) => s.kind === "upload";
