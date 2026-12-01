"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Link2, Lock, LockOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { Avatar, formatDate } from "@/components/ui";
import { displayNameOf } from "@/lib/users";
import type { PollWithResults } from "@/lib/types";

export default function PollVoting({
  poll,
  shareUrl,
  canManage,
}: {
  poll: PollWithResults;
  shareUrl: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(poll.myVotes);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [newOption, setNewOption] = useState("");
  const [busy, setBusy] = useState(false);

  const isOpen = poll.is_open === 1;
  const maxVotes = Math.max(1, ...poll.options.map((o) => o.votes));

  function toggle(id: string) {
    if (!isOpen) return;
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function saveVote() {
    setError("");
    setSaving(true);
    const res = await api(`/api/polls/${poll.token}/vote`, "POST", { optionIds: current });
    setSaving(false);
    if (!res.ok) return setError(res.error!);
    router.refresh();
  }

  async function addOption() {
    const v = newOption.trim();
    if (!v) return;
    setError("");
    setBusy(true);
    const body = poll.type === "date" ? { date_value: v, label: formatDate(v) } : { label: v };
    const res = await api(`/api/polls/${poll.token}/options`, "POST", body);
    setBusy(false);
    if (!res.ok) return setError(res.error!);
    setNewOption("");
    router.refresh();
  }

  async function removeOption(o: PollWithResults["options"][number]) {
    const msg =
      o.votes > 0
        ? `Usunąć „${o.label}”? Przepadnie ${o.votes} ${o.votes === 1 ? "głos" : "głosów"}.`
        : `Usunąć „${o.label}”?`;
    if (!confirm(msg)) return;
    setError("");
    setBusy(true);
    const res = await api(`/api/polls/${poll.token}/options/${o.id}`, "DELETE");
    setBusy(false);
    if (!res.ok) return setError(res.error!);
    setSelected((s) => s.filter((id) => id !== o.id));
    router.refresh();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Nie udało się skopiować linku");
    }
  }

  async function toggleOpen() {
    const res = await api(`/api/polls/${poll.token}`, "PATCH", { is_open: !isOpen });
    if (!res.ok) return setError(res.error!);
    router.refresh();
  }

  async function removePoll() {
    if (!confirm("Usunąć tę ankietę wraz z głosami?")) return;
    const res = await api(`/api/polls/${poll.token}`, "DELETE");
    if (!res.ok) return setError(res.error!);
    router.push("/polls");
    router.refresh();
  }

  // Po usunięciu opcji przez autora może zostać nieaktualne id w zaznaczeniu
  const current = selected.filter((id) => poll.options.some((o) => o.id === id));
  const dirty =
    current.length !== poll.myVotes.length ||
    current.some((id) => !poll.myVotes.includes(id));

  return (
    <div className="space-y-6">
      {/* Link do udostępnienia */}
      <div className="panel flex flex-wrap items-center gap-3 p-4">
        <Link2 size={18} className="text-muted" />
        <code className="flex-1 truncate rounded-lg bg-panel2 px-3 py-2 text-sm text-muted">
          {shareUrl}
        </code>
        <button className="btn-ghost shrink-0" onClick={copyLink}>
          {copied ? (
            <>
              <Check size={16} /> Skopiowano
            </>
          ) : (
            <>
              <Link2 size={16} /> Kopiuj link
            </>
          )}
        </button>
      </div>

      {/* Opcje / głosowanie */}
      <div className="space-y-2">
        {poll.options.map((o) => {
          const picked = selected.includes(o.id);
          const pct = poll.totalVoters > 0 ? Math.round((o.votes / maxVotes) * 100) : 0;
          return (
            <button
              key={o.id}
              onClick={() => toggle(o.id)}
              disabled={!isOpen}
              className={`panel relative w-full overflow-hidden p-0 text-left transition ${
                isOpen ? "hover:border-felt/50" : "cursor-default opacity-90"
              } ${picked ? "border-felt" : ""}`}
            >
              {/* Pasek wyniku */}
              <div
                className="absolute inset-y-0 left-0 bg-felt/10 transition-all"
                style={{ width: `${pct}%` }}
                aria-hidden
              />
              <div className="relative flex items-center gap-3 p-3.5">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    picked ? "border-felt bg-felt text-onaccent" : "border-line"
                  }`}
                >
                  {picked && <Check size={13} strokeWidth={3} />}
                </span>
                <span className="flex-1 font-medium">{o.label}</span>
                <span className="font-mono text-sm text-muted">
                  {o.votes} {o.votes === 1 ? "głos" : "głosów"}
                </span>
              </div>
              {o.voters.length > 0 && (
                <div className="relative flex flex-wrap items-center gap-1 px-3.5 pb-3">
                  {o.voters.map((v) => (
                    <span
                      key={v}
                      className="inline-flex items-center gap-1 rounded-full bg-panel2 py-0.5 pl-0.5 pr-2 text-xs text-muted"
                    >
                      <Avatar username={v} size={16} /> {displayNameOf(v)}
                    </span>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Edycja opcji (autor / admin) */}
      {canManage && editing && (
        <div className="panel space-y-3 p-4">
          <p className="text-sm font-medium">
            {poll.type === "date" ? "Edycja terminów" : "Edycja opcji"}
          </p>
          <div className="space-y-1.5">
            {poll.options.map((o) => (
              <div key={o.id} className="flex items-center gap-2 rounded-lg bg-panel2 px-3 py-2 text-sm">
                <span className="flex-1">{o.label}</span>
                {o.votes > 0 && (
                  <span className="font-mono text-xs text-muted">
                    {o.votes} {o.votes === 1 ? "głos" : "głosów"}
                  </span>
                )}
                <button
                  onClick={() => removeOption(o)}
                  disabled={busy || poll.options.length <= 2}
                  className="text-muted transition hover:text-danger disabled:opacity-40"
                  title={poll.options.length <= 2 ? "Ankieta musi mieć przynajmniej 2 opcje" : "Usuń"}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type={poll.type === "date" ? "date" : "text"}
              className="input"
              value={newOption}
              onChange={(e) => setNewOption(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addOption())}
              placeholder={poll.type === "date" ? undefined : "np. Nowa gra"}
            />
            <button className="btn-ghost shrink-0" onClick={addOption} disabled={busy || !newOption.trim()}>
              <Plus size={16} /> Dodaj
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}

      {isOpen ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted">Możesz zaznaczyć kilka opcji.</p>
          <button className="btn-primary" onClick={saveVote} disabled={saving || !dirty}>
            {saving ? "Zapisywanie…" : dirty ? "Zapisz głos" : "Głos zapisany"}
          </button>
        </div>
      ) : (
        <p className="inline-flex items-center gap-2 text-sm text-muted">
          <Lock size={14} /> Ankieta zamknięta — głosowanie niedostępne.
        </p>
      )}

      {/* Zarządzanie (autor / admin) */}
      {canManage && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <button className="btn-ghost" onClick={() => setEditing((e) => !e)}>
            {editing ? (
              <>
                <Check size={16} /> Zakończ edycję
              </>
            ) : (
              <>
                <Pencil size={16} /> {poll.type === "date" ? "Edytuj terminy" : "Edytuj opcje"}
              </>
            )}
          </button>
          <button className="btn-ghost" onClick={toggleOpen}>
            {isOpen ? (
              <>
                <Lock size={16} /> Zamknij ankietę
              </>
            ) : (
              <>
                <LockOpen size={16} /> Otwórz ponownie
              </>
            )}
          </button>
          <button className="btn-danger" onClick={removePoll}>
            <Trash2 size={16} /> Usuń ankietę
          </button>
        </div>
      )}
    </div>
  );
}
