"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Share the Wrapped story image (phones share the picture itself), download it, or copy the link. */
export function WrappedShare({ imageUrl, pageUrl, title, linkOnly }: { imageUrl: string; pageUrl: string; title: string; linkOnly?: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);

  const share = async () => {
    try {
      if (linkOnly) {
        if (navigator.share) await navigator.share({ title, text: title, url: pageUrl });
        else {
          await navigator.clipboard.writeText(pageUrl);
          setMsg("Link copied. Send it to your friends.");
        }
        return;
      }
      const blob = await (await fetch(imageUrl)).blob();
      const file = new File([blob], "flickspicks-wrapped.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title, text: `${title} ${pageUrl}` });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title, url: pageUrl });
        return;
      }
      await navigator.clipboard.writeText(pageUrl);
      setMsg("Link copied. Paste it anywhere.");
    } catch {
      // User closed the share sheet.
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(pageUrl);
    setMsg("Link copied.");
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button onClick={share}>Share</Button>
      {!linkOnly && (
        <Button variant="outline" asChild>
          <a href={imageUrl} download="flickspicks-wrapped.png">Download image</a>
        </Button>
      )}
      <Button variant="ghost" onClick={copy}>Copy link</Button>
      {msg && <p className="w-full text-center text-xs text-muted-foreground">{msg}</p>}
    </div>
  );
}
