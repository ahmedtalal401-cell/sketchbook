import { memo, useCallback, useRef } from 'react';
import { Check, Layers, Minus, Plus, RotateCcw, RotateCw, Sparkles, Trash2 } from 'lucide-react';
import type { StickerFinish, StickerItem } from '../types/sketchbook';

export interface HoloLightState {
  beamX: number; // -45..45
  beamY: number; // -35..35
  angleDeg: number;
  intensity: number; // 0..1
}

interface StickerLayerProps {
  stickers: StickerItem[];
  interactive?: boolean;
  selectedStickerId?: string | null;
  holoState?: HoloLightState;
  onSelectSticker?: (id: string | null) => void;
  onUpdateSticker?: (id: string, patch: Partial<StickerItem>) => void;
  onDeleteSticker?: (id: string) => void;
}

const FINISH_ORDER: StickerFinish[] = ['diecut', 'raw', 'blend'];
const FINISH_LABEL: Record<StickerFinish, string> = {
  diecut: 'Vinyl',
  raw: 'Clean',
  blend: 'Stamp',
};

export function getStickerFilter(
  finish: StickerFinish,
  holographic?: boolean,
  puffy?: boolean
): string {
  const diecutRim =
    finish === 'diecut'
      ? puffy
        ? 'drop-shadow(1.5px 0 0 rgba(255,255,255,0.98)) drop-shadow(-1.5px 0 0 rgba(255,255,255,0.98)) drop-shadow(0 1.5px 0 rgba(255,255,255,0.98)) drop-shadow(0 -1.5px 0 rgba(255,255,255,0.98)) '
        : 'drop-shadow(1px 0 0 rgba(255,255,255,0.96)) drop-shadow(-1px 0 0 rgba(255,255,255,0.96)) drop-shadow(0 1px 0 rgba(255,255,255,0.96)) drop-shadow(0 -1px 0 rgba(255,255,255,0.96)) '
      : '';

  if (finish === 'blend' && !puffy && !holographic) {
    return 'contrast(1.06) brightness(1.04)';
  }

  const puffyShadow = puffy
    ? 'drop-shadow(0 2px 0 rgba(255,255,255,0.4)) drop-shadow(0 7px 6px rgba(0,0,0,0.34)) drop-shadow(0 12px 14px rgba(0,0,0,0.22))'
    : 'drop-shadow(0 4px 8px rgba(0,0,0,0.26))';

  const holoBoost = holographic ? ' saturate(1.16) contrast(1.06)' : '';
  return `${diecutRim}${puffyShadow}${holoBoost}`;
}

