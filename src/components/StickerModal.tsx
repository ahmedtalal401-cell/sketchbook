import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Scissors, Sparkles, Undo2, Upload, X } from 'lucide-react';
import type { StickerFinish } from '../types/sketchbook';
import { readAndProcessStickerImage } from '../utils/storage';
import { getStickerFilter } from './StickerLayer';

export type StickerTarget =
  | { kind: 'cover'; label: string }
  | { kind: 'page'; pageId: string; label: string };

interface StickerModalProps {
  isOpen: boolean;
  targets: StickerTarget[];
  defaultTargetKey: string; // 'cover' or pageId
  savedStickers: string[];
  onClose: () => void;
  onPlaceSticker: (payload: {
    target: StickerTarget;
    imageUrl: string;
    finish: StickerFinish;
    holographic: boolean;
    puffy: boolean;
    saveToTray: boolean;
  }) => void;
  onRemoveSavedSticker?: (imageUrl: string) => void;
}

const FINISH_OPTIONS: ReadonlyArray<{
  value: StickerFinish;
  label: string;
  hint: string;
}> = [
  {
    value: 'diecut',
    label: 'Die-Cut Vinyl',
    hint: 'Subtle crisp white edge and gentle peel shadow.',
  },
  {
    value: 'raw',
    label: 'Clean Cutout',
    hint: 'Exact transparent edges with soft natural shadow.',
  },
  {
    value: 'blend',
    label: 'Paper Stamp',
    hint: 'Blends dark ink straight into cream cotton paper.',
  },
];

/** Scales large phone photos down before AI segmentation for fast mobile inference */
async function downscaleForAi(file: File, maxDim = 960): Promise<Blob> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim) {
          resolve(file);
          return;
        }
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((b) => resolve(b || file), 'image/png');
      };
      img.onerror = () => resolve(file);
      img.src = String(reader.result);
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not convert cutout image.'));
    reader.readAsDataURL(blob);
  });
}

