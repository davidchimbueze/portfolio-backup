import type { PublicProjectDTO } from '@portfolio/shared';

/**
 * Decorative plate art. Deliberately schematic — no values, axes or labels,
 * so it can never be mistaken for live data from the backup or repo.
 */
export function ProjectPlate({
  project,
  className = '',
}: {
  project: Pick<PublicProjectDTO, 'slug' | 'category' | 'title'>;
  className?: string;
}) {
  const seed = hash(project.slug);
  const rng = mulberry32(seed);
  const motif = pickMotif(project.category);

  return (
    <svg
      viewBox="0 0 600 420"
      role="img"
      aria-label={`Schematic plate for ${project.title}`}
      className={`h-full w-full ${className}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="600" height="420" fill="#EAE4D6" />
      <g stroke="#DCD5C6" strokeWidth="1">
        {[60, 120, 180, 240, 300, 360].map((y) => (
          <line key={y} x1="0" y1={y} x2="600" y2={y} />
        ))}
        {[75, 150, 225, 300, 375, 450, 525].map((x) => (
          <line key={x} x1={x} y1="0" x2={x} y2="420" />
        ))}
      </g>
      {motif === 'chart' && <Chart rng={rng} />}
      {motif === 'candles' && <Candles rng={rng} />}
      {motif === 'nodes' && <Nodes rng={rng} />}
      {motif === 'hex' && <Hex />}
      {motif === 'grid' && <Grid rng={rng} />}
      <rect x="0.5" y="0.5" width="599" height="419" fill="none" stroke="#DCD5C6" />
    </svg>
  );
}

function Chart({ rng }: { rng: () => number }) {
  const series = [
    { color: '#12100E', width: 1.6, base: 250, amp: 34, phase: 0.2 },
    { color: '#C13822', width: 1.8, base: 205, amp: 46, phase: 2.4 },
    { color: '#1F5C46', width: 1.4, base: 290, amp: 26, phase: 4.1 },
  ];
  return (
    <g fill="none">
      <path
        d={path(600, 250, 34, 0.2, 90)}
        fill="#C13822"
        fillOpacity="0.08"
        stroke="none"
        transform="translate(0, 60)"
      />
      {series.map((s, i) => (
        <path
          key={i}
          d={path(600, s.base, s.amp, s.phase + rng() * 0.4, 260)}
          stroke={s.color}
          strokeWidth={s.width}
        />
      ))}
      <path
        d={path(600, 205, 46, 2.4, 140)}
        stroke="#C13822"
        strokeWidth="1.4"
        strokeDasharray="3 5"
        transform="translate(360, 0)"
        opacity="0.7"
      />
      <circle cx="470" cy="196" r="3.5" fill="#C13822" />
    </g>
  );
}

function Candles({ rng }: { rng: () => number }) {
  return (
    <g>
      {Array.from({ length: 22 }).map((_, i) => {
        const x = 40 + i * 24;
        const mid = 210 + Math.sin(i / 2.6 + rng()) * 45;
        const h = 12 + rng() * 52;
        const up = rng() > 0.45;
        const color = up ? '#1F5C46' : '#C13822';
        return (
          <g key={i}>
            <line x1={x + 5} y1={mid - h / 2 - 9} x2={x + 5} y2={mid + h / 2 + 9} stroke={color} strokeWidth="1" opacity="0.7" />
            <rect x={x} y={mid - h / 2} width="10" height={h} fill={up ? color : '#F5F1E8'} stroke={color} strokeWidth="1.2" />
          </g>
        );
      })}
      <line x1="0" y1="300" x2="600" y2="300" stroke="#12100E" strokeOpacity="0.25" strokeDasharray="2 4" />
    </g>
  );
}

function Nodes({ rng }: { rng: () => number }) {
  const pts: Array<[number, number]> = (
    [
      [110, 130], [300, 90], [470, 150], [180, 280], [360, 300], [520, 320], [300, 210],
    ] as Array<[number, number]>
  ).map(([x, y]) => [x + (rng() - 0.5) * 16, y + (rng() - 0.5) * 16]);
  const edges: Array<[number, number]> = [[0, 1], [1, 2], [0, 3], [1, 6], [6, 4], [4, 3], [4, 5], [2, 5], [2, 6]];
  return (
    <g>
      <g stroke="#12100E" strokeOpacity="0.4" strokeWidth="1">
        {edges.map(([a, b], i) => (
          <line key={i} x1={pts[a]![0]} y1={pts[a]![1]} x2={pts[b]![0]} y2={pts[b]![1]} />
        ))}
      </g>
      {pts.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={i === 6 ? 7 : 4.5}
          fill={i === 6 ? '#C13822' : '#F5F1E8'}
          stroke={i === 6 ? '#C13822' : '#12100E'}
          strokeWidth="1.2"
        />
      ))}
    </g>
  );
}

function Hex() {
  const hex = (r: number) => {
    const pts = Array.from({ length: 6 }).map((_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${300 + r * Math.cos(a)},${210 + r * Math.sin(a)}`;
    });
    return pts.join(' ');
  };
  return (
    <g>
      {[140, 100, 62].map((r) => (
        <polygon key={r} points={hex(r)} fill="none" stroke="#12100E" strokeOpacity="0.35" strokeWidth="1" />
      ))}
      <polygon points={hex(62)} fill="#C13822" fillOpacity="0.08" stroke="#C13822" strokeWidth="1.4" />
      <circle cx="300" cy="210" r="4" fill="#C13822" />
      {[0, 60, 120, 180, 240, 300].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return (
          <line
            key={deg}
            x1={300 + 118 * Math.cos(a)}
            y1={210 + 118 * Math.sin(a)}
            x2={300 + 138 * Math.cos(a)}
            y2={210 + 138 * Math.sin(a)}
            stroke="#12100E"
            strokeOpacity="0.4"
            strokeWidth="1"
          />
        );
      })}
    </g>
  );
}