export const StickerLayer = memo(function StickerLayer({
  stickers,
  interactive = true,
  selectedStickerId = null,
  holoState,
  onSelectSticker,
  onUpdateSticker,
  onDeleteSticker,
}: StickerLayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, sticker: StickerItem) => {
      if (!interactive) return;
      e.stopPropagation();
      onSelectSticker?.(sticker.id);

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();

      dragRef.current = {
        id: sticker.id,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: sticker.x,
        origY: sticker.y,
        width: rect.width,
        height: rect.height,
        moved: false,
      };

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
    },
    [interactive, onSelectSticker]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      e.stopPropagation();

      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        d.moved = true;
      }

      const nextX = Math.max(6, Math.min(94, d.origX + (dx / d.width) * 100));
      const nextY = Math.max(6, Math.min(94, d.origY + (dy / d.height) * 100));
      onUpdateSticker?.(d.id, {
        x: Number(nextX.toFixed(2)),
        y: Number(nextY.toFixed(2)),
      });
    },
    [onUpdateSticker]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragRef.current = null;
  }, []);

  if (!stickers || stickers.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 z-[18] overflow-visible"
    >
      {stickers.map((sticker) => {
        const isSelected = interactive && selectedStickerId === sticker.id;
        const finish: StickerFinish = sticker.finish || 'diecut';
        const isBlend = finish === 'blend';
        const isHolo = Boolean(sticker.holographic);
        const isPuffy = Boolean(sticker.puffy);

        const filterCss = getStickerFilter(finish, isHolo, isPuffy);
        const maskCss = `url("${sticker.imageUrl}")`;
        const toolbarBelow = sticker.y < 24;

        return (
          <div
            key={sticker.id}
            style={{
              left: `${sticker.x}%`,
              top: `${sticker.y}%`,
              width: `${Math.round(sticker.scale * 100)}%`,
              zIndex: isSelected ? 60 : 10 + (sticker.zIndex || 0),
              transform: 'translate(-50%, -50%)',
              touchAction: 'none',
            }}
            className={`absolute ${
              interactive ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
            }`}
            onPointerDown={(e) => handlePointerDown(e, sticker)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
            }}
          >
            {/* Inner rotated sticker body with silhouette-masked Holo & Puffy 3D layers */}
            <div
              className={`relative transition-shadow duration-150 ${
                isSelected
                  ? 'rounded-md ring-1 ring-stone-900/55 ring-offset-2 ring-offset-transparent dark:ring-white/70'
                  : ''
              }`}
              style={{
                transform: `rotate(${sticker.rotation}deg)${isPuffy ? ' scale(1.03)' : ''}`,
                filter: filterCss,
              }}
            >
              <img
                src={sticker.imageUrl}
                alt="Custom sticker"
                draggable={false}
                decoding="async"
                className="pointer-events-none block h-auto w-full select-none object-contain"
                style={{
                  mixBlendMode: isBlend && !isHolo && !isPuffy ? 'multiply' : 'normal',
                }}
              />

              {/* 3-layer GPU-translated Pokemon-card holographic foil stack (reacts live in 3D!) */}
              {isHolo && (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                    style={{
                      WebkitMaskImage: maskCss,
                      maskImage: maskCss,
                      WebkitMaskSize: 'contain',
                      maskSize: 'contain',
                      WebkitMaskRepeat: 'no-repeat',
                      maskRepeat: 'no-repeat',
                      WebkitMaskPosition: 'center',
                      maskPosition: 'center',
                    }}
                  >
                    <div
                      className="absolute -inset-[65%]"
                      style={{
                        transform: holoState
                          ? `translate3d(${(holoState.beamX * 0.9).toFixed(1)}%, ${(holoState.beamY * 0.7).toFixed(1)}%, 0) rotate(${((holoState.angleDeg - 118) * 0.35 - 24).toFixed(1)}deg)`
                          : 'rotate(-24deg)',
                        opacity: holoState ? Number((0.42 + holoState.intensity * 0.45).toFixed(3)) : 0.62,
                        background:
                          'repeating-linear-gradient(90deg, rgba(255,58,152,0.75) 0%, rgba(255,224,72,0.68) 7%, rgba(44,255,168,0.72) 14%, rgba(42,188,255,0.78) 21%, rgba(160,92,255,0.75) 28%, rgba(255,58,152,0.75) 35%)',
                      }}
                    />
                    <div
                      className="absolute -inset-[35%]"
                      style={{
                        transform: holoState
                          ? `translate3d(${(-holoState.beamX * 0.55).toFixed(1)}%, ${(-holoState.beamY * 0.45).toFixed(1)}%, 0)`
                          : 'none',
                        opacity: holoState ? Number((0.32 + holoState.intensity * 0.62).toFixed(3)) : 0.55,
                        backgroundImage:
                          'radial-gradient(circle at 20% 24%, #ffffff 0 1.3px, transparent 3.4px), radial-gradient(circle at 72% 18%, #7dd3fc 0 1.5px, transparent 3.6px), radial-gradient(circle at 46% 64%, #f9a8d4 0 1.6px, transparent 3.8px), radial-gradient(circle at 82% 76%, #6ee7b7 0 1.4px, transparent 3.5px), radial-gradient(circle at 28% 78%, #ddd6fe 0 1.5px, transparent 3.6px)',
                        backgroundSize: '34px 34px, 44px 44px, 38px 38px, 48px 48px, 42px 42px',
                      }}
                    />
                    <div
                      className="absolute -inset-[45%]"
                      style={{
                        transform: holoState
                          ? `translate3d(${(holoState.beamX * 0.95).toFixed(1)}%, ${(holoState.beamY * 0.65).toFixed(1)}%, 0) skewX(-20deg)`
                          : 'skewX(-20deg)',
                        opacity: holoState ? Number((0.28 + holoState.intensity * 0.52).toFixed(3)) : 0.42,
                        background:
                          'linear-gradient(90deg, transparent 28%, rgba(255,255,255,0.72) 48%, rgba(255,255,255,0.85) 51%, rgba(255,255,255,0.22) 56%, transparent 72%)',
                      }}
                    />
                  </div>
                </>
              )}

              {/* Masked 3D raised puffy dome lighting & specular gloss */}
              {isPuffy && (
                <>
                  <div
                    aria-hidden="true"
                    className="sticker-puffy-overlay pointer-events-none absolute inset-0"
                    style={{
                      WebkitMaskImage: maskCss,
                      maskImage: maskCss,
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="sticker-puffy-gloss pointer-events-none absolute inset-0"
                    style={{
                      WebkitMaskImage: maskCss,
                      maskImage: maskCss,
                    }}
                  />
                </>
              )}
            </div>

            {/* Minimal floating control strip when sticker is selected */}
            {isSelected && onUpdateSticker && onDeleteSticker && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className={`absolute left-1/2 z-50 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-stone-900/92 px-1.5 py-1 text-stone-100 shadow-xl backdrop-blur-md ${
                  toolbarBelow ? 'top-full mt-2.5' : 'bottom-full mb-2.5'
                }`}
              >
                <button
                  type="button"
                  title="Smaller"
                  aria-label="Shrink sticker"
                  onClick={() =>
                    onUpdateSticker(sticker.id, {
                      scale: Math.max(0.12, Number((sticker.scale - 0.04).toFixed(2))),
                    })
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  title="Larger"
                  aria-label="Enlarge sticker"
                  onClick={() =>
                    onUpdateSticker(sticker.id, {
                      scale: Math.min(0.72, Number((sticker.scale + 0.04).toFixed(2))),
                    })
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.9} />
                </button>
                <div className="mx-0.5 h-4 w-px bg-white/15" aria-hidden="true" />
                <button
                  type="button"
                  title="Rotate left"
                  aria-label="Rotate sticker left"
                  onClick={() =>
                    onUpdateSticker(sticker.id, {
                      rotation: sticker.rotation - 15,
                    })
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  title="Rotate right"
                  aria-label="Rotate sticker right"
                  onClick={() =>
                    onUpdateSticker(sticker.id, {
                      rotation: sticker.rotation + 15,
                    })
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
                <div className="mx-0.5 h-4 w-px bg-white/15" aria-hidden="true" />
                <button
                  type="button"
                  title="Switch sticker finish"
                  aria-label="Switch sticker finish"
                  onClick={() => {
                    const idx = FINISH_ORDER.indexOf(finish);
                    const next = FINISH_ORDER[(idx + 1) % FINISH_ORDER.length];
                    onUpdateSticker(sticker.id, { finish: next });
                  }}
                  className="flex h-7 items-center gap-1 rounded-full px-2 text-[10.5px] font-medium hover:bg-white/15 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Layers className="h-3 w-3" strokeWidth={1.8} />
                  <span>{FINISH_LABEL[finish]}</span>
                </button>
                <button
                  type="button"
                  title="Toggle holographic rainbow sheen"
                  aria-label="Toggle holographic finish"
                  onClick={() => onUpdateSticker(sticker.id, { holographic: !isHolo })}
                  className={`flex h-7 items-center gap-1 rounded-full px-2 text-[10.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isHolo
                      ? 'bg-gradient-to-r from-pink-300 via-emerald-200 to-sky-300 text-stone-950'
                      : 'hover:bg-white/15'
                  }`}
                >
                  <Sparkles className="h-3 w-3" strokeWidth={1.8} />
                  <span>Holo</span>
                </button>
                <button
                  type="button"
                  title="Toggle puffy 3D raised embossed sticker"
                  aria-label="Toggle puffy embossed finish"
                  onClick={() => onUpdateSticker(sticker.id, { puffy: !isPuffy })}
                  className={`flex h-7 items-center rounded-full px-2 text-[10.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isPuffy ? 'bg-white text-stone-950' : 'hover:bg-white/15'
                  }`}
                >
                  Puffy
                </button>
                <button
                  type="button"
                  title="Remove sticker"
                  aria-label="Remove sticker"
                  onClick={() => onDeleteSticker(sticker.id)}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-red-300 hover:bg-red-500/25 hover:text-red-200 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  title="Done placing"
                  aria-label="Done placing sticker"
                  onClick={() => onSelectSticker?.(null)}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});
