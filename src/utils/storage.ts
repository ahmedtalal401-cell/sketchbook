import type { SketchbookData } from '../types/sketchbook';
import { createSeedSketchbook, DEFAULT_SCAN_ADJUSTMENTS, LEGACY_SEED_PAGE_IDS } from '../data/seedSketchbook';

const DB_NAME = 'folio-sketchbook-db';
const DB_VERSION = 1;
const STORE_NAME = 'sketchbook';
const RECORD_KEY = 'active';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function migrateLegacyData(data: SketchbookData): SketchbookData {
  // Strip any legacy pre-seeded AI demo sketches while keeping every user-added sketch, sticker, and setting
  const filteredPages = (data.pages || []).filter((p) => {
    if (LEGACY_SEED_PAGE_IDS.has(p.id)) return false;
    if (p.imageUrl && p.imageUrl.startsWith('/src/assets/images/sketch_')) return false;
    return true;
  });

  // Ensure enough clean blank pages exist if stripping removed everything after the title page
  const now = new Date().toISOString();
  const pages = [...filteredPages];
  while (pages.length < 4) {
    pages.push({
      id: `page-blank-init-${pages.length}`,
      createdAt: now,
      kind: 'blank',
      pageGuide: data.settings?.defaultPageGuide || 'blank',
      scan: { ...DEFAULT_SCAN_ADJUSTMENTS },
    });
  }

  // Also tidy default placeholder copy if it still references the old demo
  const settings = {
    ...data.settings,
    embossMode: data.settings.embossMode || 'debossed',
    embossFont: data.settings.embossFont || 'serif',
    bookmarkPageIndex: Math.min(data.settings.bookmarkPageIndex || 0, Math.max(0, pages.length - 1)),
  };

  return {
    ...data,
    version: Math.max(data.version || 1, 3),
    settings,
    pages,
  };
}

export async function loadSketchbook(): Promise<SketchbookData> {
  try {
    const db = await openDB();
    return await new Promise<SketchbookData>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => {
        if (req.result && req.result.pages && req.result.settings) {
          resolve(migrateLegacyData(req.result as SketchbookData));
        } else {
          resolve(createSeedSketchbook());
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return createSeedSketchbook();
  }
}

export async function saveSketchbook(data: SketchbookData): Promise<void> {
  const db = await openDB();
  return await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const payload: SketchbookData = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    const req = store.put(payload, RECORD_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Optimizes a scanned/photographed sketch image into a crisp data URL while
 * preserving ink/pencil sharpness and keeping IndexedDB storage lean.
 */
export function readAndOptimizeImage(
  file: File,
  maxDimension = 1800,
  quality = 0.88
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file is not a supported image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(reader.result), width: img.width, height: img.height });
          return;
        }
        // Keep transparent PNG backgrounds clean if user uploads transparent ink
        const isPng = file.type === 'image/png';
        if (!isPng) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = isPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', quality);
        resolve({ dataUrl, width, height });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function exportSketchbookFile(data: SketchbookData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const safeName = (data.settings.title || 'sketchbook')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  anchor.href = url;
  anchor.download = `${safeName || 'folio'}-archive.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function parseImportedSketchbook(file: File): Promise<SketchbookData> {
  const text = await file.text();
  const parsed = JSON.parse(text) as SketchbookData;
  if (!parsed || !Array.isArray(parsed.pages) || !parsed.settings) {
    throw new Error('This file is not a valid Folio sketchbook archive.');
  }
  return parsed;
}

/**
 * Optimizes a user-uploaded sticker from phone/desktop into a crisp transparent PNG
 * (max 640px) with optional white-background removal so doodles & sticker photos
 * peel cleanly onto the black leather cover or cream cotton rag pages.
 */
export function readAndProcessStickerImage(
  file: File,
  removeWhiteBg = false,
  threshold = 235
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected sticker image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('That file is not a supported image format.'));
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: removeWhiteBg });
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        if (removeWhiteBg) {
          const imageData = ctx.getImageData(0, 0, width, height);
          const data = imageData.data;
          const softBand = 24;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const minChannel = Math.min(r, g, b);
            const maxChannel = Math.max(r, g, b);
            // Only knock out neutral bright white/off-white pixels (preserves colorful sticker fills)
            const isNeutral = maxChannel - minChannel < 26;
            if (isNeutral && minChannel >= threshold) {
              data[i + 3] = 0;
            } else if (isNeutral && minChannel >= threshold - softBand) {
              const alphaFactor = (threshold - minChannel) / softBand;
              data[i + 3] = Math.round(data[i + 3] * alphaFactor);
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
