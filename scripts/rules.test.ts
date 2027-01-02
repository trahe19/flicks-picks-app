import { gradeDraft, letter } from "../src/utils/draft-grades";
import { startSitTips } from "../src/utils/start-sit";
import { personScore, rosterTotal, emptyRoster } from "../src/utils/goat";
import { accuracy, rating, statsFor, badgesFor, isLocked } from "../src/utils/predictions";
import { bracketPlan, awardValue, pickWinner, pickLoser } from "../src/utils/playoffs";
import { priceItems, movieValue, SALARY_CAP, lockTime, openMonth, challengeStatus, validateLineup } from "../src/utils/challenge";
import { parseScore, canRate } from "../src/utils/rating";
import { wrappedWindow, isWrappedOut, latestWrappedYear } from "../src/services/wrapped.service";
import { clockFor, addDays } from "../src/utils/clock";
/* Quick rules check: npx tsx scripts/rules.test.ts */
import { moviePoints, profitPoints, parseRules, DEFAULT_RULES } from "../src/utils/scoring-rules";
import { draftPoolStart } from "../src/utils/season";
import { talentShare, parseTalentKey, talentRounds } from "../src/utils/talent";
import { talentStarters, creditsInMonth } from "../src/services/talent.service";
import { effectiveStarters, releaseMonth, isMovieLocked, monthFinalDate, monthsRemaining, rosterSizeFor, isWindowClosed } from "../src/utils/lineup";

