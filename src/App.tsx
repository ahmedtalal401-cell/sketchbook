/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BookSettings,
  PageGuide,
  ScanAdjustments,
  SketchPage,
  SketchbookData,
  StickerFinish,
  StickerItem,
} from './types/sketchbook';
import { createSeedSketchbook, DEFAULT_SCAN_ADJUSTMENTS } from './data/seedSketchbook';
import {
  BLEND_MODE_OPTIONS,
  buildSpreads,
  findSpreadForPageIndex,
  getNextBlendMode,
} from './utils/bookMath';
import {
  exportSketchbookFile,
  loadSketchbook,
  parseImportedSketchbook,
  saveSketchbook,
} from './utils/storage';
import { isSoundMuted, playCoverSound, setSoundMuted } from './utils/paperSound';
import { TopBar } from './components/TopBar';
import { ClosedBook } from './components/ClosedBook';
import { OpenBook } from './components/OpenBook';
import { UploadModal } from './components/UploadModal';
import { LightboxModal } from './components/LightboxModal';
import { IndexDrawer } from './components/IndexDrawer';
import { SettingsModal } from './components/SettingsModal';
import { StickerModal, type StickerTarget } from './components/StickerModal';

export default function App() {
  const [data, setData] = useState<SketchbookData>(() => createSeedSketchbook());
  const [hydrated, setHydrated] = useState(false);

  const [isOpen, setIsOpen] = useState(false);
  const [isOpeningAnim, setIsOpeningAnim] = useState(false);
  const [isCrossfading, setIsCrossfading] = useState(false);
  const [currentSpreadIndex, setCurrentSpreadIndex] = useState(0);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<SketchPage | null>(null);
  const [inspectingPage, setInspectingPage] = useState<SketchPage | null>(null);
  const [indexOpen, setIndexOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [stickerModalOpen, setStickerModalOpen] = useState(false);
  const [stickerDefaultTargetKey, setStickerDefaultTargetKey] = useState<string>('cover');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [soundMuted, setSoundMutedState] = useState<boolean>(() => isSoundMuted());
  const [notice, setNotice] = useState<string | null>(null);

  const openTimerRef = useRef<number | null>(null);
  const crossfadeTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  }, []);

  // Load persisted sketchbook from IndexedDB on boot
  useEffect(() => {
    let active = true;
    void loadSketchbook().then((loaded) => {
      if (!active) return;
      setData(loaded);
      setHydrated(true);
    });
    return () => {
      active = false;
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
      if (crossfadeTimerRef.current) window.clearTimeout(crossfadeTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Sync Tailwind dark variant class on <html>
  useEffect(() => {
    const isDark = data.settings.studioTheme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
  }, [data.settings.studioTheme]);

  // Persist every update cleanly after hydration
  useEffect(() => {
    if (!hydrated) return;
    void saveSketchbook(data);
  }, [data, hydrated]);

  const spreads = useMemo(() => buildSpreads(data.pages), [data.pages]);

  const bookmarkSpreadIndex = useMemo(
    () => findSpreadForPageIndex(spreads, data.settings.bookmarkPageIndex),
    [spreads, data.settings.bookmarkPageIndex]
  );

  // Clamp spread index if pages are deleted
  useEffect(() => {
    if (currentSpreadIndex >= spreads.length) {
      setCurrentSpreadIndex(Math.max(0, spreads.length - 1));
    }
  }, [spreads.length, currentSpreadIndex]);

  // Escape closes modals or closes open sketchbook gracefully
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (inspectingPage) return; // Lightbox handles its own Escape
      if (uploadModalOpen) {
        setUploadModalOpen(false);
        return;
      }
      if (stickerModalOpen) {
        setStickerModalOpen(false);
        return;
      }
      if (indexOpen) {
        setIndexOpen(false);
        return;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (selectedStickerId) {
        setSelectedStickerId(null);
        return;
      }
      if (isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [indexOpen, inspectingPage, isOpen, selectedStickerId, settingsOpen, stickerModalOpen, uploadModalOpen]);

  const handleOpenBook = useCallback(() => {
    if (isOpen || isOpeningAnim) return;
    playCoverSound(true);
    setCurrentSpreadIndex(0);
    setIsOpeningAnim(true);
    setIsCrossfading(false);

    if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
    if (crossfadeTimerRef.current) window.clearTimeout(crossfadeTimerRef.current);

    // Mount OpenBook underneath at exact geometry as cover lands flat, then softly dissolve ClosedBook away
    openTimerRef.current = window.setTimeout(() => {
      setIsCrossfading(true);
      crossfadeTimerRef.current = window.setTimeout(() => {
        setIsOpen(true);
        setIsOpeningAnim(false);
        setIsCrossfading(false);
      }, 280);
    }, 520);
  }, [isOpen, isOpeningAnim]);

  const handleToggleOpen = useCallback(() => {
    if (isOpen || isCrossfading) {
      playCoverSound(false);
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
      if (crossfadeTimerRef.current) window.clearTimeout(crossfadeTimerRef.current);
      setIsOpeningAnim(false);
      setIsCrossfading(false);
      setIsOpen(false);
    } else {
      handleOpenBook();
    }
  }, [handleOpenBook, isCrossfading, isOpen]);

  const handleToggleSound = useCallback(() => {
    setSoundMutedState((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<BookSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleToggleTheme = useCallback(() => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        studioTheme: prev.settings.studioTheme === 'dark' ? 'light' : 'dark',
      },
    }));
  }, []);

  const handleToggleBookmark = useCallback(() => {
    const spread = spreads[currentSpreadIndex];
    if (!spread) return;
    const targetPageNum = spread.leftPageNumber ?? spread.rightPageNumber ?? 1;
    const targetIdx = Math.max(0, targetPageNum - 1);
    handleUpdateSettings({ bookmarkPageIndex: targetIdx });
    showNotice('Ribbon bookmark moved to this spread');
  }, [currentSpreadIndex, handleUpdateSettings, showNotice, spreads]);

  const handleOpenAddModal = useCallback(() => {
    setEditingPage(null);
    setUploadModalOpen(true);
  }, []);

  const handleAddSketchToSide = useCallback((_side: 'left' | 'right') => {
    setEditingPage(null);
    setUploadModalOpen(true);
  }, []);

  const handleSaveSingle = useCallback(
    (payload: {
      id?: string;
      kind: 'sketch' | 'blank';
      title: string;
      medium: string;
      date: string;
      note: string;
      imageUrl?: string;
      imageWidth?: number;
      imageHeight?: number;
      pageGuide: PageGuide;
      scan: ScanAdjustments;
    }) => {
      setData((prev) => {
        if (payload.id) {
          const updatedPages = prev.pages.map((p) =>
            p.id === payload.id
              ? {
                  ...p,
                  kind: payload.kind,
                  title: payload.title,
                  medium: payload.medium,
                  date: payload.date,
                  note: payload.note,
                  imageUrl: payload.kind === 'blank' ? undefined : payload.imageUrl,
                  imageWidth: payload.imageWidth,
                  imageHeight: payload.imageHeight,
                  pageGuide: payload.pageGuide,
                  scan: payload.scan,
                }
              : p
          );
          return { ...prev, pages: updatedPages };
        }

        const newPage: SketchPage = {
          id: `page-${Date.now()}`,
          createdAt: new Date().toISOString(),
          kind: payload.kind,
          title: payload.title,
          medium: payload.medium,
          date: payload.date,
          note: payload.note,
          imageUrl: payload.imageUrl,
          imageWidth: payload.imageWidth,
          imageHeight: payload.imageHeight,
          pageGuide: payload.pageGuide,
          scan: payload.scan,
        };

        // Insert into an empty trailing blank page if one exists, otherwise append
        const pages = [...prev.pages];
        pages.push(newPage);

        const nextSpreads = buildSpreads(pages);
        const targetSpread = findSpreadForPageIndex(nextSpreads, pages.length - 1);
        window.setTimeout(() => {
          setIsOpen(true);
          setCurrentSpreadIndex(targetSpread);
        }, 0);

        return { ...prev, pages };
      });

      showNotice(payload.id ? 'Page updated' : payload.kind === 'blank' ? 'Blank sheet added' : 'Sketch added to book');
    },
    [showNotice]
  );

  const handleSavePanoramic = useCallback(
    (payload: {
      spreadGroupId?: string;
      title: string;
      medium: string;
      date: string;
      note: string;
      imageUrl: string;
      imageWidth?: number;
      imageHeight?: number;
      scan: ScanAdjustments;
    }) => {
      setData((prev) => {
        if (payload.spreadGroupId) {
          const updated = prev.pages.map((p) =>
            p.spreadGroupId === payload.spreadGroupId
              ? {
                  ...p,
                  title: payload.title,
                  medium: payload.medium,
                  date: payload.date,
                  note: payload.note,
                  imageUrl: payload.imageUrl,
                  imageWidth: payload.imageWidth,
                  imageHeight: payload.imageHeight,
                  scan: payload.scan,
                }
              : p
          );
          return { ...prev, pages: updated };
        }

        const groupId = `spread-${Date.now()}`;
        const now = new Date().toISOString();
        const leftPage: SketchPage = {
          id: `page-${Date.now()}-l`,
          createdAt: now,
          kind: 'panoramic-left',
          spreadGroupId: groupId,
          title: payload.title,
          medium: payload.medium,
          date: payload.date,
          note: payload.note,
          imageUrl: payload.imageUrl,
          imageWidth: payload.imageWidth,
          imageHeight: payload.imageHeight,
          scan: payload.scan,
        };
        const rightPage: SketchPage = {
          id: `page-${Date.now()}-r`,
          createdAt: now,
          kind: 'panoramic-right',
          spreadGroupId: groupId,
          title: payload.title,
          medium: payload.medium,
          date: payload.date,
          note: payload.note,
          imageUrl: payload.imageUrl,
          imageWidth: payload.imageWidth,
          imageHeight: payload.imageHeight,
          scan: payload.scan,
        };

        const pages = [...prev.pages, leftPage, rightPage];
        const nextSpreads = buildSpreads(pages);
        const targetSpread = findSpreadForPageIndex(nextSpreads, pages.length - 1);
        window.setTimeout(() => {
          setIsOpen(true);
          setCurrentSpreadIndex(targetSpread);
        }, 0);

        return { ...prev, pages };
      });
      showNotice(payload.spreadGroupId ? 'Spread updated' : 'Panoramic spread placed');
    },
    [showNotice]
  );

  const handleAppendBlankPage = useCallback(() => {
    setData((prev) => {
      const blankPage: SketchPage = {
        id: `page-${Date.now()}`,
        createdAt: new Date().toISOString(),
        kind: 'blank',
        pageGuide: prev.settings.defaultPageGuide,
        scan: { ...DEFAULT_SCAN_ADJUSTMENTS },
      };
      const pages = [...prev.pages, blankPage];
      const nextSpreads = buildSpreads(pages);
      const targetSpread = findSpreadForPageIndex(nextSpreads, pages.length - 1);
      window.setTimeout(() => setCurrentSpreadIndex(targetSpread), 0);
      return { ...prev, pages };
    });
    showNotice('New blank page added');
  }, [showNotice]);

  const handleDeletePage = useCallback(
    (page: SketchPage) => {
      if (page.kind === 'title' && data.pages.length <= 1) return;
      setData((prev) => {
        const remaining = page.spreadGroupId
          ? prev.pages.filter((p) => p.spreadGroupId !== page.spreadGroupId)
          : prev.pages.filter((p) => p.id !== page.id);
        if (remaining.length === 0) return prev;
        return { ...prev, pages: remaining };
      });
      showNotice('Page removed');
    },
    [data.pages.length, showNotice]
  );

  const handleCycleBlendMode = useCallback(
    (page: SketchPage) => {
      const nextMode = getNextBlendMode(page.scan.blendMode);
      const label = BLEND_MODE_OPTIONS.find((o) => o.value === nextMode)?.label ?? nextMode;
      setData((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => {
          const isMatch = page.spreadGroupId
            ? p.spreadGroupId === page.spreadGroupId
            : p.id === page.id;
          if (!isMatch) return p;
          return {
            ...p,
            scan: { ...p.scan, blendMode: nextMode },
          };
        }),
      }));
      showNotice(`Blend: ${label}`);
    },
    [showNotice]
  );

  // Build valid sticker placement targets based on whether book is closed or open
  const stickerTargets = useMemo<StickerTarget[]>(() => {
    const list: StickerTarget[] = [{ kind: 'cover', label: 'Front Cover' }];
    if (isOpen) {
      const spread = spreads[currentSpreadIndex];
      if (spread?.leftPage) {
        list.push({
          kind: 'page',
          pageId: spread.leftPage.id,
          label: `Left (p. ${spread.leftPageNumber})`,
        });
      }
      if (spread?.rightPage) {
        list.push({
          kind: 'page',
          pageId: spread.rightPage.id,
          label: `Right (p. ${spread.rightPageNumber})`,
        });
      }
    }
    return list;
  }, [currentSpreadIndex, isOpen, spreads]);

  const handleOpenStickersFromTopBar = useCallback(() => {
    if (!isOpen) {
      setStickerDefaultTargetKey('cover');
    } else {
      const spread = spreads[currentSpreadIndex];
      const preferredPage = spread?.rightPage ?? spread?.leftPage;
      setStickerDefaultTargetKey(preferredPage ? preferredPage.id : 'cover');
    }
    setStickerModalOpen(true);
  }, [currentSpreadIndex, isOpen, spreads]);

  const handleOpenStickersForPage = useCallback((page: SketchPage) => {
    setStickerDefaultTargetKey(page.id);
    setStickerModalOpen(true);
  }, []);

  const handlePlaceSticker = useCallback(
    (payload: {
      target: StickerTarget;
      imageUrl: string;
      finish: StickerFinish;
      holographic: boolean;
      puffy: boolean;
      saveToTray: boolean;
    }) => {
      const id = `stk-${Date.now()}`;
      setData((prev) => {
        const existingSaved = prev.savedStickers || [];
        const nextSaved =
          payload.saveToTray && !existingSaved.includes(payload.imageUrl)
            ? [payload.imageUrl, ...existingSaved].slice(0, 24)
            : existingSaved;

        if (payload.target.kind === 'cover') {
          const prevList = prev.settings.coverStickers || [];
          const jitter = ((prevList.length % 5) - 2) * 5;
          const nextSticker: StickerItem = {
            id,
            imageUrl: payload.imageUrl,
            x: 50 + jitter,
            y: 48 + jitter,
            scale: 0.28,
            rotation: ((prevList.length % 3) - 1) * 7,
            finish: payload.finish,
            holographic: payload.holographic,
            puffy: payload.puffy,
            zIndex: prevList.length,
          };
          return {
            ...prev,
            savedStickers: nextSaved,
            settings: {
              ...prev.settings,
              coverStickers: [...prevList, nextSticker],
            },
          };
        }

        const targetPageId = payload.target.pageId;
        const nextPages = prev.pages.map((p) => {
          if (p.id !== targetPageId) return p;
          const prevList = p.stickers || [];
          const jitter = ((prevList.length % 5) - 2) * 6;
          const nextSticker: StickerItem = {
            id,
            imageUrl: payload.imageUrl,
            x: 52 + jitter,
            y: 46 + jitter,
            scale: 0.28,
            rotation: ((prevList.length % 3) - 1) * 6,
            finish: payload.finish,
            holographic: payload.holographic,
            puffy: payload.puffy,
            zIndex: prevList.length,
          };
          return { ...p, stickers: [...prevList, nextSticker] };
        });

        return { ...prev, savedStickers: nextSaved, pages: nextPages };
      });
      setSelectedStickerId(id);
      showNotice(`Sticker placed on ${payload.target.label.toLowerCase()} — drag to position`);
    },
    [showNotice]
  );

  const handleUpdateCoverSticker = useCallback((id: string, patch: Partial<StickerItem>) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        coverStickers: (prev.settings.coverStickers || []).map((s) =>
          s.id === id ? { ...s, ...patch } : s
        ),
      },
    }));
  }, []);

  const handleDeleteCoverSticker = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          coverStickers: (prev.settings.coverStickers || []).filter((s) => s.id !== id),
        },
      }));
      setSelectedStickerId((cur) => (cur === id ? null : cur));
      showNotice('Sticker removed');
    },
    [showNotice]
  );

  const handleUpdatePageSticker = useCallback(
    (pageId: string, stickerId: string, patch: Partial<StickerItem>) => {
      setData((prev) => ({
        ...prev,
        pages: prev.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                stickers: (p.stickers || []).map((s) =>
                  s.id === stickerId ? { ...s, ...patch } : s
                ),
              }
            : p
        ),
      }));
    },
    []
  );

  const handleDeletePageSticker = useCallback(
    (pageId: string, stickerId: string) => {
      setData((prev) => ({
        ...prev,
        pages: prev.pages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                stickers: (p.stickers || []).filter((s) => s.id !== stickerId),
              }
            : p
        ),
      }));
      setSelectedStickerId((cur) => (cur === stickerId ? null : cur));
      showNotice('Sticker removed');
    },
    [showNotice]
  );

  const handleRemoveSavedSticker = useCallback((imageUrl: string) => {
    setData((prev) => ({
      ...prev,
      savedStickers: (prev.savedStickers || []).filter((u) => u !== imageUrl),
    }));
  }, []);

  const handleImportFile = useCallback(
    async (file: File) => {
      try {
        const imported = await parseImportedSketchbook(file);
        setData(imported);
        setCurrentSpreadIndex(0);
        setSettingsOpen(false);
        showNotice('Sketchbook archive imported');
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Could not import archive');
      }
    },
    [showNotice]
  );

  const handleResetSample = useCallback(() => {
    setData(createSeedSketchbook());
    setCurrentSpreadIndex(0);
    setSettingsOpen(false);
    showNotice('Reset to clean blank sketchbook');
  }, [showNotice]);

  const isDark = data.settings.studioTheme === 'dark';

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden transition-colors duration-500 ${
        isDark ? 'studio-dark text-stone-100' : 'studio-light text-stone-900'
      }`}
    >
      <TopBar
        title={data.settings.title}
        isOpen={isOpen}
        studioTheme={data.settings.studioTheme}
        soundMuted={soundMuted}
        onToggleOpen={() => {
          setSelectedStickerId(null);
          handleToggleOpen();
        }}
        onOpenIndex={() => {
          setSelectedStickerId(null);
          setIndexOpen(true);
        }}
        onOpenStickers={handleOpenStickersFromTopBar}
        onAddPage={() => {
          setSelectedStickerId(null);
          handleOpenAddModal();
        }}
        onOpenSettings={() => {
          setSelectedStickerId(null);
          setSettingsOpen(true);
        }}
        onToggleTheme={handleToggleTheme}
        onToggleSound={handleToggleSound}
      />

      {/* Main Studio Stage — seamless 3D cover-to-spread cross-layer transition */}
      <main
        className="relative flex flex-1 items-center justify-center overflow-hidden pb-3 md:pb-6"
        onClick={() => {
          if (selectedStickerId) setSelectedStickerId(null);
        }}
      >
        {(isOpen || isCrossfading) && (
          <div
            className="flex w-full items-center justify-center transition-opacity duration-300 ease-out"
            style={{ opacity: isOpen ? 1 : isCrossfading ? 1 : 0 }}
          >
            <OpenBook
              settings={data.settings}
              pages={data.pages}
              spreads={spreads}
              currentSpreadIndex={currentSpreadIndex}
              bookmarkSpreadIndex={bookmarkSpreadIndex}
              onChangeSpread={setCurrentSpreadIndex}
              onCloseBook={() => {
                setSelectedStickerId(null);
                playCoverSound(false);
                setIsOpen(false);
              }}
              onToggleBookmark={handleToggleBookmark}
              onAddSketchToPage={handleAddSketchToSide}
              onEditPage={(page) => {
                setSelectedStickerId(null);
                setEditingPage(page);
                setUploadModalOpen(true);
              }}
              onInspectPage={(page) => {
                setSelectedStickerId(null);
                setInspectingPage(page);
              }}
              onDeletePage={handleDeletePage}
              onCycleBlendMode={handleCycleBlendMode}
              onAppendNewPage={handleAppendBlankPage}
              selectedStickerId={selectedStickerId}
              onSelectSticker={setSelectedStickerId}
              onAddStickerToPage={handleOpenStickersForPage}
              onUpdatePageSticker={handleUpdatePageSticker}
              onDeletePageSticker={handleDeletePageSticker}
            />
          </div>
        )}

        {!isOpen && (
          <div
            className={`flex w-full items-center justify-center ${
              isCrossfading ? 'pointer-events-none absolute inset-0 z-30' : ''
            }`}
          >
            <ClosedBook
              settings={data.settings}
              pageCount={data.pages.length}
              isOpening={isOpeningAnim}
              isFadingOut={isCrossfading}
              selectedStickerId={selectedStickerId}
              onSelectSticker={setSelectedStickerId}
              onUpdateCoverSticker={handleUpdateCoverSticker}
              onDeleteCoverSticker={handleDeleteCoverSticker}
              onOpenEmboss={() => {
                setSelectedStickerId(null);
                setSettingsOpen(true);
              }}
              onOpen={() => {
                setSelectedStickerId(null);
                handleOpenBook();
              }}
            />
          </div>
        )}
      </main>

      {/* Quiet ephemeral toast feedback */}
      {notice && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-stone-900/90 px-4 py-2 text-xs font-medium text-stone-50 shadow-lg backdrop-blur-sm dark:bg-stone-100/95 dark:text-stone-950"
        >
          {notice}
        </div>
      )}

      {/* Upload & Paper-Blend Workbench */}
      <UploadModal
        isOpen={uploadModalOpen}
        editingPage={editingPage}
        paperTone={data.settings.paperTone}
        defaultPageGuide={data.settings.defaultPageGuide}
        onClose={() => {
          setUploadModalOpen(false);
          setEditingPage(null);
        }}
        onSaveSingle={handleSaveSingle}
        onSavePanoramic={handleSavePanoramic}
      />

      {/* Full-Screen Drawing Lightbox */}
      <LightboxModal
        page={inspectingPage}
        paperTone={data.settings.paperTone}
        onClose={() => setInspectingPage(null)}
      />

      {/* Spread Overview Contact-Sheet Drawer */}
      <IndexDrawer
        isOpen={indexOpen}
        spreads={spreads}
        currentSpreadIndex={currentSpreadIndex}
        bookmarkSpreadIndex={bookmarkSpreadIndex}
        settings={data.settings}
        onClose={() => setIndexOpen(false)}
        onSelectSpread={(idx) => {
          setIsOpen(true);
          setCurrentSpreadIndex(idx);
        }}
        onAddPage={handleOpenAddModal}
      />

      {/* Cover, Ribbon & Paper Settings Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        settings={data.settings}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onExport={() => {
          exportSketchbookFile(data);
          showNotice('Archive exported');
        }}
        onImportFile={(file) => void handleImportFile(file)}
        onResetSample={handleResetSample}
      />

      {/* Custom Sticker Uploader & Reusable Tray */}
      <StickerModal
        isOpen={stickerModalOpen}
        targets={stickerTargets}
        defaultTargetKey={stickerDefaultTargetKey}
        savedStickers={data.savedStickers || []}
        onClose={() => setStickerModalOpen(false)}
        onPlaceSticker={handlePlaceSticker}
        onRemoveSavedSticker={handleRemoveSavedSticker}
      />
    </div>
  );
}
