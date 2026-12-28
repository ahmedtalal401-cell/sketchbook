export type PaperTone = 'cream' | 'white' | 'linen';
export type FoilStyle = 'blind' | 'silver' | 'gold' | 'rose' | 'holo';
export type EmbossMode = 'debossed' | 'embossed';
export type EmbossFont = 'serif' | 'mono' | 'sans';
export type RibbonColor = 'oxblood' | 'forest' | 'navy' | 'charcoal';
export type StudioTheme = 'light' | 'dark';
export type PageGuide = 'blank' | 'dots' | 'ruled';
export type BlendMode = 'ink' | 'watercolor' | 'soft' | 'mounted' | 'blend';
export type StickerFinish = 'diecut' | 'blend' | 'raw';

export interface StickerItem {
  id: string;
  imageUrl: string;
  x: number; // % from left (0..100)
  y: number; // % from top (0..100)
  scale: number; // relative width fraction (0.12..0.75)
  rotation: number; // degrees (-180..180)
  finish: StickerFinish;
  holographic?: boolean;
  puffy?: boolean;
  zIndex: number;
}

export interface ScanAdjustments {
  blendMode: BlendMode;
  brightness: number; // 0.8 to 1.4
  contrast: number;   // 0.8 to 1.6
  saturation: number; // 0 to 1.3
  scale: number;      // 0.6 to 1.6
  rotation: number;   // -180 to 180 (typically 90deg steps)
  offsetX: number;    // -20 to 20 (% shift)
  offsetY: number;    // -20 to 20 (% shift)
  cropInset: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  tape: boolean;
}

export interface SketchPage {
  id: string;
  createdAt: string;
  kind: 'title' | 'sketch' | 'blank' | 'panoramic-left' | 'panoramic-right';
  spreadGroupId?: string; // links panoramic-left and panoramic-right
  title?: string;
  medium?: string;
  date?: string;
  note?: string;
  location?: string;
  imageUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
  pageGuide?: PageGuide;
  scan: ScanAdjustments;
  stickers?: StickerItem[];
}

export interface BookSettings {
  title: string;
  subtitle: string;
  owner: string;
  year: string;
  foilStyle: FoilStyle;
  embossMode?: EmbossMode;
  embossFont?: EmbossFont;
  embossNote?: string;
  ribbonColor: RibbonColor;
  paperTone: PaperTone;
  studioTheme: StudioTheme;
  bookmarkPageIndex: number; // 0-based page index where ribbon sits (stored by spread)
  defaultPageGuide: PageGuide;
  coverStickers?: StickerItem[];
}

export interface SketchbookData {
  version: number;
  settings: BookSettings;
  pages: SketchPage[];
  savedStickers?: string[]; // reusable sticker gallery uploaded from user's device
  updatedAt: string;
}

export interface BookSpread {
  spreadIndex: number; // 0 = inside-front + page[0], 1 = page[1] + page[2], ...
  leftPage: SketchPage | null;
  leftPageNumber: number | null; // 1-based printed folio number
  rightPage: SketchPage | null;
  rightPageNumber: number | null; // 1-based printed folio number
  isFrontEndpaper: boolean;
  isBackEndpaper: boolean;
}
