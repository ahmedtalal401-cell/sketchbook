import { useCallback, useState } from 'react';
import type { BookSettings, StickerItem } from '../types/sketchbook';
import { COVER_LEATHER_TEXTURE } from '../data/seedSketchbook';
import { getRibbonHex } from '../utils/bookMath';
import { StickerLayer } from './StickerLayer';

interface ClosedBookProps {
  settings: BookSettings;
  pageCount: number;
  isOpening: boolean;
  selectedStickerId: string | null;
  onSelectSticker: (id: string | null) => void;
  onUpdateCoverSticker: (id: string, patch: Partial<StickerItem>) => void;
  onDeleteCoverSticker: (id: string) => void;
  onOpen: () => void;
}

export function ClosedBook({
  settings,
  pageCount,
  isOpening,
  selectedStickerId,
  onSelectSticker,
  onUpdateCoverSticker,
  onDeleteCoverSticker,
  onOpen,
}: ClosedBookProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, lightX: 35, lightY: 28, hovered: false });
  const ribbon = getRibbonHex(settings.ribbonColor);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 11,
      ry: (x - 0.5) * 14,
      lightX: x * 100,
      lightY: y * 100,
      hovered: true,
    });
  }, []);

  const handleMouseLeave = useCallback(() => {
    setTilt({ rx: 0, ry: 0, lightX: 35, lightY: 28, hovered: false });
  }, []);

  const foilClass =
    settings.foilStyle === 'gold'
      ? 'debossed-gold'
      : settings.foilStyle === 'silver'
      ? 'debossed-silver'
      : 'debossed-blind';

  // Physical book thickness scales subtly with page count (real feel)
  const thicknessPx = Math.min(20, Math.max(12, Math.round(11 + pageCount * 0.6)));

  return (
    <div className="relative flex flex-col items-center justify-center">
      {/* Studio floor shadow floating directly beneath the closed sketchbook */}
      <div
        className={`pointer-events-none absolute -bottom-10 h-10 w-[82%] rounded-[100%] bg-stone-950/35 blur-2xl transition-all duration-500 dark:bg-black/75 ${
          tilt.hovered || isOpening ? 'opacity-50 scale-[0.98]' : 'animate-shadow-breathe'
        }`}
        style={{
          transform: isOpening
            ? 'scale(1.15) translateY(8px)'
            : `translateX(${-tilt.ry * 1.1}px) translateY(${tilt.rx * 0.4}px)`,
        }}
      />

      {/* Interactive 3D Floating Container */}
      <div
        className={`book-stage relative cursor-pointer ${
          tilt.hovered || isOpening ? '' : 'animate-book-float'
        }`}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={() => {
          if (selectedStickerId) {
            onSelectSticker(null);
            return;
          }
          onOpen();
        }}
        role="button"
        tabIndex={0}
        aria-label={`Open ${settings.title}`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
        style={{
          width: 'min(410px, 80vw, calc(64dvh / 1.414))',
          aspectRatio: '1 / 1.414',
          touchAction: 'manipulation',
        }}
      >
        <div
          className="preserve-3d relative h-full w-full transition-transform ease-out gpu-layer"
          style={{
            transitionDuration: isOpening ? '460ms' : tilt.hovered ? '120ms' : '460ms',
            transform: isOpening
              ? 'rotateY(-28deg) rotateX(4deg) translateX(14%) scale(1.04)'
              : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(0px)`,
          }}
        >
          {/* Back black leather cover board peeking behind paper block */}
          <div
            className="absolute inset-0 rounded-l-[5px] rounded-r-[7px]"
            style={{
              backgroundColor: '#0e0e0d',
              transform: `translateZ(${-thicknessPx}px) translateX(2px) translateY(2px)`,
              boxShadow: '0 24px 55px -16px rgba(0, 0, 0, 0.55)',
            }}
          />

          {/* Right edge cream cotton paper block thickness */}
          <div
            className="paper-edge-vertical absolute top-[5px] bottom-[5px] right-0 origin-right"
            style={{
              width: `${thicknessPx}px`,
              transform: 'rotateY(90deg) translateZ(-2px)',
              boxShadow: 'inset 2px 0 6px rgba(0,0,0,0.18), inset -2px 0 5px rgba(0,0,0,0.1)',
            }}
          />

          {/* Bottom edge cream cotton paper block thickness */}
          <div
            className="paper-edge-horizontal absolute left-[6px] right-[5px] bottom-0 origin-bottom"
            style={{
              height: `${thicknessPx}px`,
              transform: 'rotateX(-90deg) translateZ(-2px)',
              boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.22)',
            }}
          />

          {/* Top edge subtle paper block lip */}
          <div
            className="paper-edge-horizontal absolute left-[6px] right-[5px] top-0 origin-top"
            style={{
              height: `${thicknessPx}px`,
              transform: 'rotateX(90deg) translateZ(-2px)',
              boxShadow: 'inset 0 -2px 5px rgba(0,0,0,0.22)',
            }}
          />

          {/* Woven Silk Ribbon Bookmark hanging cleanly from between the pages */}
          <div
            className="pointer-events-none absolute -bottom-[54px] left-[48%] z-10 w-[13px] origin-top animate-ribbon-sway"
            style={{
              height: '62px',
              transform: `translateZ(${-Math.round(thicknessPx / 2)}px)`,
            }}
          >
            {/* Subtle contact shadow cast beneath ribbon */}
            <div
              className="absolute inset-0 translate-x-[2px] translate-y-[2px] opacity-35 blur-[2px]"
              style={{
                backgroundColor: '#000',
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
              }}
            />
            {/* Actual woven silk ribbon */}
            <div
              className="relative h-full w-full"
              style={{
                background: `linear-gradient(90deg, ${ribbon.dark} 0%, ${ribbon.highlight} 26%, ${ribbon.main} 55%, ${ribbon.dark} 100%)`,
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
                boxShadow: 'inset 0 8px 8px -4px rgba(0,0,0,0.5)',
              }}
            >
              {/* Subtle woven fabric rib lines */}
              <div
                className="h-full w-full opacity-20"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.28) 3px)',
                }}
              />
            </div>
          </div>

          {/* Left rounded leather spine */}
          <div
            className="absolute top-0 bottom-0 left-0 origin-left rounded-l-[5px]"
            style={{
              backgroundColor: '#10100f',
              backgroundImage: `url(${COVER_LEATHER_TEXTURE})`,
              backgroundSize: '260px auto',
              transform: `rotateY(-90deg) translateX(${-Math.round(thicknessPx / 2)}px)`,
              width: `${thicknessPx + 2}px`,
              boxShadow: 'inset 0 0 14px rgba(0,0,0,0.85)',
            }}
          />

          {/* Front Black Pebbled Leather Cover Board */}
          <div
            className="relative h-full w-full overflow-hidden rounded-l-[4px] rounded-r-[7px]"
            style={{
              backgroundColor: '#131312',
              boxShadow: `
                inset 0 1px 0 rgba(255, 255, 255, 0.14),
                inset -2px 0 3px rgba(0, 0, 0, 0.65),
                inset 0 -2px 4px rgba(0, 0, 0, 0.7),
                0 22px 44px -18px rgba(0, 0, 0, 0.55)
              `,
              transform: 'translateZ(0px)',
            }}
          >
            {/* Genuine generated full-grain pebbled black leather texture */}
            <img
              src={COVER_LEATHER_TEXTURE}
              alt="Black pebbled leather sketchbook cover"
              referrerPolicy="no-referrer"
              decoding="async"
              draggable={false}
              className="pointer-events-none h-full w-full object-cover brightness-[0.82] contrast-[1.12]"
            />

            {/* Dynamic studio light sheen tracking cursor tilt */}
            <div
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                background: `radial-gradient(circle at ${tilt.lightX}% ${tilt.lightY}%, rgba(255, 252, 244, 0.14) 0%, rgba(255, 255, 255, 0.03) 34%, rgba(0, 0, 0, 0.36) 86%)`,
              }}
            />

            {/* Classic French-groove spine hinge indentation */}
            <div
              className="leather-spine-groove pointer-events-none absolute top-0 bottom-0 left-[14px] w-[7px] opacity-85"
            />
            <div
              className="pointer-events-none absolute top-0 bottom-0 left-0 w-[14px]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(0,0,0,0.52) 0%, rgba(255,255,255,0.06) 55%, rgba(0,0,0,0.25) 100%)',
              }}
            />

            {/* Subtle rounded board bevel edge highlights */}
            <div
              className="pointer-events-none absolute inset-[2px] rounded-l-[3px] rounded-r-[6px]"
              style={{
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.08), inset -1px -1px 0 rgba(0,0,0,0.65)',
              }}
            />

            {/* Blind-debossed inner hairline border */}
            <div
              className="pointer-events-none absolute inset-y-[26px] left-[36px] right-[26px] rounded-[2px]"
              style={{
                border:
                  settings.foilStyle === 'gold'
                    ? '1px solid rgba(201, 174, 120, 0.28)'
                    : settings.foilStyle === 'silver'
                    ? '1px solid rgba(200, 197, 190, 0.24)'
                    : '1px solid rgba(0, 0, 0, 0.55)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 1px 0 rgba(255,255,255,0.04)',
              }}
            />

            {/* Subtle Debossed Cover Typography */}
            <div className="pointer-events-none absolute inset-y-0 left-[38px] right-[28px] flex flex-col items-center justify-between py-[18%] text-center">
              <div className={`font-serif text-[11px] tracking-[0.26em] uppercase ${foilClass} opacity-80`}>
                {settings.owner}
              </div>

              <div className="flex flex-col items-center gap-3">
                <h1 className={`font-serif text-[clamp(1.65rem,2.7vw,2.2rem)] font-medium tracking-[0.04em] leading-tight ${foilClass}`}>
                  {settings.title}
                </h1>
                <div
                  className="h-[1px] w-8 opacity-40"
                  style={{
                    backgroundColor:
                      settings.foilStyle === 'gold'
                        ? '#c9ae78'
                        : settings.foilStyle === 'silver'
                        ? '#c8c5be'
                        : '#000',
                    boxShadow: '0 1px 0 rgba(255,255,255,0.08)',
                  }}
                />
                {settings.subtitle && (
                  <p className={`font-serif text-sm italic tracking-[0.08em] ${foilClass} opacity-85`}>
                    {settings.subtitle}
                  </p>
                )}
              </div>

              <div className={`font-mono text-[10px] tracking-[0.18em] tabular-nums ${foilClass} opacity-75`}>
                A5 · {settings.year}
              </div>
            </div>

            {/* User-placed custom stickers on the black leather cover */}
            <StickerLayer
              stickers={settings.coverStickers || []}
              interactive={!isOpening}
              selectedStickerId={selectedStickerId}
              onSelectSticker={onSelectSticker}
              onUpdateSticker={onUpdateCoverSticker}
              onDeleteSticker={onDeleteCoverSticker}
            />
          </div>
        </div>
      </div>

      {/* Quiet, unboxed interaction hint below floating ribbon */}
      <button
        type="button"
        onClick={onOpen}
        className="mt-20 flex items-center gap-2 text-xs tracking-[0.04em] text-stone-500 transition-colors hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 rounded px-2 py-1"
      >
        <span>Click cover to open</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{pageCount} {pageCount === 1 ? 'page' : 'pages'}</span>
      </button>
    </div>
  );
}