export function StickerModal({
  isOpen,
  targets,
  defaultTargetKey,
  savedStickers,
  onClose,
  onPlaceSticker,
  onRemoveSavedSticker,
}: StickerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedTargetKey, setSelectedTargetKey] = useState<string>(defaultTargetKey);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [aiApplied, setAiApplied] = useState<boolean>(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [isAiRunning, setIsAiRunning] = useState<boolean>(false);
  const [removeWhiteBg, setRemoveWhiteBg] = useState<boolean>(false);
  const [finish, setFinish] = useState<StickerFinish>('diecut');
  const [holographic, setHolographic] = useState<boolean>(false);
  const [puffy, setPuffy] = useState<boolean>(false);
  const [saveToTray, setSaveToTray] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewTilt, setPreviewTilt] = useState({ px: 50, py: 42 });

  useEffect(() => {
    if (!isOpen) return;
    setSelectedTargetKey(defaultTargetKey);
    setSelectedFile(null);
    setOriginalUrl('');
    setPreviewUrl('');
    setAiApplied(false);
    setAiStatus(null);
    setIsAiRunning(false);
    setRemoveWhiteBg(false);
    setFinish('diecut');
    setHolographic(false);
    setPuffy(false);
    setErrorMsg(null);
    setIsDragging(false);
  }, [isOpen, defaultTargetKey]);

  const processFile = useCallback(async (file: File, knockoutWhite: boolean) => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const processed = await readAndProcessStickerImage(file, knockoutWhite);
      setPreviewUrl(processed);
      if (!knockoutWhite) {
        setOriginalUrl(processed);
      }
      setAiApplied(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process sticker.');
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const handleIncomingFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setErrorMsg('Please choose a PNG, JPG, WebP, or GIF image.');
        return;
      }
      setSelectedFile(file);
      setRemoveWhiteBg(false);
      setAiStatus(null);
      setAiApplied(false);
      await processFile(file, false);
    },
    [processFile]
  );

  // Real WhatsApp-style in-browser AI subject segmentation (100% free, no API key needed!)
  const handleAiCutout = useCallback(async () => {
    if (!selectedFile && !previewUrl) return;
    setIsAiRunning(true);
    setErrorMsg(null);
    setAiStatus('Loading AI cutout model…');

    try {
      const { removeBackground } = await import('@imgly/background-removal');
      const source: Blob | string = selectedFile
        ? await downscaleForAi(selectedFile, 960)
        : previewUrl;

      const cutoutBlob = await removeBackground(source, {
        output: { format: 'image/png', quality: 0.92 },
        progress: (key: string, current: number, total: number) => {
          if (total > 0) {
            const pct = Math.min(100, Math.round((current / total) * 100));
            if (key.includes('fetch')) {
              setAiStatus(`Downloading AI model… ${pct}%`);
            } else {
              setAiStatus(`Cutting subject… ${pct}%`);
            }
          }
        },
      });

      const dataUrl = await blobToDataUrl(cutoutBlob);
      setPreviewUrl(dataUrl);
      setRemoveWhiteBg(false);
      setAiApplied(true);
      setFinish('diecut');
      setAiStatus('Subject cut out — ready to stick!');
    } catch (err) {
      console.error('AI cutout failed:', err);
      setErrorMsg(
        'AI background removal needs an internet connection on first use. You can also try "Remove white background" below.'
      );
      setAiStatus(null);
    } finally {
      setIsAiRunning(false);
    }
  }, [previewUrl, selectedFile]);

  const handleToggleKnockout = useCallback(
    async (checked: boolean) => {
      setRemoveWhiteBg(checked);
      setAiApplied(false);
      setAiStatus(null);
      if (selectedFile) {
        await processFile(selectedFile, checked);
      }
    },
    [processFile, selectedFile]
  );

  const handleUndoCutout = useCallback(() => {
    if (!originalUrl) return;
    setPreviewUrl(originalUrl);
    setAiApplied(false);
    setRemoveWhiteBg(false);
    setAiStatus(null);
  }, [originalUrl]);

  if (!isOpen) return null;

  const activeTarget =
    targets.find((t) => (t.kind === 'cover' ? 'cover' : t.pageId) === selectedTargetKey) ||
    targets[0];

  const handlePlace = () => {
    if (!previewUrl || !activeTarget) return;
    onPlaceSticker({
      target: activeTarget,
      imageUrl: previewUrl,
      finish,
      holographic,
      puffy,
      saveToTray: saveToTray && Boolean(selectedFile || aiApplied),
    });
    onClose();
  };

  const busy = isProcessing || isAiRunning;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/55 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add a custom sticker"
      onClick={onClose}
    >
      <div
        className="subtle-scroll flex max-h-[92dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-[#f7f5f0] text-stone-900 shadow-2xl dark:bg-[#1b1a18] dark:text-stone-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-900/10 px-6 py-4 dark:border-white/10">
          <div>
            <h2 className="font-serif text-2xl font-medium tracking-tight">Add Sticker</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Pick a photo and tap AI Cutout to peel the subject out like a real sticker.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sticker dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-900/5 hover:text-stone-900 dark:hover:bg-white/10 dark:hover:text-stone-100 cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-5 overflow-y-auto p-6">
          {errorMsg && (
            <div className="rounded-lg border border-red-800/20 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Target surface picker (Cover, Left Page, or Right Page) */}
          {targets.length > 1 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Place on
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-stone-900/[0.06] p-1 dark:bg-white/[0.07]">
                {targets.map((t) => {
                  const key = t.kind === 'cover' ? 'cover' : t.pageId;
                  const active = key === selectedTargetKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedTargetKey(key)}
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-stone-900 shadow-sm dark:bg-stone-200 dark:text-stone-950'
                          : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Upload dropzone & live vinyl preview */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleIncomingFile(e.dataTransfer.files?.[0]);
            }}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const px = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
              const py = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
              setPreviewTilt({ px, py });
            }}
            className={`relative flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed p-5 transition-colors ${
              isDragging
                ? 'border-stone-900 bg-stone-200/70 dark:border-stone-100 dark:bg-stone-800/70'
                : 'border-stone-400/50 bg-[#ece8df] dark:border-stone-600 dark:bg-black/30'
            }`}
            style={{
              backgroundImage:
                activeTarget?.kind === 'cover'
                  ? 'radial-gradient(circle at 50% 45%, #2b2a27 0%, #151412 100%)'
                  : undefined,
              perspective: '800px',
              '--holo-x': `${previewTilt.px.toFixed(1)}%`,
              '--holo-y': `${previewTilt.py.toFixed(1)}%`,
              '--holo-bg-x': `${(18 + previewTilt.px * 0.64).toFixed(1)}%`,
              '--holo-bg-y': `${(18 + previewTilt.py * 0.64).toFixed(1)}%`,
              '--holo-angle': `${Math.round(95 + (previewTilt.px - 50) * 1.1)}deg`,
              '--holo-hyp': Math.min(
                1,
                Math.max(0.28, Math.hypot((previewTilt.px - 50) / 50, (previewTilt.py - 50) / 50) * 0.95)
              ).toFixed(3),
            } as React.CSSProperties}
          >
            {previewUrl ? (
              <div className="flex flex-col items-center gap-3">
                <div
                  className="relative flex h-36 w-36 items-center justify-center transition-transform duration-150 ease-out"
                  style={{
                    filter: getStickerFilter(finish, holographic, puffy),
                    transform: `rotateX(${((50 - previewTilt.py) * 0.34).toFixed(1)}deg) rotateY(${((previewTilt.px - 50) * 0.38).toFixed(1)}deg)${puffy ? ' scale(1.05)' : ''}`,
                  }}
                >
                  <img
                    src={previewUrl}
                    alt="Sticker preview"
                    className={`max-h-full max-w-full object-contain transition-opacity ${
                      isAiRunning ? 'opacity-45' : 'opacity-100'
                    }`}
                    style={{
                      mixBlendMode:
                        finish === 'blend' && !holographic && !puffy ? 'multiply' : 'normal',
                    }}
                  />
                  {holographic && !isAiRunning && (
                    <>
                      <div
                        aria-hidden="true"
                        className="sticker-holo-foil pointer-events-none absolute inset-0"
                        style={{
                          WebkitMaskImage: `url("${previewUrl}")`,
                          maskImage: `url("${previewUrl}")`,
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="sticker-holo-glitter pointer-events-none absolute inset-0"
                        style={{
                          WebkitMaskImage: `url("${previewUrl}")`,
                          maskImage: `url("${previewUrl}")`,
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="sticker-holo-glare pointer-events-none absolute inset-0"
                        style={{
                          WebkitMaskImage: `url("${previewUrl}")`,
                          maskImage: `url("${previewUrl}")`,
                        }}
                      />
                    </>
                  )}
                  {puffy && !isAiRunning && (
                    <>
                      <div
                        aria-hidden="true"
                        className="sticker-puffy-overlay pointer-events-none absolute inset-0"
                        style={{
                          WebkitMaskImage: `url("${previewUrl}")`,
                          maskImage: `url("${previewUrl}")`,
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="sticker-puffy-gloss pointer-events-none absolute inset-0"
                        style={{
                          WebkitMaskImage: `url("${previewUrl}")`,
                          maskImage: `url("${previewUrl}")`,
                        }}
                      />
                    </>
                  )}
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    activeTarget?.kind === 'cover'
                      ? 'text-stone-300'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {aiStatus ||
                    (isProcessing
                      ? 'Preparing image…'
                      : `Preview on ${activeTarget?.label.toLowerCase() ?? 'page'}`)}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`flex flex-col items-center gap-2 text-center cursor-pointer ${
                  activeTarget?.kind === 'cover'
                    ? 'text-stone-300 hover:text-white'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-300'
                }`}
              >
                <Upload className="h-6 w-6 opacity-70" strokeWidth={1.6} />
                <span className="font-serif text-base italic">
                  {isProcessing ? 'Preparing sticker…' : 'Tap to pick any photo or sticker'}
                </span>
                <span className="text-[11px] opacity-65">PNG, JPG, WebP, or GIF</span>
              </button>
            )}
          </div>

          {/* Mobile / Desktop file, camera, and AI subject cutout triggers */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleIncomingFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handleIncomingFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 disabled:opacity-50 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>{previewUrl ? 'Change Photo' : 'From Phone / Files'}</span>
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={busy}
              className="flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 disabled:opacity-50 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>Take Photo</span>
            </button>

            {/* Primary WhatsApp-style AI Cutout button */}
            {previewUrl && !aiApplied && (
              <button
                type="button"
                onClick={() => void handleAiCutout()}
                disabled={busy}
                className="flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-full bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Scissors className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span>{isAiRunning ? 'Cutting Out…' : 'AI Cutout'}</span>
              </button>
            )}

            {aiApplied && originalUrl && (
              <button
                type="button"
                onClick={handleUndoCutout}
                disabled={busy}
                className="flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:border-stone-900/40 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span>Undo Cutout</span>
              </button>
            )}
          </div>

          {/* Finish & quick background options */}
          <div className="space-y-3">
            <div className="flex items-center gap-1 rounded-lg bg-stone-900/[0.06] p-1 dark:bg-white/[0.07]">
              {FINISH_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFinish(opt.value)}
                  title={opt.hint}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    finish === opt.value
                      ? 'bg-white text-stone-900 shadow-sm dark:bg-stone-200 dark:text-stone-950'
                      : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {/* Mix-and-match Holographic Foil & Puffy 3D Embossed toggles */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setHolographic((v) => !v)}
                className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                  holographic
                    ? 'border-transparent bg-gradient-to-r from-pink-200 via-emerald-200 to-sky-200 text-stone-950 shadow-sm'
                    : 'border-stone-900/12 bg-white text-stone-700 hover:border-stone-900/35 dark:border-white/12 dark:bg-stone-900 dark:text-stone-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span>Holographic Foil</span>
              </button>
              <button
                type="button"
                onClick={() => setPuffy((v) => !v)}
                className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                  puffy
                    ? 'border-stone-900 bg-stone-900 text-stone-50 shadow-md dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950'
                    : 'border-stone-900/12 bg-white text-stone-700 hover:border-stone-900/35 dark:border-white/12 dark:bg-stone-900 dark:text-stone-200'
                }`}
              >
                <span>Puffy 3D Embossed</span>
              </button>
            </div>

            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {FINISH_OPTIONS.find((o) => o.value === finish)?.hint}
              {holographic ? ' · Prismatic rainbow foil sheen' : ''}
              {puffy ? ' · Raised glossy cushion relief' : ''}
            </p>

            {selectedFile && !aiApplied && (
              <label className="flex items-center justify-between pt-1 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                <span>Quick white background removal (for doodles & scans)</span>
                <input
                  type="checkbox"
                  checked={removeWhiteBg}
                  onChange={(e) => void handleToggleKnockout(e.target.checked)}
                  className="h-4 w-4 accent-stone-900 dark:accent-stone-100"
                />
              </label>
            )}
            {(selectedFile || aiApplied) && (
              <label className="flex items-center justify-between text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                <span>Save to my sticker tray for reuse</span>
                <input
                  type="checkbox"
                  checked={saveToTray}
                  onChange={(e) => setSaveToTray(e.target.checked)}
                  className="h-4 w-4 accent-stone-900 dark:accent-stone-100"
                />
              </label>
            )}
          </div>

          {/* Reusable Sticker Tray */}
          {savedStickers.length > 0 && (
            <div className="space-y-2 border-t border-stone-900/10 pt-4 dark:border-white/10">
              <span className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                Your saved stickers
              </span>
              <div className="grid grid-cols-5 gap-2">
                {savedStickers.map((url, idx) => {
                  const isPicked = previewUrl === url && !selectedFile;
                  return (
                    <div key={`${idx}-${url.slice(0, 24)}`} className="group relative">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          setOriginalUrl(url);
                          setPreviewUrl(url);
                          setAiApplied(false);
                          setAiStatus(null);
                        }}
                        className={`flex aspect-square w-full items-center justify-center rounded-lg border p-1.5 transition-colors cursor-pointer ${
                          isPicked
                            ? 'border-stone-900 bg-white shadow-sm dark:border-stone-100 dark:bg-stone-800'
                            : 'border-stone-900/10 bg-stone-200/60 hover:bg-white dark:border-white/10 dark:bg-stone-900/60'
                        }`}
                      >
                        <img
                          src={url}
                          alt="Saved sticker"
                          className="max-h-full max-w-full object-contain"
                        />
                      </button>
                      {onRemoveSavedSticker && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveSavedSticker(url);
                          }}
                          aria-label="Delete saved sticker"
                          className="absolute -top-1.5 -right-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-stone-900 text-white group-hover:flex cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="safe-pb flex items-center justify-end gap-2.5 border-t border-stone-900/10 px-6 py-4 dark:border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-900/5 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-white/10 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!previewUrl || busy}
            onClick={handlePlace}
            className="rounded-full bg-stone-900 px-5 py-2 text-xs font-medium text-stone-50 transition-colors hover:bg-stone-800 disabled:opacity-40 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white cursor-pointer"
          >
            Stick on {activeTarget?.label ?? 'Page'}
          </button>
        </div>
      </div>
    </div>
  );
}
