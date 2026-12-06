import { cn } from "@/lib/utils";

interface SectionLabelProps {
  children: React.ReactNode;
  className?: string;
}

export function SectionLabel({ children, className }: SectionLabelProps) {
  return (
    <h2 className={cn("text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3", className)}>
      {children}
    </h2>
  );
}