function Grid({ rng }: { rng: () => number }) {
  return (
    <g>
      {Array.from({ length: 6 }).map((_, i) => (
        <rect
          key={i}
          x={80 + i * 26}
          y={80 + i * 18}
          width={160 + rng() * 120}
          height={10 + rng() * 40}
          fill={i % 3 === 0 ? '#C13822' : '#12100E'}
          opacity={i % 3 === 0 ? 0.18 : 0.08}
        />
      ))}
      <circle cx="450" cy="280" r="58" fill="none" stroke="#C13822" strokeWidth="1.4" strokeOpacity="0.6" />
      <line x1="60" y1="360" x2="540" y2="60" stroke="#12100E" strokeOpacity="0.25" strokeDasharray="2 5" />
    </g>
  );
}

function path(width: number, base: number, amp: number, phase: number, length: number): string {
  const points: string[] = [];
  for (let x = 0; x <= length; x += 6) {
    const y =
      base +
      Math.sin(x / 34 + phase) * amp * 0.6 +
      Math.sin(x / 13 + phase * 2) * amp * 0.22 +
      Math.sin(x / 61 + phase) * amp * 0.3;
    points.push(`${x === 0 ? 'M' : 'L'}${x} ${y.toFixed(1)}`);
  }
  return points.join(' ');
}

function pickMotif(category: string): 'chart' | 'candles' | 'nodes' | 'hex' | 'grid' {
  const c = category.toLowerCase();
  if (c === 'ai & data' || c.includes('forecast') || c.includes('machine') || c.includes('ml') || c.includes('data')) {
    return 'chart';
  }
  if (c === 'ai tooling' || c.includes('agent') || c.includes('mcp') || c.includes('tool')) return 'nodes';
  if (c === 'infrastructure' || c.includes('infra') || c.includes('security') || c.includes('vpn')) return 'hex';
  if (c === 'experiments') return 'grid';
  if (c.includes('trad') || c.includes('fin')) return 'candles';
  return 'grid';
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
