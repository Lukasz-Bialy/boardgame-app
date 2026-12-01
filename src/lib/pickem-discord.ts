// Powiadomienia Pick'em na kanale Discorda (webhook DISCORD_PICKEM_WEBHOOK): przypomnienia przed meczem,
// wyniki z chwałą i wstydem, pojedynki, typy turniejowe i podsumowanie turnieju.
// Nie ma tu harmonogramu — notifyPickem() woła się przy wejściach na strony i z /api/cron/pickem,
// a tabela pickem_notified pilnuje, żeby każda wiadomość poszła raz
import { q, run } from "./db";
import { PLAYERS, displayNameOf } from "./users";
import { STREAK_FIRE, betResult, fmtPts, poolOdds, seedOf, stageLabel } from "./pickem-rules";
import { getTournamentViewById, type PickemMatch, type PickemTournamentView } from "./pickem";
import { computeAwards } from "./pickem-awards";

const REMIND_MS = 60 * 60_000; // przypomnienie na godzinę przed startem
const FRESH_MS = 36 * 3600_000; // wyniki starsze niż to już nie idą (np. po pierwszym wdrożeniu)
const TICK_MS = 2 * 60_000; // nie częściej niż raz na 2 min

const COLOR = { gold: 0xd6aa62, felt: 0x6eaa80, danger: 0xd67058, info: 0x7f9cc2 };

type Embed = { title: string; description: string; color: number; url?: string; footer?: { text: string } };

const webhook = () => process.env.DISCORD_PICKEM_WEBHOOK;
const linkTo = (token: string, tab?: string) => {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  return base ? `${base}/pickem/${token}${tab ? `?widok=${tab}` : ""}` : undefined;
};
const name = (u: string) => `**${displayNameOf(u)}**`;
const names = (us: string[]) => us.map(name).join(", ");

async function claim(key: string): Promise<boolean> {
  const r = await q(`INSERT INTO pickem_notified (key, created_at) VALUES (?, ?) ON CONFLICT (key) DO NOTHING RETURNING key`, [
    key,
    new Date().toISOString(),
  ]);
  return r.length > 0;
}
const release = (key: string) => run(`DELETE FROM pickem_notified WHERE key = ?`, [key]);

async function send(embeds: Embed[]): Promise<boolean> {
  const url = webhook();
  if (!url || !embeds.length) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "Pick'em", embeds: embeds.slice(0, 10) }),
    });
    if (!res.ok) console.error("Discord webhook:", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (e) {
    console.error("Discord webhook:", e);
    return false;
  }
}

/** Wysyła wiadomość, jeśli ta z tym kluczem jeszcze nie poszła; przy błędzie klucz wraca do kolejki */
async function post(key: string, embeds: Embed[]) {
  if (!(await claim(key))) return;
  if (!(await send(embeds))) await release(key);
}

const tagOf = (v: PickemTournamentView, id: string | null) => {
  const t = id ? v.teams.find((x) => x.id === id) : null;
  return t ? t.short ?? t.name : "?";
};
const titleOf = (v: PickemTournamentView, m: PickemMatch) => `${tagOf(v, m.a)} vs ${tagOf(v, m.b)}`;
const leadersOf = (totals: Record<string, number>) => {
  const max = Math.max(0, ...Object.values(totals));
  return max > 0 ? Object.keys(totals).filter((u) => totals[u] === max) : [];
};

/* ───── przypomnienia ───── */

