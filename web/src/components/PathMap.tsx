import type { Source } from "./types";

// A small diagram of only this answer's rules: rules search found on the top row,
// rules reached by following a citation underneath, with an arrow for each link.

const BOX_W = 132;
const BOX_H = 40;
const GAP_X = 20;
const ROW_GAP = 64;

export default function PathMap({ sources, onPick }: { sources: Source[]; onPick: (n: number) => void }) {
  const byN = new Map(sources.map((s) => [s.n, s]));
  const top = sources.filter((s) => !s.via || !byN.has(s.via));
  const below = sources.filter((s) => s.via && byN.has(s.via));
  if (below.length === 0) return null;

  const cols = Math.max(top.length, below.length);
  const width = cols * BOX_W + (cols - 1) * GAP_X;
  const height = BOX_H * 2 + ROW_GAP + 8;
  const pos = new Map<number, { x: number; y: number }>();
  const place = (row: Source[], y: number) => {
    const rowW = row.length * BOX_W + (row.length - 1) * GAP_X;
    const start = (width - rowW) / 2;
    row.forEach((s, i) => pos.set(s.n, { x: start + i * (BOX_W + GAP_X), y }));
  };
  place(top, 4);
  place(below, 4 + BOX_H + ROW_GAP);

  return (
    <div className="mb-6 overflow-x-auto rounded-xl border border-line bg-sheet p-4">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img"
        aria-label="Map of the rules this answer cites and the cross-references between them" className="mx-auto block">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#008a6a" />
          </marker>
        </defs>
        {below.map((s) => {
          const a = pos.get(s.via!)!;
          const b = pos.get(s.n)!;
          const cites = s.relation === "cites";
          const from = cites ? a : b;
          const to = cites ? b : a;
          const x1 = from.x + BOX_W / 2, y1 = from.y + (cites ? BOX_H : 0);
          const x2 = to.x + BOX_W / 2, y2 = to.y + (cites ? 0 : BOX_H);
          return (
            <g key={`e${s.n}`}>
              <path d={`M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`} fill="none" stroke="#008a6a"
                strokeWidth={2} markerEnd="url(#arrow)" strokeDasharray={s.found_by === "AI reading" ? "5 4" : undefined} />
              <text x={(x1 + x2) / 2 + 6} y={(y1 + y2) / 2 + 4} fontSize={11} fill="#1f7a5c" fontWeight={600}>cites</text>
            </g>
          );
        })}
        {sources.map((s) => {
          const p = pos.get(s.n)!;
          return (
            <g key={s.n} transform={`translate(${p.x},${p.y})`} className="cursor-pointer" onClick={() => onPick(s.n)}
              role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onPick(s.n)}>
              <rect width={BOX_W} height={BOX_H} rx={8} fill={s.missed_by_plain_rag ? "var(--color-missed-soft)" : "var(--color-sheet)"}
                stroke={s.missed_by_plain_rag ? "var(--color-missed)" : "var(--color-ink)"} strokeWidth={1.5} />
              <text x={BOX_W / 2} y={BOX_H / 2 + 4} textAnchor="middle" fontSize={12.5} fontWeight={700} fill="var(--color-ink)">
                [{s.n}] {s.rulebook} {s.rule.length > 11 ? `${s.rule.slice(0, 10)}…` : s.rule}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <span><span className="mr-1.5 inline-block size-2.5 rounded-sm border-[1.5px] border-ink align-middle" />Found by search</span>
        <span><span className="mr-1.5 inline-block size-2.5 rounded-sm border-[1.5px] border-missed bg-missed-soft align-middle" />Found only by following a citation</span>
        <span><span className="mr-1.5 inline-block h-0.5 w-4 bg-[#008a6a] align-middle" />Cross-reference in the rule text</span>
      </p>
    </div>
  );
}
