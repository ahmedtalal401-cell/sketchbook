import { memo } from 'react';
import { Layers, Maximize2, Pencil, Plus, Sticker, Trash2 } from 'lucide-react';
import type { PaperTone, SketchPage, StickerItem } from '../types/sketchbook';
import { CREAM_PAPER_TEXTURE } from '../data/seedSketchbook';
import {
  BLEND_MODE_OPTIONS,
  getBlendRenderProps,
  getPaperBaseBg,
} from '../utils/bookMath';
import { StickerLayer, type HoloLightState } from './StickerLayer';

interface PageContentProps {
  page: SketchPage | null;
  pageNumber: number | null;
  side: 'left' | 'right';
  paperTone: PaperTone;
  bookTitle: string;
  bookOwner: string;
  bookYear: string;
  isFrontEndpaper?: boolean;
  isBackEndpaper?: boolean;
  interactive?: boolean;
  isSingleMobileView?: boolean;
  selectedStickerId?: string | null;
  holoState?: HoloLightState;
  onSelectSticker?: (id: string | null) => void;
  onAddStickerToPage?: (page: SketchPage) => void;
  onUpdatePageSticker?: (pageId: string, stickerId: string, patch: Partial<StickerItem>) => void;
  onDeletePageSticker?: (pageId: string, stickerId: string) => void;
  onAddSketchToPage?: (side: 'left' | 'right') => void;
  onEditPage?: (page: SketchPage) => void;
  onInspectPage?: (page: SketchPage) => void;
  onDeletePage?: (page: SketchPage) => void;
  onCycleBlendMode?: (page: SketchPage) => void;
}