async function reminders(v: PickemTournamentView, now: number) {
  const due = v.matches.filter((m) => {
    const t = Date.parse(m.starts_at);
    return m.a && m.b && !m.winner_id && t > now && t - now <= REMIND_MS;
  });
  // Mecze startujące razem idą jedną wiadomością; każdy ma własny klucz, więc później dodany nie przepadnie
  const lines: string[] = [];
  const keys: string[] = [];
  for (const m of due) {
    const missing = PLAYERS.map((p) => p.username).filter((u) => !m.voters.includes(u));
    if (!missing.length || !(await claim(`r:${m.id}`))) continue;
    const min = Math.max(1, Math.round((Date.parse(m.starts_at) - now) / 60_000));
    keys.push(`r:${m.id}`);
    lines.push(`**${titleOf(v, m)}** · za ${min} min · ${m.points} pkt${m.exact ? " · na wynik" : ""}\nNie typowali: ${names(missing)}`);
  }
  if (!keys.length) return;
  const link = linkTo(v.token);
  const sent = await send([
    {
      title: `⏰ Ostatnia chwila na typy — ${v.name}`,
      description: `${lines.join("\n\n")}${link ? `\n\n[Typuj →](${link})` : ""}`,
      color: COLOR.gold,
      url: link,
    },
  ]);
  if (!sent) for (const k of keys) await release(k);
}

/* ───── wyniki ───── */

function resultEmbed(v: PickemTournamentView, m: PickemMatch): Embed {
  const res = m.results ?? {};
  const score = m.score_a !== null && m.score_b !== null ? ` ${m.score_a}:${m.score_b} ` : " vs ";
  const winnerTag = tagOf(v, m.winner_id);
  const lines: string[] = [];

  const hits = Object.entries(res).filter(([, r]) => r.pts > 0).sort((x, y) => y[1].pts - x[1].pts);
  const missed = Object.entries(res).filter(([, r]) => r.pts === 0).map(([u]) => u);
  const absent = v.standings.map((s) => s.username).filter((u) => !(u in res));

  if (hits.length) {
    const fmt = ([u, r]: (typeof hits)[number]) =>
      `${name(u)} +${r.pts}${r.joker ? " 🃏" : ""}${r.streak >= STREAK_FIRE ? ` 🔥${r.streak}` : ""}`;
    lines.push(`🎯 Trafili: ${hits.map(fmt).join(", ")}`);
  } else lines.push(`🙈 Nikt nie trafił — ${winnerTag} zaskoczyło wszystkich`);
  if (missed.length) lines.push(`❌ Pudło: ${names(missed)}`);
  if (absent.length) lines.push(`👻 Bez typu: ${names(absent)}`);

  if (m.bonus > 0 && hits.length) {
    lines.push(
      hits.length === 1
        ? `⚡ **Pod prąd!** ${name(hits[0][0])} jako jedyna osoba postawiła na ${winnerTag} (+${m.bonus} bonusu)`
        : `⚡ **Pod prąd!** Bonus +${m.bonus} dla odważnych`,
    );
  }
  const exact = m.picks
    ? Object.entries(m.picks).filter(([, p]) => p.team_id === m.winner_id && p.loser_wins !== null && m.score_a !== null && m.score_b !== null && Math.min(m.score_a, m.score_b) === p.loser_wins).map(([u]) => u)
    : [];
  if (m.exact && exact.length) lines.push(`🔮 Dokładny wynik: ${names(exact)}`);
  const jokerFails = Object.entries(res).filter(([, r]) => r.joker && r.pts === 0).map(([u]) => u);
  if (jokerFails.length) lines.push(`🃏💀 Spalony joker: ${names(jokerFails)}`);

  // Zerwane serie: poprzedni rozstrzygnięty mecz miał serię od progu, ten — zero
  const decided = v.matches.filter((x) => x.winner_id).sort((x, y) => x.starts_at.localeCompare(y.starts_at));
  const prev = decided[decided.findIndex((x) => x.id === m.id) - 1];
  if (prev?.results) {
    const broken = Object.entries(prev.results)
      .filter(([u, r]) => r.streak >= STREAK_FIRE && !(res[u]?.streak))
      .map(([u, r]) => `${name(u)} (${r.streak})`);
    if (broken.length) lines.push(`💔 Koniec serii: ${broken.join(", ")}`);
  }

  // Najlepszy zakład
  if (m.picks && m.pool) {
    const odds = poolOdds(m.probA, seedOf(m.points), m.pool);
    const best = Object.entries(m.picks)
      .map(([u, p]) => [u, betResult(p.stake ?? 0, p.team_id === m.winner_id, m.winner_id === m.a ? odds.a : odds.b)] as const)
      .sort((x, y) => y[1] - x[1])[0];
    if (best && best[1] >= 3) lines.push(`🎰 ${name(best[0])} zgarnia +${fmtPts(best[1])} żet. z zakładu`);
  }

  // Zmiana lidera
  const i = v.timeline.findIndex((p) => p.at === m.starts_at && p.label === `${tagOf(v, m.a)}–${tagOf(v, m.b)}`);
  if (i >= 0) {
    const before = i > 0 ? leadersOf(v.timeline[i - 1].totals) : [];
    const after = leadersOf(v.timeline[i].totals);
    if (after.length && after.join() !== before.join()) {
      lines.push(`👑 ${after.length > 1 ? "Na czele ex aequo" : "Nowy lider"}: ${names(after)} (${v.timeline[i].totals[after[0]]} pkt)`);
    }
  }

  const table = v.standings.slice(0, 5).map((s, k) => `${k + 1}. ${displayNameOf(s.username)} ${s.points}`).join(" · ");
  lines.push(`\n${table}`);

  return {
    title: `🏁 ${tagOf(v, m.a)}${score}${tagOf(v, m.b)} — wygrywa ${winnerTag}`,
    description: lines.join("\n"),
    color: hits.length ? COLOR.felt : COLOR.danger,
    url: linkTo(v.token, "historia"),
    footer: { text: `${v.name}${m.stage ? ` · ${m.stage}` : ""}` },
  };
}

