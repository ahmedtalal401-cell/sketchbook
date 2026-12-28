import type { CSSProperties } from 'react';
import type { BookSpread, SketchPage } from '../types/sketchbook';

/**
 * Builds physical double-page spreads matching a real sewn hardcover sketchbook:
 * - Spread 0: Inside-front black endpaper (left) + pages[0] (right, typically title/colophon)
 * - Spread 1: pages[1] (left) + pages[2] (right)
 * - Spread 2: pages[3] (left) + pages[4] (right) ...
 * - Note: If a panoramic spread pair starts on an odd index, we handle it gracefully
 *   by inserting a clean pairing slot so panoramas always face each other across the spine.
 */
export function buildSpreads(pages: SketchPage[]): BookSpread[] {
  const spreads: BookSpread[] = [];

  if (pages.length === 0) {
    spreads.push({
      spreadIndex: 0,
      leftPage: null,
      leftPageNumber: null,
      rightPage: null,
      rightPageNumber: null,
      isFrontEndpaper: true,
      isBackEndpaper: false,
    });
    return spreads;
  }

  // Spread 0: front endpaper on left, first page on right
  spreads.push({
    spreadIndex: 0,
    leftPage: null,
    leftPageNumber: null,
    rightPage: pages[0],
    rightPageNumber: 1,
    isFrontEndpaper: true,
    isBackEndpaper: false,
  });

  let i = 1;
  while (i < pages.length) {
    const current = pages[i];
    const next = pages[i + 1] ?? null;

    if (current.kind === 'panoramic-left' && next && next.kind === 'panoramic-right') {
      spreads.push({
        spreadIndex: spreads.length,
        leftPage: current,
        leftPageNumber: i + 1,
        rightPage: next,
        rightPageNumber: i + 2,
        isFrontEndpaper: false,
        isBackEndpaper: false,
      });
      i += 2;
      continue;
    }

    // If next is panoramic-left, finish this spread with a clean blank right page
    if (next && next.kind === 'panoramic-left') {
      spreads.push({
        spreadIndex: spreads.length,
        leftPage: current,
        leftPageNumber: i + 1,
        rightPage: null,
        rightPageNumber: null,
        isFrontEndpaper: false,
        isBackEndpaper: false,
      });
      i += 1;
      continue;
    }

    spreads.push({
      spreadIndex: spreads.length,
      leftPage: current,
      leftPageNumber: i + 1,
      rightPage: next,
      rightPageNumber: next ? i + 2 : null,
      isFrontEndpaper: false,
      isBackEndpaper: !next,
    });
    i += 2;
  }

  return spreads;
}

export function findSpreadForPageIndex(spreads: BookSpread[], pageIndex: number): number {
  const targetNumber = pageIndex + 1;
  const idx = spreads.findIndex(
    (s) => s.leftPageNumber === targetNumber || s.rightPageNumber === targetNumber
  );
  return idx >= 0 ? idx : 0;
}

export function getRibbonHex(color: 'oxblood' | 'forest' | 'navy' | 'charcoal'): {
  main: string;
  dark: string;
  highlight: string;
} {
  switch (color) {
    case 'forest':
      return { main: '#244034', dark: '#162921', highlight: '#365e4d' };
    case 'navy':
      return { main: '#203047', dark: '#131d2b', highlight: '#32496b' };
    case 'charcoal':
      return { main: '#3d3b38', dark: '#242321', highlight: '#575450' };
    case 'oxblood':
    default:
      return { main: '#822325', dark: '#541416', highlight: '#a83436' };
  }
}

export function getPaperBaseBg(tone: 'cream' | 'white' | 'linen'): string {
  switch (tone) {
    case 'white':
      return '#faf9f6';
    case 'linen':
      return '#efe8d8';
    case 'cream':
    default:
      return '#f6f2e8';
  }
}

export type CanonicalBlendMode = 'ink' | 'watercolor' | 'soft' | 'mounted';

export const BLEND_MODE_OPTIONS: ReadonlyArray<{
  value: CanonicalBlendMode;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    value: 'ink',
    label: 'Ink & Graphite',
    shortLabel: 'Ink',
    hint: 'Drops white paper so ink and pencil fuse directly into the grain.',
  },
  {
    value: 'watercolor',
    label: 'Watercolor Wash',
    shortLabel: 'Wash',
    hint: 'Preserves soft translucent pigment bleeding into warm paper tooth.',
  },
  {
    value: 'soft',
    label: 'Soft Paper Mix',
    shortLabel: 'Soft',
    hint: 'Darken blend that gently merges tonal sketches with lighter edges.',
  },
  {
    value: 'mounted',
    label: 'Mounted Print',
    shortLabel: 'Print',
    hint: 'Opaque archival print resting on top of the sketchbook page.',
  },
];

export function normalizeBlendMode(mode?: string): CanonicalBlendMode {
  if (mode === 'watercolor' || mode === 'soft' || mode === 'mounted' || mode === 'ink') {
    return mode;
  }
  return 'ink'; // legacy 'blend' maps to crisp ink/graphite paper fusion
}

export function getNextBlendMode(mode?: string): CanonicalBlendMode {
  const current = normalizeBlendMode(mode);
  const idx = BLEND_MODE_OPTIONS.findIndex((o) => o.value === current);
  return BLEND_MODE_OPTIONS[(idx + 1) % BLEND_MODE_OPTIONS.length].value;
}

export function getBlendRenderProps(
  mode: string | undefined,
  brightness: number,
  contrast: number,
  saturation: number
): {
  canonical: CanonicalBlendMode;
  mixBlendMode: CSSProperties['mixBlendMode'];
  filter: string;
  grainOverlayOpacity: number;
  imageOpacity: number;
} {
  const canonical = normalizeBlendMode(mode);

  switch (canonical) {
    case 'watercolor':
      return {
        canonical,
        mixBlendMode: 'multiply',
        filter: `brightness(${Math.min(1.45, brightness * 1.03).toFixed(2)}) contrast(${(contrast * 1.02).toFixed(2)}) saturate(${(saturation * 1.08).toFixed(2)})`,
        grainOverlayOpacity: 0.24,
        imageOpacity: 0.96,
      };
    case 'soft':
      return {
        canonical,
        mixBlendMode: 'darken',
        filter: `brightness(${brightness.toFixed(2)}) contrast(${(contrast * 0.96).toFixed(2)}) saturate(${saturation.toFixed(2)})`,
        grainOverlayOpacity: 0.16,
        imageOpacity: 0.94,
      };
    case 'mounted':
      return {
        canonical,
        mixBlendMode: 'normal',
        filter: `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturation.toFixed(2)})`,
        grainOverlayOpacity: 0,
        imageOpacity: 1,
      };
    case 'ink':
    default:
      return {
        canonical,
        mixBlendMode: 'multiply',
        filter: `brightness(${Math.min(1.5, brightness * 1.06).toFixed(2)}) contrast(${Math.min(1.85, contrast * 1.12).toFixed(2)}) saturate(${(saturation * 0.92).toFixed(2)})`,
        grainOverlayOpacity: 0.28,
        imageOpacity: 0.97,
      };
  }
}
