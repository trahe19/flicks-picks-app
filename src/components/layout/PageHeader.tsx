import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between mb-6", className)}>
      <div>
        {/* Short section titles get the striped display face; long ones (a guild's name) stay plain to read. */}
        <h1 className={title.length <= 20 ? "display-title text-3xl" : "text-2xl font-bold tracking-tight text-foreground"}>{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 mt-2 sm:mt-0 shrink-0">{actions}</div>}
    </div>
  );
}
