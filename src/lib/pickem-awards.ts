// Odznaki i podsumowanie turnieju Pick'em — liczone z widoku turnieju, bez bazy (serwer i przeglądarka)
import { START_TOKENS, STREAK_FIRE, betResult, fmtPts, poolOdds, seedOf } from "./pickem-rules";
import type { PickemTournamentView } from "./pickem";

export type AwardId =
  | "oracle"
  | "contrarian"
  | "sniper"
  | "onfire"
  | "shark"
  | "broke"
  | "joker"
  | "duelist"
  | "prophet"
  | "fan"
  | "bigshot"
  | "gambler";

export interface Award {
  id: AwardId;
  emoji: string; // do Discorda
  title: string;
  desc: string;
  holders: string[]; // ex aequo — kilka osób
  value: string; // np. „4 trafienia”, „T1 · 6/6”
}

type View = Pick<PickemTournamentView, "standings" | "matches" | "teams">;

const teamTag = (v: View, id: string) => {
  const t = v.teams.find((x) => x.id === id);
  return t ? t.short ?? t.name : "?";
};

// Najlepsi wg miary (od progu w górę); remis = kilku zdobywców
function top<T>(items: T[], score: (x: T) => number, min: number): { best: number; items: T[] } | null {
  let best = -Infinity;
  let out: T[] = [];
  for (const x of items) {
    const s = score(x);
    if (s < min) continue;
    if (s > best) {
      best = s;
      out = [x];
    } else if (s === best) out.push(x);
  }
  return out.length ? { best, items: out } : null;
}

const plural = (n: number, one: string, few: string, many: string) => {
  if (n === 1) return `${n} ${one}`;
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
};

/** Ulubiona drużyna gracza: ile razy na nią typował, gdy grała, i w ilu jej meczach typował */
function fanOf(v: View, username: string): { team: string; picked: number; played: number } | null {
  const tally = new Map<string, { picked: number; played: number }>();
  for (const m of v.matches) {
    const p = m.picks?.[username];
    if (!p || !m.a || !m.b) continue;
    for (const id of [m.a, m.b]) {
      const t = tally.get(id) ?? { picked: 0, played: 0 };
      t.played++;
      if (p.team_id === id) t.picked++;
      tally.set(id, t);
    }
  }
  let best: { team: string; picked: number; played: number } | null = null;
  for (const [team, t] of tally) {
    if (!best || t.picked > best.picked || (t.picked === best.picked && t.played < best.played)) best = { team, ...t };
  }
  return best;
}

/** Bilans zakładu gracza w meczu z wynikiem (0 bez zakładu) */
function betOf(m: PickemTournamentView["matches"][number], username: string): number {
  const p = m.picks?.[username];
  if (!m.winner_id || !p?.stake) return 0;
  const odds = poolOdds(m.probA, seedOf(m.points), m.pool ?? undefined);
  return betResult(p.stake, p.team_id === m.winner_id, m.winner_id === m.a ? odds.a : odds.b);
}

