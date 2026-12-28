import type { SketchbookData, ScanAdjustments } from '../types/sketchbook';

export const COVER_LEATHER_TEXTURE = '/src/assets/images/black_leather_cover_1798475805957.jpg';
export const CREAM_PAPER_TEXTURE = '/src/assets/images/cream_paper_texture_1798475805748.jpg';

export const LEGACY_SEED_PAGE_IDS = new Set([
  'page-arch',
  'page-botanical',
  'page-hand',
  'page-cafe-left',
  'page-cafe-right',
]);

export const DEFAULT_SCAN_ADJUSTMENTS: ScanAdjustments = {
  blendMode: 'ink',
  brightness: 1.06,
  contrast: 1.08,
  saturation: 1.0,
  scale: 1,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
  cropInset: { top: 0, right: 0, bottom: 0, left: 0 },
  tape: false,
};

export function createSeedSketchbook(): SketchbookData {
  const now = new Date().toISOString();

  return {
    version: 3,
    updatedAt: now,
    settings: {
      title: 'Sketchbook',
      subtitle: 'Volume I',
      owner: 'Your Name',
      year: String(new Date().getFullYear()),
      foilStyle: 'blind',
      embossMode: 'debossed',
      embossFont: 'serif',
      ribbonColor: 'oxblood',
      paperTone: 'cream',
      studioTheme: 'light',
      bookmarkPageIndex: 0,
      defaultPageGuide: 'blank',
    },
    pages: [
      {
        id: 'page-title',
        createdAt: now,
        kind: 'title',
        title: 'Sketchbook',
        medium: '200gsm Cold-Pressed Cotton Rag',
        date: String(new Date().getFullYear()),
        note: 'Add your real-world scanned drawings, notes, and custom stickers on any sheet.',
        scan: { ...DEFAULT_SCAN_ADJUSTMENTS },
      },
      {
        id: 'page-blank-2',
        createdAt: now,
        kind: 'blank',
        pageGuide: 'blank',
        scan: { ...DEFAULT_SCAN_ADJUSTMENTS },
      },
      {
        id: 'page-blank-3',
        createdAt: now,
        kind: 'blank',
        pageGuide: 'blank',
        scan: { ...DEFAULT_SCAN_ADJUSTMENTS },
      },
      {
        id: 'page-blank-4',
        createdAt: now,
        kind: 'blank',
        pageGuide: 'blank',
        scan: { ...DEFAULT_SCAN_ADJUSTMENTS },
      },
      {
        id: 'page-blank-5',
        createdAt: now,
        kind: 'blank',
        pageGuide: 'blank',
        scan: { ...DEFAULT_SCAN_ADJUSTMENTS },
      },
      {
        id: 'page-blank-6',
        createdAt: now,
        kind: 'blank',
        pageGuide: 'blank',
        scan: { ...DEFAULT_SCAN_ADJUSTMENTS },
      },
    ],
  };
}
