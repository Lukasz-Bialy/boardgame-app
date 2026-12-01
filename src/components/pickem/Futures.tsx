"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Pencil, Plus, ScrollText, Trash2, Trophy, Wand2 } from "lucide-react";
import Modal from "@/components/Modal";
import { api } from "@/lib/client";
import { Avatar } from "@/components/ui";
import { displayNameOf } from "@/lib/users";
import { formatMatchTime, isoToWarsawInput, timeLeft, warsawInputToIso } from "@/lib/pickem-time";
import type { FutureKind, PickemFuture, PickemTeam, PickemTournamentView } from "@/lib/pickem";
import { TeamLogo } from "./parts";

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/* ───── formularz pytania (admin) ───── */

function FutureForm({ token, future, onClose }: { token: string; future: PickemFuture | null; onClose: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<FutureKind>(future?.kind ?? "team");
  const [title, setTitle] = useState(future?.title ?? "");
  const [choices, setChoices] = useState(String(future?.choices ?? 2));
  const [points, setPoints] = useState(String(future?.points ?? 5));
  const [closes, setCloses] = useState(future ? isoToWarsawInput(future.closes_at) : "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    const closes_at = warsawInputToIso(closes);
    if (!closes_at) return setError("Podaj termin typowania");
    setSaving(true);
    const body = { kind, title, choices: Number(choices), points: Number(points), closes_at };
    const res = future
      ? await api(`/api/pickem/${token}/futures/${future.id}`, "PATCH", body)
      : await api(`/api/pickem/${token}/futures`, "POST", body);
    setSaving(false);
    if (!res.ok) return setError(res.error!);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title={future ? "Edytuj typ turniejowy" : "Nowy typ turniejowy"}>
      <div className="space-y-3">
        <label className="block">
          <span className="label">Pytanie</span>
          <input className="input mt-1 w-full" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="np. Kto wygra turniej?" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Odpowiedź</span>
            <select className="input mt-1 w-full" value={kind} disabled={!!future} onChange={(e) => setKind(e.target.value as FutureKind)}>
              <option value="team">Jedna drużyna</option>
              <option value="teams">Kilka drużyn</option>
              <option value="text">Dowolny tekst (np. MVP)</option>
            </select>
          </label>
          {kind === "teams" ? (
            <label className="block">
              <span className="label">Ile drużyn</span>
              <input type="number" min={1} max={16} className="input mt-1 w-full" value={choices} onChange={(e) => setChoices(e.target.value)} />
            </label>
          ) : (
            <span />
          )}
          <label className="block">
            <span className="label">{kind === "teams" ? "Pkt za każdą trafioną" : "Punkty"}</span>
            <input type="number" min={1} max={100} className="input mt-1 w-full" value={points} onChange={(e) => setPoints(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Typowanie do (czas PL)</span>
            <input type="datetime-local" className="input mt-1 w-full" value={closes} onChange={(e) => setCloses(e.target.value)} />
          </label>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Anuluj
          </button>
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? "Zapisywanie…" : "Zapisz"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ───── rozliczenie (admin) ───── */

function ResolveForm({ token, future, teams, onClose }: { token: string; future: PickemFuture; teams: PickemTeam[]; onClose: () => void }) {
  const router = useRouter();
  const [answer, setAnswer] = useState<string[]>(future.answer ?? []);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // Różne odpowiedzi graczy (bez wielkości liter) — admin zaznacza, które są poprawne
  const given = [...new Map(Object.values(future.picks ?? {}).flat().map((a) => [norm(a), a])).values()];

  const toggle = (v: string) => setAnswer((cur) => (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]));

  async function save(value: string[] | null) {
    setSaving(true);
    const res = await api(`/api/pickem/${token}/futures/${future.id}`, "PATCH", { answer: value });
    setSaving(false);
    if (!res.ok) return setError(res.error!);
    onClose();
    router.refresh();
  }

  return (
    <Modal open onClose={onClose} title={`Rozlicz: ${future.title}`}>
      <div className="space-y-3">
        {future.kind === "text" ? (
          <>
            <p className="text-sm text-muted">Zaznacz odpowiedzi, które się liczą (różna pisownia tej samej osoby — zaznacz wszystkie).</p>
            <div className="flex flex-wrap gap-1.5">
              {[...new Set([...given, ...answer])].map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggle(a)}
                  className={`rounded-full border px-3 py-1 text-sm transition ${answer.includes(a) ? "border-felt bg-felt/15 text-cream" : "border-line text-muted"}`}
                >
                  {answer.includes(a) && <Check size={12} className="mr-1 inline" />}
                  {a}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input className="input flex-1" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Inna poprawna odpowiedź" />
              <button
                className="btn-ghost"
                onClick={() => {
                  if (custom.trim()) toggle(custom.trim());
                  setCustom("");
                }}
              >
                <Plus size={15} /> Dodaj
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">Zaznacz {future.kind === "teams" ? "drużyny, które się liczą" : "poprawną drużynę"}.</p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {teams.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => (future.kind === "team" ? setAnswer([t.id]) : toggle(t.id))}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm transition ${
                    answer.includes(t.id) ? "border-felt bg-felt/15" : "border-line hover:bg-panel2"
                  }`}
                >
                  <TeamLogo team={t} size={24} /> <span className="truncate">{t.short ?? t.name}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          {future.answer ? (
            <button className="btn-danger" onClick={() => save(null)} disabled={saving}>
              Cofnij rozliczenie
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={onClose}>
              Anuluj
            </button>
            <button className="btn-primary" onClick={() => save(answer)} disabled={saving || !answer.length}>
              {saving ? "Zapisywanie…" : "Rozlicz"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ───── karta pytania ───── */

function FutureCard({
  f,
  view,
  me,
  now,
  isAdmin,
  onEdit,
  onResolve,
}: {
  f: PickemFuture;
  view: PickemTournamentView;
  me: string;
  now: number;
  isAdmin: boolean;
  onEdit: () => void;
  onResolve: () => void;
}) {
  const router = useRouter();
  const [mine, setMine] = useState<string[]>(f.myAnswer ?? []);
  const [text, setText] = useState(f.kind === "text" ? f.myAnswer?.[0] ?? "" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = !f.closed && !f.answer && Date.parse(f.closes_at) > now;
  const need = f.kind === "teams" ? f.choices : 1;
  const teamById = new Map(view.teams.map((t) => [t.id, t]));
  const ok = new Set(f.kind === "text" ? (f.answer ?? []).map(norm) : f.answer ?? []);
  const isHit = (a: string) => ok.has(f.kind === "text" ? norm(a) : a);

  async function save(answer: string[]) {
    setBusy(true);
    setError("");
    const prev = mine;
    setMine(answer);
    const res = await api(`/api/pickem/${view.token}/futures/${f.id}/pick`, "PUT", { answer });
    setBusy(false);
    if (!res.ok) {
      setMine(prev);
      return setError(res.error!);
    }
    router.refresh();
  }

  // Drużyny: przy jednej klik = typ; przy kilku zapis, gdy wybrano komplet
  function pickTeam(id: string) {
    if (!open || busy) return;
    if (need === 1) return save(mine[0] === id ? [] : [id]);
    const next = mine.includes(id) ? mine.filter((x) => x !== id) : mine.length < need ? [...mine, id] : mine;
    if (next.length === need || next.length === 0) save(next);
    else setMine(next);
  }

  async function remove() {
    if (!confirm(`Usunąć „${f.title}” razem z typami?`)) return;
    const res = await api(`/api/pickem/${view.token}/futures/${f.id}`, "DELETE");
    if (!res.ok) return alert(res.error);
    router.refresh();
  }

  const answerText = (a: string) => (f.kind === "text" ? a : teamById.get(a)?.short ?? teamById.get(a)?.name ?? "?");

  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-display text-lg font-bold">{f.title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
            {open ? (
              <span className="inline-flex items-center gap-1 text-gold">
                <Clock size={12} /> zamyka się {timeLeft(f.closes_at, now)} ({formatMatchTime(f.closes_at)})
              </span>
            ) : f.answer ? (
              <span className="text-felt">Rozliczone</span>
            ) : (
              <span>Zamknięte — czeka na rozstrzygnięcie</span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2.5 text-muted">
          <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 font-mono text-xs font-bold text-gold">
            {f.points} pkt{f.kind === "teams" ? " ×" : ""}
          </span>
          {isAdmin && (
            <>
              <button onClick={onResolve} className="transition hover:text-gold" title="Rozlicz" aria-label="Rozlicz">
                <Trophy size={16} />
              </button>
              <button onClick={onEdit} className="transition hover:text-cream" title="Edytuj" aria-label="Edytuj">
                <Pencil size={15} />
              </button>
              <button onClick={remove} className="transition hover:text-danger" title="Usuń" aria-label="Usuń">
                <Trash2 size={15} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Typowanie */}
      {open && f.kind !== "text" && (
        <>
          <p className="text-xs text-muted">
            {need === 1 ? "Wybierz drużynę" : `Wybierz ${need} drużyny (${mine.length}/${need})`} — kliknij ponownie, żeby cofnąć.
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {view.teams.map((t) => {
              const on = mine.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pickTeam(t.id)}
                  disabled={busy}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm transition ${
                    on ? "border-felt bg-felt/[0.12] shadow-glow-felt" : "border-line hover:border-felt/50 hover:bg-panel2"
                  }`}
                >
                  <TeamLogo team={t} size={26} />
                  <span className="truncate font-semibold">{t.short ?? t.name}</span>
                  {on && <Check size={14} className="ml-auto shrink-0 text-felt" />}
                </button>
              );
            })}
          </div>
        </>
      )}
      {open && f.kind === "text" && (
        <div className="flex gap-2">
          <input className="input flex-1" value={text} maxLength={60} onChange={(e) => setText(e.target.value)} placeholder="Twoja odpowiedź" />
          <button className="btn-primary" disabled={busy || !text.trim() || text.trim() === mine[0]} onClick={() => save([text.trim()])}>
            Zapisz
          </button>
        </div>
      )}
      {!open && mine.length > 0 && !f.picks && (
        <p className="text-xs text-muted">
          Twój typ: <b className="text-cream">{mine.map(answerText).join(", ")}</b>
        </p>
      )}

      {/* Po zamknięciu: kto co typował */}
      {f.picks && (
        <ul className="space-y-1.5">
          {Object.entries(f.picks).map(([u, ans]) => (
            <li key={u} className={`flex items-center gap-2 text-sm ${u === me ? "font-semibold" : ""}`}>
              <Avatar username={u} size={22} />
              <span className="w-20 truncate text-cream">{displayNameOf(u)}</span>
              <span className="flex flex-1 flex-wrap gap-1">
                {ans.map((a) => (
                  <span
                    key={a}
                    className={`rounded-md px-1.5 py-0.5 text-xs ${
                      f.answer ? (isHit(a) ? "bg-felt/20 font-bold text-felt" : "bg-panel2 text-muted line-through") : "bg-panel2 text-cream"
                    }`}
                  >
                    {answerText(a)}
                  </span>
                ))}
              </span>
              {f.earned && <span className={`font-mono text-xs ${f.earned[u] ? "text-felt" : "text-muted"}`}>+{f.earned[u] ?? 0}</span>}
            </li>
          ))}
        </ul>
      )}
      {f.answer && (
        <p className="rounded-lg bg-gold/10 px-3 py-2 text-xs text-gold">
          Odpowiedź: <b>{f.answer.map(answerText).join(", ")}</b>
        </p>
      )}

      {!f.picks && (
        <div className="flex items-center gap-1 border-t border-line/50 pt-2.5" title="Kto już typował">
          {view.standings.map((s) => (
            <span key={s.username} className={f.voters.includes(s.username) || (s.username === me && mine.length) ? "" : "opacity-25 grayscale"}>
              <Avatar username={s.username} size={20} />
            </span>
          ))}
        </div>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export default function Futures({ view, me, now, isAdmin }: { view: PickemTournamentView; me: string; now: number; isAdmin: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<PickemFuture | "new" | null>(null);
  const [resolving, setResolving] = useState<PickemFuture | null>(null);
  const [busy, setBusy] = useState(false);

  async function preset() {
    setBusy(true);
    const res = await api(`/api/pickem/${view.token}/futures`, "POST", { preset: true });
    setBusy(false);
    if (!res.ok) return alert(res.error);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">
          Typy na cały turniej — mistrz, finaliści, MVP. Typuje się do terminu (zwykle startu turnieju), a punkty wpadają po rozliczeniu, więc
          ranking żyje do samego końca.
        </p>
        {isAdmin && (
          <div className="flex gap-2">
            {view.futures.length === 0 && (
              <button className="btn-ghost" onClick={preset} disabled={busy || !view.teams.length}>
                <Wand2 size={15} /> Zestaw startowy
              </button>
            )}
            <button className="btn-primary" onClick={() => setEditing("new")}>
              <Plus size={15} /> Dodaj pytanie
            </button>
          </div>
        )}
      </div>

      {view.futures.length === 0 ? (
        <div className="panel flex flex-col items-center gap-3 p-12 text-center">
          <ScrollText size={36} className="text-muted" />
          <p className="text-muted">{isAdmin ? "Dodaj zestaw startowy albo własne pytania." : "Admin nie dodał jeszcze typów turniejowych."}</p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {view.futures.map((f) => (
            <FutureCard
              key={`${f.id}:${(f.myAnswer ?? []).join()}`}
              f={f}
              view={view}
              me={me}
              now={now}
              isAdmin={isAdmin}
              onEdit={() => setEditing(f)}
              onResolve={() => setResolving(f)}
            />
          ))}
        </div>
      )}

      {editing && <FutureForm token={view.token} future={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {resolving && <ResolveForm token={view.token} future={resolving} teams={view.teams} onClose={() => setResolving(null)} />}
    </div>
  );
}
