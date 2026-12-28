import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, ChevronLeft, ChevronRight, Plus, ZoomIn, ZoomOut } from 'lucide-react';
import type { BookSettings, BookSpread, SketchPage, StickerItem } from '../types/sketchbook';
import { COVER_LEATHER_TEXTURE } from '../data/seedSketchbook';
import { getPaperBaseBg, getRibbonHex } from '../utils/bookMath';
import { playPageFlipSound, playPageSettleSound } from '../utils/paperSound';
import { FlexibleLeaf, type FlexibleLeafHandle } from './FlexibleLeaf';
import { PageContent } from './PageContent';
import type { HoloLightState } from './StickerLayer';

interface OpenBookProps {
  settings: BookSettings;
  pages: SketchPage[];
  spreads: BookSpread[];
  currentSpreadIndex: number;
  bookmarkSpreadIndex: number;
  onChangeSpread: (index: number) => void;
  onCloseBook: () => void;
  onToggleBookmark: () => void;
  onAddSketchToPage: (side: 'left' | 'right') => void;
  onEditPage: (page: SketchPage) => void;
  onInspectPage: (page: SketchPage) => void;
  onDeletePage: (page: SketchPage) => void;
  onCycleBlendMode: (page: SketchPage) => void;
  onAppendNewPage: () => void;
  selectedStickerId: string | null;
  onSelectSticker: (id: string | null) => void;
  onAddStickerToPage: (page: SketchPage) => void;
  onUpdatePageSticker: (pageId: string, stickerId: string, patch: Partial<StickerItem>) => void;
  onDeletePageSticker: (pageId: string, stickerId: string) => void;
}

interface FlipState {
  direction: 'next' | 'prev';
  fromIndex: number;
  toIndex: number;
  isDragging: boolean;
  progress: number; // 0..1
  grabY: number; // 0..1 vertical corner bias
  durationMs: number;
  completing: boolean;
}

const CURL_FLIP_MS = 560;
const SNAP_BACK_MS = 280;
const DRAG_THRESHOLD_PX = 7;
const COMPLETE_PROGRESS = 0.2;
const FLICK_VELOCITY_PX_MS = 0.28;

/** Silky organic paper easing: crisp peel, buoyant mid-arc float, cushiony soft landing */
function easePaperTurn(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5
    ? 2.2 * c * c * (1.2 - 0.4 * c)
    : 1 - Math.pow(1 - c, 2.75);
}

