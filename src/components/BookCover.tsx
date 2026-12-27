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
  11: ['#042f2e', '#0f766e', '#5eead4'],
  12: ['#052e16', '#15803d', '#fde68a'],
  13: ['#451a03', '#b45309', '#fcd34d'],
  14: ['#500724', '#be185d', '#fda4af'],
  15: ['#083344', '#0891b2', '#a5f3fc'],
  16: ['#2e1065', '#7c3aed', '#c4b5fd'],
  17: ['#1e1b4b', '#4f46e5', '#fde68a'],
  18: ['#1a2e05', '#65a30d', '#d9f99d'],
  19: ['#450a0a', '#991b1b', '#fca5a5'],
  20: ['#172554', '#1d4ed8', '#93c5fd'],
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
    case 11: // clear lens
      return <><circle cx="82" cy="72" r="38" {...common} /><path d="M112 102l38 34M58 72h48M82 48v48" {...common} opacity=".75" /></>;
    case 12: // growing coin / behavior curve
      return <><circle cx="90" cy="78" r="42" {...common} /><path d="M58 104c22-4 34-18 42-38 6-15 14-24 28-30M90 48v60" {...common} opacity=".8" /></>;
    case 13: // two houses / assets
      return <><path d="M24 112V72l34-28 34 28v40M104 112V84l26-20 26 20v28M14 122h152" {...common} /></>;
    case 14: // connected people
      return <><circle cx="58" cy="62" r="20" {...common} /><circle cx="122" cy="62" r="20" {...common} /><path d="M78 62h24M34 122c8-26 40-26 48 0M98 122c8-26 40-26 48 0" {...common} /></>;
    case 15: // dialogue bridge
      return <><path d="M24 54h58v34H52l-18 18V54zM98 44h58v34h-30l18 18V44z" {...common} /></>;
    case 16: // human + data orbit
      return <><circle cx="90" cy="48" r="16" {...common} /><path d="M90 64v42M58 84h64M90 106l-24 28M90 106l24 28" {...common} /><ellipse cx="90" cy="82" rx="68" ry="24" {...common} opacity=".65" /></>;
    case 17: // question / spiral
      return <><path d="M90 126a48 48 0 1 1 48-48 36 36 0 1 0-36 36 24 24 0 1 1 24-24" {...common} /><circle cx="90" cy="78" r="6" fill={color} /></>;
    case 18: // priority arrow / frog abstract
      return <><circle cx="64" cy="58" r="18" {...common} /><circle cx="116" cy="58" r="18" {...common} /><path d="M38 116c20-34 84-34 104 0M58 104c18 12 46 12 64 0" {...common} /></>;
    case 19: // institutions / columns
      return <><path d="M28 48h124M42 48v64M72 48v64M108 48v64M138 48v64M24 122h132M90 24l62 24H28z" {...common} /></>;
    case 20: // leap upward
      return <><path d="M18 124h42V92h38V62h38V30h28M132 30h32v32" {...common} /></>;
    default: // two paths / freedom
      return <><path d="M90 126V72M90 72C70 52 48 48 26 58M90 72c20-20 42-24 64-14" {...common} /><circle cx="90" cy="48" r="12" fill={color} /></>;
  }
};

export const BookCover = ({ book, className = '' }: { book: Book; className?: string }) => {
  if (book.cover && /^https:\/\//.test(book.cover)) {
    return (
      <div className={`relative overflow-hidden bg-neutral-200 dark:bg-neutral-800 ${className}`}>
        <img
          src={book.cover}
          alt={`جلد ${book.title}`}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-y-0 right-0 w-[8%] bg-gradient-to-l from-black/35 via-black/10 to-white/10" aria-hidden="true" />
        <div className="absolute inset-y-0 right-[8%] w-px bg-white/30" aria-hidden="true" />
        <div className="absolute inset-0 shadow-[inset_0_0_24px_rgba(0,0,0,0.18)]" aria-hidden="true" />
      </div>
    );
  }
  const [from, to, accent] = palettes[book.id] || [
    book.accentColor || '#123a7a',
    book.accentColor || '#2563eb',
    '#bfdbfe',
  ];
  return (
    <div
      role="img"
      aria-label={`جلد طراحی‌شده دیباچه برای ${book.title}`}
      className={`relative overflow-hidden text-white [container-type:inline-size] ${className}`}
      style={{
        background: `radial-gradient(circle at 22% 12%, ${accent}55, transparent 34%), radial-gradient(circle at 88% 82%, #ffffff2e, transparent 38%), linear-gradient(155deg, ${from}, ${to})`,
      }}
    >
      {/* Fine paper-like pattern and inner frame */}
      <div
        className="absolute inset-0 opacity-[0.16]"
        style={{ backgroundImage: 'radial-gradient(circle, rgba(255,255,255,.9) .7px, transparent .8px)', backgroundSize: '11px 11px' }}
        aria-hidden="true"
      />
      <div className="absolute inset-[4.5%] rounded-[inherit] border border-white/25" aria-hidden="true" />
      <div className="absolute -left-[18%] top-[8%] h-[42%] w-[58%] rounded-full border border-white/15" aria-hidden="true" />
      <div className="absolute -left-[8%] top-[16%] h-[28%] w-[42%] rounded-full border border-white/10" aria-hidden="true" />

      {/* Spine, hinge highlight and page edge */}
      <div className="absolute inset-y-0 right-0 w-[8%] bg-gradient-to-l from-black/45 via-black/20 to-white/10" aria-hidden="true" />
      <div className="absolute inset-y-0 right-[8%] w-px bg-white/35" aria-hidden="true" />
      <div className="absolute inset-y-[3%] left-[2.5%] w-[2%] rounded-full bg-white/25 blur-[1px]" aria-hidden="true" />

      <div className="absolute right-[13%] top-[7%] flex items-center gap-1 text-[clamp(7px,4.2cqw,10px)] font-black text-white/75">
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
        خلاصه دیباچه
      </div>

      <svg viewBox="0 0 180 156" className="absolute inset-x-[7%] top-[13%] h-[49%] w-[86%] drop-shadow-[0_8px_14px_rgba(0,0,0,0.28)]" aria-hidden="true">
        <Motif id={book.id} color={accent} />
      </svg>

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 via-black/25 to-transparent px-[11%] pb-[9%] pt-[24%] text-right">
        <div className="text-[clamp(11px,8.2cqw,19px)] font-black leading-[1.55] line-clamp-3 drop-shadow">{book.title}</div>
        <div className="mt-[4%] flex items-center gap-2">
          <span className="h-px flex-1 bg-white/35" aria-hidden="true" />
          <span className="h-1.5 w-1.5 rotate-45" style={{ backgroundColor: accent }} aria-hidden="true" />
        </div>
        <div className="mt-[3%] text-[clamp(8px,5cqw,12px)] font-bold leading-5 text-white/85 line-clamp-1">{book.author}</div>
      </div>
    </div>
  );
};
