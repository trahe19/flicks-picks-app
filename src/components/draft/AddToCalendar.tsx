"use client";

import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

function stamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Google Calendar link + .ics download for the draft (1 hour block). */
export function AddToCalendar({ title, scheduledAt, url }: { title: string; scheduledAt: string; url: string }) {
  const start = new Date(scheduledAt);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${stamp(start)}/${stamp(end)}&details=${encodeURIComponent(`Draft room: ${url}`)}`;

  function downloadIcs() {
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//FlicksPicks//Draft//EN",
      "BEGIN:VEVENT",
      `UID:${stamp(start)}-${encodeURIComponent(url)}@flickspicks`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${title}`,
      `DESCRIPTION:Draft room: ${url}`,
      `URL:${url}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "flickspicks-draft.ics";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button asChild size="sm" variant="outline">
        <a href={google} target="_blank" rel="noopener noreferrer">
          <CalendarPlus className="mr-1.5 size-4" /> Google Calendar
        </a>
      </Button>
      <Button size="sm" variant="outline" onClick={downloadIcs}>
        <CalendarPlus className="mr-1.5 size-4" /> Apple / Outlook (.ics)
      </Button>
    </div>
  );
}
