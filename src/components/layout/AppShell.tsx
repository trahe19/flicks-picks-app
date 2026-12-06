import { Navbar } from "./Navbar";
import { TmdbAttribution } from "./TmdbAttribution";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        {children}
      </main>
      <footer className="border-t border-white/8 py-4 text-center text-xs text-muted-foreground">
        <TmdbAttribution />
      </footer>
    </div>
  );
}
