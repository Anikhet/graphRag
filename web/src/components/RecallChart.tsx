"use client";

import { useState } from "react";

// Grouped bars: share of questions where search found BOTH rules the question needs, at k = 5, 10, 20.
// Colours come from the validated two-series palette: plain search blue, Rule Trace green.

export type Row = { k: number; plain: number; trace: number };
const SERIES = [
  { key: "plain", name: "Plain search", color: "#257de0" },
  { key: "trace", name: "Rule Trace", color: "#008a6a" },
] as const;
const PUBLISHED = [
  { value: 78.0, label: "Authors' fused search, 78.0%" },
  { value: 87.9, label: "Authors' cross-reference expansion, 87.9%" },
];

const W = 640, H = 300, L = 44, R = 16, T = 16, B = 40;
const y = (v: number) => T + (1 - v / 100) * (H - T - B);

export default function RecallChart({ rows }: { rows: Row[] }) {
  const [hover, setHover] = useState<{ k: number; key: string } | null>(null);
  const groupW = (W - L - R) / rows.length;
  const barW = 40;
  return (
    <figure className="rounded-xl border border-line bg-sheet p-5">
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-2">
            <span className="inline-block size-3 rounded-[3px]" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
        <span className="flex items-center gap-2 text-muted">
          <span className="inline-block w-4 border-t-2 border-dashed border-muted" />
          Published by the benchmark authors, top 10
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
        aria-label="Bar chart: share of questions where both needed rules were found, plain search versus Rule Trace">
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--color-muted)">{t}%</text>
          </g>
        ))}
        {rows.map((r, gi) => {
          const cx = L + groupW * gi + groupW / 2;
          return (
            <g key={r.k}>
              {SERIES.map((s, si) => {
                const v = r[s.key];
                const bx = cx - barW - 1 + si * (barW + 2);
                const active = hover?.k === r.k && hover.key === s.key;
                return (
                  <g key={s.key} onMouseEnter={() => setHover({ k: r.k, key: s.key })} onMouseLeave={() => setHover(null)}>
                    <rect x={bx - 4} y={T} width={barW + 8} height={H - T - B} fill="transparent" />
                    <path
                      d={`M${bx},${y(0)} V${y(v) + 4} Q${bx},${y(v)} ${bx + 4},${y(v)} H${bx + barW - 4} Q${bx + barW},${y(v)} ${bx + barW},${y(v) + 4} V${y(0)} Z`}
                      fill={s.color} opacity={hover && !active ? 0.55 : 1}
                    />
                    <text x={bx + barW / 2} y={y(v) - 6} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--color-ink)"
                      className="tabular-nums">{v.toFixed(1)}</text>
                  </g>
                );
              })}
              <text x={cx} y={H - B + 22} textAnchor="middle" fontSize={13} fill="var(--color-ink)">Top {r.k}</text>
            </g>
          );
        })}
        {(() => {
          const gi = rows.findIndex((r) => r.k === 10);
          if (gi < 0) return null;
          const x1 = L + groupW * gi + 8, x2 = L + groupW * (gi + 1) - 8;
          return PUBLISHED.map((p) => (
            <g key={p.value}>
              <line x1={x1} x2={x2} y1={y(p.value)} y2={y(p.value)} stroke="var(--color-muted)" strokeWidth={1.5} strokeDasharray="4 3" />
              <title>{p.label}</title>
            </g>
          ));
        })()}
      </svg>
      {hover && (() => {
        const r = rows.find((x) => x.k === hover.k)!;
        const s = SERIES.find((x) => x.key === hover.key)!;
        return (
          <p className="mt-2 text-sm tabular-nums" role="status">
            <span className="font-semibold">{s.name}, top {r.k}:</span> both rules found for {r[s.key].toFixed(1)}% of questions
            {s.key === "trace" && <> ({(r.trace - r.plain).toFixed(1)} points above plain search)</>}
          </p>
        );
      })()}
      <figcaption className="mt-3 text-sm text-muted">
        Dashed lines at top 10: the benchmark authors&rsquo; published scores, {PUBLISHED.map((p) => p.label).join("; ")}.
      </figcaption>
    </figure>
  );
}
