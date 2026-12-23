import { useEffect, type ReactNode } from 'react';
import { X, Check, AlertCircle, Languages } from 'lucide-react';

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#240D12]/45 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="glass-sheet animate-sheet-up w-full max-w-[480px] max-h-[88dvh] rounded-t-[28px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Indicator */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-12 h-1.5 rounded-full bg-[#6E1E2B]/25" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-1 border-b border-[#6E1E2B]/12">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#240D12] leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-sm text-[#5B3840] truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-glass btn-press min-h-11 min-w-11 rounded-2xl flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" strokeWidth={2.4} />
          </button>
        </div>

        {/* Sheet Body */}
        <div className="overflow-y-auto px-5 py-4 pb-8 space-y-4">
          {children}
        </div>
      </div>
    </div>
  );
}

export function ToastBanner({
  toast,
}: {
  toast: { message: string; type: 'success' | 'error' } | null;
}) {
  if (!toast) return null;

  const isError = toast.type === 'error';
  return (
    <div
      role="status"
      className={`animate-toast fixed top-4 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-[440px] rounded-2xl px-4 py-3.5 shadow-xl flex items-center gap-3 text-white font-semibold text-sm border border-white/25 ${
        isError
          ? 'bg-[#991B1B]/95 backdrop-blur-xl'
          : 'bg-[#541622]/95 backdrop-blur-xl'
      }`}
    >
      <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
        {isError ? (
          <AlertCircle className="w-4 h-4" strokeWidth={2.5} />
        ) : (
          <Check className="w-4 h-4" strokeWidth={2.8} />
        )}
      </span>
      <span className="leading-snug">{toast.message}</span>
    </div>
  );
}

const COVER_PALETTES = [
  'from-[#7D2232] via-[#5F1724] to-[#3B0C15]',
  'from-[#6B2D3F] via-[#4D1D2B] to-[#30101A]',
  'from-[#8F353C] via-[#6E2329] to-[#461317]',
  'from-[#7A3E36] via-[#592923] to-[#381612]',
  'from-[#5E233A] via-[#431628] to-[#290B17]',
  'from-[#82442D] via-[#602F1E] to-[#3D1C11]',
];

function getPaletteIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % COVER_PALETTES.length;
}

export function BookCover({
  title,
  author,
  size = 'sm',
}: {
  title: string;
  author: string;
  size?: 'sm' | 'shelf';
}) {
  const gradient = COVER_PALETTES[getPaletteIndex(title + author)];

  if (size === 'shelf') {
    return (
      <div
        className={`relative w-full aspect-[3/4] rounded-2xl bg-gradient-to-br ${gradient} p-3.5 flex flex-col justify-between text-white overflow-hidden shadow-md border border-white/20`}
      >
        {/* Book Spine & Glass Specular Sheen */}
        <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/30 via-white/15 to-transparent" />
        <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full bg-white/10 blur-xl" />

        <div className="relative pl-2">
          <p className="font-brand font-bold text-base leading-snug line-clamp-3 drop-shadow-sm">
            {title}
          </p>
        </div>
        <div className="relative pl-2 pt-2 border-t border-white/20">
          <p className="text-xs text-white/90 font-medium line-clamp-1">
            {author}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-14 h-20 rounded-xl bg-gradient-to-br ${gradient} p-2 flex flex-col justify-between text-white shrink-0 overflow-hidden shadow-md border border-white/25`}
    >
      <div className="absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/30 via-white/15 to-transparent" />
      <span className="relative pl-1 font-brand font-bold text-xs leading-tight line-clamp-3">
        {title}
      </span>
      <span className="relative pl-1 h-0.5 w-6 bg-amber-300/70 rounded-full" />
    </div>
  );
}

export function TranslationFields({
  isTranslation,
  onToggle,
  originalTitle,
  onOriginalTitleChange,
  originalAuthor,
  onOriginalAuthorChange,
}: {
  isTranslation: boolean;
  onToggle: (next: boolean) => void;
  originalTitle: string;
  onOriginalTitleChange: (val: string) => void;
  originalAuthor: string;
  onOriginalAuthorChange: (val: string) => void;
}) {
  return (
    <div className="space-y-3">
      <label className="glass-card rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer">
        <input
          type="checkbox"
          className="w-5 h-5 accent-[#6E1E2B]"
          checked={isTranslation}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <Languages className="w-5 h-5 text-[#6E1E2B] shrink-0" />
        <span className="text-sm font-bold text-[#240D12]">
          This is a translated book
        </span>
      </label>

      {isTranslation && (
        <div className="glass-card animate-card-enter rounded-2xl p-3.5 space-y-3 border-[#6E1E2B]/20">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6E1E2B]">
            Original Book Information
          </p>
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Original Title
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder="e.g. The Elephant Vanishes"
              value={originalTitle}
              onChange={(e) => onOriginalTitleChange(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Original Author
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder="e.g. Haruki Murakami"
              value={originalAuthor}
              onChange={(e) => onOriginalAuthorChange(e.target.value)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function OriginalBookMeta({
  isTranslation,
  originalTitle,
  originalAuthor,
}: {
  isTranslation?: boolean;
  originalTitle?: string | null;
  originalAuthor?: string | null;
}) {
  if (!isTranslation) return null;

  return (
    <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-[#6E1E2B]/8 border border-[#6E1E2B]/15 px-2.5 py-1 text-xs">
      <span className="inline-flex items-center gap-1 font-bold text-[#6E1E2B]">
        <Languages className="w-3.5 h-3.5" />
        Translation
      </span>
      {(originalTitle || originalAuthor) && (
        <span className="text-[#5B3840] font-medium">
          · {originalTitle || 'Unknown title'}
          {originalAuthor ? ` by ${originalAuthor}` : ''}
        </span>
      )}
    </div>
  );
}