export const PageContent = memo(function PageContent({
  page,
  pageNumber,
  side,
  paperTone,
  bookTitle,
  bookOwner,
  bookYear,
  isFrontEndpaper,
  isBackEndpaper,
  interactive = true,
  isSingleMobileView = false,
  selectedStickerId = null,
  holoState,
  onSelectSticker,
  onAddStickerToPage,
  onUpdatePageSticker,
  onDeletePageSticker,
  onAddSketchToPage,
  onEditPage,
  onInspectPage,
  onDeletePage,
  onCycleBlendMode,
}: PageContentProps) {
  const baseBg = getPaperBaseBg(paperTone);

  // Inside black hardcover front endpaper (authentic pastedown!)
  if (isFrontEndpaper && side === 'left') {
    return (
      <div
        className="page-contain relative flex h-full w-full flex-col justify-between overflow-hidden p-7 md:p-10"
        style={{
          backgroundColor: '#1b1a18',
          backgroundImage:
            'radial-gradient(circle at 25% 25%, rgba(255,255,255,0.03), transparent 70%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0) 14%, rgba(0,0,0,0) 80%, rgba(0,0,0,0.52) 100%)',
          }}
        />
        <div />
        <div className="relative z-10 max-w-[220px] space-y-1.5 text-stone-500/80">
          <div className="font-serif text-sm tracking-[0.06em]">{bookTitle}</div>
          <div className="font-mono text-[10px] tracking-[0.08em] text-stone-500/60 tabular-nums">
            148 × 210 mm · Sewn Linen Binding
          </div>
          <div className="font-serif text-xs italic text-stone-500/55 pt-1">
            Ex libris — {bookOwner}
          </div>
        </div>
      </div>
    );
  }

  // Empty back side endpaper or trailing blank leaf
  if (!page) {
    return (
      <div
        className="page-contain group relative flex h-full w-full flex-col items-center justify-center overflow-hidden"
        style={{ backgroundColor: isBackEndpaper ? '#1b1a18' : baseBg }}
      >
        {!isBackEndpaper && <PaperTextureOverlay side={side} guide="blank" />}
        {!isBackEndpaper && interactive && onAddSketchToPage && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onAddSketchToPage(side);
            }}
            className="page-touch-actions relative z-10 flex items-center gap-1.5 rounded-full border border-stone-400/40 bg-stone-50/80 px-4 py-2 text-xs font-medium text-stone-600 opacity-0 backdrop-blur-sm transition-opacity duration-200 hover:border-stone-700 hover:text-stone-900 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>Place a sketch</span>
          </button>
        )}
      </div>
    );
  }

  // Title / Dedication colophon page (Page 1)
  if (page.kind === 'title') {
    return (
      <div
        className="page-contain relative flex h-full w-full flex-col justify-between overflow-hidden px-[12%] py-[13%]"
        style={{ backgroundColor: baseBg }}
      >
        <PaperTextureOverlay side={side} guide="blank" />

        <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-stone-400 tabular-nums">
          <span>{bookYear}</span>
          <span>No. 01</span>
        </div>

        <div className="relative z-10 space-y-5 text-center">
          <p className="font-serif text-xs uppercase tracking-[0.22em] text-stone-500">
            {bookOwner}
          </p>
          <h2 className="font-serif text-[clamp(1.55rem,2.6vw,2.5rem)] font-medium tracking-tight text-stone-900 leading-[1.15]">
            {page.title || bookTitle}
          </h2>
          <div className="mx-auto h-px w-10 bg-stone-400/50" />
          <p className="mx-auto max-w-[26ch] font-serif text-[clamp(0.88rem,1.1vw,1.05rem)] italic leading-relaxed text-stone-600">
            {page.note ||
              'Real-world scans gathered into a quiet digital volume.'}
          </p>
        </div>

        <div className="relative z-10 text-center">
          <p className="font-mono text-[10px] tracking-[0.06em] text-stone-400">
            {page.medium || '200gsm Cold-Pressed Cotton Rag'}
          </p>
        </div>

        <StickerLayer
          stickers={page.stickers || []}
          interactive={interactive}
          selectedStickerId={selectedStickerId}
          holoState={holoState}
          onSelectSticker={onSelectSticker}
          onUpdateSticker={(id, patch) => onUpdatePageSticker?.(page.id, id, patch)}
          onDeleteSticker={(id) => onDeletePageSticker?.(page.id, id)}
        />
      </div>
    );
  }

  // Panoramic Double-Page Spread Half (or crisp full-fit on single-page phone view)
  if (
    (page.kind === 'panoramic-left' || page.kind === 'panoramic-right') &&
    page.imageUrl
  ) {
    const isLeft = page.kind === 'panoramic-left';
    const scan = page.scan;
    const blend = getBlendRenderProps(
      scan.blendMode,
      scan.brightness,
      scan.contrast,
      scan.saturation
    );
    const clipCss = `inset(${scan.cropInset.top}% ${scan.cropInset.right}% ${scan.cropInset.bottom}% ${scan.cropInset.left}%)`;

    return (
      <div
        className="page-contain group relative flex h-full w-full flex-col overflow-hidden"
        style={{ backgroundColor: baseBg }}
      >
        <PaperTextureOverlay side={side} guide="blank" />

        {/* Double-spread seamless seam OR nicely centered single view on mobile phones */}
        {isSingleMobileView ? (
          <div className="pointer-events-none absolute inset-x-[6%] inset-y-[9%] z-[2] flex items-center justify-center overflow-hidden">
            <img
              src={page.imageUrl}
              alt={page.title || 'Panoramic sketch spread'}
              referrerPolicy="no-referrer"
              decoding="async"
              draggable={false}
              onDoubleClick={() => interactive && onInspectPage?.(page)}
              className="pointer-events-auto max-h-full max-w-full cursor-zoom-in object-contain"
              style={{
                mixBlendMode: blend.mixBlendMode,
                filter: blend.filter,
                opacity: blend.imageOpacity,
                clipPath: clipCss,
                transform: `rotate(${scan.rotation}deg)`,
              }}
            />
          </div>
        ) : (
          <div
            className="pointer-events-none absolute inset-y-[7%] z-[2] overflow-hidden"
            style={{
              left: isLeft ? '6%' : '0',
              right: isLeft ? '0' : '6%',
            }}
          >
            <div
              className="relative h-full w-[200%]"
              style={{
                left: isLeft ? '0' : '-100%',
              }}
            >
              <img
                src={page.imageUrl}
                alt={page.title || 'Panoramic sketch spread'}
                referrerPolicy="no-referrer"
                decoding="async"
                draggable={false}
                onDoubleClick={() => interactive && onInspectPage?.(page)}
                className="pointer-events-auto h-full w-full cursor-zoom-in object-contain"
                style={{
                  mixBlendMode: blend.mixBlendMode,
                  filter: blend.filter,
                  opacity: blend.imageOpacity,
                  clipPath: clipCss,
                  transform: `translate(${scan.offsetX}%, ${scan.offsetY}%) scale(${scan.scale}) rotate(${scan.rotation}deg)`,
                }}
              />
            </div>
          </div>
        )}

        {/* Cotton rag tooth overlay ABOVE blended pigment so paper texture peeks through */}
        {blend.grainOverlayOpacity > 0 && (
          <img
            src={CREAM_PAPER_TEXTURE}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            decoding="async"
            draggable={false}
            className="pointer-events-none absolute inset-0 z-[3] h-full w-full object-cover mix-blend-multiply"
            style={{ opacity: blend.grainOverlayOpacity }}
          />
        )}

        <GutterCurveShadow side={side} />

        <PageMarginalia
          side={side}
          page={page}
          pageNumber={pageNumber}
          showDetails={isSingleMobileView || !isLeft}
        />

        {interactive && (
          <PageHoverActions
            side={side}
            page={page}
            blendMode={blend.canonical}
            onEditPage={onEditPage}
            onInspectPage={onInspectPage}
            onDeletePage={onDeletePage}
            onCycleBlendMode={onCycleBlendMode}
            onAddStickerToPage={onAddStickerToPage}
          />
        )}

        <StickerLayer
          stickers={page.stickers || []}
          interactive={interactive}
          selectedStickerId={selectedStickerId}
          holoState={holoState}
          onSelectSticker={onSelectSticker}
          onUpdateSticker={(id, patch) => onUpdatePageSticker?.(page.id, id, patch)}
          onDeleteSticker={(id) => onDeletePageSticker?.(page.id, id)}
        />
      </div>
    );
  }

  // Blank Analog Page inviting the user to scan/drop a drawing
  if (page.kind === 'blank' || !page.imageUrl) {
    return (
      <div
        className="page-contain group relative flex h-full w-full flex-col justify-between overflow-hidden p-[10%]"
        style={{ backgroundColor: baseBg }}
      >
        <PaperTextureOverlay side={side} guide={page.pageGuide || 'blank'} />

        <div className="relative z-10 flex flex-1 flex-col items-center justify-center">
          {interactive && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onEditPage?.(page);
              }}
              className="flex flex-col items-center gap-2.5 rounded-xl px-5 py-4 text-stone-400 transition-colors duration-200 hover:bg-stone-900/[0.03] hover:text-stone-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/30"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-dashed border-stone-400/55">
                <Plus className="h-4 w-4" strokeWidth={1.6} />
              </div>
              <span className="font-serif text-sm italic">Add a scanned sketch</span>
            </button>
          )}
        </div>

        <PageMarginalia side={side} page={page} pageNumber={pageNumber} showDetails={false} />

        {interactive && (onDeletePage || onAddStickerToPage) && (
          <div
            className={`page-touch-actions absolute top-3 ${
              side === 'left' ? 'left-3' : 'right-3'
            } z-20 flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100`}
          >
            {onAddStickerToPage && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onAddStickerToPage(page);
                }}
                aria-label="Add sticker to page"
                title="Add sticker"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-900/5 text-stone-500 backdrop-blur-sm transition-colors hover:bg-stone-900/10 hover:text-stone-900 cursor-pointer"
              >
                <Sticker className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
            )}
            {onDeletePage && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeletePage(page);
                }}
                aria-label="Remove blank page"
                title="Remove page"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-900/5 text-stone-500 backdrop-blur-sm transition-colors hover:bg-red-900/10 hover:text-red-700 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
            )}
          </div>
        )}

        <StickerLayer
          stickers={page.stickers || []}
          interactive={interactive}
          selectedStickerId={selectedStickerId}
          holoState={holoState}
          onSelectSticker={onSelectSticker}
          onUpdateSticker={(id, patch) => onUpdatePageSticker?.(page.id, id, patch)}
          onDeleteSticker={(id) => onDeletePageSticker?.(page.id, id)}
        />
      </div>
    );
  }

  // Standard Single-Page Scanned Sketch with real paper tooth fusion
  const scan = page.scan;
  const blend = getBlendRenderProps(
    scan.blendMode,
    scan.brightness,
    scan.contrast,
    scan.saturation
  );
  const isMounted = blend.canonical === 'mounted';
  const clipCss = `inset(${scan.cropInset.top}% ${scan.cropInset.right}% ${scan.cropInset.bottom}% ${scan.cropInset.left}%)`;

  return (
    <div
      className="page-contain group relative flex h-full w-full flex-col justify-between overflow-hidden"
      style={{ backgroundColor: baseBg }}
    >
      <PaperTextureOverlay side={side} guide={page.pageGuide || 'blank'} />

      {/* Artwork frame with seamless paper blending OR mounted washi-taped print */}
      <div className="relative z-[2] flex flex-1 items-center justify-center px-[8.5%] pt-[8%] pb-[13%]">
        <div
          className={`relative flex h-full w-full items-center justify-center ${
            isMounted ? 'bg-white/95 p-2 shadow-[0_6px_22px_-8px_rgba(32,26,18,0.28)]' : ''
          }`}
        >
          {scan.tape && (
            <>
              <div
                aria-hidden="true"
                className="washi-tape pointer-events-none absolute -top-2.5 -left-4 z-20 h-[14px] w-[52px] -rotate-[28deg]"
              />
              <div
                aria-hidden="true"
                className="washi-tape pointer-events-none absolute -top-2.5 -right-4 z-20 h-[14px] w-[52px] rotate-[26deg]"
              />
            </>
          )}

          <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
            <img
              src={page.imageUrl}
              alt={page.title || 'Scanned sketchbook drawing'}
              referrerPolicy="no-referrer"
              decoding="async"
              draggable={false}
              onDoubleClick={() => interactive && onInspectPage?.(page)}
              className="max-h-full max-w-full cursor-zoom-in object-contain"
              style={{
                mixBlendMode: blend.mixBlendMode,
                filter: blend.filter,
                opacity: blend.imageOpacity,
                clipPath: clipCss,
                transform: `translate(${scan.offsetX}%, ${scan.offsetY}%) scale(${scan.scale}) rotate(${scan.rotation}deg)`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Cotton rag grain pass RIGHT OVER blended ink/graphite/wash for analog tooth */}
      {blend.grainOverlayOpacity > 0 && (
        <img
          src={CREAM_PAPER_TEXTURE}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          className="pointer-events-none absolute inset-0 z-[3] h-full w-full object-cover mix-blend-multiply"
          style={{ opacity: blend.grainOverlayOpacity }}
        />
      )}

      <GutterCurveShadow side={side} />

      <PageMarginalia side={side} page={page} pageNumber={pageNumber} showDetails />

      {interactive && (
        <PageHoverActions
          side={side}
          page={page}
          blendMode={blend.canonical}
          onEditPage={onEditPage}
          onInspectPage={onInspectPage}
          onDeletePage={onDeletePage}
          onCycleBlendMode={onCycleBlendMode}
          onAddStickerToPage={onAddStickerToPage}
        />
      )}

      <StickerLayer
        stickers={page.stickers || []}
        interactive={interactive}
        selectedStickerId={selectedStickerId}
        holoState={holoState}
        onSelectSticker={onSelectSticker}
        onUpdateSticker={(id, patch) => onUpdatePageSticker?.(page.id, id, patch)}
        onDeleteSticker={(id) => onDeletePageSticker?.(page.id, id)}
      />
    </div>
  );
});