export function computeAwards(v: View): Award[] {
  const S = v.standings;
  const out: Award[] = [];
  const add = (id: AwardId, emoji: string, title: string, desc: string, r: { best: number; items: { username: string }[] } | null, value: (n: number) => string) => {
    if (r) out.push({ id, emoji, title, desc, holders: r.items.map((x) => x.username), value: value(r.best) });
  };
  const decidedMatches = v.matches.filter((m) => m.winner_id).length;

  add("oracle", "🔮", "Wyrocznia", "Najwięcej trafionych dokładnych wyników", top(S, (s) => s.exact, 1), (n) => plural(n, "wynik", "wyniki", "wyników"));
  add("contrarian", "⚡", "Kontrarianin", "Najwięcej trafień pod prąd", top(S, (s) => s.upsets, 1), (n) => plural(n, "trafienie", "trafienia", "trafień"));
  // Skuteczność liczy się dopiero przy połowie rozstrzygniętych meczów (min. 3), żeby jeden traf nie dawał 100%
  const minDecided = Math.max(3, Math.ceil(decidedMatches / 2));
  add(
    "sniper",
    "🎯",
    "Snajper",
    "Najlepsza skuteczność",
    top(S.filter((s) => s.decided >= minDecided), (s) => Math.round((s.correct / s.decided) * 100), 1),
    (n) => `${n}%`,
  );
  add("onfire", "🔥", "W gazie", "Najdłuższa seria trafień z rzędu", top(S, (s) => s.bestStreak, STREAK_FIRE), (n) => `${n} z rzędu`);
  add("shark", "🦈", "Rekin", "Najpełniejszy portfel", top(S, (s) => s.wallet, START_TOKENS + 0.1), (n) => `${fmtPts(n)} żet.`);
  add("joker", "🃏", "Król jokerów", "Najwięcej trafień z jokerem", top(S, (s) => s.jokerHits, 1), (n) => plural(n, "joker", "jokery", "jokerów"));
  add("duelist", "⚔️", "Pojedynkowicz", "Najwięcej wygranych pojedynków", top(S, (s) => s.duelsWon, 1), (n) => plural(n, "wygrana", "wygrane", "wygranych"));
  add("prophet", "📜", "Prorok", "Najwięcej punktów z typów turniejowych", top(S, (s) => s.futures, 1), (n) => `${n} pkt`);

  // Najmocniejszy pojedynczy mecz
  const shots = S.map((s) => ({ username: s.username, pts: Math.max(0, ...v.matches.map((m) => m.results?.[s.username]?.pts ?? 0)) }));
  add("bigshot", "🚀", "Strzał turnieju", "Najwięcej punktów z jednego meczu", top(shots, (x) => x.pts, 1), (n) => `+${n} pkt`);

  // Najlepiej wygrany zakład
  const bets = S.map((s) => ({ username: s.username, won: Math.max(0, ...v.matches.map((m) => betOf(m, s.username))) }));
  add("gambler", "🎰", "Ryzykant", "Najwyżej wygrany pojedynczy zakład", top(bets, (x) => x.won, 0.1), (n) => `+${fmtPts(n)} żet.`);

  // Wierny fan: zawsze na tę samą drużynę, gdy grała (min. 4 jej mecze)
  const fans = S.map((s) => ({ username: s.username, fan: fanOf(v, s.username) })).filter(
    (x) => x.fan && x.fan.played >= 4 && x.fan.picked === x.fan.played,
  );
  const bestFan = top(fans, (x) => x.fan!.picked, 4);
  if (bestFan) {
    out.push({
      id: "fan",
      emoji: "💚",
      title: "Wierny fan",
      desc: "Zawsze typuje tę samą drużynę",
      holders: bestFan.items.map((x) => x.username),
      value: bestFan.items.map((x) => `${teamTag(v, x.fan!.team)} ${x.fan!.picked}/${x.fan!.played}`).join(", "),
    });
  }

  // Bankrut: pusty portfel po co najmniej jednym rozstrzygniętym typie
  const broke = S.filter((s) => s.decided > 0 && s.wallet < 1);
  if (broke.length) out.push({ id: "broke", emoji: "💸", title: "Bankrut", desc: "Portfel pusty — wszystko przegrane", holders: broke.map((s) => s.username), value: "0 żet." });

  return out;
}

export interface PlayerSummary {
  username: string;
  place: number;
  of: number;
  points: number;
  correct: number;
  decided: number;
  accuracy: number | null;
  bestStreak: number;
  upsets: number;
  exact: number;
  jokerHits: number;
  wallet: number;
  duelsWon: number;
  duelsLost: number;
  futures: number;
  bestMatch: { label: string; pts: number } | null;
  favorite: { team: string; picked: number } | null; // najczęściej typowana drużyna
  nemesis: { team: string; misses: number } | null; // drużyna, przez którą najczęściej się pudłowało
  awards: Award[];
}

/** Karta podsumowania gracza („Wrapped”) */
export function playerSummary(v: View, username: string, awards = computeAwards(v)): PlayerSummary | null {
  const s = v.standings.find((x) => x.username === username);
  if (!s) return null;
  const place = v.standings.findIndex((x) => x.points === s.points) + 1;

  let bestMatch: PlayerSummary["bestMatch"] = null;
  const fav = new Map<string, number>();
  const nem = new Map<string, number>();
  for (const m of v.matches) {
    const r = m.results?.[username];
    if (r && r.pts > (bestMatch?.pts ?? 0)) bestMatch = { label: `${teamTag(v, m.a!)} vs ${teamTag(v, m.b!)}`, pts: r.pts };
    const p = m.picks?.[username];
    if (p) fav.set(p.team_id, (fav.get(p.team_id) ?? 0) + 1);
    // Pudło: winowajcą jest drużyna, która wygrała wbrew typowi
    if (p && m.winner_id && p.team_id !== m.winner_id) nem.set(m.winner_id, (nem.get(m.winner_id) ?? 0) + 1);
  }
  const maxOf = (mp: Map<string, number>) => [...mp].sort((x, y) => y[1] - x[1])[0];
  const f = maxOf(fav);
  const n = maxOf(nem);

  return {
    username,
    place,
    of: v.standings.length,
    points: s.points,
    correct: s.correct,
    decided: s.decided,
    accuracy: s.decided ? Math.round((s.correct / s.decided) * 100) : null,
    bestStreak: s.bestStreak,
    upsets: s.upsets,
    exact: s.exact,
    jokerHits: s.jokerHits,
    wallet: s.wallet,
    duelsWon: s.duelsWon,
    duelsLost: s.duelsLost,
    futures: s.futures,
    bestMatch,
    favorite: f ? { team: teamTag(v, f[0]), picked: f[1] } : null,
    nemesis: n && n[1] >= 2 ? { team: teamTag(v, n[0]), misses: n[1] } : null,
    awards: awards.filter((a) => a.holders.includes(username)),
  };
}
