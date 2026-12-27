type CategoryVisual = {
  from: string;
  to: string;
  accent: string;
  motif: 'steps' | 'mind' | 'presence' | 'compass' | 'columns' | 'spiral' | 'growth' | 'dialogue' | 'book';
};

const visuals: Record<string, CategoryVisual> = {
  'خودسازی': { from: '#123a7a', to: '#2563eb', accent: '#93c5fd', motif: 'steps' },
  'روان‌شناسی': { from: '#3b0764', to: '#7c3aed', accent: '#f0abfc', motif: 'mind' },
  'معنویت': { from: '#134e4a', to: '#0d9488', accent: '#99f6e4', motif: 'presence' },
  'کسب‌وکار': { from: '#111827', to: '#475569', accent: '#fbbf24', motif: 'compass' },
  'تاریخ': { from: '#451a03', to: '#b45309', accent: '#fde68a', motif: 'columns' },
  'فلسفه': { from: '#1e1b4b', to: '#4f46e5', accent: '#c4b5fd', motif: 'spiral' },
  'مالی': { from: '#052e16', to: '#15803d', accent: '#bef264', motif: 'growth' },
  'روابط و ارتباط': { from: '#500724', to: '#db2777', accent: '#fbcfe8', motif: 'dialogue' },
};

const fallbackVisuals: CategoryVisual[] = [
  { from: '#172554', to: '#1d4ed8', accent: '#67e8f9', motif: 'book' },
  { from: '#042f2e', to: '#0f766e', accent: '#5eead4', motif: 'presence' },
  { from: '#3f2d20', to: '#92400e', accent: '#fbbf24', motif: 'columns' },
  { from: '#2e1065', to: '#7c3aed', accent: '#c4b5fd', motif: 'spiral' },
];

const visualFor = (name: string): CategoryVisual => {
  if (visuals[name]) return visuals[name];
  const hash = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return fallbackVisuals[hash % fallbackVisuals.length];
};

const Motif = ({ kind, color }: { kind: CategoryVisual['motif']; color: string }) => {
  const common = {
    fill: 'none',
    stroke: color,
    strokeWidth: 4.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (kind) {
    case 'steps':
      return <path d="M12 62h18V48h18V34h18V20h18" {...common} />;
    case 'mind':
      return <><path d="M10 32c16-20 28 20 44 0s28 20 42 0" {...common} /><path d="M12 58c24-10 48 10 72 0" {...common} opacity=".65" /></>;
    case 'presence':
      return <><circle cx="48" cy="40" r="24" {...common} /><circle cx="48" cy="40" r="6" fill={color} /></>;
    case 'compass':
      return <><circle cx="48" cy="40" r="25" {...common} /><path d="m62 25-7 22-21 8 8-21z" {...common} /></>;
    case 'columns':
      return <><path d="M48 12 82 28H14zM22 34v28M39 34v28M57 34v28M74 34v28M14 68h68" {...common} /></>;
    case 'spiral':
      return <><path d="M48 66a27 27 0 1 1 27-27 20 20 0 1 0-20 20 13 13 0 1 1 13-13" {...common} /><circle cx="48" cy="40" r="4" fill={color} /></>;
    case 'growth':
      return <><path d="M12 64C34 62 48 52 58 36c7-11 16-18 28-21M70 14h17v17M12 68h74" {...common} /></>;
    case 'dialogue':
      return <><path d="M12 20h38v24H29l-12 12V20zM50 14h36v24H68l12 12V14z" {...common} /></>;
    default:
      return <><path d="M48 24c-9-7-20-9-32-6v48c12-3 23-1 32 6 9-7 20-9 32-6V18c-12-3-23-1-32 6zM48 24v48" {...common} /></>;
  }
};

/** Small original SVG tile for a Dibacheh category; no external artwork. */
export const CategoryMotif = ({ name }: { name: string }) => {
  const visual = visualFor(name);
  return (
    <span
      aria-hidden="true"
      className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5 dark:ring-white/10"
      style={{ background: `radial-gradient(circle at 20% 12%, ${visual.accent}66, transparent 42%), linear-gradient(145deg, ${visual.from}, ${visual.to})` }}
    >
      <span className="absolute inset-1 rounded-[0.8rem] border border-white/20" />
      <svg viewBox="0 0 96 80" className="relative h-8 w-9 drop-shadow-[0_3px_5px_rgba(0,0,0,0.28)]">
        <Motif kind={visual.motif} color={visual.accent} />
      </svg>
    </span>
  );
};
