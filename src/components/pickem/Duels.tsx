"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Coins, Swords, X } from "lucide-react";
import { api } from "@/lib/client";
import { Avatar } from "@/components/ui";
import { displayNameOf } from "@/lib/users";
import { stageLabel } from "@/lib/pickem-rules";
import { formatMatchTime } from "@/lib/pickem-time";
import type { PickemDuel, PickemTournamentView } from "@/lib/pickem";

function DuelCard({ d, me, token }: { d: PickemDuel; me: string; token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function act(action: "accept" | "decline" | "cancel") {
    setBusy(true);
    setError("");
    const res = await api(`/api/pickem/${token}/duels/${d.id}`, "PATCH", { action });
    setBusy(false);
    if (!res.ok) return setError(res.error!);
    router.refresh();
  }

  const live = d.status === "accepted";
  const side = (u: string) => {
    const won = d.winner === u;
    const lost = d.settled && d.winner && !won;
    return (
      <div className={`flex min-w-0 flex-1 flex-col items-center gap-1.5 ${lost ? "opacity-50" : ""}`}>
        <span className={`rounded-full ${won ? "ring-2 ring-gold ring-offset-2 ring-offset-panel" : ""}`}>
          <Avatar username={u} size={44} />
        </span>
        <span className={`truncate text-sm font-semibold ${u === me ? "text-cream" : "text-cream/90"}`}>{displayNameOf(u)}</span>
        {live && <span className="font-display text-3xl font-extrabold tabular-nums">{d.score[u] ?? 0}</span>}
      </div>
    );
  };

  const status =
    d.status === "pending"
      ? { text: "Czeka na odpowiedź", cls: "bg-gold/15 text-gold" }
      : d.status === "declined"
        ? { text: "Odrzucone", cls: "bg-panel2 text-muted" }
        : d.status === "expired"
          ? { text: "Wygasło", cls: "bg-panel2 text-muted" }
          : !d.settled
            ? { text: "Trwa", cls: "bg-felt/15 text-felt" }
            : d.winner
              ? { text: `Wygrywa ${displayNameOf(d.winner)}`, cls: "bg-gold/15 text-gold" }
              : { text: "Remis", cls: "bg-panel2 text-cream" };

  return (
    <div className={`panel flex flex-col gap-3 p-4 ${d.status === "pending" && d.opponent === me ? "border-gold/50" : ""}`}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-semibold ${status.cls}`}>{status.text}</span>
        <span className="inline-flex items-center gap-1 font-mono font-bold text-gold" title="Stawka — zwycięzca zabiera ją przegranemu">
          <Coins size={12} /> {d.stake ? `${d.stake} żet.` : "o honor"}
        </span>
      </div>
      <div className="flex items-start gap-2">
        {side(d.challenger)}
        <Swords size={18} className="mt-3 shrink-0 text-muted" />
        {side(d.opponent)}
      </div>
      {d.status === "pending" && d.opponent === me && (
        <div className="flex gap-2">
          <button className="btn-primary flex-1 justify-center" onClick={() => act("accept")} disabled={busy}>
            <Check size={15} /> Przyjmuję
          </button>
          <button className="btn-ghost flex-1 justify-center" onClick={() => act("decline")} disabled={busy}>
            <X size={15} /> Odmawiam
          </button>
        </div>
      )}
      {d.status === "pending" && d.challenger === me && (
        <button className="btn-ghost justify-center text-xs" onClick={() => act("cancel")} disabled={busy}>
          Wycofaj wyzwanie
        </button>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export default function Duels({ view, me }: { view: PickemTournamentView; me: string }) {
  const router = useRouter();
  const openStages = view.stages.filter((s) => !s.started);
  const players = view.standings.map((s) => s.username).filter((u) => u !== me);
  const [stage, setStage] = useState(openStages[0]?.key ?? "");
  const [opponent, setOpponent] = useState("");
  const [stake, setStake] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const maxStake = Math.max(0, Math.floor(view.myWallet));

  async function challenge() {
    if (!opponent) return setError("Wybierz rywala");
    setBusy(true);
    setError("");
    const res = await api(`/api/pickem/${view.token}/duels`, "POST", { stage, opponent, stake: Number(stake) || 0 });
    setBusy(false);
    if (!res.ok) return setError(res.error!);
    setOpponent("");
    setStake("0");
    router.refresh();
  }

  // Etapy w kolejności turnieju; najpierw wyzwania czekające na mnie
  const stageOrder = new Map(view.stages.map((s, i) => [s.key, i]));
  const sorted = [...view.duels].sort(
    (a, b) =>
      Number(b.status === "pending" && b.opponent === me) - Number(a.status === "pending" && a.opponent === me) ||
      (stageOrder.get(b.stage) ?? 0) - (stageOrder.get(a.stage) ?? 0),
  );
  const groups: { stage: string; duels: PickemDuel[] }[] = [];
  for (const d of sorted) {
    const g = groups.find((x) => x.stage === d.stage);
    if (g) g.duels.push(d);
    else groups.push({ stage: d.stage, duels: [d] });
  }
  const mine = view.standings.find((s) => s.username === me);

  return (
    <div className="space-y-6">
      <section className="panel relative overflow-hidden p-5">
        <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-gold via-gold/40 to-transparent" />
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <Swords size={18} className="text-gold" /> Rzuć wyzwanie
        </h2>
        <p className="mt-1 text-sm text-muted">
          Kto zdobędzie więcej punktów w wybranym etapie (z jokerami i seriami), zabiera stawkę rywalowi. Wyzwanie trzeba przyjąć
          przed startem etapu.
          {mine && (mine.duelsWon || mine.duelsLost) ? (
            <span className="ml-1 text-cream">
              Twój bilans: {mine.duelsWon}–{mine.duelsLost}
            </span>
          ) : null}
        </p>

        {openStages.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Wszystkie etapy już się zaczęły — nie ma o co walczyć.</p>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-[180px] flex-1">
                <span className="label">Etap</span>
                <select className="input mt-1 w-full" value={stage} onChange={(e) => setStage(e.target.value)}>
                  {openStages.map((s) => (
                    <option key={s.key} value={s.key}>
                      {stageLabel(s.key)} · od {formatMatchTime(s.starts_at)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="w-32">
                <span className="label">Stawka (żet.)</span>
                <input
                  type="number"
                  min={0}
                  max={maxStake}
                  className="input mt-1 w-full font-mono"
                  value={stake}
                  onChange={(e) => setStake(e.target.value)}
                />
              </label>
            </div>
            <div>
              <span className="label">Rywal</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {players.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setOpponent(u)}
                    className={`inline-flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-sm font-semibold transition ${
                      opponent === u ? "border-gold bg-gold/15 text-cream" : "border-line/60 text-muted hover:text-cream"
                    }`}
                  >
                    <Avatar username={u} size={24} /> {displayNameOf(u)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn-primary" onClick={challenge} disabled={busy}>
                <Swords size={15} /> Wyzwij
              </button>
              <span className="text-xs text-muted">Wolne żetony: {maxStake}</span>
              {error && <span className="text-xs text-danger">{error}</span>}
            </div>
          </div>
        )}
      </section>

      {groups.length === 0 ? (
        <p className="panel p-10 text-center text-sm text-muted">Jeszcze nikt nikogo nie wyzwał. Ktoś musi zacząć 😏</p>
      ) : (
        groups.map((g) => (
          <section key={g.stage} className="space-y-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-widest text-muted/80">{stageLabel(g.stage)}</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {g.duels.map((d) => (
                <DuelCard key={d.id} d={d} me={me} token={view.token} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
