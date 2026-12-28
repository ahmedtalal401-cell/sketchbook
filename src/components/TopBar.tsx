import { BookOpen, Grid2X2, Moon, Plus, SlidersHorizontal, Sticker, Sun, Volume2, VolumeX } from 'lucide-react';
import type { StudioTheme } from '../types/sketchbook';

interface TopBarProps {
  title: string;
  isOpen: boolean;
  studioTheme: StudioTheme;
  soundMuted: boolean;
  onToggleOpen: () => void;
  onOpenIndex: () => void;
  onOpenStickers: () => void;
  onAddPage: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
}

export function TopBar({
  title,
  isOpen,
  studioTheme,
  soundMuted,
  onToggleOpen,
  onOpenIndex,
  onOpenStickers,
  onAddPage,
  onOpenSettings,
  onToggleTheme,
  onToggleSound,
}: TopBarProps) {
  return (
    <header className="safe-px safe-pt relative z-30 flex h-14 md:h-16 shrink-0 items-center justify-between gap-4 md:gap-8">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={onToggleOpen}
        className="font-serif text-xl font-medium tracking-tight text-stone-900 transition-opacity hover:opacity-70 dark:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 rounded"
        title={isOpen ? 'Close sketchbook' : 'Open sketchbook'}
      >
        {title || 'Folio'}
      </button>

      {/* Zone 2: Minimal single-line studio actions */}
      <nav className="hidden sm:flex items-center gap-5 md:gap-6 text-[13px] font-medium text-stone-600 dark:text-stone-400">
        {isOpen && (
          <>
            <button
              type="button"
              onClick={onOpenIndex}
              className="flex items-center gap-1.5 transition-colors hover:text-stone-900 dark:hover:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 rounded px-1 py-0.5"
            >
              <Grid2X2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Pages</span>
            </button>
            <button
              type="button"
              onClick={onToggleOpen}
              className="flex items-center gap-1.5 transition-colors hover:text-stone-900 dark:hover:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 rounded px-1 py-0.5"
            >
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Close Book</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onOpenStickers}
          className="flex items-center gap-1.5 transition-colors hover:text-stone-900 dark:hover:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 rounded px-1 py-0.5"
        >
          <Sticker className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Stickers</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-1.5 transition-colors hover:text-stone-900 dark:hover:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 rounded px-1 py-0.5"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Cover & Paper</span>
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundMuted ? 'Unmute page sounds' : 'Mute page sounds'}
          title={soundMuted ? 'Enable subtle page sounds' : 'Mute subtle page sounds'}
          className="flex items-center gap-1.5 transition-colors hover:text-stone-900 dark:hover:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 rounded px-1 py-0.5"
        >
          {soundMuted ? (
            <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />
          ) : (
            <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
          <span className="hidden lg:inline">{soundMuted ? 'Muted' : 'Sound'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={studioTheme === 'dark' ? 'Switch to light studio desk' : 'Switch to dark studio desk'}
          className="flex items-center gap-1.5 transition-colors hover:text-stone-900 dark:hover:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 rounded px-1 py-0.5"
        >
          {studioTheme === 'dark' ? (
            <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
          ) : (
            <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
          <span className="hidden lg:inline">{studioTheme === 'dark' ? 'Light Desk' : 'Dark Desk'}</span>
        </button>
      </nav>

      {/* Zone 3: Single primary action + mobile compact icon triggers */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {isOpen && (
          <button
            type="button"
            onClick={onOpenIndex}
            aria-label="Open pages overview"
            className="sm:hidden flex h-9 w-9 items-center justify-center rounded-full text-stone-700 hover:bg-stone-900/5 dark:text-stone-300 dark:hover:bg-white/10 cursor-pointer"
          >
            <Grid2X2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenStickers}
          aria-label="Add stickers"
          title="Add stickers"
          className="sm:hidden flex h-9 w-9 items-center justify-center rounded-full text-stone-700 hover:bg-stone-900/5 dark:text-stone-300 dark:hover:bg-white/10 cursor-pointer"
        >
          <Sticker className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundMuted ? 'Unmute page sounds' : 'Mute page sounds'}
          className="sm:hidden flex h-9 w-9 items-center justify-center rounded-full text-stone-700 hover:bg-stone-900/5 dark:text-stone-300 dark:hover:bg-white/10 cursor-pointer"
        >
          {soundMuted ? (
            <VolumeX className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <Volume2 className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Cover and paper settings"
          className="sm:hidden flex h-9 w-9 items-center justify-center rounded-full text-stone-700 hover:bg-stone-900/5 dark:text-stone-300 dark:hover:bg-white/10 cursor-pointer"
        >
          <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onAddPage}
          className="flex items-center gap-1.5 rounded-full bg-stone-900 px-3.5 sm:px-4 py-2 text-xs font-medium text-stone-50 shadow-sm transition-all duration-150 hover:bg-stone-800 active:scale-[0.98] dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Add Sketch</span>
        </button>
      </div>
    </header>
  );
}
