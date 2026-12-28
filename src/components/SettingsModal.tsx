import { useRef, useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import type {
  BookSettings,
  EmbossFont,
  EmbossMode,
  FoilStyle,
  PaperTone,
  RibbonColor,
} from '../types/sketchbook';
import { COVER_LEATHER_TEXTURE } from '../data/seedSketchbook';
import { getPaperBaseBg, getRibbonHex } from '../utils/bookMath';
import { getBorderFoilColor, getCoverFontClass, getCoverStampClass } from './ClosedBook';

interface SettingsModalProps {
  isOpen: boolean;
  settings: BookSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<BookSettings>) => void;
  onExport: () => void;
  onImportFile: (file: File) => void;
  onResetSample: () => void;
}

const FOIL_OPTIONS: ReadonlyArray<{ value: FoilStyle; label: string; swatch: string }> = [
  { value: 'blind', label: 'Blind', swatch: '#2b2926' },
  { value: 'silver', label: 'Silver', swatch: '#cecbc4' },
  { value: 'gold', label: 'Gold', swatch: '#d2b476' },
  { value: 'rose', label: 'Rose', swatch: '#cfa093' },
  {
    value: 'holo',
    label: 'Holo',
    swatch: 'linear-gradient(125deg, #f9a8d4, #fde68a, #6ee7b7, #93c5fd, #c4b5fd)',
  },
];

