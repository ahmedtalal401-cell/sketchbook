import { Bookmark, Plus, X } from 'lucide-react';
import type { BookSettings, BookSpread } from '../types/sketchbook';
import { getRibbonHex } from '../utils/bookMath';
import { PageContent } from './PageContent';

interface IndexDrawerProps {
  isOpen: boolean;
  spreads: BookSpread[];
  currentSpreadIndex: number;
  bookmarkSpreadIndex: number;
  settings: BookSettings;
  onClose: () => void;
  onSelectSpread: (spreadIndex: number) => void;
  onAddPage: () => void;
}

export function IndexDrawer({
  isOpen,
  spreads,
  currentSpreadIndex,
  bookmarkSpreadIndex,
  settings,
  onClose,
  onSelectSpread,
  onAddPage,
}: IndexDrawerProps) {
  if (!isOpen) return null;

  const ribbon = getRibbonHex(settings.ribbonColor);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/50 backdrop-blur-sm md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Sketchbook spread index"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-[980px] flex-col overflow-hidden rounded-t-2xl bg-[#f5f3ee] text-stone-900 shadow-2xl md:rounded-2xl dark:bg-[#1b1a18] dark:text-stone-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-900/10 px-6 py-4 dark:border-white/10">
          <div>
            <h2 className="font-serif text-2xl font-medium tracking-tight">Pages & Spreads</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {spreads.length} spreads · Click any spread to flip straight there
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectSpread(bookmarkSpreadIndex);
                onClose();
              }}
              className="flex items-center gap-1.5 rounded-full border border-stone-900/15 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 dark:border-white/15 dark:text-stone-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bookmark
                className="h-3.5 w-3.5"
                style={{ fill: ribbon.main, color: ribbon.main }}
              />
              <span>Ribbon</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close pages overview"
              className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-900/5 hover:text-stone-900 dark:hover:bg-white/10 dark:hover:text-stone-100 cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <div className="subtle-scroll grid grid-cols-1 gap-6 overflow-y-auto p-6 sm:grid-cols-2 lg:grid-cols-3">
          {spreads.map((spread) => {
            const isCurrent = spread.spreadIndex === currentSpreadIndex;
            const isBookmarked = spread.spreadIndex === bookmarkSpreadIndex;
            const label =
              spread.leftPageNumber && spread.rightPageNumber
                ? `pp. ${spread.leftPageNumber}–${spread.rightPageNumber}`
                : spread.leftPageNumber
                ? `p. ${spread.leftPageNumber}`
                : spread.rightPageNumber
                ? `p. ${spread.rightPageNumber}`
                : 'Endpaper';
            const titleSummary =
              spread.leftPage?.title && spread.rightPage?.title && spread.leftPage.title !== spread.rightPage.title
                ? `${spread.leftPage.title} / ${spread.rightPage.title}`
                : spread.leftPage?.title || spread.rightPage?.title || (spread.isFrontEndpaper ? 'Title sheet' : 'Open sheet');

            return (
              <button
                key={spread.spreadIndex}
                type="button"
                onClick={() => {
                  onSelectSpread(spread.spreadIndex);
                  onClose();
                }}
                className={`group flex flex-col gap-2 text-left transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 rounded-lg p-1 ${
                  isCurrent ? 'ring-1 ring-stone-900/70 dark:ring-stone-100/70' : ''
                }`}
              >
                <div className="relative grid aspect-[1.414/1] w-full grid-cols-2 overflow-hidden rounded-[3px] bg-stone-900 p-[3px] shadow-md">
                  <div className="relative h-full w-full overflow-hidden">
                    <PageContent
                      page={spread.leftPage}
                      pageNumber={spread.leftPageNumber}
                      side="left"
                      paperTone={settings.paperTone}
                      bookTitle={settings.title}
                      bookOwner={settings.owner}
                      bookYear={settings.year}
                      isFrontEndpaper={spread.isFrontEndpaper}
                      interactive={false}
                    />
                  </div>
                  <div className="relative h-full w-full overflow-hidden">
                    <PageContent
                      page={spread.rightPage}
                      pageNumber={spread.rightPageNumber}
                      side="right"
                      paperTone={settings.paperTone}
                      bookTitle={settings.title}
                      bookOwner={settings.owner}
                      bookYear={settings.year}
                      isBackEndpaper={spread.isBackEndpaper}
                      interactive={false}
                    />
                  </div>
                  {/* Tiny ribbon marker indicator */}
                  {isBookmarked && (
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-[4px] -translate-x-1/2"
                      style={{ backgroundColor: ribbon.main }}
                    />
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2 px-0.5 text-xs">
                  <span className="truncate font-serif text-sm text-stone-800 dark:text-stone-200">
                    {titleSummary}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-stone-500 shrink-0">
                    {label}
                  </span>
                </div>
              </button>
            );
          })}

          {/* Add new sketch spread tile */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddPage();
            }}
            className="flex aspect-[1.414/1] w-full flex-col items-center justify-center gap-2 rounded-[6px] border border-dashed border-stone-400/50 text-stone-500 transition-colors hover:border-stone-700 hover:bg-stone-900/[0.03] hover:text-stone-900 dark:border-stone-600 dark:text-stone-400 dark:hover:border-stone-300 dark:hover:text-stone-100 cursor-pointer"
          >
            <Plus className="h-5 w-5" strokeWidth={1.6} />
            <span className="font-serif text-sm italic">Add a sketch</span>
          </button>
        </div>
      </div>
    </div>
  );
}
