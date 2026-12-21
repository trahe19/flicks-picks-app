import Link from "next/link";
import { listSimulations } from "@/services/simulation.service";
import { SimulationForm } from "@/components/admin/SimulationForm";
import { deleteSimulationAction } from "./actions";
import { Button } from "@/components/ui/button";
import { simSeasons } from "@/utils/premium";

export const maxDuration = 300;

export default async function SimulatePage() {
  const sims = await listSimulations();
  const now = new Date();
  // The current season if it has started, otherwise last season.
  const season = now.getUTCMonth() + 1 >= 4 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-xl font-semibold">Season simulator</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {`Replay the ${season} season from any month as a practice league.`} You play against bots with real movies and real
          box office: draft, set lineups, bid in the Vault, trade, then move the calendar forward to see how it scores.
          Simulations never count toward anyone&apos;s guild limit, and the nightly job leaves them alone.
        </p>
        <div className="rounded-lg border p-4">
          <SimulationForm seasons={simSeasons(true, now)} thisYear={now.getUTCFullYear()} thisMonth={now.getUTCMonth() + 1} mode="admin" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Simulations</h2>
        {sims.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {sims.map((s) => (
              <li key={s.id} className="flex items-center gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <Link href={`/guilds/${s.id}`} className="font-medium hover:underline">{s.name}</Link>
                  <p className="text-xs text-muted-foreground">
                    {s.profiles?.display_name ?? "Admin"} · at {s.sim_date ?? "—"}
                  </p>
                </div>
                <form action={deleteSimulationAction}>
                  <input type="hidden" name="guildId" value={s.id} />
                  <Button type="submit" size="sm" variant="ghost">Delete</Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