export function SettingsModal({
  isOpen,
  settings,
  onClose,
  onUpdateSettings,
  onExport,
  onImportFile,
  onResetSample,
}: SettingsModalProps) {
  const importRef = useRef<HTMLInputElement | null>(null);
  const [holoTilt, setHoloTilt] = useState({ px: 50, py: 40 });

  if (!isOpen) return null;

  const embossMode: EmbossMode = settings.embossMode || 'debossed';
  const embossFont: EmbossFont = settings.embossFont || 'serif';
  const stampClass = getCoverStampClass(settings.foilStyle, embossMode);
  const fontClass = getCoverFontClass(embossFont);
  const borderColor = getBorderFoilColor(settings.foilStyle);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/55 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Cover embossing and paper settings"
      onClick={onClose}
    >
      <div
        className="subtle-scroll max-h-[92dvh] w-full max-w-[490px] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#f7f5f0] p-6 text-stone-900 shadow-2xl dark:bg-[#1b1a18] dark:text-stone-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-serif text-2xl font-medium tracking-tight">Emboss & Cover</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Stamp any name, title, or note directly onto your black leather cover.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-900/5 hover:text-stone-900 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>

        <div className="space-y-5">
          {/* Live Black Leather Embossing Preview (tilt with mouse or finger to preview Holo foil!) */}
          <div
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const px = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
              const py = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
              setHoloTilt({ px, py });
            }}
            className="relative mx-auto flex h-44 w-full max-w-[320px] flex-col items-center justify-between overflow-hidden rounded-lg px-6 py-5 text-center shadow-lg transition-transform duration-150 ease-out"
            style={{
              backgroundColor: '#131312',
              backgroundImage: `url(${COVER_LEATHER_TEXTURE})`,
              backgroundSize: '260px auto',
              transform: `perspective(700px) rotateX(${((50 - holoTilt.py) * 0.22).toFixed(1)}deg) rotateY(${((holoTilt.px - 50) * 0.26).toFixed(1)}deg)`,
              boxShadow:
                '0 14px 28px -12px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.14)',
              '--holo-x': `${holoTilt.px.toFixed(1)}%`,
              '--holo-y': `${holoTilt.py.toFixed(1)}%`,
              '--holo-bg-x': `${(18 + holoTilt.px * 0.64).toFixed(1)}%`,
              '--holo-bg-y': `${(18 + holoTilt.py * 0.64).toFixed(1)}%`,
              '--holo-angle': `${Math.round(92 + (holoTilt.px - 50) * 1.15)}deg`,
              '--holo-hyp': Math.min(
                1,
                Math.max(0.28, Math.hypot((holoTilt.px - 50) / 50, (holoTilt.py - 50) / 50) * 0.95)
              ).toFixed(3),
            } as React.CSSProperties}
          >
            {settings.foilStyle === 'holo' && (
              <div
                aria-hidden="true"
                className="cover-holo-sheen pointer-events-none absolute inset-0"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-black/50"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3 rounded-[2px]"
              style={{ border: `1px solid ${borderColor}` }}
            />
            <span className={`relative z-10 ${fontClass} text-[10px] tracking-[0.26em] uppercase ${stampClass}`}>
              {settings.owner || 'Your Name'}
            </span>
            <div className="relative z-10 space-y-1">
              <div className={`${fontClass} text-2xl font-medium tracking-[0.04em] leading-tight ${stampClass}`}>
                {settings.title || 'Sketchbook'}
              </div>
              {settings.subtitle && (
                <div className={`${fontClass} text-xs italic tracking-[0.08em] ${stampClass} opacity-90`}>
                  {settings.subtitle}
                </div>
              )}
              {settings.embossNote && (
                <div className={`${fontClass} text-[10.5px] tracking-[0.1em] ${stampClass} opacity-85`}>
                  {settings.embossNote}
                </div>
              )}
            </div>
            <span className={`relative z-10 font-mono text-[9px] tracking-[0.16em] ${stampClass} opacity-75`}>
              A5 · {settings.year}
            </span>
          </div>

          {/* Embossed Text Inputs */}
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                Your name / imprint (top of cover)
              </label>
              <input
                type="text"
                placeholder="e.g. AHMAD TALAL"
                value={settings.owner}
                onChange={(e) => onUpdateSettings({ owner: e.target.value })}
                className="w-full rounded-lg border border-stone-900/12 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                Main cover title
              </label>
              <input
                type="text"
                placeholder="Sketchbook"
                value={settings.title}
                onChange={(e) => onUpdateSettings({ title: e.target.value })}
                className="w-full rounded-lg border border-stone-900/12 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                  Volume / subtitle
                </label>
                <input
                  type="text"
                  placeholder="Volume I"
                  value={settings.subtitle}
                  onChange={(e) => onUpdateSettings({ subtitle: e.target.value })}
                  className="w-full rounded-lg border border-stone-900/12 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                  Year
                </label>
                <input
                  type="text"
                  value={settings.year}
                  onChange={(e) => onUpdateSettings({ year: e.target.value })}
                  className="w-full rounded-lg border border-stone-900/12 bg-white px-3 py-2 font-mono text-xs text-stone-900 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                Extra embossed line (optional)
              </label>
              <input
                type="text"
                placeholder="Initials, quote, or city…"
                value={settings.embossNote || ''}
                onChange={(e) => onUpdateSettings({ embossNote: e.target.value })}
                className="w-full rounded-lg border border-stone-900/12 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100"
              />
            </div>
          </div>

          {/* Relief Mode (Debossed vs Raised Embossed) & Font */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Relief depth
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-stone-900/[0.06] p-1 dark:bg-white/[0.07]">
                {(['debossed', 'embossed'] as EmbossMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateSettings({ embossMode: mode })}
                    className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      embossMode === mode
                        ? 'bg-white text-stone-900 shadow-sm dark:bg-stone-200 dark:text-stone-950'
                        : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                    }`}
                  >
                    {mode === 'debossed' ? 'Pressed In' : 'Raised'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Lettering font
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-stone-900/[0.06] p-1 dark:bg-white/[0.07]">
                {(['serif', 'mono', 'sans'] as EmbossFont[]).map((font) => (
                  <button
                    key={font}
                    type="button"
                    onClick={() => onUpdateSettings({ embossFont: font })}
                    className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      embossFont === font
                        ? 'bg-white text-stone-900 shadow-sm dark:bg-stone-200 dark:text-stone-950'
                        : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                    }`}
                  >
                    {font}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Foil finish */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Stamping foil
            </span>
            <div className="grid grid-cols-5 gap-1.5">
              {FOIL_OPTIONS.map((opt) => {
                const selected = settings.foilStyle === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ foilStyle: opt.value })}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border py-2 text-[11px] transition-colors cursor-pointer ${
                      selected
                        ? 'border-stone-900 bg-white font-medium text-stone-900 dark:border-stone-100 dark:bg-stone-800 dark:text-stone-100'
                        : 'border-stone-900/10 text-stone-600 hover:border-stone-900/30 dark:border-white/10 dark:text-stone-400'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-black/15 shadow-inner"
                      style={{ background: opt.swatch }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ribbon Bookmark Silk Color */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Silk ribbon bookmark
            </span>
            <div className="grid grid-cols-4 gap-2">
              {(['oxblood', 'forest', 'navy', 'charcoal'] as RibbonColor[]).map((color) => {
                const hex = getRibbonHex(color);
                const selected = settings.ribbonColor === color;
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => onUpdateSettings({ ribbonColor: color })}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border py-2.5 text-[11px] capitalize transition-colors cursor-pointer ${
                      selected
                        ? 'border-stone-900 bg-white font-medium text-stone-900 dark:border-stone-100 dark:bg-stone-800 dark:text-stone-100'
                        : 'border-stone-900/10 text-stone-600 hover:border-stone-900/30 dark:border-white/10 dark:text-stone-400'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full shadow-inner"
                      style={{ backgroundColor: hex.main }}
                    />
                    <span>{color}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paper Stock Tone */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
              Cotton rag paper tone
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['cream', 'white', 'linen'] as PaperTone[]).map((tone) => {
                const selected = settings.paperTone === tone;
                return (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => onUpdateSettings({ paperTone: tone })}
                    className={`flex items-center justify-center gap-2 rounded-lg border py-2 text-xs capitalize transition-colors cursor-pointer ${
                      selected
                        ? 'border-stone-900 bg-white font-medium text-stone-900 dark:border-stone-100 dark:bg-stone-800 dark:text-stone-100'
                        : 'border-stone-900/10 text-stone-600 hover:border-stone-900/30 dark:border-white/10 dark:text-stone-400'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-stone-900/15"
                      style={{ backgroundColor: getPaperBaseBg(tone) }}
                    />
                    <span>{tone === 'white' ? 'Bright' : tone}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Local Archive Backup / Restore */}
          <div className="border-t border-stone-900/10 pt-4 dark:border-white/10">
            <span className="mb-2.5 block text-xs font-medium text-stone-600 dark:text-stone-400">
              Backup & archive
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExport}
                className="flex items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Export JSON</span>
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Import Archive</span>
              </button>
              <button
                type="button"
                onClick={onResetSample}
                className="ml-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-stone-500 transition-colors hover:bg-stone-900/5 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-white/10 dark:hover:text-stone-100 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Reset Blank</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
