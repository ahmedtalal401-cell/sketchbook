import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, RotateCcw, Stamp } from 'lucide-react';
import type { BookSettings, EmbossFont, EmbossMode, FoilStyle, StickerItem } from '../types/sketchbook';
import { COVER_LEATHER_TEXTURE, CREAM_PAPER_TEXTURE } from '../data/seedSketchbook';
import { getPaperBaseBg, getRibbonHex } from '../utils/bookMath';
import { StickerLayer } from './StickerLayer';

interface ClosedBookProps {
  settings: BookSettings;
  pageCount: number;
  isOpening: boolean;
  isFadingOut?: boolean;
  selectedStickerId: string | null;
  onSelectSticker: (id: string | null) => void;
  onUpdateCoverSticker: (id: string, patch: Partial<StickerItem>) => void;
  onDeleteCoverSticker: (id: string) => void;
  onOpenEmboss: () => void;
  onOpen: () => void;
}

export function getCoverStampClass(foilStyle: FoilStyle, embossMode: EmbossMode = 'debossed'): string {
  const prefix = embossMode === 'embossed' ? 'embossed' : 'debossed';
  return `${prefix}-${foilStyle}`;
}

export function getCoverFontClass(embossFont: EmbossFont = 'serif'): string {
  if (embossFont === 'mono') return 'font-mono';
  if (embossFont === 'sans') return 'font-sans';
  return 'font-serif';
}

export function getBorderFoilColor(foilStyle: FoilStyle): string {
  if (foilStyle === 'gold') return 'rgba(218, 188, 124, 0.34)';
  if (foilStyle === 'silver') return 'rgba(214, 212, 206, 0.3)';
  if (foilStyle === 'rose') return 'rgba(218, 168, 156, 0.32)';
  if (foilStyle === 'holo') return 'rgba(196, 181, 253, 0.42)';
  return 'rgba(0, 0, 0, 0.58)';
}

const MAX_RX = 48;
const MIN_RX = -48;

