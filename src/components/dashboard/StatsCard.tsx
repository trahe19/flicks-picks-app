import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface StatsCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  icon?: LucideIcon;
  trend?: "up" | "down" | "neutral";
  className?: string;
}

export function StatsCard({ label, value, subValue, icon: Icon, trend, className }: StatsCardProps) {
  return (
    <Card className={cn("", className)}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums leading-none">{value}</p>
            {subValue && (
              <p className={cn(
                "mt-1 text-xs",
                trend === "up" ? "text-green-500" : trend === "down" ? "text-destructive" : "text-muted-foreground"
              )}>
                {subValue}
              </p>
            )}
          </div>
          {Icon && (
            <div className="rounded-lg bg-primary/10 p-2 shrink-0">
              <Icon className="size-5 text-primary" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