function PaperTextureOverlay({
  side,
  guide,
}: {
  side: 'left' | 'right';
  guide: 'blank' | 'dots' | 'ruled';
}) {
  return (
    <>
      <img
        src={CREAM_PAPER_TEXTURE}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        decoding="async"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 mix-blend-multiply"
      />
      {guide === 'dots' && (
        <div
          aria-hidden="true"
          className="paper-dots pointer-events-none absolute inset-y-[9%] inset-x-[10%]"
        />
      )}
      {guide === 'ruled' && (
        <div
          aria-hidden="true"
          className="paper-ruled pointer-events-none absolute inset-y-[11%] inset-x-[10%]"
        />
      )}
      <GutterCurveShadow side={side} />
    </>
  );
}

function GutterCurveShadow({ side }: { side: 'left' | 'right' }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[4]"
      style={{
        background:
          side === 'left'
            ? 'linear-gradient(90deg, rgba(0,0,0,0.03) 0%, rgba(255,255,255,0.06) 14%, rgba(0,0,0,0) 76%, rgba(30,24,18,0.12) 94%, rgba(24,19,14,0.28) 100%)'
            : 'linear-gradient(90deg, rgba(24,19,14,0.26) 0%, rgba(30,24,18,0.1) 6%, rgba(0,0,0,0) 24%, rgba(255,255,255,0.05) 86%, rgba(0,0,0,0.04) 100%)',
      }}
    />
  );
}

