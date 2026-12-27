import type { Book } from '../types';

/**
 * Original in-app cover art for Dibacheh summaries.
 * Abstract CSS/SVG motifs only — no publisher covers or stock photos.
 */
const palettes: Record<number, [string, string, string]> = {
  1: ['#123a7a', '#2563eb', '#93c5fd'],
  2: ['#3b0764', '#7c3aed', '#f0abfc'],
  3: ['#134e4a', '#0d9488', '#99f6e4'],
  4: ['#111827', '#475569', '#f59e0b'],
  5: ['#451a03', '#b45309', '#fde68a'],
  6: ['#172554', '#1d4ed8', '#67e8f9'],
  7: ['#3f2d20', '#92400e', '#fbbf24'],
  8: ['#052e16', '#16a34a', '#bef264'],
  9: ['#431407', '#ea580c', '#fde68a'],
  10: ['#500724', '#db2777', '#fbcfe8'],
};

const Motif = ({ id, color }: { id: number; color: string }) => {
  const common = { fill: 'none', stroke: color, strokeWidth: 5, strokeLinecap: 'round' as const };
  switch (id) {
    case 1: // small steps rising
      return <path d="M18 118h34v-24h34V70h34V46h34" {...common} />;
    case 2: // fast / slow waves
      return <><path d="M14 58c28-34 48 34 76 0s48 34 76 0" {...common} /><path d="M14 102c44-18 88 18 152 0" {...common} opacity=".65" /></>;
    case 3: // present-moment circle
      return <><circle cx="90" cy="78" r="42" {...common} /><circle cx="90" cy="78" r="9" fill={color} /></>;
    case 4: // principles / compass lines
      return <><circle cx="90" cy="78" r="44" {...common} /><path d="M90 38v80M50 78h80M62 50l56 56M118 50l-56 56" {...common} opacity=".7" /></>;
    case 5: // light through bars
      return <><path d="M42 30v96M72 30v96M102 30v96M132 30v96" {...common} opacity=".55" /><circle cx="90" cy="78" r="25" fill={color} opacity=".9" /></>;
    case 6: // focus target
      return <><circle cx="90" cy="78" r="46" {...common} /><circle cx="90" cy="78" r="28" {...common} opacity=".7" /><circle cx="90" cy="78" r="8" fill={color} /></>;
    case 7: // shared stories / orbit
      return <><circle cx="90" cy="78" r="18" fill={color} /><ellipse cx="90" cy="78" rx="66" ry="28" {...common} /><ellipse cx="90" cy="78" rx="66" ry="28" transform="rotate(55 90 78)" {...common} opacity=".65" /></>;
    case 8: // compounding curve
      return <><path d="M16 122C62 118 92 104 112 76c16-22 30-36 54-42" {...common} /><path d="M16 122h150" {...common} opacity=".5" /></>;
    case 9: // sunrise
      return <><path d="M34 112a56 56 0 0 1 112 0" {...common} /><path d="M90 34v18M42 52l12 12M138 52l-12 12M20 124h140" {...common} /></>;
    default: // two paths / freedom
      return <><path d="M90 126V72M90 72C70 52 48 48 26 58M90 72c20-20 42-24 64-14" {...common} /><circle cx="90" cy="48" r="12" fill={color} /></>;
  }
};

export const BookCover = ({ book, className = '' }: { book: Book; className?: string }) => {
  const [from, to, accent] = palettes[book.id] || palettes[1];
  return (
    <div
      role="img"
      aria-label={`جلد طراحی‌شده دیباچه برای ${book.title}`}
      className={`relative overflow-hidden text-white ${className}`}
      style={{ background: `linear-gradient(155deg, ${from}, ${to})` }}
    >
      <div className="absolute inset-y-0 right-0 w-[7%] bg-black/25" />
      <div className="absolute inset-y-0 right-[7%] w-px bg-white/25" />
      <svg viewBox="0 0 180 156" className="absolute inset-x-0 top-[4%] h-[58%] w-full" aria-hidden="true">
        <Motif id={book.id} color={accent} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 p-[9%] pt-0 text-right">
        <div className="text-[clamp(10px,1.35vw,17px)] font-black leading-snug line-clamp-3 drop-shadow">{book.title}</div>
        <div className="mt-1 text-[clamp(7px,.8vw,10px)] font-bold text-white/80 line-clamp-1">{book.author}</div>
        <div className="mt-1 text-[7px] font-black tracking-wide text-white/60">خلاصه دیباچه</div>
      </div>
    </div>
  );
};
