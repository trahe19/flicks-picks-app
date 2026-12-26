import { cn } from "@/lib/utils";

/** "Powered by GIPHY": GIPHY requires it wherever its content shows. */
export function GiphyMark({ className }: { className?: string }) {
  return (
    <a
      href="https://giphy.com"
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={cn("inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/80 hover:text-white", className)}
    >
      Powered by <span className="font-black tracking-normal">GIPHY</span>
    </a>
  );
}
