"use client";

import { useMemo, useState } from "react";
import {
  Award as AwardIcon,
  Coins,
  Crosshair,
  Dices,
  Flame,
  Heart,
  LineChart,
  Rocket,
  ScrollText,
  Skull,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Avatar } from "@/components/ui";
import { displayNameOf } from "@/lib/users";
import { fmtPts } from "@/lib/pickem-rules";
import { computeAwards, playerSummary, type AwardId } from "@/lib/pickem-awards";
import type { PickemTournamentView } from "@/lib/pickem";
import BumpChart from "./BumpChart";

const ICONS: Record<AwardId, LucideIcon> = {
  oracle: Target,
  contrarian: Zap,
  sniper: Crosshair,
  onfire: Flame,
  shark: Coins,
  broke: Skull,
  joker: Sparkles,
  duelist: Swords,
  prophet: ScrollText,
  fan: Heart,
  bigshot: Rocket,
  gambler: Dices,
};

// 2–4 typy, 5+ typów (12–14 też „typów”)
function typy(n: number) {
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? "typy" : "typów"}`;
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 font-display text-base font-bold">
        {icon} {title}
      </h2>
      {children}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-line/50 bg-panel2/40 px-3 py-2.5" title={hint}>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-0.5 truncate font-display text-xl font-extrabold tabular-nums text-cream">{value}</div>
    </div>
  );
}

export default function Summary({ view, me }: { view: PickemTournamentView; me: string }) {
  const awards = useMemo(() => computeAwards(view), [view]);
  const players = view.standings.map((s) => s.username);
  const [who, setWho] = useState(players.includes(me) ? me : players[0]);
  const sum = useMemo(() => playerSummary(view, who, awards), [view, who, awards]);
  const finished = view.matches.length > 0 && view.matches.every((m) => m.winner_id) && view.futures.every((f) => f.answer);

  return (
    <div className="space-y-8">
      <Section title="Przebieg klasyfikacji" icon={<LineChart size={17} className="text-gold" />}>
        <BumpChart timeline={view.timeline} me={me} />
      </Section>

      <Section title="Odznaki" icon={<AwardIcon size={17} className="text-gold" />}>
        {awards.length === 0 ? (
          <p className="panel p-6 text-center text-sm text-muted">Odznaki pojawią się po pierwszych wynikach.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {awards.map((a) => {
              const Icon = ICONS[a.id];
              const bad = a.id === "broke";
              return (
                <div key={a.id} className="panel flex items-start gap-3 p-4">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      bad ? "bg-danger/15 text-danger" : "bg-gold/15 text-gold"
                    }`}
                  >
                    <Icon size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-display font-bold text-cream">{a.title}</div>
                    <div className="text-xs text-muted">{a.desc}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {a.holders.map((u) => (
                        <span key={u} className="inline-flex items-center gap-1 rounded-full bg-panel2 py-0.5 pl-0.5 pr-2 text-xs font-semibold">
                          <Avatar username={u} size={18} /> {displayNameOf(u)}
                        </span>
                      ))}
                      <span className={`font-mono text-xs ${bad ? "text-danger" : "text-gold"}`}>{a.value}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title={finished ? "Podsumowanie turnieju" : "Podsumowanie (na razie)"} icon={<Trophy size={17} className="text-gold" />}>
        <div className="flex flex-wrap gap-1.5">
          {players.map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setWho(u)}
              className={`inline-flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition ${
                who === u ? "border-felt bg-felt/[0.12] text-cream" : "border-line/60 text-muted hover:text-cream"
              }`}
            >
              <Avatar username={u} size={22} /> {displayNameOf(u)}
            </button>
          ))}
        </div>

        {sum && (
          <div className="panel relative overflow-hidden p-5 sm:p-6">
            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-gold via-felt/60 to-transparent" />
            <Trophy size={140} className="pointer-events-none absolute -bottom-6 -right-6 text-gold opacity-[0.05]" />
            <div className="relative flex flex-wrap items-center gap-4">
              <Avatar username={sum.username} size={64} />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-gold">{view.name}</p>
                <h3 className="font-display text-2xl font-extrabold tracking-tight">
                  {sum.username === me ? "Twój turniej" : displayNameOf(sum.username)}
                </h3>
              </div>
              <div className="text-right">
                <div className="font-display text-5xl font-extrabold tabular-nums text-gold">{sum.place}.</div>
                <div className="text-xs text-muted">miejsce z {sum.of}</div>
              </div>
            </div>

            <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Punkty" value={sum.points} />
              <Stat label="Skuteczność" value={sum.accuracy !== null ? `${sum.accuracy}%` : "—"} hint={`${sum.correct}/${sum.decided} trafień`} />
              <Stat label="Najdłuższa seria" value={sum.bestStreak ? `${sum.bestStreak} 🔥` : "—"} />
              <Stat label="Portfel" value={`${fmtPts(sum.wallet)} żet.`} />
              <Stat label="Pod prąd" value={sum.upsets} />
              <Stat label="Dokładne wyniki" value={sum.exact} />
              <Stat label="Trafione jokery" value={sum.jokerHits} />
              <Stat label="Pojedynki" value={`${sum.duelsWon}–${sum.duelsLost}`} hint="Wygrane–przegrane" />
            </div>

            <div className="relative mt-4 grid gap-2 text-sm sm:grid-cols-3">
              <p className="rounded-xl bg-panel2/40 px-3 py-2.5">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">Najlepszy mecz</span>
                {sum.bestMatch ? (
                  <>
                    {sum.bestMatch.label} <b className="text-felt">+{sum.bestMatch.pts}</b>
                  </>
                ) : (
                  "—"
                )}
              </p>
              <p className="rounded-xl bg-panel2/40 px-3 py-2.5">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">Ulubiona drużyna</span>
                {sum.favorite ? (
                  <>
                    {sum.favorite.team} <span className="text-muted">· {sum.favorite.picked}× na nią</span>
                  </>
                ) : (
                  "—"
                )}
              </p>
              <p className="rounded-xl bg-panel2/40 px-3 py-2.5">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">Zmora</span>
                {sum.nemesis ? (
                  <>
                    {sum.nemesis.team} <span className="text-muted">· zepsuła {typy(sum.nemesis.misses)}</span>
                  </>
                ) : (
                  "—"
                )}
              </p>
            </div>

            {sum.futures > 0 && <p className="relative mt-3 text-xs text-muted">Typy turniejowe: <b className="text-gold">+{sum.futures} pkt</b></p>}

            {sum.awards.length > 0 && (
              <div className="relative mt-4 flex flex-wrap gap-1.5">
                {sum.awards.map((a) => {
                  const Icon = ICONS[a.id];
                  return (
                    <span
                      key={a.id}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        a.id === "broke" ? "bg-danger/15 text-danger" : "bg-gold/15 text-gold"
                      }`}
                      title={a.desc}
                    >
                      <Icon size={12} /> {a.title}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
