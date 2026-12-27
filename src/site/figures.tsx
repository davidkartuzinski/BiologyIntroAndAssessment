import type { SubjectId } from "@/site/site";

/** One drawing per subject, in the subject's own colour (currentColor). */
export function SubjectFigure({ subject, className }: { subject: SubjectId; className?: string }) {
  if (subject === "biology") {
    return (
      <svg viewBox="0 0 320 200" role="img" aria-label="A plant cell with its wall, nucleus and vacuole" className={className}>
        <rect x="20" y="14" width="280" height="172" rx="26" fill="none" stroke="currentColor" strokeWidth="5" />
        <rect x="30" y="24" width="260" height="152" rx="18" fill="currentColor" opacity="0.12" />
        <rect x="104" y="52" width="164" height="96" rx="34" className="fill-background" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="67" cy="72" r="22" fill="currentColor" />
        {[[66, 120], [76, 152], [140, 37], [200, 37], [150, 163], [222, 163]].map(([x, y]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="13" ry="7" fill="none" stroke="currentColor" strokeWidth="2.5" />
        ))}
      </svg>
    );
  }
  if (subject === "mathematics") {
    return (
      <svg viewBox="0 0 320 200" role="img" aria-label="A square cut into four parts: a squared, b squared and two rectangles a times b" className={className}>
        <g stroke="currentColor" strokeWidth="4" fill="none">
          <rect x="74" y="14" width="112" height="112" fill="currentColor" fillOpacity="0.12" />
          <rect x="186" y="14" width="60" height="112" />
          <rect x="74" y="126" width="112" height="60" />
          <rect x="186" y="126" width="60" height="60" fill="currentColor" />
        </g>
        <g className="fill-foreground font-serif italic" fontSize="25" textAnchor="middle">
          <text x="130" y="78">a²</text>
          <text x="216" y="78">ab</text>
          <text x="130" y="164">ab</text>
          <text x="216" y="164" className="fill-background">b²</text>
        </g>
      </svg>
    );
  }
  const hydrogen = (x: number, y: number) => <circle key={`h${x}-${y}`} cx={x} cy={y} r="12" className="fill-background" stroke="currentColor" strokeWidth="3" />;
  const oxygen = (x: number, y: number) => <circle key={`o${x}-${y}`} cx={x} cy={y} r="20" fill="currentColor" />;
  return (
    <svg viewBox="0 0 320 200" role="img" aria-label="Two hydrogen molecules and one oxygen molecule become two water molecules" className={className}>
      {[[34, 48], [57, 48], [34, 88], [57, 88]].map(([x, y]) => hydrogen(x, y))}
      {oxygen(28, 146)}
      {oxygen(66, 146)}
      <path d="M122 100h62M170 86l15 14-15 14" fill="none" className="stroke-foreground" strokeWidth="3" />
      {[54, 132].map((y) => (
        <g key={y}>
          {hydrogen(231, y + 17)}
          {hydrogen(269, y + 17)}
          {oxygen(250, y)}
        </g>
      ))}
    </svg>
  );
}