let fails = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` (want ${JSON.stringify(want)})`}`);
};
const M = (b: number, budget: number | null, rt: number | null, meta: number | null, imdb: number | null) => ({
  box_office_usd: b * 1e6, budget_usd: budget === null ? null : budget * 1e6, rt_score: rt, meta_score: meta, imdb_rating: imdb,
});

// Scoring examples
const horror = moviePoints(M(80, 10, 72, 68, 6.8));
eq("horror total", horror.total, 109);
eq("horror bonuses", horror.bonuses, ["Sleeper Hit"]);
const mega = moviePoints(M(400, 250, 88, 82, 8.0));
eq("mega bonuses", mega.bonuses, ["Crowd Pleaser", "Blockbuster"]);
const indie = moviePoints(M(8, 3, 96, 90, 7.8));
eq("indie bonuses", indie.bonuses, ["Critics' Pick", "Indie Darling"]);
const bomb = moviePoints(M(15, 90, 25, 30, 5.0));
eq("bomb negative", bomb.total < 0, true);
eq("profit floor", profitPoints(1e5, 2e8), -45);
eq("no budget → no profit", profitPoints(5e7, null), 0);
eq("no data → 0", moviePoints(null).total, 0);
const live = moviePoints(M(30, 200, 60, 60, 7), false);
eq("live: profit pending", [live.profit, live.profitPending], [0, true]);
eq("live: sleeper pending", moviePoints(M(80, 10, 72, 68, 6.8), false).bonuses, []);
eq("missing reviews don't crash", moviePoints(M(50, 50, null, null, null)).critics, 0);

// Commissioner switches
const noProfit = parseRules({ rules: { categories: { profit: false } } });
eq("parseRules fills defaults", [noProfit.categories.gross, noProfit.categories.profit, noProfit.bonuses.blockbuster], [true, false, true]);
eq("profit off", moviePoints(M(80, 10, 72, 68, 6.8), true, noProfit).profit, 0);
const noBonus = { ...DEFAULT_RULES, bonuses: { ...DEFAULT_RULES.bonuses, sleeper_hit: false } };
eq("bonus off", moviePoints(M(80, 10, 72, 68, 6.8), true, noBonus).bonuses, []);
eq("old configs = all on", parseRules({ box_office_weight: 1 }).categories.critics, true);

// Lineups
const L = (id: string, date: string | null, pop: number, s: boolean | null = null) => ({ movie_id: id, release_date: date, popularity: pop, is_starter: s });
const roster = [L("a", "2027-07-02", 90), L("b", "2027-07-16", 80), L("c", "2027-07-23", 70), L("d", "2027-07-30", 60), L("e", "2027-08-06", 50)];
eq("auto top 3 July", [...effectiveStarters(roster, 7, 3, 2027)].sort(), ["a", "b", "c"]);
const r2 = roster.map((m) => (m.movie_id === "d" ? { ...m, is_starter: true } : m.movie_id === "a" ? { ...m, is_starter: false } : m));
eq("explicit start/bench honored", [...effectiveStarters(r2, 7, 3, 2027)].sort(), ["b", "c", "d"]);
const delayed = [...roster.slice(0, 2), L("x", "2028-07-10", 99)];
eq("delayed to next year ignored", [...effectiveStarters(delayed, 7, 3, 2027)].sort(), ["a", "b"]);
eq("releaseMonth out of season", releaseMonth("2028-03-01", 2027), null);
eq("releaseMonth Jan not a season month", releaseMonth("2027-01-15", 2027), null);
const tooMany = roster.map((m) => ({ ...m, is_starter: true }));
eq("never more than 3 starters", effectiveStarters(tooMany, 7, 3, 2027).size, 3);
eq("5 movies in one month allowed, 3 start", [roster.filter((m) => releaseMonth(m.release_date, 2027) === 7).length, effectiveStarters(roster, 7, 3, 2027).size], [4, 3]);

// Timing
eq("Dec month final", monthFinalDate(2026, 12), "2027-02-05");
eq("locked during window", isMovieLocked("2026-12-18", new Date("2027-01-10T12:00Z")), true);
eq("unlocked after month final", isMovieLocked("2026-12-18", new Date("2027-02-05T12:00Z")), false);
eq("not locked before release", isMovieLocked("2027-07-02", new Date("2027-06-30T12:00Z")), false);
eq("window frozen at day 35", [isWindowClosed("2027-07-02", new Date("2027-08-05T12:00Z")), isWindowClosed("2027-07-02", new Date("2027-08-06T12:00Z"))], [false, true]);

// Roster size
eq("full season from Dec 2026 → 2027", rosterSizeFor(2027, new Date("2026-12-18T12:00Z")), 12);
eq("Dec 2026 for 2026 → 4", rosterSizeFor(2026, new Date("2026-12-18T12:00Z")), 4);
eq("season over → 0", rosterSizeFor(2026, new Date("2027-01-05T12:00Z")), 0);
eq("Jan–Mar draft for this year → all 9 months", monthsRemaining(2027, new Date("2027-02-01T12:00Z")).length, 9);

// Talent
eq("lead 50%", talentShare("actor", 0), 0.5);
eq("co-lead 30%", talentShare("actor", 1), 0.3);
eq("supporting 0%", talentShare("actor", 2), 0);
eq("director 50%", talentShare("director", 0), 0.5);
eq("talent key parse", parseTalentKey("actor:12345678-1234-1234-1234-123456789012")?.role, "actor");
eq("movie id isn't talent", parseTalentKey("12345678-1234-1234-1234-123456789012"), null);
eq("talent rounds default 6, off 0", [talentRounds({}), talentRounds({ talent_enabled: false })], [6, 0]);
const T = (id: string, role: "actor" | "director", credits: Array<[string, number, number]>) => ({
  person_id: id, role, name: id, profile_url: null,
  credits: credits.map(([date, pop, billing], i) => ({ movie_id: `${id}${i}`, title: `${id}${i}`, release_date: date, popularity: pop, billing })),
});
const team = [T("a1", "actor", [["2027-07-10", 50, 0]]), T("a2", "actor", [["2027-07-20", 80, 1], ["2027-11-01", 10, 0]]), T("a3", "actor", [["2027-09-01", 99, 0]])];
eq("auto talent = most anticipated in month", talentStarters(team, [], 7, "actor", 1, 2027).map((t) => t.person_id), ["a2"]);
eq("explicit talent wins", talentStarters(team, ["a1"], 7, "actor", 1, 2027).map((t) => t.person_id), ["a1"]);
eq("talent with no release that month can't start", talentStarters(team, ["a3"], 7, "actor", 1, 2027).map((t) => t.person_id), ["a2"]);
eq("talent scores in each month with a release", creditsInMonth(team[1], 11, 2027).length, 1);

// Draft pool
eq("pool starts tomorrow mid-season", draftPoolStart(2026, new Date("2026-12-18T12:00Z")), "2026-12-19");
eq("pool for next season starts Apr 1", draftPoolStart(2027, new Date("2026-12-18T12:00Z")), "2027-04-01");

// Simulation clocks
eq("sim clock is noon UTC on its date", clockFor("2026-06-01").toISOString(), "2026-06-01T12:00:00.000Z");
eq("addDays crosses months", addDays("2026-06-28", 7), "2026-07-05");
eq("June 1 sim draft pools from June 2", draftPoolStart(2026, clockFor("2026-06-01")), "2026-06-02");
eq("June sim: 7 months to play", monthsRemaining(2026, clockFor("2026-06-01")).length, 7);
eq("June movie locked on a June 20 sim date", isMovieLocked("2026-06-12", clockFor("2026-06-20")), true);
eq("same movie unlocked before it opens", isMovieLocked("2026-06-12", clockFor("2026-06-01")), false);

// Ratings + Wrapped
eq("score rounds to tenths", parseScore("7.46"), 7.5);
eq("score below 1 rejected", parseScore(0.9), null);
eq("score above 10 rejected", parseScore("10.1"), null);
eq("10.0 allowed", parseScore(10), 10);
eq("can't rate before release", canRate("2026-12-25", "2026-12-18"), false);
eq("can rate on release day", canRate("2026-12-18", "2026-12-18"), true);
eq("Wrapped 2027 window starts Dec 1 2026", wrappedWindow(2027).from, "2026-12-01T00:00:00Z");
eq("Wrapped 2026 is out Dec 18", isWrappedOut(2026, new Date("2026-12-18T12:00Z")), true);
eq("Wrapped not out Dec 2", isWrappedOut(2026, new Date("2026-12-02T12:00Z")), false);
eq("latest Wrapped in November is last year's", latestWrappedYear(new Date("2027-11-20T12:00Z")), 2026);

// Monthly Challenge
{
  // Thin month: one big movie. Stacked month: five big movies.
  const thin = [{ key: "movie:a", kind: "movie" as const, value: movieValue(100) }, ...[1, 2, 3, 4].map((i) => ({ key: `movie:s${i}`, kind: "movie" as const, value: movieValue(5) })),
    { key: "actor:l", kind: "actor" as const, value: 0.5 * movieValue(100) }, { key: "actor:c", kind: "actor" as const, value: 0.3 * movieValue(100) }, { key: "actor:x", kind: "actor" as const, value: 0.5 * movieValue(5) },
    { key: "director:d", kind: "director" as const, value: 0.5 * movieValue(100) }];
  const p = priceItems(thin);
  eq("thin month: the one big movie is capped at half the cap", p.get("movie:a")! <= 50_000, true);
  eq("co-lead costs ~55% of the lead", Math.abs(p.get("actor:c")! / p.get("actor:l")! - 0.55) < 0.08, true);
  // A realistic month: buzz from 80 down to 4.
  const pops = [80, 55, 40, 30, 22, 15, 10, 7, 5, 4];
  const month = [
    ...pops.map((x, i) => ({ key: `movie:m${i}`, kind: "movie" as const, value: movieValue(x) })),
    ...pops.map((x, i) => ({ key: `actor:a${i}`, kind: "actor" as const, value: 0.5 * movieValue(x) })),
    ...pops.map((x, i) => ({ key: `director:d${i}`, kind: "director" as const, value: 0.5 * movieValue(x) })),
  ];
  const r = priceItems(month);
  const cost = (keys: string[]) => keys.reduce((n, k) => n + r.get(k)!, 0);
  const dreamCost = cost(["movie:m0", "movie:m1", "movie:m2", "actor:a0", "actor:a1", "director:d0"]);
  eq("dream lineup costs ~1.5x the cap", dreamCost > 1.4 * SALARY_CAP && dreamCost < 1.55 * SALARY_CAP, true);
  eq("the top 3 movies alone nearly use the cap", cost(["movie:m0", "movie:m1", "movie:m2"]) > 0.85 * SALARY_CAP, true);
  eq("cheapest lineup leaves room", cost(["movie:m9", "movie:m8", "movie:m7", "actor:a9", "actor:a8", "director:d9"]) < 0.4 * SALARY_CAP, true);
  eq("stars carry a premium above the floor", (r.get("movie:m0")! - 2000) / movieValue(80) > (r.get("movie:m4")! - 2000) / movieValue(22), true);
  type It = { key: string; kind: "movie" | "actor" | "director"; value: number };
  const stacked: It[] = [...[1, 2, 3, 4, 5].map((i) => ({ key: `movie:b${i}`, kind: "movie" as const, value: movieValue(100) })), ...thin.slice(5)];
  const q = priceItems(stacked);
  eq("a big movie costs less in a stacked month", q.get("movie:b1")! < p.get("movie:a")!, true);
}
eq("January locks midnight ET Jan 1", lockTime("2027-01").toISOString(), "2027-01-01T05:00:00.000Z");
eq("Dec 19: open month is January", openMonth(new Date("2026-12-19T12:00Z")), "2027-01");
eq("January is open on Dec 31", challengeStatus("2027-01", new Date("2026-12-31T23:00Z")), "open");
eq("January is live on Jan 10", challengeStatus("2027-01", new Date("2027-01-10T12:00Z")), "live");
eq("January final in early March", challengeStatus("2027-01", new Date("2027-03-10T12:00Z")), "final");
{
  const sal = (k: string) => ({ "movie:a": 30000, "movie:b": 25000, "movie:c": 20000, "actor:x": 15000, "actor:z": 9000, "director:y": 8000 } as Record<string, number>)[k];
  const lineup = [
    { slot: "movie1", key: "movie:a" }, { slot: "movie2", key: "movie:b" }, { slot: "movie3", key: "movie:c" },
    { slot: "actor1", key: "actor:x" }, { slot: "actor2", key: "actor:z" }, { slot: "director", key: "director:y" },
  ] as const;
  eq("over the cap is rejected", validateLineup([...lineup], sal)?.includes("over"), true);
  eq("actor can't fill a movie slot", validateLineup([{ slot: "movie1", key: "actor:x" }, ...lineup.slice(1)], sal)?.includes("can't go"), true);
  eq("valid lineup passes", validateLineup([...lineup], (k) => (sal(k) ?? 0) / 2), null);
}

// Playoffs
eq("10 critics: #3 v #4, three-way final, razzie 9 v 10", bracketPlan(10, true), { playoffTeams: 4, semifinal: [3, 4], finalSeeds: [1, 2], finalSize: 3, razzie: [9, 10] });
eq("6 critics: #2 v #3, #1 bye", bracketPlan(6, true), { playoffTeams: 3, semifinal: [2, 3], finalSeeds: [1], finalSize: 2, razzie: [5, 6] });
eq("4 critics: no razzie (one left over)", bracketPlan(4, true)?.razzie, null);
eq("razzie off", bracketPlan(10, false)?.razzie, null);
eq("2 critics: straight to Oscar Night", bracketPlan(2, true)?.semifinal, null);
eq("Oscar win beats nomination", awardValue("oscars", "major", true, "final") > awardValue("oscars", "major", false, "final"), true);
eq("Globes don't count on Oscar Night", awardValue("globes", "picture", true, "final"), 0);
eq("Oscar nominations count in the Globes round", awardValue("oscars", "craft", false, "semifinal") > 0, true);
eq("tie goes to higher seed", pickWinner([{ id: "a", seed: 3, score: 10 }, { id: "b", seed: 1, score: 10 }, { id: "c", seed: 2, score: 4 }]), "b");
eq("razzie tie goes against lower seed", pickLoser([{ id: "a", seed: 9, score: 5 }, { id: "b", seed: 10, score: 5 }]), "b");
eq("auto-fill off leaves spots empty", effectiveStarters([{ movie_id: "x", release_date: "2026-05-10", popularity: 50, is_starter: null }], 5, 3, 2026, false).size, 0);

// Box Office Call
eq("exact call is 100%", accuracy(50e6, 50e6), 100);
eq("$55M on $50M is 91%", accuracy(55e6, 50e6), 91);
eq("4x too high is 25%, never negative", accuracy(200e6, 50e6), 25);
eq("never over 100", accuracy(3_733_050, 8e6) <= 100 && accuracy(8e6, 3_733_050) === 47, true);
eq("one lucky 100% call rates below a steady 90% x20", rating([100]) < rating(Array(20).fill(90)), true);
eq("#1 with 10+ calls is the Oracle", badgesFor(statsFor(Array(12).fill(80), 0), 1, 30, 0).map((b) => b.key), ["oracle"]);
eq("bullseye badge", badgesFor(statsFor([99], 0), 3, 3, 1).map((b) => b.key), ["bullseye"]);
eq("locked on release day", isLocked("2027-01-15", new Date("2027-01-15T12:00Z")), true);
eq("open the day before", isLocked("2027-01-15", new Date("2027-01-14T20:00Z")), false);

// Tools
{
  const P = (round: number, proj: number, month: number) => ({ round, pick: 0, key: `${round}-${proj}`, title: "x", proj, month });
  const g = gradeDraft(
    [
      { critic_id: "a", picks: [P(1, 50, 4), P(2, 40, 5)] },
      { critic_id: "b", picks: [P(1, 30, 4), P(2, 20, 4)] },
    ],
    [4, 5]
  );
  eq("stronger draft grades higher", g[0].grade < g[1].grade, true);
  eq("missing month flagged", g[1].emptyMonths, [5]);
  eq("letter for average is B", letter(0), "B");
  const tips = startSitTips([
    { movie_id: "1", title: "Big", points: 60, rank: 1, edge: 1, buzzRank: 1, why: ["", ""] },
    { movie_id: "2", title: "Hyped", points: 20, rank: 9, edge: 0.9, buzzRank: 2, why: ["", ""] },
    { movie_id: "3", title: "Sleeper", points: 30, rank: 5, edge: 1.1, buzzRank: 12, why: ["", ""] },
  ]);
  eq("start-sit kinds", tips.map((t) => t.kind), ["start", "start", "start"]);
  eq("people score is positive for a known director", personScore("director", "Steven Spielberg") > 0, true);
  eq("empty GOAT roster totals 0", rosterTotal(emptyRoster()), 0);
}

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
