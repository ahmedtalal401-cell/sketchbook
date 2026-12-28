import { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, X } from 'lucide-react';
import type { PaperTone, SketchPage } from '../types/sketchbook';
import { CREAM_PAPER_TEXTURE } from '../data/seedSketchbook';
import { getBlendRenderProps, getPaperBaseBg } from '../utils/bookMath';

interface LightboxModalProps {
  page: SketchPage | null;
  paperTone: PaperTone;
  onClose: () => void;
}

export function LightboxModal({ page, paperTone, onClose }: LightboxModalProps) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [page]);

  useEffect(() => {
    if (!page) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))));
      if (e.key === '-') setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [page, onClose]);

  if (!page || !page.imageUrl) return null;

  const blend = getBlendRenderProps(
    page.scan.blendMode,
    page.scan.brightness,
    page.scan.contrast,
    page.scan.saturation
  );
  const isPanoramic = page.kind === 'panoramic-left' || page.kind === 'panoramic-right';
  const clipCss = `inset(${page.scan.cropInset.top}% ${page.scan.cropInset.right}% ${page.scan.cropInset.bottom}% ${page.scan.cropInset.left}%)`;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#141312]/94 text-stone-100 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={page.title || 'Inspect sketch'}
      onClick={onClose}
    >
      {/* Top quiet inspection bar */}
      <div
        className="safe-px safe-pt flex h-14 md:h-16 shrink-0 items-center justify-between gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <h3 className="truncate font-serif text-lg md:text-xl font-medium text-stone-100">
            {page.title || 'Untitled study'}
          </h3>
          <p className="flex items-center gap-2 text-xs text-stone-400">
            {page.medium && <span className="truncate">{page.medium}</span>}
            {page.medium && page.date && <span aria-hidden="true">·</span>}
            {page.date && (
              <span className="font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0">
                {page.date}
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1 md:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
            aria-label="Zoom out"
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Minus className="h-4 w-4" strokeWidth={1.7} />
          </button>
          <span className="hidden sm:inline-block w-12 text-center font-mono text-xs tabular-nums text-stone-400">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            aria-label="Zoom in"
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={1.7} />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset zoom"
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspection"
            className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-stone-100 transition-colors hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
      </div>

      {/* Main unobstructed sheet inspection stage */}
      <div
        className="subtle-scroll flex flex-1 items-center justify-center overflow-auto p-4 md:p-10"
        onWheel={(e) => {
          e.stopPropagation();
          setZoom((z) =>
            Math.max(0.75, Math.min(3, Number((z + (e.deltaY < 0 ? 0.12 : -0.12)).toFixed(2))))
          );
        }}
      >
        <div
          className={`relative overflow-hidden rounded-[4px] shadow-2xl transition-transform duration-200 ease-out ${
            isPanoramic ? 'w-full max-w-[960px] aspect-[1.414/1]' : 'max-h-[76dvh] w-full max-w-[540px] md:w-auto md:h-full aspect-[1/1.414]'
          }`}
          style={{
            backgroundColor: getPaperBaseBg(paperTone),
            transform: `scale(${zoom})`,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <img
            src={CREAM_PAPER_TEXTURE}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 mix-blend-multiply"
          />
          <div className="relative z-[2] flex h-full w-full items-center justify-center p-[7%] overflow-hidden">
            <img
              src={page.imageUrl}
              alt={page.title || 'Inspected drawing'}
              referrerPolicy="no-referrer"
              decoding="async"
              className="max-h-full max-w-full object-contain"
              style={{
                mixBlendMode: blend.mixBlendMode,
                filter: blend.filter,
                opacity: blend.imageOpacity,
                clipPath: clipCss,
                transform: `rotate(${page.scan.rotation}deg)`,
              }}
            />
          </div>
          {blend.grainOverlayOpacity > 0 && (
            <img
              src={CREAM_PAPER_TEXTURE}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              decoding="async"
              className="pointer-events-none absolute inset-0 z-[3] h-full w-full object-cover mix-blend-multiply"
              style={{ opacity: blend.grainOverlayOpacity }}
            />
          )}
        </div>
      </div>

      {/* Quiet artist margin note footer */}
      {page.note && (
        <div
          className="safe-pb flex shrink-0 items-center justify-center px-6 text-center"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="max-w-xl font-serif text-sm md:text-base italic text-stone-300">{page.note}</p>
        </div>
      )}
    </div>
  );
}