function PageMarginalia({
  side,
  page,
  pageNumber,
  showDetails,
}: {
  side: 'left' | 'right';
  page: SketchPage;
  pageNumber: number | null;
  showDetails: boolean;
}) {
  const details = [page.title, page.medium, page.date].filter(Boolean);

  return (
    <div
      className={`pointer-events-none absolute bottom-3 left-[7%] right-[7%] z-10 flex items-baseline justify-between gap-2.5 ${
        side === 'left' ? 'flex-row' : 'flex-row-reverse'
      }`}
    >
      <span className="font-mono text-[10px] tracking-[0.06em] text-stone-400/90 tabular-nums shrink-0">
        {pageNumber ? String(pageNumber).padStart(2, '0') : ''}
      </span>

      {showDetails && details.length > 0 && (
        <div
          className={`flex min-w-0 items-baseline gap-1.5 text-[11px] text-stone-500/90 ${
            side === 'left' ? 'justify-end text-right' : 'justify-start text-left'
          }`}
        >
          {page.title && (
            <span className="truncate font-serif text-[12.5px] italic text-stone-700">
              {page.title}
            </span>
          )}
          {page.medium && (
            <>
              <span aria-hidden="true" className="hidden md:inline text-stone-400">
                ·
              </span>
              <span className="hidden md:inline truncate text-[10.5px] text-stone-500">
                {page.medium}
              </span>
            </>
          )}
          {page.date && (
            <>
              <span aria-hidden="true" className="hidden lg:inline text-stone-400">
                ·
              </span>
              <span className="hidden lg:inline font-mono text-[9.5px] text-stone-400 tabular-nums whitespace-nowrap shrink-0">
                {page.date}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PageHoverActions({
  side,
  page,
  blendMode,
  onEditPage,
  onInspectPage,
  onDeletePage,
  onCycleBlendMode,
  onAddStickerToPage,
}: {
  side: 'left' | 'right';
  page: SketchPage;
  blendMode: string;
  onEditPage?: (page: SketchPage) => void;
  onInspectPage?: (page: SketchPage) => void;
  onDeletePage?: (page: SketchPage) => void;
  onCycleBlendMode?: (page: SketchPage) => void;
  onAddStickerToPage?: (page: SketchPage) => void;
}) {
  const modeMeta = BLEND_MODE_OPTIONS.find((m) => m.value === blendMode);

  return (
    <div
      className={`page-touch-actions absolute top-2.5 md:top-3.5 ${
        side === 'left' ? 'left-2.5 md:left-3.5' : 'right-2.5 md:right-3.5'
      } z-20 flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100`}
    >
      {onAddStickerToPage && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onAddStickerToPage(page);
          }}
          title="Add sticker to page"
          aria-label="Add sticker to page"
          className="flex h-8 w-8 md:h-7 md:w-7 items-center justify-center rounded-full bg-stone-50/88 text-stone-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-stone-950 cursor-pointer"
        >
          <Sticker className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      )}
      {page.imageUrl && onCycleBlendMode && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onCycleBlendMode(page);
          }}
          title={`Paper blend: ${modeMeta?.label ?? 'Ink'} (click to switch)`}
          aria-label={`Cycle paper blending mode, current ${modeMeta?.label ?? 'Ink'}`}
          className="flex h-8 md:h-7 items-center gap-1 rounded-full bg-stone-50/88 px-2.5 text-[10.5px] font-medium text-stone-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-stone-950 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="h-3 w-3" strokeWidth={1.8} />
          <span>{modeMeta?.shortLabel ?? 'Ink'}</span>
        </button>
      )}
      {page.imageUrl && onInspectPage && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onInspectPage(page);
          }}
          title="Inspect drawing"
          aria-label="Inspect drawing full screen"
          className="flex h-8 w-8 md:h-7 md:w-7 items-center justify-center rounded-full bg-stone-50/88 text-stone-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-stone-950 cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>
      )}
      {onEditPage && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onEditPage(page);
          }}
          title="Adjust scan & notes"
          aria-label="Adjust scan and notes"
          className="flex h-8 w-8 md:h-7 md:w-7 items-center justify-center rounded-full bg-stone-50/88 text-stone-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-stone-950 cursor-pointer"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>
      )}
      {onDeletePage && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onDeletePage(page);
          }}
          title="Remove page"
          aria-label="Remove page"
          className="flex h-8 w-8 md:h-7 md:w-7 items-center justify-center rounded-full bg-stone-50/88 text-stone-600 shadow-sm backdrop-blur-sm transition-colors hover:bg-red-50 hover:text-red-700 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>
      )}
    </div>
  );
}