export function OpenBook({
  settings,
  pages,
  spreads,
  currentSpreadIndex,
  bookmarkSpreadIndex,
  onChangeSpread,
  onCloseBook,
  onToggleBookmark,
  onAddSketchToPage,
  onEditPage,
  onInspectPage,
  onDeletePage,
  onCycleBlendMode,
  onAppendNewPage,
  selectedStickerId,
  onSelectSticker,
  onAddStickerToPage,
  onUpdatePageSticker,
  onDeletePageSticker,
}: OpenBookProps) {
  // Default to full open sketchbook spread on ALL screens (phones can toggle Zoom Page anytime!)
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [mobileZoomed, setMobileZoomed] = useState(false);
  const showSinglePage = isMobile && mobileZoomed;
  const [mobilePageIndex, setMobilePageIndex] = useState<number>(() => {
    const spread = spreads[currentSpreadIndex];
    const num = spread?.rightPageNumber ?? spread?.leftPageNumber ?? 1;
    return Math.max(0, Math.min(pages.length - 1, num - 1));
  });
  const [hasFlippedOnce, setHasFlippedOnce] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Keep mobile index aligned when parent updates spread index (e.g., from Index drawer or Add Sketch)
  useEffect(() => {
    const spread = spreads[currentSpreadIndex];
    if (!spread) return;
    const targetNum = spread.rightPageNumber ?? spread.leftPageNumber;
    if (targetNum != null) {
      const targetIdx = Math.max(0, Math.min(pages.length - 1, targetNum - 1));
      setMobilePageIndex((prev) => {
        // Avoid overwriting when user is stepping between paired pages on mobile
        if (spread.leftPageNumber === prev + 1 || spread.rightPageNumber === prev + 1) {
          return prev;
        }
        return targetIdx;
      });
    }
  }, [currentSpreadIndex, spreads, pages.length]);

  useEffect(() => {
    if (mobilePageIndex >= pages.length) {
      setMobilePageIndex(Math.max(0, pages.length - 1));
    }
  }, [mobilePageIndex, pages.length]);

  // Unified logical index and count
  const activeIndex = showSinglePage
    ? Math.max(0, Math.min(pages.length - 1, mobilePageIndex))
    : Math.max(0, Math.min(spreads.length - 1, currentSpreadIndex));
  const totalItems = showSinglePage ? pages.length : spreads.length;

  const [flip, setFlip] = useState<FlipState | null>(null);
  const [controlsReady, setControlsReady] = useState(false);
  const [holoState, setHoloState] = useState<HoloLightState | undefined>(undefined);
  const holoRafRef = useRef<number | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const animRafRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const leafRef = useRef<FlexibleLeafHandle | null>(null);
  const underShadowRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let f2 = 0;
    const f1 = requestAnimationFrame(() => {
      f2 = requestAnimationFrame(() => setControlsReady(true));
    });
    return () => {
      cancelAnimationFrame(f1);
      if (f2) cancelAnimationFrame(f2);
    };
  }, []);
  const activeFlipParamsRef = useRef<{
    direction: 'next' | 'prev';
    progress: number;
    grabY: number;
  }>({ direction: 'next', progress: 0, grabY: 0.72 });

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    grabY: number;
    lockedDirection: 'next' | 'prev' | null;
    progress: number;
    width: number;
    isDragging: boolean;
  } | null>(null);

  const ribbon = getRibbonHex(settings.ribbonColor);
  const paperBaseBg = getPaperBaseBg(settings.paperTone);

  const currentSpread = spreads[Math.max(0, Math.min(spreads.length - 1, currentSpreadIndex))];
  const bookmarkPageIndex = settings.bookmarkPageIndex;
  const isBookmarkedHere = showSinglePage
    ? bookmarkPageIndex === activeIndex
    : bookmarkSpreadIndex === activeIndex;

  // Preload adjacent page artwork so flipping never shows a blank flash
  useEffect(() => {
    const urls = new Set<string>();
    const pushSpreadUrls = (idx: number) => {
      const s = spreads[idx];
      if (!s) return;
      if (s.leftPage?.imageUrl) urls.add(s.leftPage.imageUrl);
      if (s.rightPage?.imageUrl) urls.add(s.rightPage.imageUrl);
    };
    if (showSinglePage) {
      [activeIndex - 1, activeIndex, activeIndex + 1, activeIndex + 2].forEach((i) => {
        const u = pages[i]?.imageUrl;
        if (u) urls.add(u);
      });
    } else {
      pushSpreadUrls(currentSpreadIndex - 1);
      pushSpreadUrls(currentSpreadIndex);
      pushSpreadUrls(currentSpreadIndex + 1);
    }
    urls.forEach((src) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    });
  }, [activeIndex, currentSpreadIndex, showSinglePage, pages, spreads]);

  const hasVisibleHolo = useMemo(() => {
    if (showSinglePage) {
      return Boolean(pages[activeIndex]?.stickers?.some((s) => s.holographic));
    }
    const spread = spreads[Math.max(0, Math.min(spreads.length - 1, currentSpreadIndex))];
    return Boolean(
      spread?.leftPage?.stickers?.some((s) => s.holographic) ||
        spread?.rightPage?.stickers?.some((s) => s.holographic)
    );
  }, [activeIndex, currentSpreadIndex, pages, showSinglePage, spreads]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
      if (holoRafRef.current) cancelAnimationFrame(holoRafRef.current);
    };
  }, []);

  const commitIndex = useCallback(
    (toIdx: number) => {
      if (showSinglePage) {
        setMobilePageIndex(toIdx);
        // Keep spread index synced softly
        const spreadIdx = spreads.findIndex(
          (s) => s.leftPageNumber === toIdx + 1 || s.rightPageNumber === toIdx + 1
        );
        if (spreadIdx >= 0 && spreadIdx !== currentSpreadIndex) {
          onChangeSpread(spreadIdx);
        }
      } else {
        onChangeSpread(toIdx);
      }
    },
    [currentSpreadIndex, showSinglePage, onChangeSpread, spreads]
  );

  // Drive articulated multi-strip paper curl & sweeping underneath shadow at 60fps
  const applyLeafTransform = useCallback(
    (direction: 'next' | 'prev', progress: number, grabY = 0.72) => {
      const p = Math.max(0, Math.min(1, progress));
      activeFlipParamsRef.current = { direction, progress: p, grabY };

      // For mobile single-page 'prev', the leaf is hinged on the left and rolls from 1 -> 0
      const curlP = showSinglePage && direction === 'prev' ? 1 - p : p;
      leafRef.current?.applyCurl(curlP, grabY);

      const underShadow = underShadowRef.current;
      if (underShadow) {
        const bell = Math.sin(p * Math.PI);
        const sweepPct = direction === 'next' ? 100 - p * 100 : p * 100;
        underShadow.style.opacity = (bell * 0.56).toFixed(3);
        underShadow.style.background =
          direction === 'next'
            ? `linear-gradient(90deg, rgba(20,16,12,0.52) 0%, rgba(20,16,12,0.22) ${Math.max(8, sweepPct * 0.55).toFixed(1)}%, transparent ${Math.min(100, sweepPct + 22).toFixed(1)}%)`
            : `linear-gradient(270deg, rgba(20,16,12,0.52) 0%, rgba(20,16,12,0.22) ${Math.max(8, (100 - sweepPct) * 0.55).toFixed(1)}%, transparent ${Math.min(100, 100 - sweepPct + 22).toFixed(1)}%)`;
      }
    },
    [showSinglePage]
  );

  // Run silky rAF curl animation curve from startP -> targetP
  const runCurlAnimation = useCallback(
    (
      direction: 'next' | 'prev',
      startP: number,
      targetP: number,
      durationMs: number,
      grabY: number,
      onDone: () => void
    ) => {
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);

      const startTime = performance.now();
      const step = (now: number) => {
        const elapsed = now - startTime;
        const rawT = Math.min(1, elapsed / Math.max(80, durationMs));
        const eased = easePaperTurn(rawT);
        const curP = startP + (targetP - startP) * eased;
        applyLeafTransform(direction, curP, grabY);

        if (rawT < 1) {
          animRafRef.current = requestAnimationFrame(step);
        } else {
          animRafRef.current = null;
          onDone();
        }
      };

      // Kick off immediately so the very first rendered frame reflects the bend
      animRafRef.current = requestAnimationFrame(step);
    },
    [applyLeafTransform]
  );

  // Programmed supple curl flip (buttons, edge taps, keyboard arrows, drag release)
  const triggerFlip = useCallback(
    (
      direction: 'next' | 'prev',
      fromDragProgress?: number,
      velocityDuration?: number,
      grabY = 0.72
    ) => {
      if (flip && !flip.isDragging) return;
      const toIndex = direction === 'next' ? activeIndex + 1 : activeIndex - 1;

      if (toIndex < 0) {
        setFlip(null);
        onCloseBook();
        return;
      }
      if (toIndex >= totalItems) {
        setFlip(null);
        return;
      }

      setHasFlippedOnce(true);
      onSelectSticker(null);
      const startP = fromDragProgress ?? 0;
      const durationMs =
        velocityDuration ?? Math.max(260, Math.round(CURL_FLIP_MS * (1 - startP * 0.52)));

      // Subtle cotton-rag paper flip sound (softer if finishing an already half-dragged page)
      playPageFlipSound(startP > 0.35 ? 0.72 : 1);

      setFlip({
        direction,
        fromIndex: activeIndex,
        toIndex,
        isDragging: false,
        progress: startP,
        grabY,
        durationMs,
        completing: true,
      });

      runCurlAnimation(direction, startP, 1, durationMs, grabY, () => {
        commitIndex(toIndex);
        setFlip(null);
      });
    },
    [activeIndex, commitIndex, flip, onCloseBook, onSelectSticker, runCurlAnimation, totalItems]
  );

  const settleBack = useCallback(
    (direction: 'next' | 'prev', startP: number, grabY = 0.72) => {
      const durationMs = Math.max(160, Math.round(SNAP_BACK_MS * Math.max(0.45, startP)));
      playPageSettleSound();

      setFlip((prev) =>
        prev
          ? {
              ...prev,
              isDragging: false,
              completing: false,
              grabY,
              durationMs,
            }
          : null
      );

      runCurlAnimation(direction, startP, 0, durationMs, grabY, () => {
        setFlip(null);
      });
    },
    [runCurlAnimation]
  );

  // Unified Pointer Drag Handlers — works for Phone Thumb, Tablet Finger, AND Laptop Mouse!
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (flip && !flip.isDragging) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const grabY = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));

      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
        lastX: e.clientX,
        lastTime: performance.now(),
        grabY,
        lockedDirection: null,
        progress: 0,
        width: rect.width,
        isDragging: false,
      };
    },
    [flip]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Update interactive Pokemon-card holo vars directly on DOM (and throttled state ONLY when holo stickers exist & idle!)
      const stage = stageRef.current;
      const d = dragRef.current;
      if (stage) {
        const rect = stage.getBoundingClientRect();
        const px = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
        const py = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
        const hyp = Math.min(1, Math.max(0.22, Math.hypot((px - 50) / 50, (py - 50) / 50)));
        const angle = Math.round(92 + (px - 50) * 0.85 - (py - 50) * 0.45);
        stage.style.setProperty('--holo-x', `${px.toFixed(1)}%`);
        stage.style.setProperty('--holo-y', `${py.toFixed(1)}%`);
        stage.style.setProperty('--holo-bg-x', `${(20 + px * 0.6).toFixed(1)}%`);
        stage.style.setProperty('--holo-bg-y', `${(20 + py * 0.6).toFixed(1)}%`);
        stage.style.setProperty('--holo-angle', `${angle}deg`);
        stage.style.setProperty('--holo-hyp', hyp.toFixed(3));

        if (hasVisibleHolo && !d?.isDragging) {
          if (holoRafRef.current) cancelAnimationFrame(holoRafRef.current);
          holoRafRef.current = requestAnimationFrame(() => {
            holoRafRef.current = null;
            setHoloState({
              beamX: (px - 50) * 0.86,
              beamY: (py - 50) * 0.68,
              angleDeg: angle,
              intensity: hyp,
            });
          });
        }
      }
      if (!d || d.pointerId !== e.pointerId) return;

      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;

      if (!d.isDragging) {
        if (Math.abs(dx) < DRAG_THRESHOLD_PX && Math.abs(dy) < DRAG_THRESHOLD_PX) return;
        // Abort if vertical scroll intent
        if (Math.abs(dy) > Math.abs(dx) * 1.25) {
          dragRef.current = null;
          return;
        }

        const direction: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
        const toIndex = direction === 'next' ? activeIndex + 1 : activeIndex - 1;
        if (toIndex < 0 || toIndex >= totalItems) {
          dragRef.current = null;
          return;
        }

        d.isDragging = true;
        d.lockedDirection = direction;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
        setFlip({
          direction,
          fromIndex: activeIndex,
          toIndex,
          isDragging: true,
          progress: 0,
          grabY: d.grabY,
          durationMs: 0,
          completing: false,
        });
      }

      if (!d.lockedDirection) return;

      // Full page width for mobile single-page drag; half spread width for double-spread drag
      const dragSpan = showSinglePage ? d.width * 0.85 : d.width * 0.56;
      const raw = d.lockedDirection === 'next' ? -dx / dragSpan : dx / dragSpan;
      const progress = Math.max(0, Math.min(0.995, raw));

      d.progress = progress;
      d.lastX = e.clientX;
      d.lastTime = performance.now();

      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        applyLeafTransform(d.lockedDirection!, progress, d.grabY);
      });
    },
    [activeIndex, applyLeafTransform, hasVisibleHolo, showSinglePage, totalItems]
  );

  const handlePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      dragRef.current = null;

      if (!d.isDragging || !d.lockedDirection) return;

      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      const elapsed = Math.max(12, performance.now() - d.startTime);
      const totalDx = e.clientX - d.startX;
      const vx = totalDx / elapsed; // px/ms

      const flickedForward = d.lockedDirection === 'next' && vx < -FLICK_VELOCITY_PX_MS;
      const flickedBack = d.lockedDirection === 'prev' && vx > FLICK_VELOCITY_PX_MS;

      if (d.progress > COMPLETE_PROGRESS || flickedForward || flickedBack) {
        const remaining = 1 - d.progress;
        const speedBoost = Math.min(1, Math.abs(vx) / 0.85);
        const fastDuration = Math.max(
          220,
          Math.round(CURL_FLIP_MS * remaining * (1 - speedBoost * 0.35))
        );
        triggerFlip(d.lockedDirection, d.progress, fastDuration, d.grabY);
      } else {
        settleBack(d.lockedDirection, d.progress, d.grabY);
      }
    },
    [settleBack, triggerFlip]
  );

  // Keyboard arrow shortcuts for natural desktop reading
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerFlip('next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerFlip('prev');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerFlip]);

  // Dynamic paper stack thickness reflecting progress through the sketchbook
  const progressRatio = totalItems > 1 ? activeIndex / (totalItems - 1) : 0;
  const leftStackPx = Math.max(2, Math.round(2 + progressRatio * 10));
  const rightStackPx = Math.max(2, Math.round(2 + (1 - progressRatio) * 10));

  const footerLabel = useMemo(() => {
    if (showSinglePage) {
      return `p. ${activeIndex + 1} · ${activeIndex + 1} / ${pages.length}`;
    }
    return `${formatSpreadLabel(currentSpread)} · ${activeIndex + 1} / ${spreads.length}`;
  }, [activeIndex, currentSpread, showSinglePage, pages.length, spreads.length]);

  // Compute pages/spreads displayed during idle vs active drag/flip
  const fromSpread = flip && !showSinglePage ? spreads[flip.fromIndex] : currentSpread;
  const toSpread = flip && !showSinglePage ? spreads[flip.toIndex] : currentSpread;

  const baseLeftSpread = flip && !showSinglePage
    ? flip.direction === 'next'
      ? fromSpread
      : toSpread
    : currentSpread;
  const baseRightSpread = flip && !showSinglePage
    ? flip.direction === 'next'
      ? toSpread
      : fromSpread
    : currentSpread;

  const mobileFromPage = flip && showSinglePage ? pages[flip.fromIndex] : pages[activeIndex];
  const mobileToPage = flip && showSinglePage ? pages[flip.toIndex] : pages[activeIndex];
  const mobileUnderPage = flip && showSinglePage
    ? flip.direction === 'next'
      ? mobileToPage
      : mobileFromPage
    : pages[activeIndex];
  const mobileUnderNum = flip && showSinglePage
    ? flip.direction === 'next'
      ? flip.toIndex + 1
      : flip.fromIndex + 1
    : activeIndex + 1;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-3 md:px-6 lg:px-10">
      {/* Main 3D Stage — shares exact vertical center slot with ClosedBook for zero-jump opening */}
      <div className="relative flex flex-1 w-full items-center justify-center">
        {/* Studio desk floating ambient cast shadow beneath open book */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[calc(50%+min(35.5dvh,380px))] h-8 md:h-10 w-[86%] max-w-[1060px] rounded-[100%] bg-stone-950/30 blur-2xl dark:bg-black/75"
        />

        <div
          ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="book-stage relative flex cursor-grab select-none items-center justify-center active:cursor-grabbing"
        style={
          showSinglePage
            ? {
                width: 'min(390px, 88vw, calc(66dvh / 1.414))',
                aspectRatio: '1 / 1.414',
                touchAction: 'pan-y',
              }
            : {
                width: 'min(1080px, 94vw, calc(71dvh * 1.414))',
                aspectRatio: '1.414 / 1',
                touchAction: 'pan-y',
              }
        }
      >
        {/* Black Pebbled Leather Hardcover Outer Board */}
        <div
          className="relative h-full w-full rounded-[7px] p-[5px] sm:p-[6px] md:p-[9px]"
          style={{
            backgroundColor: '#111110',
            backgroundImage: `url(${COVER_LEATHER_TEXTURE})`,
            backgroundSize: showSinglePage ? '280px auto' : '360px auto',
            boxShadow: `
              0 28px 60px -18px rgba(0, 0, 0, 0.5),
              0 8px 22px -10px rgba(0, 0, 0, 0.4),
              inset 0 1px 0 rgba(255, 255, 255, 0.14),
              inset 0 -2px 3px rgba(0, 0, 0, 0.72)
            `,
          }}
        >
          {showSinglePage ? (
            /* ================= MOBILE PORTRAIT SINGLE-PAGE READER ================= */
            <>
              {/* Right cream stacked paper edge thickness */}
              <div
                aria-hidden="true"
                className="paper-edge-vertical pointer-events-none absolute top-[6px] bottom-[6px] right-[6px] rounded-r-[1px] transition-opacity duration-300"
                style={{
                  width: `${rightStackPx}px`,
                  boxShadow: 'inset -1px 0 3px rgba(0,0,0,0.22)',
                  opacity: activeIndex === pages.length - 1 ? 0.25 : 0.94,
                }}
              />

              <div
                className="preserve-3d relative h-full w-full overflow-visible rounded-[2px]"
                style={{
                  width: `calc(100% - ${Math.min(rightStackPx, 6)}px)`,
                  backgroundColor: paperBaseBg,
                  boxShadow: '0 2px 10px rgba(0,0,0,0.25)',
                }}
              >
                {/* Static Underneath Page */}
                <div className="relative h-full w-full overflow-hidden rounded-[2px]">
                  <PageContent
                    page={mobileUnderPage}
                    pageNumber={mobileUnderNum}
                    side="right"
                    paperTone={settings.paperTone}
                    bookTitle={settings.title}
                    bookOwner={settings.owner}
                    bookYear={settings.year}
                    isSingleMobileView
                    onAddSketchToPage={onAddSketchToPage}
                    onEditPage={onEditPage}
                    onInspectPage={onInspectPage}
                    onDeletePage={onDeletePage}
                    onCycleBlendMode={onCycleBlendMode}
                    selectedStickerId={selectedStickerId}
                    holoState={holoState}
                    onSelectSticker={onSelectSticker}
                    onAddStickerToPage={onAddStickerToPage}
                    onUpdatePageSticker={onUpdatePageSticker}
                    onDeletePageSticker={onDeletePageSticker}
                  />

                  {/* Dynamic sweeping shadow cast by curving paper sheet */}
                  {flip && (
                    <div
                      ref={underShadowRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-30"
                      style={{ opacity: 0 }}
                    />
                  )}
                </div>

                {/* Articulated 10-Strip Flexible Curling Mobile Leaf */}
                {flip && (
                  <div className="preserve-3d pointer-events-none absolute inset-0 z-40">
                    <FlexibleLeaf
                      ref={leafRef}
                      hinge="left"
                      paperBg={paperBaseBg}
                      initialProgress={flip.direction === 'next' ? flip.progress : 1 - flip.progress}
                      initialGrabY={flip.grabY}
                      frontNode={
                        <PageContent
                          page={flip.direction === 'next' ? mobileFromPage : mobileToPage}
                          pageNumber={
                            flip.direction === 'next' ? flip.fromIndex + 1 : flip.toIndex + 1
                          }
                          side="right"
                          paperTone={settings.paperTone}
                          bookTitle={settings.title}
                          bookOwner={settings.owner}
                          bookYear={settings.year}
                          isSingleMobileView
                          interactive={false}
                        />
                      }
                      backNode={
                        <div
                          className="h-full w-full"
                          style={{
                            backgroundColor: paperBaseBg,
                            backgroundImage:
                              'linear-gradient(90deg, rgba(0,0,0,0.06) 0%, rgba(255,255,255,0.08) 28%, rgba(0,0,0,0.04) 100%)',
                          }}
                        />
                      }
                    />
                  </div>
                )}

                {/* Subtle stitched spine ribbon tucked down left gutter on mobile */}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onToggleBookmark}
                  aria-label={isBookmarkedHere ? 'Ribbon bookmark placed here' : 'Place ribbon bookmark here'}
                  className={`absolute left-[10px] z-30 cursor-pointer transition-all duration-300 ${
                    isBookmarkedHere ? 'top-0 h-14 opacity-100' : 'top-0 h-7 opacity-40'
                  }`}
                  style={{ width: '9px' }}
                >
                  <div
                    className="h-full w-full shadow-sm"
                    style={{
                      background: `linear-gradient(90deg, ${ribbon.dark} 0%, ${ribbon.highlight} 35%, ${ribbon.main} 70%, ${ribbon.dark} 100%)`,
                      clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
                    }}
                  />
                </button>
              </div>
            </>
          ) : (
            /* ================= TABLET & LAPTOP DOUBLE-PAGE SPREAD ================= */
            <>
              {/* Left stacked cream paper edge thickness */}
              <div
                aria-hidden="true"
                className="paper-edge-vertical pointer-events-none absolute top-[9px] bottom-[9px] left-[9px] rounded-l-[1px] transition-opacity duration-300"
                style={{
                  width: `${leftStackPx}px`,
                  boxShadow: 'inset 1px 0 3px rgba(0,0,0,0.22)',
                  opacity: activeIndex === 0 ? 0.15 : 0.92,
                }}
              />

              {/* Right stacked cream paper edge thickness */}
              <div
                aria-hidden="true"
                className="paper-edge-vertical pointer-events-none absolute top-[9px] bottom-[9px] right-[9px] rounded-r-[1px] transition-opacity duration-300"
                style={{
                  width: `${rightStackPx}px`,
                  boxShadow: 'inset -1px 0 3px rgba(0,0,0,0.22)',
                  opacity: activeIndex === spreads.length - 1 ? 0.3 : 0.95,
                }}
              />

              {/* Inner Double-Page Paper Block */}
              <div
                className="preserve-3d relative grid h-full w-full grid-cols-2 overflow-visible rounded-[2px]"
                style={{
                  marginLeft: `${Math.min(leftStackPx, 6)}px`,
                  width: `calc(100% - ${Math.min(leftStackPx, 6) + Math.min(rightStackPx, 6)}px)`,
                  backgroundColor: paperBaseBg,
                  boxShadow: '0 2px 10px rgba(0,0,0,0.25)',
                }}
              >
                {/* Left Static Base Page */}
                <div className="relative h-full w-full overflow-hidden rounded-l-[2px]">
                  <PageContent
                    page={baseLeftSpread.leftPage}
                    pageNumber={baseLeftSpread.leftPageNumber}
                    side="left"
                    paperTone={settings.paperTone}
                    bookTitle={settings.title}
                    bookOwner={settings.owner}
                    bookYear={settings.year}
                    isFrontEndpaper={baseLeftSpread.isFrontEndpaper}
                    onAddSketchToPage={onAddSketchToPage}
                    onEditPage={onEditPage}
                    onInspectPage={onInspectPage}
                    onDeletePage={onDeletePage}
                    onCycleBlendMode={onCycleBlendMode}
                    selectedStickerId={selectedStickerId}
                    holoState={holoState}
                    onSelectSticker={onSelectSticker}
                    onAddStickerToPage={onAddStickerToPage}
                    onUpdatePageSticker={onUpdatePageSticker}
                    onDeletePageSticker={onDeletePageSticker}
                  />

                  {flip && flip.direction === 'prev' && (
                    <div
                      ref={underShadowRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-30"
                      style={{ opacity: 0 }}
                    />
                  )}
                </div>

                {/* Right Static Base Page */}
                <div className="relative h-full w-full overflow-hidden rounded-r-[2px]">
                  <PageContent
                    page={baseRightSpread.rightPage}
                    pageNumber={baseRightSpread.rightPageNumber}
                    side="right"
                    paperTone={settings.paperTone}
                    bookTitle={settings.title}
                    bookOwner={settings.owner}
                    bookYear={settings.year}
                    isBackEndpaper={baseRightSpread.isBackEndpaper}
                    onAddSketchToPage={onAddSketchToPage}
                    onEditPage={onEditPage}
                    onInspectPage={onInspectPage}
                    onDeletePage={onDeletePage}
                    onCycleBlendMode={onCycleBlendMode}
                    selectedStickerId={selectedStickerId}
                    holoState={holoState}
                    onSelectSticker={onSelectSticker}
                    onAddStickerToPage={onAddStickerToPage}
                    onUpdatePageSticker={onUpdatePageSticker}
                    onDeletePageSticker={onDeletePageSticker}
                  />

                  {flip && flip.direction === 'next' && (
                    <div
                      ref={underShadowRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-30"
                      style={{ opacity: 0 }}
                    />
                  )}
                </div>

                {/* Articulated 10-Strip Flexible Curling Paper Sheet (Next) */}
                {flip && flip.direction === 'next' && (
                  <div className="preserve-3d pointer-events-none absolute inset-y-0 left-1/2 z-40 w-1/2">
                    <FlexibleLeaf
                      ref={leafRef}
                      hinge="left"
                      paperBg={paperBaseBg}
                      initialProgress={flip.progress}
                      initialGrabY={flip.grabY}
                      frontNode={
                        <PageContent
                          page={fromSpread.rightPage}
                          pageNumber={fromSpread.rightPageNumber}
                          side="right"
                          paperTone={settings.paperTone}
                          bookTitle={settings.title}
                          bookOwner={settings.owner}
                          bookYear={settings.year}
                          isBackEndpaper={fromSpread.isBackEndpaper}
                          interactive={false}
                        />
                      }
                      backNode={
                        <PageContent
                          page={toSpread.leftPage}
                          pageNumber={toSpread.leftPageNumber}
                          side="left"
                          paperTone={settings.paperTone}
                          bookTitle={settings.title}
                          bookOwner={settings.owner}
                          bookYear={settings.year}
                          isFrontEndpaper={toSpread.isFrontEndpaper}
                          interactive={false}
                        />
                      }
                    />
                  </div>
                )}

                {/* Articulated 10-Strip Flexible Curling Paper Sheet (Prev) */}
                {flip && flip.direction === 'prev' && (
                  <div className="preserve-3d pointer-events-none absolute inset-y-0 left-0 z-40 w-1/2">
                    <FlexibleLeaf
                      ref={leafRef}
                      hinge="right"
                      paperBg={paperBaseBg}
                      initialProgress={flip.progress}
                      initialGrabY={flip.grabY}
                      frontNode={
                        <PageContent
                          page={fromSpread.leftPage}
                          pageNumber={fromSpread.leftPageNumber}
                          side="left"
                          paperTone={settings.paperTone}
                          bookTitle={settings.title}
                          bookOwner={settings.owner}
                          bookYear={settings.year}
                          isFrontEndpaper={fromSpread.isFrontEndpaper}
                          interactive={false}
                        />
                      }
                      backNode={
                        <PageContent
                          page={toSpread.rightPage}
                          pageNumber={toSpread.rightPageNumber}
                          side="right"
                          paperTone={settings.paperTone}
                          bookTitle={settings.title}
                          bookOwner={settings.owner}
                          bookYear={settings.year}
                          isBackEndpaper={toSpread.isBackEndpaper}
                          interactive={false}
                        />
                      }
                    />
                  </div>
                )}

                {/* Center Sewn Binding Gutter Crease */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-px -translate-x-1/2 bg-stone-950/35"
                />

                {/* Movable Woven Silk Ribbon Bookmark */}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onToggleBookmark}
                  title={isBookmarkedHere ? 'Ribbon bookmark placed here' : 'Move ribbon bookmark to this spread'}
                  aria-label={isBookmarkedHere ? 'Ribbon bookmark placed here' : 'Move ribbon bookmark to this spread'}
                  className={`absolute left-1/2 z-30 -translate-x-1/2 cursor-pointer transition-all duration-300 focus-visible:outline-none ${
                    isBookmarkedHere
                      ? 'top-0 -bottom-[38px] opacity-100'
                      : 'top-0 h-14 opacity-40 hover:h-20 hover:opacity-85'
                  }`}
                  style={{ width: '11px' }}
                >
                  <div
                    className="h-full w-full shadow-[1px_0_4px_rgba(0,0,0,0.3)]"
                    style={{
                      background: `linear-gradient(90deg, ${ribbon.dark} 0%, ${ribbon.highlight} 30%, ${ribbon.main} 60%, ${ribbon.dark} 100%)`,
                      clipPath: isBookmarkedHere
                        ? 'polygon(0 0, 100% 0, 100% 100%, 50% 96.5%, 0 100%)'
                        : 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
                    }}
                  />
                </button>

                {/* Discreet edge click flip affordances */}
                <button
                  type="button"
                  onClick={() => triggerFlip('prev')}
                  aria-label={activeIndex === 0 ? 'Close sketchbook' : 'Previous spread'}
                  title={activeIndex === 0 ? 'Close sketchbook' : 'Previous spread'}
                  className="group/prev absolute top-14 bottom-12 left-0 z-[15] w-[10%] cursor-pointer focus-visible:outline-none"
                >
                  <div className="pointer-events-none flex h-full items-center pl-2 opacity-0 transition-opacity duration-200 group-hover/prev:opacity-100">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-900/12 text-stone-800 backdrop-blur-sm">
                      <ChevronLeft className="h-4 w-4" strokeWidth={1.8} />
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => triggerFlip('next')}
                  disabled={activeIndex >= totalItems - 1}
                  aria-label="Next spread"
                  title={activeIndex >= totalItems - 1 ? 'End of sketchbook' : 'Next spread'}
                  className="group/next absolute top-14 bottom-12 right-0 z-[15] w-[10%] cursor-pointer disabled:cursor-default focus-visible:outline-none"
                >
                  {activeIndex < totalItems - 1 && (
                    <div className="pointer-events-none flex h-full items-center justify-end pr-2 opacity-0 transition-opacity duration-200 group-hover/next:opacity-100">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-900/12 text-stone-800 backdrop-blur-sm">
                        <ChevronRight className="h-4 w-4" strokeWidth={1.8} />
                      </span>
                    </div>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      </div>

      {/* Bottom Navigation Bar — exact matching height slot to ClosedBook so opening never jumps! */}
      <div
        className={`safe-pb relative z-20 mt-6 md:mt-8 flex min-h-[56px] flex-col items-center justify-center gap-1.5 transition-all duration-300 ease-out ${
          controlsReady ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0'
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-5 text-xs text-stone-600 dark:text-stone-400">
          <button
            type="button"
            onClick={() => triggerFlip('prev')}
            className="flex min-h-[40px] sm:min-h-0 items-center gap-1 rounded-full px-3.5 sm:px-2.5 py-1.5 transition-colors hover:bg-stone-900/5 hover:text-stone-900 dark:hover:bg-white/10 dark:hover:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40"
          >
            <ChevronLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.8} />
            <span>{activeIndex === 0 ? 'Close' : 'Prev'}</span>
          </button>

          <span className="font-mono text-[11px] tabular-nums tracking-[0.04em] text-stone-500 dark:text-stone-400 whitespace-nowrap shrink-0">
            {footerLabel}
          </span>

          {activeIndex < totalItems - 1 ? (
            <button
              type="button"
              onClick={() => triggerFlip('next')}
              className="flex min-h-[40px] sm:min-h-0 items-center gap-1 rounded-full px-3.5 sm:px-2.5 py-1.5 transition-colors hover:bg-stone-900/5 hover:text-stone-900 dark:hover:bg-white/10 dark:hover:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.8} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onAppendNewPage}
              className="flex min-h-[40px] sm:min-h-0 items-center gap-1 rounded-full px-3.5 sm:px-2.5 py-1.5 font-medium text-stone-800 transition-colors hover:bg-stone-900/5 dark:text-stone-200 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40"
            >
              <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.8} />
              <span>New Page</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleBookmark}
            title={isBookmarkedHere ? 'Ribbon bookmark is here' : 'Place ribbon bookmark here'}
            aria-label={isBookmarkedHere ? 'Ribbon bookmark is here' : 'Place ribbon bookmark here'}
            className={`flex min-h-[40px] sm:min-h-0 items-center gap-1 rounded-full px-2.5 py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500/40 ${
              isBookmarkedHere
                ? 'text-stone-900 dark:text-stone-100 font-medium'
                : 'text-stone-500 hover:bg-stone-900/5 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-white/10'
            }`}
          >
            <Bookmark
              className="h-4 w-4 sm:h-3.5 sm:w-3.5"
              strokeWidth={1.8}
              style={{
                fill: isBookmarkedHere ? ribbon.main : 'transparent',
                color: isBookmarkedHere ? ribbon.main : undefined,
              }}
            />
            <span className="hidden sm:inline">{isBookmarkedHere ? 'Bookmarked' : 'Bookmark'}</span>
          </button>

          {/* Mobile Full-Book <-> Zoomed-Page toggle */}
          {isMobile && (
            <button
              type="button"
              onClick={() => {
                setFlip(null);
                setMobileZoomed((z) => !z);
              }}
              aria-label={mobileZoomed ? 'Show full double-page sketchbook' : 'Zoom into single page'}
              title={mobileZoomed ? 'Full Book' : 'Zoom Page'}
              className="flex min-h-[40px] items-center gap-1 rounded-full border border-stone-900/15 bg-white/70 px-3 py-1.5 text-[11px] font-medium text-stone-800 backdrop-blur-sm dark:border-white/15 dark:bg-white/10 dark:text-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {mobileZoomed ? (
                <>
                  <ZoomOut className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span>Full</span>
                </>
              ) : (
                <>
                  <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span>Zoom</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Quiet gesture hint that fades after first flip */}
        {!hasFlippedOnce && (
          <p className="text-[11px] text-stone-400 dark:text-stone-500 transition-opacity duration-300">
            {isMobile
              ? mobileZoomed
                ? 'Swipe page or tap Full to view the whole spread'
                : 'Swipe to flip · Tap Zoom for a closer single-page view'
              : 'Drag page, click edge, or press Next to flip'}
          </p>
        )}
      </div>
    </div>
  );
}

function formatSpreadLabel(spread: BookSpread): string {
  if (spread.leftPageNumber && spread.rightPageNumber) {
    return `pp. ${spread.leftPageNumber}–${spread.rightPageNumber}`;
  }
  if (spread.leftPageNumber) {
    return `p. ${spread.leftPageNumber}`;
  }
  if (spread.rightPageNumber) {
    return `p. ${spread.rightPageNumber}`;
  }
  return 'Endpaper';
}
