// Where plain search ranked this rule, on a log scale, with the band of rules plain search actually reads.
// Plain search is the blue series everywhere on the site; Rule Trace is green.

const MAX = 600; // plain search considers its top ~600 fused results; anything beyond is "not found"
const W = 240;
const H = 26;
const PAD = 6;

function x(rank: number) {
  return PAD + (Math.log(rank) / Math.log(MAX)) * (W - 2 * PAD);
}

export default function RankStrip({ rank, reads }: { rank: number | null; reads: number }) {
  const inside = rank !== null && rank <= reads;
  const label =
    rank === null
      ? `Plain search did not rank it in its top ${MAX}`
      : inside
        ? `Plain search rank ${rank}, inside the ${reads} rules it reads`
        : `Plain search rank ${rank}. It reads only the top ${reads}`;
  return (
    <figure className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="shrink-0 overflow-visible">
        <line x1={PAD} x2={W - PAD} y1={H / 2} y2={H / 2} stroke="var(--color-line)" strokeWidth={2} strokeLinecap="round" />
        <rect x={PAD} y={H / 2 - 5} width={x(reads) - PAD} height={10} rx={4} fill="#257de0" opacity={0.18} />
        <line x1={x(reads)} x2={x(reads)} y1={H / 2 - 8} y2={H / 2 + 8} stroke="#257de0" strokeWidth={2} />
        {rank !== null ? (
          <circle cx={x(Math.min(rank, MAX))} cy={H / 2} r={5} fill="#257de0" stroke="var(--color-sheet)" strokeWidth={2} />
        ) : (
          <text x={W - PAD} y={H / 2 + 4} textAnchor="end" fontSize={11} fill="var(--color-muted)">
            —
          </text>
        )}
      </svg>
      <figcaption className={`text-xs tabular-nums ${inside ? "text-muted" : "font-semibold text-missed"}`}>{label}</figcaption>
    </figure>
  );
}
