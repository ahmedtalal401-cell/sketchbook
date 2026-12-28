import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Upload, X } from 'lucide-react';
import type { StickerFinish } from '../types/sketchbook';
import { readAndProcessStickerImage } from '../utils/storage';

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
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [removeWhiteBg, setRemoveWhiteBg] = useState<boolean>(true);
  const [finish, setFinish] = useState<StickerFinish>('diecut');
  const [saveToTray, setSaveToTray] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedTargetKey(defaultTargetKey);
    setSelectedFile(null);
    setPreviewUrl('');
    setRemoveWhiteBg(true);
    setFinish('diecut');
    setErrorMsg(null);
    setIsDragging(false);
  }, [isOpen, defaultTargetKey]);

  const processFile = useCallback(async (file: File, knockoutWhite: boolean) => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const processed = await readAndProcessStickerImage(file, knockoutWhite);
      setPreviewUrl(processed);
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
      // If user uploads a transparent PNG, keep alpha cleanly by defaulting white knockout off
      const autoKnockout = file.type !== 'image/png' && file.type !== 'image/webp';
      setRemoveWhiteBg(autoKnockout);
      await processFile(file, autoKnockout);
    },
    [processFile]
  );

  const handleToggleKnockout = useCallback(
    async (checked: boolean) => {
      setRemoveWhiteBg(checked);
      if (selectedFile) {
        await processFile(selectedFile, checked);
      }
    },
    [processFile, selectedFile]
  );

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
      saveToTray: saveToTray && Boolean(selectedFile),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/55 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add a custom sticker"
      onClick={onClose}
    >
      <div
        className="subtle-scroll flex max-h-[90dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-[#f7f5f0] text-stone-900 shadow-2xl dark:bg-[#1b1a18] dark:text-stone-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-900/10 px-6 py-4 dark:border-white/10">
          <div>
            <h2 className="font-serif text-2xl font-medium tracking-tight">Add Sticker</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Upload any photo or transparent cutout from your phone or computer.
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
            className={`relative flex min-h-[190px] flex-col items-center justify-center rounded-xl border border-dashed p-5 transition-colors ${
              isDragging
                ? 'border-stone-900 bg-stone-200/70 dark:border-stone-100 dark:bg-stone-800/70'
                : 'border-stone-400/50 bg-[#ece8df] dark:border-stone-600 dark:bg-black/30'
            }`}
            style={{
              backgroundImage:
                activeTarget?.kind === 'cover'
                  ? 'radial-gradient(circle at 50% 45%, #2b2a27 0%, #151412 100%)'
                  : undefined,
            }}
          >
            {previewUrl ? (
              <div className="flex flex-col items-center gap-3">
                <div className="flex h-32 w-32 items-center justify-center">
                  <img
                    src={previewUrl}
                    alt="Sticker preview"
                    className="max-h-full max-w-full object-contain"
                    style={{
                      mixBlendMode: finish === 'blend' ? 'multiply' : 'normal',
                      filter:
                        finish === 'diecut'
                          ? 'drop-shadow(1.5px 0 0 rgba(255,255,255,0.96)) drop-shadow(-1.5px 0 0 rgba(255,255,255,0.96)) drop-shadow(0 1.5px 0 rgba(255,255,255,0.96)) drop-shadow(0 -1.5px 0 rgba(255,255,255,0.96)) drop-shadow(0 6px 10px rgba(0,0,0,0.3))'
                          : finish === 'raw'
                          ? 'drop-shadow(0 6px 10px rgba(0,0,0,0.28))'
                          : 'contrast(1.06) brightness(1.04)',
                    }}
                  />
                </div>
                <span
                  className={`text-[11px] ${
                    activeTarget?.kind === 'cover' ? 'text-stone-400' : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  {isProcessing ? 'Cutting edges…' : 'Preview on ' + (activeTarget?.label.toLowerCase() ?? 'page')}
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
                  {isProcessing ? 'Preparing sticker…' : 'Tap to pick a sticker or photo'}
                </span>
                <span className="text-[11px] opacity-65">PNG, JPG, WebP, or GIF</span>
              </button>
            )}
          </div>

          {/* Mobile / Desktop file & camera buttons */}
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
              className="flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>{selectedFile ? 'Change Image' : 'From Phone / Files'}</span>
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>Take Photo</span>
            </button>
          </div>

          {/* Finish & white-background cutout options */}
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
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {FINISH_OPTIONS.find((o) => o.value === finish)?.hint}
            </p>

            {selectedFile && (
              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                  <span>Remove white background automatically</span>
                  <input
                    type="checkbox"
                    checked={removeWhiteBg}
                    onChange={(e) => void handleToggleKnockout(e.target.checked)}
                    className="h-4 w-4 accent-stone-900 dark:accent-stone-100"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                  <span>Save to my sticker tray for reuse</span>
                  <input
                    type="checkbox"
                    checked={saveToTray}
                    onChange={(e) => setSaveToTray(e.target.checked)}
                    className="h-4 w-4 accent-stone-900 dark:accent-stone-100"
                  />
                </label>
              </div>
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
                          setPreviewUrl(url);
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
            disabled={!previewUrl || isProcessing}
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
