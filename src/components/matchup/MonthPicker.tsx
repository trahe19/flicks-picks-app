import Link from "next/link";
import { seasonMonths } from "@/utils/season";
import { cn } from "@/lib/utils";

interface MonthPickerProps {
  selectedMonth: number;
  basePath: string;          // e.g. "/guilds/mock-guild-1/matchups"
  completedMonths?: number[];
}

export function MonthPicker({ selectedMonth, basePath, completedMonths = [] }: MonthPickerProps) {
  const months = seasonMonths();

  return (
    <div className="flex flex-wrap gap-2">
      {months.map(({ month, label }) => {
        const isComplete = completedMonths.includes(month);
        const isSelected = month === selectedMonth;

        return (
          <Link
            key={month}
            href={`${basePath}?month=${month}`}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium transition-colors",
              isSelected
                ? "bg-primary text-primary-foreground"
                : isComplete
                ? "bg-accent text-accent-foreground hover:bg-accent/80"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {label.slice(0, 3)}
          </Link>
        );
      })}
    </div>
  );
}