export function ClosedBook({
  settings,
  pageCount,
  isOpening,
  isFadingOut = false,
  selectedStickerId,
  onSelectSticker,
  onUpdateCoverSticker,
  onDeleteCoverSticker,
  onOpenEmboss,
  onOpen,
}: ClosedBookProps) {
  const ribbon = getRibbonHex(settings.ribbonColor);
  const paperBg = getPaperBaseBg(settings.paperTone);

  const [orbit, setOrbit] = useState({ rx: 6, ry: -12 });
  const [isDragging, setIsDragging] = useState(false);
  const [light, setLight] = useState({ x: 35, y: 28 });
  const [coverSwung, setCoverSwung] = useState(false);
  const [openScale, setOpenScale] = useState(1);
  const stageElRef = useRef<HTMLDivElement | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startRx: number;
    startRy: number;
    moved: boolean;
  } | null>(null);

  // Measure exact OpenBook target spread size so opening lands PIXEL-ALIGNED with zero jump!
  useEffect(() => {
    if (!isOpening) {
      setCoverSwung(false);
      setOpenScale(1);
      return;
    }
    const stageEl = stageElRef.current;
    if (stageEl) {
      const closedW = Math.max(1, stageEl.offsetWidth);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // Exact match to OpenBook's spread formula: min(1080, 94vw, 71dvh * 1.414)
      const openSpreadW = Math.min(1080, vw * 0.94, vh * 0.71 * 1.414);
      const targetSinglePageW = openSpreadW / 2;
      setOpenScale(Number((targetSinglePageW / closedW).toFixed(4)));
    }
    setOrbit({ rx: 0, ry: 0 });
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setCoverSwung(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpening]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isOpening) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startRx: orbit.rx,
        startRy: orbit.ry,
        moved: false,
      };
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
    },
    [isOpening, orbit.rx, orbit.ry]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      setLight({
        x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)),
        y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)),
      });

      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;

      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        d.moved = true;
      }
      if (!d.moved) return;

      const nextRy = d.startRy + dx * 0.55;
      const nextRx = Math.max(MIN_RX, Math.min(MAX_RX, d.startRx - dy * 0.42));
      setOrbit({ rx: nextRx, ry: nextRy });
    },
    []
  );

  const handlePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      dragRef.current = null;
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      if (!d.moved) {
        if (selectedStickerId) {
          onSelectSticker(null);
          return;
        }
        const normalized = ((orbit.ry % 360) + 360) % 360;
        const showingBack = normalized > 95 && normalized < 265;
        if (showingBack) {
          setOrbit({ rx: 6, ry: -12 });
        } else {
          onOpen();
        }
      }
    },
    [onOpen, onSelectSticker, orbit.ry, selectedStickerId]
  );

  const normalizedYaw = ((orbit.ry % 360) + 360) % 360;
  const isShowingBack = normalizedYaw > 90 && normalizedYaw < 270;

  const foilClass = getCoverStampClass(settings.foilStyle, settings.embossMode);
  const coverFont = getCoverFontClass(settings.embossFont);
  const borderColor = getBorderFoilColor(settings.foilStyle);

  // GPU-native direct reflection & prismatic sweep driven directly from REAL 3D orbit angle (never frozen in preserve-3d!)
  const normRy = ((orbit.ry % 360) + 540) % 360 - 180; // -180..180
  const beamX = Math.max(-45, Math.min(45, -normRy * 0.72 + (light.x - 50) * 0.35)); // -45..+45%
  const beamY = Math.max(-35, Math.min(35, orbit.rx * 0.65 + (light.y - 50) * 0.25));
  const sheenIntensity = Math.min(
    1,
    Math.max(0.28, 0.36 + Math.abs(Math.sin((normRy * Math.PI) / 110)) * 0.5 + Math.abs(orbit.rx) / 95)
  );
  const holoAngleDeg = Math.round(118 + normRy * 0.85 - orbit.rx * 0.45);
  const holoX = Math.max(0, Math.min(100, 50 + normRy * 1.15));
  const holoY = Math.max(0, Math.min(100, 50 - orbit.rx * 1.2));

  const holoVarsStyle = {
    '--holo-x': `${holoX.toFixed(1)}%`,
    '--holo-y': `${holoY.toFixed(1)}%`,
    '--holo-bg-x': `${Math.max(0, Math.min(100, 50 + normRy * 1.8)).toFixed(1)}%`,
    '--holo-bg-y': `${Math.max(0, Math.min(100, 50 - orbit.rx * 1.6)).toFixed(1)}%`,
    '--holo-angle': `${holoAngleDeg}deg`,
    '--holo-hyp': sheenIntensity.toFixed(3),
  } as React.CSSProperties;

  const sweepTransition = isDragging
    ? 'none'
    : 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease';

  // Dynamic glossy leather reflection band sweeping physically across BOTH front and back covers as you spin!
  const studioLightSweep: React.CSSProperties = {
    transform: `translate3d(${beamX.toFixed(1)}%, ${beamY.toFixed(1)}%, 0) skewX(-18deg)`,
    opacity: isOpening ? 0 : Number((0.28 + sheenIntensity * 0.44).toFixed(3)),
    transition: sweepTransition,
  };

  // GPU-translated oversized rainbow diffraction layer (works at 120fps inside preserve-3d on Chrome + Safari!)
  const rainbowTransform: React.CSSProperties = {
    transform: `translate3d(${(beamX * 0.85).toFixed(1)}%, ${(beamY * 0.6).toFixed(1)}%, 0) rotate(${((normRy * 0.25) - 14).toFixed(1)}deg)`,
    opacity: isOpening ? 0 : Number((0.36 + sheenIntensity * 0.5).toFixed(3)),
    transition: sweepTransition,
  };

  const sparkleTransform: React.CSSProperties = {
    transform: `translate3d(${(-beamX * 0.45).toFixed(1)}%, ${(-beamY * 0.4).toFixed(1)}%, 0)`,
    opacity: isOpening ? 0 : Number((0.25 + sheenIntensity * 0.55).toFixed(3)),
    transition: sweepTransition,
  };

  // Direct inline foil shift so embossed/debossed holo text visibly catches light inside preserve-3d
  const holoTextStyle: React.CSSProperties | undefined =
    settings.foilStyle === 'holo'
      ? {
          backgroundPosition: `${holoX.toFixed(1)}% ${holoY.toFixed(1)}%, ${(50 + normRy * 1.8).toFixed(1)}% ${(50 - orbit.rx * 1.6).toFixed(1)}%, center`,
          filter:
            settings.embossMode === 'embossed'
              ? `brightness(${(0.92 + sheenIntensity * 0.42).toFixed(2)}) contrast(1.38) saturate(1.5) drop-shadow(0px 2px 3px rgba(0,0,0,0.96))`
              : `brightness(${(0.88 + sheenIntensity * 0.4).toFixed(2)}) contrast(1.35) saturate(1.45) drop-shadow(0px -1px 0px rgba(0,0,0,0.88))`,
        }
      : undefined;

  // Match OpenBook board border padding smoothly as ClosedBook scales up to OpenBook coordinates
  const targetBoardPadPx =
    typeof window !== 'undefined' ? (window.innerWidth >= 768 ? 9 : window.innerWidth >= 640 ? 6 : 5) : 9;
  const openBoardPad = isOpening ? `${(targetBoardPadPx / Math.max(0.5, openScale)).toFixed(2)}px` : undefined;

  const thicknessPx = Math.min(26, Math.max(18, Math.round(16 + pageCount * 0.7)));
  const halfDepth = thicknessPx / 2;

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center px-3 md:px-6 lg:px-10 transition-opacity duration-200 ease-out"
      style={{ opacity: isFadingOut ? 0 : 1 }}
    >
      {/* Floating Book Stage — mathematically shares vertical center slot with OpenBook! */}
      <div className="relative flex flex-1 w-full items-center justify-center">
        {/* Grounded ambient studio shadow below closed book */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-[calc(50%+min(210px,38vw,29dvh))] h-10 w-[68%] max-w-[340px] rounded-[100%] bg-stone-950/35 blur-2xl transition-all duration-500 dark:bg-black/75 ${
            isOpening ? 'opacity-0 scale-125' : isDragging ? 'opacity-40' : 'animate-shadow-breathe'
          }`}
        />

        <div
          ref={stageElRef}
          className={`book-stage relative select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          } ${isDragging || isOpening ? '' : 'animate-book-float'}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          role="region"
          aria-label={`${settings.title} 3D sketchbook. Drag to rotate, tap to open.`}
          style={{
            ...holoVarsStyle,
            width: 'min(370px, 76vw, calc(58dvh / 1.414))',
            aspectRatio: '1 / 1.414',
            touchAction: 'none',
          }}
        >
          {/* Inner 3D Solid Book Assembly — glides from ANY 3D spin straight to exact OpenBook pixels */}
          <div
            className="preserve-3d gpu-layer relative h-full w-full"
            style={{
              transition: isDragging
                ? 'none'
                : isOpening
                ? 'transform 740ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1)',
              transform: isOpening
                ? `scale(${openScale}) translateX(50%) rotateX(0deg) rotateY(0deg)`
                : `rotateX(${orbit.rx.toFixed(2)}deg) rotateY(${orbit.ry.toFixed(2)}deg)`,
            }}
          >
            {/* ================= BACK BLACK LEATHER COVER ================= */}
            <div
              className="backface-hidden preserve-3d absolute inset-0 overflow-hidden rounded-l-[7px] rounded-r-[4px]"
              style={{
                backgroundColor: '#111110',
                transform: `rotateY(180deg) translateZ(${halfDepth}px)`,
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -2px 4px rgba(0,0,0,0.75)',
              }}
            >
              <img
                src={COVER_LEATHER_TEXTURE}
                alt="Back leather sketchbook cover"
                referrerPolicy="no-referrer"
                decoding="async"
                draggable={false}
                className="pointer-events-none h-full w-full object-cover brightness-[0.78] contrast-[1.12]"
              />
              {/* Live sweeping studio light reflection on back cover */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-[40%]"
                style={{
                  ...studioLightSweep,
                  background:
                    'linear-gradient(90deg, transparent 22%, rgba(255,252,245,0.2) 48%, rgba(255,255,255,0.34) 52%, rgba(255,252,245,0.16) 58%, transparent 78%)',
                }}
              />
              {settings.foilStyle === 'holo' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-[55%]"
                  style={{
                    ...rainbowTransform,
                    background:
                      'repeating-linear-gradient(90deg, rgba(255,61,154,0.28) 0%, rgba(255,225,77,0.24) 6%, rgba(46,255,163,0.26) 12%, rgba(41,184,255,0.3) 18%, rgba(155,92,255,0.28) 24%, transparent 32%)',
                  }}
                />
              )}
              <div
                aria-hidden="true"
                className="leather-spine-groove pointer-events-none absolute top-0 bottom-0 right-[14px] w-[7px] opacity-80"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-[10%] flex flex-col items-center gap-1 text-center">
                <div
                  className={`${coverFont} text-xs tracking-[0.22em] uppercase ${foilClass} opacity-75`}
                  style={holoTextStyle}
                >
                  {settings.title}
                </div>
                <div className="font-mono text-[9.5px] tracking-[0.14em] tabular-nums text-stone-400/55">
                  ISO A5 · 148 × 210 MM · 200 GSM
                </div>
              </div>
            </div>

            {/* ================= CREAM PAPER BLOCK INTERIOR (REVEALED AS COVER SWINGS FLAT) ================= */}
            <div
              className="absolute inset-0 overflow-hidden rounded-r-[7px] bg-[#111110] p-[5px] sm:p-[6px] md:p-[8px]"
              style={{
                transform: `translateZ(${halfDepth - 1}px)`,
                padding: openBoardPad,
                transition: isOpening ? 'padding 740ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
              }}
            >
              <div
                className="relative h-full w-full overflow-hidden rounded-r-[2px]"
                style={{
                  backgroundColor: paperBg,
                  boxShadow: 'inset 8px 0 18px -6px rgba(0,0,0,0.28)',
                }}
              >
                <img
                  src={CREAM_PAPER_TEXTURE}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  decoding="async"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 mix-blend-multiply"
                />
                <div className="relative z-10 flex h-full w-full flex-col justify-between px-[12%] py-[13%]">
                  <div className="flex items-center justify-between text-[11px] font-mono text-stone-400 tabular-nums">
                    <span>{settings.year}</span>
                    <span>No. 01</span>
                  </div>
                  <div className="space-y-5 text-center">
                    <p className="font-serif text-xs uppercase tracking-[0.22em] text-stone-500">
                      {settings.owner}
                    </p>
                    <h2 className="font-serif text-[clamp(1.1rem,1.8vw,1.75rem)] font-medium tracking-tight text-stone-900 leading-[1.15]">
                      {settings.title}
                    </h2>
                    <div className="mx-auto h-px w-10 bg-stone-400/50" />
                    <p className="mx-auto max-w-[26ch] font-serif text-[clamp(0.68rem,0.9vw,0.85rem)] italic leading-relaxed text-stone-600">
                      Real-world scans gathered into a quiet digital volume.
                    </p>
                  </div>
                  <div className="text-center font-mono text-[10px] tracking-[0.06em] text-stone-400">
                    200gsm Cold-Pressed Cotton Rag
                  </div>
                </div>
              </div>
            </div>

            {/* ================= RIGHT FORE-EDGE CREAM PAPER BLOCK ================= */}
            <div
              className="paper-edge-vertical absolute top-[4px] bottom-[4px] right-0"
              style={{
                width: `${thicknessPx}px`,
                transform: `translateX(${halfDepth}px) rotateY(90deg)`,
                boxShadow: 'inset 2px 0 6px rgba(0,0,0,0.18), inset -2px 0 5px rgba(0,0,0,0.1)',
              }}
            />

            {/* ================= BOTTOM CREAM PAPER BLOCK ================= */}
            <div
              className="paper-edge-horizontal absolute left-[6px] right-[4px] bottom-0"
              style={{
                height: `${thicknessPx}px`,
                transform: `translateY(${halfDepth}px) rotateX(-90deg)`,
                boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.22)',
              }}
            />

            {/* ================= TOP CREAM PAPER BLOCK ================= */}
            <div
              className="paper-edge-horizontal absolute left-[6px] right-[4px] top-0"
              style={{
                height: `${thicknessPx}px`,
                transform: `translateY(${-halfDepth}px) rotateX(90deg)`,
                boxShadow: 'inset 0 -2px 5px rgba(0,0,0,0.22)',
              }}
            />

            {/* ================= LEFT ROUNDED LEATHER SPINE ================= */}
            <div
              className="absolute top-0 bottom-0 left-0 flex flex-col items-center justify-between py-[16%]"
              style={{
                width: `${thicknessPx + 1}px`,
                backgroundColor: '#10100f',
                backgroundImage: `url(${COVER_LEATHER_TEXTURE})`,
                backgroundSize: '200px auto',
                transform: `translateX(${-halfDepth}px) rotateY(-90deg)`,
                boxShadow: 'inset 0 0 14px rgba(0,0,0,0.86)',
              }}
            >
              <div className="h-[2px] w-full bg-white/10 shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />
              <div className="h-[2px] w-full bg-white/10 shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />
              <div className="h-[2px] w-full bg-white/10 shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />
              <div className="h-[2px] w-full bg-white/10 shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />
            </div>

            {/* ================= HANGING SILK RIBBON BOOKMARK ================= */}
            <div
              className={`pointer-events-none absolute -bottom-[52px] left-[48%] z-10 w-[13px] origin-top transition-opacity duration-200 ${
                isOpening ? 'opacity-0' : 'animate-ribbon-sway opacity-100'
              }`}
              style={{
                height: '60px',
                transform: 'translateZ(0px)',
              }}
            >
              <div
                className="absolute inset-0 translate-x-[2px] translate-y-[2px] opacity-35 blur-[2px]"
                style={{
                  backgroundColor: '#000',
                  clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
                }}
              />
              <div
                className="relative h-full w-full"
                style={{
                  background: `linear-gradient(90deg, ${ribbon.dark} 0%, ${ribbon.highlight} 26%, ${ribbon.main} 55%, ${ribbon.dark} 100%)`,
                  clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
                  boxShadow: 'inset 0 8px 8px -4px rgba(0,0,0,0.5)',
                }}
              >
                <div
                  className="h-full w-full opacity-20"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.28) 3px)',
                  }}
                />
              </div>
            </div>

            {/* ================= HINGED FRONT BLACK LEATHER COVER (SWINGS FLAT TO -180DEG!) ================= */}
            <div
              className="preserve-3d absolute inset-0 origin-left"
              style={{
                transform: `translateZ(${halfDepth}px) rotateY(${coverSwung ? -180 : 0}deg)`,
                transition: isOpening
                  ? 'transform 740ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
              }}
            >
              {/* Outer Front Leather Face */}
              <div
                className="backface-hidden relative h-full w-full overflow-hidden rounded-l-[4px] rounded-r-[7px]"
                style={{
                  backgroundColor: '#131312',
                  boxShadow: `
                    inset 0 1px 0 rgba(255, 255, 255, 0.14),
                    inset -2px 0 3px rgba(0, 0, 0, 0.65),
                    inset 0 -2px 4px rgba(0, 0, 0, 0.7)
                  `,
                }}
              >
                <img
                  src={COVER_LEATHER_TEXTURE}
                  alt="Black pebbled leather sketchbook cover"
                  referrerPolicy="no-referrer"
                  decoding="async"
                  draggable={false}
                  className="pointer-events-none h-full w-full object-cover brightness-[0.84] contrast-[1.12]"
                />

                {/* ALWAYS-ACTIVE glossy moving light reflection band tied directly to 3D book rotation! */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-[45%]"
                  style={{
                    ...studioLightSweep,
                    background:
                      'linear-gradient(90deg, transparent 18%, rgba(255,252,244,0.18) 44%, rgba(255,255,255,0.34) 50%, rgba(255,252,244,0.14) 56%, transparent 82%)',
                  }}
                />

                {/* GPU-translated Pokemon-card rainbow diffraction beam when Holo foil is active */}
                {settings.foilStyle === 'holo' && (
                  <>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-[60%]"
                      style={{
                        ...rainbowTransform,
                        background:
                          'repeating-linear-gradient(90deg, transparent 0%, rgba(255,58,152,0.34) 7%, rgba(255,224,72,0.28) 14%, rgba(44,255,168,0.32) 21%, rgba(42,188,255,0.36) 28%, rgba(160,92,255,0.34) 35%, transparent 44%)',
                      }}
                    />
                    {/* Fine cosmos sparkle layer translating opposite the rainbow beam */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-[30%]"
                      style={{
                        ...sparkleTransform,
                        backgroundImage:
                          'radial-gradient(circle at 22% 28%, rgba(255,255,255,0.9) 0 1.2px, transparent 3px), radial-gradient(circle at 68% 22%, rgba(125,211,252,0.9) 0 1.4px, transparent 3.4px), radial-gradient(circle at 48% 66%, rgba(249,168,212,0.9) 0 1.5px, transparent 3.6px), radial-gradient(circle at 80% 74%, rgba(110,231,183,0.9) 0 1.3px, transparent 3.2px)',
                        backgroundSize: '42px 42px, 54px 54px, 48px 48px, 60px 60px',
                      }}
                    />
                  </>
                )}

                {/* Spine hinge groove */}
                <div className="leather-spine-groove pointer-events-none absolute top-0 bottom-0 left-[14px] w-[7px] opacity-85" />

                {/* Subtle debossed/embossed border */}
                <div
                  className="pointer-events-none absolute inset-y-[24px] left-[34px] right-[24px] rounded-[2px]"
                  style={{
                    border: `1px solid ${borderColor}`,
                    boxShadow:
                      settings.embossMode === 'embossed'
                        ? 'inset 0 1px 0 rgba(255,255,255,0.12), 0 1px 2px rgba(0,0,0,0.75)'
                        : 'inset 0 1px 0 rgba(255,255,255,0.05), 0 1px 0 rgba(255,255,255,0.04)',
                  }}
                />

                {/* Embossed / debossed cover text */}
                <div className="pointer-events-none absolute inset-y-0 left-[36px] right-[26px] flex flex-col items-center justify-between py-[18%] text-center">
                  <div
                    className={`${coverFont} text-[11px] tracking-[0.26em] uppercase ${foilClass} opacity-95`}
                    style={holoTextStyle}
                  >
                    {settings.owner}
                  </div>
                  <div className="flex flex-col items-center gap-2.5">
                    <h1
                      className={`${coverFont} text-[clamp(1.55rem,2.6vw,2.15rem)] font-medium tracking-[0.04em] leading-tight ${foilClass}`}
                      style={holoTextStyle}
                    >
                      {settings.title}
                    </h1>
                    <div
                      className="h-[1px] w-8 opacity-55"
                      style={{
                        backgroundColor:
                          settings.foilStyle === 'gold'
                            ? '#d2b476'
                            : settings.foilStyle === 'silver'
                            ? '#cecbc4'
                            : settings.foilStyle === 'rose'
                            ? '#cfa093'
                            : settings.foilStyle === 'holo'
                            ? '#c4b5fd'
                            : '#000',
                      }}
                    />
                    {settings.subtitle && (
                      <p
                        className={`${coverFont} text-sm italic tracking-[0.08em] ${foilClass} opacity-90`}
                        style={holoTextStyle}
                      >
                        {settings.subtitle}
                      </p>
                    )}
                    {settings.embossNote && (
                      <p
                        className={`${coverFont} mt-1 max-w-[18ch] text-[11.5px] tracking-[0.12em] ${foilClass} opacity-85`}
                        style={holoTextStyle}
                      >
                        {settings.embossNote}
                      </p>
                    )}
                  </div>
                  <div
                    className={`font-mono text-[10px] tracking-[0.18em] tabular-nums ${foilClass} opacity-85`}
                    style={holoTextStyle}
                  >
                    A5 · {settings.year}
                  </div>
                </div>

                {/* Custom stickers mounted on the black leather cover (pass live holo coords directly!) */}
                <StickerLayer
                  stickers={settings.coverStickers || []}
                  interactive={!isOpening}
                  selectedStickerId={selectedStickerId}
                  onSelectSticker={onSelectSticker}
                  onUpdateSticker={onUpdateCoverSticker}
                  onDeleteSticker={onDeleteCoverSticker}
                  holoState={{
                    beamX,
                    beamY,
                    angleDeg: holoAngleDeg,
                    intensity: sheenIntensity,
                  }}
                />
              </div>

              {/* Inside Black Pastedown Endpaper — exact pixel match to OpenBook Spread 0 Left! */}
              <div
                className="backface-hidden absolute inset-0 overflow-hidden rounded-l-[7px] bg-[#111110] p-[5px] sm:p-[6px] md:p-[8px]"
                style={{
                  transform: 'rotateY(180deg)',
                  padding: openBoardPad,
                  transition: isOpening ? 'padding 740ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
                }}
              >
                <div
                  className="relative flex h-full w-full flex-col justify-between overflow-hidden p-7 md:p-10"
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
                    <div className="font-serif text-sm tracking-[0.06em]">{settings.title}</div>
                    <div className="font-mono text-[10px] tracking-[0.08em] text-stone-500/60 tabular-nums">
                      148 × 210 mm · Sewn Linen Binding
                    </div>
                    <div className="font-serif text-xs italic text-stone-500/55 pt-1">
                      Ex libris — {settings.owner}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Controls Row — fixed identical height slot to OpenBook so opening never jumps vertically! */}
      <div
        className={`safe-pb mt-6 md:mt-8 flex min-h-[56px] flex-wrap items-center justify-center gap-2 text-xs text-stone-600 transition-opacity duration-200 dark:text-stone-400 ${
          isOpening ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={onOpen}
          className="flex min-h-[38px] items-center gap-1.5 rounded-full bg-stone-900 px-4 py-1.5 font-medium text-stone-50 shadow-sm transition-colors hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookOpen className="h-3.5 w-3.5" strokeWidth={1.8} />
          <span>Open Book</span>
        </button>

        <button
          type="button"
          onClick={onOpenEmboss}
          className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-stone-900/15 bg-white/60 px-3.5 py-1.5 font-medium text-stone-700 backdrop-blur-sm transition-colors hover:border-stone-900/35 hover:text-stone-950 dark:border-white/15 dark:bg-white/5 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Stamp className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Emboss Name</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setOrbit(isShowingBack ? { rx: 6, ry: -12 } : { rx: 6, ry: 180 })
          }
          className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-stone-900/15 bg-white/60 px-3.5 py-1.5 font-medium text-stone-700 backdrop-blur-sm transition-colors hover:border-stone-900/35 hover:text-stone-950 dark:border-white/15 dark:bg-white/5 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>{isShowingBack ? 'Front Cover' : 'Back Cover'}</span>
        </button>

        <span className="hidden sm:inline text-stone-400/70" aria-hidden="true">·</span>
        <span className="text-[11px] text-stone-500 dark:text-stone-400 whitespace-nowrap shrink-0">
          Drag to rotate in 3D · <span className="font-mono tabular-nums">{pageCount}</span> pages
        </span>
      </div>
    </div>
  );
}