async function results(v: PickemTournamentView, now: number) {
  const fresh = v.matches
    // Mecz, którego nikt nie typował, nie ma czym się chwalić
    .filter((m) => m.winner_id && m.voters.length > 0 && now - Date.parse(m.starts_at) < FRESH_MS)
    .sort((x, y) => x.starts_at.localeCompare(y.starts_at));
  for (const m of fresh) await post(`w:${m.id}`, [resultEmbed(v, m)]);
}

/* ───── pojedynki ───── */

async function duelResults(v: PickemTournamentView, now: number) {
  for (const d of v.duels) {
    if (!d.settled) continue;
    const last = v.matches.filter((m) => m.stageKey === d.stage).reduce((mx, m) => (m.starts_at > mx ? m.starts_at : mx), "");
    if (!last || now - Date.parse(last) > 3 * 24 * 3600_000) continue;
    const a = d.score[d.challenger];
    const b = d.score[d.opponent];
    // Imiona tylko w mianowniku — bez odmiany
    const description = d.winner
      ? `${name(d.challenger)} **${a}:${b}** ${name(d.opponent)} — wygrywa ${name(d.winner)}${d.stake ? ` i zabiera **${d.stake} żet.**` : ""}`
      : `${name(d.challenger)} **${a}:${b}** ${name(d.opponent)} — remis, żetony zostają`;
    await post(`d:${d.id}`, [
      { title: `⚔️ Pojedynek — ${stageLabel(d.stage)}`, description, color: COLOR.gold, url: linkTo(v.token, "pojedynki"), footer: { text: v.name } },
    ]);
  }
}

export async function notifyDuelChallenge(tournamentId: string, duelId: string) {
  if (!webhook()) return;
  const v = await getTournamentViewById(tournamentId);
  const d = v?.duels.find((x) => x.id === duelId);
  if (!v || !d) return;
  await post(`dc:${d.id}`, [
    {
      title: `⚔️ Wyzwanie! — ${stageLabel(d.stage)}`,
      description: `${name(d.challenger)} rzuca rękawicę! Rywal: ${name(d.opponent)} · stawka: **${d.stake ? `${d.stake} żet.` : "honor"}**\nKto zdobędzie więcej punktów w tym etapie? ${displayNameOf(d.opponent)}, przyjmujesz? 👀`,
      color: COLOR.gold,
      url: linkTo(v.token, "pojedynki"),
      footer: { text: v.name },
    },
  ]);
}

