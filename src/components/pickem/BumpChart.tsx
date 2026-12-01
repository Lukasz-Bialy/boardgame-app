"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/ui";
import { PLAYERS, displayNameOf } from "@/lib/users";
import type { TimelinePoint } from "@/lib/pickem";
import { formatMatchTime } from "@/lib/pickem-time";

const ROW = 46; // wysokość jednego miejsca
const PAD_T = 18;
const PAD_B = 28;
const PAD_L = 34; // numery miejsc
const PAD_R_WIDE = 170; // awatar + imię + punkty na końcu linii
const PAD_R_NARROW = 112;

// Miejsce ex aequo: 1 + liczba graczy z większą liczbą punktów
function ranksOf(totals: Record<string, number>, players: string[]) {
  const out: Record<string, number> = {};
  for (const u of players) out[u] = 1 + players.filter((x) => (totals[x] ?? 0) > (totals[u] ?? 0)).length;
  return out;
}

/**
 * Wykres pozycji (bump chart): miejsce każdego gracza po każdym rozstrzygniętym meczu.
 * Remisy rozsuwamy o kilka pikseli, żeby linie się nie zakrywały; kolor = gracz (stała kolejność z listy graczy)
 */
export default function BumpChart({ timeline, me }: { timeline: TimelinePoint[]; me: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  const [hoverI, setHoverI] = useState<number | null>(null);
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
    // Bez danych wykresu nie ma kontenera — obserwujemy, gdy się pojawi
  }, [timeline.length === 0]);

  const players = useMemo(() => {
    const base = PLAYERS.map((p) => p.username);
    const extra = new Set(timeline.flatMap((t) => Object.keys(t.totals)).filter((u) => !base.includes(u)));
    return [...base, ...extra];
  }, [timeline]);
  const color = (u: string) => `var(--series-${(players.indexOf(u) % 6) + 1})`;

  const n = timeline.length;
  const narrow = width < 520;
  const padR = narrow ? PAD_R_NARROW : PAD_R_WIDE;
  const height = PAD_T + PAD_B + ROW * (players.length - 1) + 8;
  const plotW = width - PAD_L - padR;
  const x = (i: number) => PAD_L + (n <= 1 ? plotW / 2 : (i * plotW) / (n - 1));

  // Pozycja pionowa: miejsce + rozsunięcie remisów (w kolejności graczy)
  const rows = useMemo(
    () =>
      timeline.map((t) => {
        const r = ranksOf(t.totals, players);
        const y: Record<string, number> = {};
        for (const u of players) {
          const tied = players.filter((p) => r[p] === r[u]);
          const k = tied.indexOf(u);
          const spread = tied.length > 1 ? (k - (tied.length - 1) / 2) * Math.min(7, 22 / tied.length) : 0;
          y[u] = PAD_T + (r[u] - 1) * ROW + spread;
        }
        return { ranks: r, y };
      }),
    [timeline, players],
  );

  if (n === 0) {
    return (
      <div className="panel p-10 text-center text-sm text-muted">
        Wykres pojawi się po pierwszym rozstrzygniętym meczu.
      </div>
    );
  }

  const last = rows[n - 1];
  const lastT = timeline[n - 1].totals;
  const dim = (u: string) => (focus ? focus !== u : false);

  function onMove(e: React.MouseEvent<SVGRectElement>) {
    const box = (e.target as SVGRectElement).getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * plotW;
    setHoverI(n <= 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round((px / plotW) * (n - 1)))));
  }

  const hov = hoverI !== null ? timeline[hoverI] : null;
  const hovPrev = hoverI ? timeline[hoverI - 1].totals : null;

  return (
    <div className="viz-bump panel p-4">
      {/* Legenda = przełącznik podświetlenia */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {players.map((u) => (
          <button
            key={u}
            type="button"
            onClick={() => setFocus(focus === u ? null : u)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
              focus === u ? "border-cream/60 bg-panel2" : "border-line/60 hover:bg-panel2"
            } ${dim(u) ? "opacity-50" : ""}`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: color(u) }} />
            {displayNameOf(u)}
            {u === me && <span className="text-muted">(Ty)</span>}
          </button>
        ))}
      </div>

      <div ref={wrap} className="relative">
        <svg width={width} height={height} className="block" role="img" aria-label="Miejsca graczy po kolejnych meczach">
          {/* Siatka miejsc */}
          {players.map((_, k) => (
            <g key={k}>
              <line x1={PAD_L} x2={PAD_L + plotW} y1={PAD_T + k * ROW} y2={PAD_T + k * ROW} stroke="rgb(var(--c-line) / 0.45)" strokeDasharray="2 4" />
              <text x={PAD_L - 10} y={PAD_T + k * ROW + 4} textAnchor="end" className="fill-muted font-mono text-[11px]">
                {k + 1}.
              </text>
            </g>
          ))}

          {hoverI !== null && (
            <line x1={x(hoverI)} x2={x(hoverI)} y1={PAD_T - 10} y2={height - PAD_B + 6} stroke="rgb(var(--c-muted) / 0.6)" />
          )}

          {/* Linie — podświetlony gracz na wierzchu */}
          {[...players].sort((a, b) => Number(a === focus) - Number(b === focus) || Number(a === me) - Number(b === me)).map((u) => {
            const pts = rows.map((r, i) => `${x(i)},${r.y[u]}`).join(" ");
            return (
              <g key={u} opacity={dim(u) ? 0.15 : 1} className="transition-opacity" onMouseEnter={() => setFocus(u)} onMouseLeave={() => setFocus(null)}>
                <polyline points={pts} fill="none" stroke={color(u)} strokeWidth={u === me || focus === u ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" />
                {/* Szersza niewidoczna linia — łatwiej najechać */}
                <polyline points={pts} fill="none" stroke="transparent" strokeWidth={14} />
                {rows.map((r, i) =>
                  n <= 40 || i === n - 1 || i === hoverI ? (
                    <circle key={i} cx={x(i)} cy={r.y[u]} r={i === hoverI ? 5 : 4} fill={color(u)} stroke="rgb(var(--c-panel))" strokeWidth={2} />
                  ) : null,
                )}
              </g>
            );
          })}

          {/* Warstwa do celownika */}
          <rect
            x={PAD_L}
            y={0}
            width={plotW}
            height={height}
            fill="transparent"
            onMouseMove={onMove}
            onMouseLeave={() => setHoverI(null)}
            style={{ pointerEvents: focus ? "none" : "auto" }}
          />

          {/* Oś czasu: pierwszy i ostatni mecz */}
          <text x={x(0)} y={height - 6} textAnchor={n > 1 ? "start" : "middle"} className="fill-muted text-[10px]">
            {timeline[0].label}
          </text>
          {n > 1 && (
            <text x={x(n - 1)} y={height - 6} textAnchor="end" className="fill-muted text-[10px]">
              {timeline[n - 1].label}
            </text>
          )}
        </svg>

        {/* Etykiety na końcach linii: awatar, imię, punkty */}
        {players.map((u) => (
          <div
            key={u}
            className={`absolute flex items-center gap-1.5 transition-opacity ${dim(u) ? "opacity-25" : ""}`}
            style={{ left: x(n - 1) + 12, top: last.y[u] - 11 }}
            onMouseEnter={() => setFocus(u)}
            onMouseLeave={() => setFocus(null)}
          >
            <span className="rounded-full" style={{ boxShadow: `0 0 0 2px ${color(u)}` }}>
              <Avatar username={u} size={22} />
            </span>
            <span className={`whitespace-nowrap text-xs ${u === me ? "font-bold text-cream" : "text-cream/90"}`}>
              {!narrow && <>{displayNameOf(u)} · </>}
              <span className="font-mono tabular-nums">{lastT[u] ?? 0}</span>
            </span>
          </div>
        ))}

        {/* Podpowiedź przy celowniku */}
        {hov && hoverI !== null && (
          <div
            className="pointer-events-none absolute z-10 w-52 rounded-xl border border-line/70 bg-surface/95 p-3 text-xs shadow-panel backdrop-blur"
            // Po stronie celownika z większą ilością miejsca
            style={{ left: x(hoverI) < width / 2 ? x(hoverI) + 14 : x(hoverI) - 222, top: 0 }}
          >
            <div className="mb-1.5 font-semibold text-cream">{hov.label}</div>
            <div className="mb-2 text-[11px] text-muted">{formatMatchTime(hov.at)}</div>
            <ol className="space-y-1">
              {[...players]
                .sort((a, b) => rows[hoverI].ranks[a] - rows[hoverI].ranks[b])
                .map((u) => {
                  const d = (hov.totals[u] ?? 0) - (hovPrev?.[u] ?? 0);
                  return (
                    <li key={u} className="flex items-center gap-2">
                      <span className="w-4 font-mono text-muted">{rows[hoverI].ranks[u]}.</span>
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color(u) }} />
                      <span className="flex-1 truncate text-cream">{displayNameOf(u)}</span>
                      {d > 0 && <span className="font-mono text-felt">+{d}</span>}
                      <span className="w-8 text-right font-mono tabular-nums text-cream">{hov.totals[u] ?? 0}</span>
                    </li>
                  );
                })}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