/* ───── typy turniejowe i koniec turnieju ───── */

async function futureResults(v: PickemTournamentView, now: number) {
  for (const f of v.futures) {
    if (!f.answer || !f.earned || now - Date.parse(f.closes_at) > 60 * 24 * 3600_000) continue;
    const answer = f.kind === "text" ? f.answer.join(" / ") : f.answer.map((id) => tagOf(v, id)).join(", ");
    const hits = Object.entries(f.earned).filter(([, p]) => p > 0).sort((x, y) => y[1] - x[1]);
    await post(`f:${f.id}`, [
      {
        title: `📜 ${f.title}: ${answer}`,
        description: hits.length ? `Trafili: ${hits.map(([u, p]) => `${name(u)} +${p}`).join(", ")}` : "Nikt tego nie przewidział 🙈",
        color: COLOR.info,
        url: linkTo(v.token, "turniej"),
        footer: { text: v.name },
      },
    ]);
  }
}

async function finished(v: PickemTournamentView, now: number) {
  if (!v.matches.length || v.matches.some((m) => !m.winner_id) || v.futures.some((f) => !f.answer)) return;
  const last = v.matches.reduce((mx, m) => (m.starts_at > mx ? m.starts_at : mx), "");
  if (now - Date.parse(last) > 7 * 24 * 3600_000) return;
  const medals = ["🥇", "🥈", "🥉"];
  const podium = v.standings
    .slice(0, 3)
    .map((s) => `${medals[v.standings.findIndex((x) => x.points === s.points)] ?? "▫️"} ${name(s.username)} — ${s.points} pkt`)
    .join("\n");
  const awards = computeAwards(v)
    .map((a) => `${a.emoji} **${a.title}**: ${a.holders.map(displayNameOf).join(", ")} (${a.value})`)
    .join("\n");
  await post(`t:${v.id}`, [
    {
      title: `🏆 ${v.name} — koniec!`,
      description: `${podium}${awards ? `\n\n${awards}` : ""}\n\nPełne podsumowanie w zakładce Przebieg.`,
      color: COLOR.gold,
      url: linkTo(v.token, "przebieg"),
    },
  ]);
}

/** Przegląd wszystkich turniejów — bezpieczny do wołania często (ma własny limit i deduplikację) */
export async function notifyPickem(force = false) {
  if (!webhook()) return;
  const nowIso = new Date().toISOString();
  const tick = await q(
    `INSERT INTO pickem_notified (key, created_at) VALUES ('tick', ?)
     ON CONFLICT (key) DO UPDATE SET created_at = excluded.created_at WHERE pickem_notified.created_at < ? RETURNING key`,
    [nowIso, new Date(Date.now() - TICK_MS).toISOString()],
  );
  if (!tick.length && !force) return;

  const now = Date.now();
  // Tylko turnieje, w których coś się dzieje: mecz w oknie przypomnień/wyników albo świeżo rozliczony typ turniejowy
  const active = await q<{ id: string }>(
    `SELECT id FROM pickem_tournaments t WHERE
       EXISTS (SELECT 1 FROM pickem_matches m WHERE m.tournament_id = t.id AND m.starts_at BETWEEN ? AND ?)
       OR EXISTS (SELECT 1 FROM pickem_futures f WHERE f.tournament_id = t.id AND f.resolved_at > ?)`,
    [new Date(now - 7 * 24 * 3600_000).toISOString(), new Date(now + REMIND_MS).toISOString(), new Date(now - 7 * 24 * 3600_000).toISOString()],
  );
  for (const { id } of active) {
    const v = await getTournamentViewById(id);
    if (!v) continue;
    await reminders(v, now);
    await results(v, now);
    await duelResults(v, now);
    await futureResults(v, now);
    await finished(v, now);
  }
}
