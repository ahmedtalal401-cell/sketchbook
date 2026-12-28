import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RotateCw, Upload, X } from 'lucide-react';
import type {
  BlendMode,
  PageGuide,
  PaperTone,
  ScanAdjustments,
  SketchPage,
} from '../types/sketchbook';
import { CREAM_PAPER_TEXTURE, DEFAULT_SCAN_ADJUSTMENTS } from '../data/seedSketchbook';
import {
  BLEND_MODE_OPTIONS,
  getBlendRenderProps,
  getPaperBaseBg,
  normalizeBlendMode,
} from '../utils/bookMath';
import { readAndOptimizeImage } from '../utils/storage';

interface UploadModalProps {
  isOpen: boolean;
  editingPage: SketchPage | null;
  paperTone: PaperTone;
  defaultPageGuide: PageGuide;
  onClose: () => void;
  onSaveSingle: (payload: {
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
  }) => void;
  onSavePanoramic: (payload: {
    spreadGroupId?: string;
    title: string;
    medium: string;
    date: string;
    note: string;
    imageUrl: string;
    imageWidth?: number;
    imageHeight?: number;
    scan: ScanAdjustments;
  }) => void;
}

export function UploadModal({
  isOpen,
  editingPage,
  paperTone,
  defaultPageGuide,
  onClose,
  onSaveSingle,
  onSavePanoramic,
}: UploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'single' | 'spread' | 'blank'>('single');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [imageWidth, setImageWidth] = useState<number | undefined>();
  const [imageHeight, setImageHeight] = useState<number | undefined>();
  const [title, setTitle] = useState('');
  const [medium, setMedium] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [pageGuide, setPageGuide] = useState<PageGuide>(defaultPageGuide);
  const [scan, setScan] = useState<ScanAdjustments>(DEFAULT_SCAN_ADJUSTMENTS);
  const [uniformCrop, setUniformCrop] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setIsDragging(false);

    if (editingPage) {
      if (editingPage.kind === 'panoramic-left' || editingPage.kind === 'panoramic-right') {
        setMode('spread');
      } else if (editingPage.kind === 'blank') {
        setMode('single');
      } else {
        setMode('single');
      }
      setImageUrl(editingPage.imageUrl || '');
      setImageWidth(editingPage.imageWidth);
      setImageHeight(editingPage.imageHeight);
      setTitle(editingPage.title || '');
      setMedium(editingPage.medium || '');
      setDate(editingPage.date || formatToday());
      setNote(editingPage.note || '');
      setPageGuide(editingPage.pageGuide || defaultPageGuide);
      setScan(editingPage.scan ? { ...editingPage.scan } : { ...DEFAULT_SCAN_ADJUSTMENTS });
      const avgCrop = Math.round(
        (editingPage.scan.cropInset.top +
          editingPage.scan.cropInset.right +
          editingPage.scan.cropInset.bottom +
          editingPage.scan.cropInset.left) /
          4
      );
      setUniformCrop(avgCrop);
    } else {
      setMode('single');
      setImageUrl('');
      setImageWidth(undefined);
      setImageHeight(undefined);
      setTitle('');
      setMedium('');
      setDate(formatToday());
      setNote('');
      setPageGuide(defaultPageGuide);
      setScan({ ...DEFAULT_SCAN_ADJUSTMENTS });
      setUniformCrop(0);
    }
  }, [isOpen, editingPage, defaultPageGuide]);

  const handleFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a PNG, JPG, or WebP image scan.');
      return;
    }
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const result = await readAndOptimizeImage(file, 1800, 0.88);
      setImageUrl(result.dataUrl);
      setImageWidth(result.width);
      setImageHeight(result.height);
      // Automatically suggest panoramic mode if uploaded drawing is wide landscape
      if (result.width > result.height * 1.25 && !editingPage) {
        setMode('spread');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load image.');
    } finally {
      setIsProcessing(false);
    }
  }, [editingPage]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      void handleFile(file);
    },
    [handleFile]
  );

  const updateCrop = (value: number) => {
    setUniformCrop(value);
    setScan((prev) => ({
      ...prev,
      cropInset: { top: value, right: value, bottom: value, left: value },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'blank') {
      onSaveSingle({
        id: editingPage?.id,
        kind: 'blank',
        title: title.trim(),
        medium: medium.trim(),
        date: date.trim(),
        note: note.trim(),
        pageGuide,
        scan,
      });
      onClose();
      return;
    }

    if (!imageUrl) {
      setErrorMsg('Upload or photograph a sketch first, or switch to Blank page.');
      return;
    }

    if (mode === 'spread') {
      onSavePanoramic({
        spreadGroupId: editingPage?.spreadGroupId,
        title: title.trim() || 'Untitled spread',
        medium: medium.trim(),
        date: date.trim(),
        note: note.trim(),
        imageUrl,
        imageWidth,
        imageHeight,
        scan,
      });
    } else {
      onSaveSingle({
        id: editingPage?.id,
        kind: 'sketch',
        title: title.trim() || 'Untitled study',
        medium: medium.trim(),
        date: date.trim(),
        note: note.trim(),
        imageUrl,
        imageWidth,
        imageHeight,
        pageGuide,
        scan,
      });
    }
    onClose();
  };

  if (!isOpen) return null;

  const paperBg = getPaperBaseBg(paperTone);
  const blend = getBlendRenderProps(
    scan.blendMode,
    scan.brightness,
    scan.contrast,
    scan.saturation
  );
  const isMounted = blend.canonical === 'mounted';
  const clipCss = `inset(${scan.cropInset.top}% ${scan.cropInset.right}% ${scan.cropInset.bottom}% ${scan.cropInset.left}%)`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={editingPage ? 'Edit sketchbook page' : 'Add sketch to sketchbook'}
      onClick={onClose}
    >
      <div
        className="subtle-scroll relative flex max-h-[92vh] w-full max-w-[960px] flex-col overflow-hidden rounded-2xl bg-[#f7f5f0] text-stone-900 shadow-2xl dark:bg-[#1b1a18] dark:text-stone-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-900/10 px-6 py-4 dark:border-white/10">
          <div>
            <h2 className="font-serif text-2xl font-medium tracking-tight">
              {editingPage ? 'Adjust page & scan' : 'Add a scanned sketch'}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Drop a flatbed scan or desk photo and tune how it settles into the cotton paper.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-900/5 hover:text-stone-900 dark:hover:bg-white/10 dark:hover:text-stone-100 cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>

        {/* Two-column workbench body */}
        <form onSubmit={handleSubmit} className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
          {/* Left: Live Paper Preview */}
          <div className="flex flex-col items-center justify-center gap-4 bg-stone-200/60 p-6 md:col-span-6 dark:bg-black/30">
            {/* Layout segmented control */}
            {!editingPage && (
              <div className="flex items-center gap-1 rounded-lg bg-stone-900/[0.06] p-1 dark:bg-white/[0.07]">
                {(['single', 'spread', 'blank'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setMode(item)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === item
                        ? 'bg-white text-stone-900 shadow-sm dark:bg-stone-200 dark:text-stone-950'
                        : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100'
                    }`}
                  >
                    {item === 'single' ? 'Single Page' : item === 'spread' ? 'Double Spread' : 'Blank Sheet'}
                  </button>
                ))}
              </div>
            )}

            {/* Simulated A5 or double-page cotton rag preview */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`relative flex w-full items-center justify-center overflow-hidden rounded-[4px] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.35)] transition-all ${
                mode === 'spread' ? 'max-w-[440px] aspect-[1.414/1]' : 'max-w-[290px] aspect-[1/1.414]'
              } ${isDragging ? 'ring-2 ring-stone-900 dark:ring-stone-100' : ''}`}
              style={{ backgroundColor: paperBg }}
            >
              <img
                src={CREAM_PAPER_TEXTURE}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 mix-blend-multiply"
              />

              {mode !== 'spread' && pageGuide === 'dots' && (
                <div className="paper-dots pointer-events-none absolute inset-[9%]" />
              )}
              {mode !== 'spread' && pageGuide === 'ruled' && (
                <div className="paper-ruled pointer-events-none absolute inset-[10%]" />
              )}

              {mode === 'spread' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-px -translate-x-1/2 bg-stone-900/20"
                />
              )}

              {mode === 'blank' ? (
                <div className="relative z-10 text-center text-xs font-serif italic text-stone-400">
                  Empty {pageGuide} sheet ready for later
                </div>
              ) : imageUrl ? (
                <div className="relative z-10 flex h-full w-full items-center justify-center p-[8%]">
                  <div
                    className={`relative flex h-full w-full items-center justify-center ${
                      isMounted && mode !== 'spread'
                        ? 'bg-white/95 p-1.5 shadow-[0_6px_18px_-6px_rgba(0,0,0,0.28)]'
                        : ''
                    }`}
                  >
                    {scan.tape && mode !== 'spread' && (
                      <>
                        <div className="washi-tape pointer-events-none absolute -top-2 -left-3 z-20 h-[11px] w-[40px] -rotate-[28deg]" />
                        <div className="washi-tape pointer-events-none absolute -top-2 -right-3 z-20 h-[11px] w-[40px] rotate-[26deg]" />
                      </>
                    )}
                    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
                      <img
                        src={imageUrl}
                        alt="Live sketch preview"
                        className="max-h-full max-w-full object-contain"
                        style={{
                          mixBlendMode: blend.mixBlendMode,
                          filter: blend.filter,
                          opacity: blend.imageOpacity,
                          clipPath: clipCss,
                          transform: `translate(${scan.offsetX}%, ${scan.offsetY}%) scale(${scan.scale}) rotate(${scan.rotation}deg)`,
                        }}
                      />
                    </div>
                  </div>
                  {blend.grainOverlayOpacity > 0 && (
                    <img
                      src={CREAM_PAPER_TEXTURE}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none absolute inset-0 z-[12] h-full w-full object-cover mix-blend-multiply"
                      style={{ opacity: blend.grainOverlayOpacity }}
                    />
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="relative z-10 flex flex-col items-center gap-2.5 p-6 text-center text-stone-500 transition-colors hover:text-stone-900 cursor-pointer"
                >
                  <Upload className="h-6 w-6 text-stone-400" strokeWidth={1.5} />
                  <span className="font-serif text-base italic">
                    {isProcessing ? 'Preparing scan…' : 'Drop scan here or browse'}
                  </span>
                  <span className="text-[11px] text-stone-400">
                    PNG, JPG, or WebP from your scanner or phone
                  </span>
                </button>
              )}
            </div>

            {mode !== 'blank' && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleFile(e.target.files?.[0]);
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
                    void handleFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 hover:text-stone-950 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>{imageUrl ? 'Replace Scan' : 'Upload Scan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full border border-stone-900/15 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 hover:text-stone-950 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>Capture Photo</span>
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setScan((prev) => ({ ...prev, rotation: (prev.rotation + 90) % 360 }))
                    }
                    className="flex items-center gap-1 rounded-full border border-stone-900/15 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-900/40 hover:text-stone-950 dark:border-white/15 dark:bg-stone-900 dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" strokeWidth={1.7} />
                    <span>Rotate</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right: Scan Cleanup Controls & Marginalia Metadata */}
          <div className="subtle-scroll flex flex-col gap-5 overflow-y-auto p-6 md:col-span-6">
            {errorMsg && (
              <div className="rounded-lg border border-red-800/20 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200">
                {errorMsg}
              </div>
            )}

            {mode !== 'blank' ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                    Paper blending mode
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-lg bg-stone-900/[0.06] p-1 dark:bg-white/[0.07]">
                    {BLEND_MODE_OPTIONS.map((opt) => {
                      const active = normalizeBlendMode(scan.blendMode) === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setScan((prev) => ({ ...prev, blendMode: opt.value as BlendMode }))
                          }
                          title={opt.hint}
                          className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-white text-stone-900 shadow-sm dark:bg-stone-200 dark:text-stone-950'
                              : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100'
                          }`}
                        >
                          {opt.label.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {BLEND_MODE_OPTIONS.find((o) => o.value === normalizeBlendMode(scan.blendMode))?.hint}
                  </p>
                </div>

                {/* Analog scan cleanup sliders */}
                <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-stone-900/8 p-4 dark:border-white/10">
                  <SliderField
                    label="Paper white point"
                    value={scan.brightness}
                    min={0.85}
                    max={1.38}
                    step={0.01}
                    display={`${Math.round(scan.brightness * 100)}%`}
                    onChange={(v) => setScan((prev) => ({ ...prev, brightness: v }))}
                  />
                  <SliderField
                    label="Ink & graphite depth"
                    value={scan.contrast}
                    min={0.85}
                    max={1.65}
                    step={0.01}
                    display={`${Math.round(scan.contrast * 100)}%`}
                    onChange={(v) => setScan((prev) => ({ ...prev, contrast: v }))}
                  />
                  <SliderField
                    label="Drawing scale"
                    value={scan.scale}
                    min={0.65}
                    max={1.6}
                    step={0.01}
                    display={`${Math.round(scan.scale * 100)}%`}
                    onChange={(v) => setScan((prev) => ({ ...prev, scale: v }))}
                  />
                  <SliderField
                    label="Trim scan edges"
                    value={uniformCrop}
                    min={0}
                    max={22}
                    step={1}
                    display={`${uniformCrop}%`}
                    onChange={updateCrop}
                  />
                  {mode !== 'spread' && (
                    <label className="flex items-center justify-between pt-1 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                      <span>Hold corners with masking tape</span>
                      <input
                        type="checkbox"
                        checked={scan.tape}
                        onChange={(e) => setScan((prev) => ({ ...prev, tape: e.target.checked }))}
                        className="h-4 w-4 accent-stone-900 dark:accent-stone-100"
                      />
                    </label>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  Paper ruling
                </span>
                <div className="flex items-center gap-1 rounded-lg bg-stone-900/[0.06] p-1 dark:bg-white/[0.07]">
                  {(['blank', 'dots', 'ruled'] as PageGuide[]).map((guide) => (
                    <button
                      key={guide}
                      type="button"
                      onClick={() => setPageGuide(guide)}
                      className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                        pageGuide === guide
                          ? 'bg-white text-stone-900 shadow-sm dark:bg-stone-200 dark:text-stone-950'
                          : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                      }`}
                    >
                      {guide}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quiet Page Notes & Marginalia */}
            <div className="space-y-3 pt-1">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                  Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Courtyard Archway"
                  className="w-full rounded-lg border border-stone-900/12 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                    Medium
                  </label>
                  <input
                    type="text"
                    value={medium}
                    onChange={(e) => setMedium(e.target.value)}
                    placeholder="Ink 0.3, Graphite 2B"
                    className="w-full rounded-lg border border-stone-900/12 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                    Date
                  </label>
                  <input
                    type="text"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="Dec 28, 2026"
                    className="w-full rounded-lg border border-stone-900/12 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400">
                  Margin note
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  placeholder="Optional observation, paper weight, or where this was drawn…"
                  className="w-full resize-none rounded-lg border border-stone-900/12 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-700 focus:outline-none dark:border-white/12 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            {/* Action footer */}
            <div className="mt-auto flex items-center justify-end gap-2.5 border-t border-stone-900/10 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-900/5 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-white/10 dark:hover:text-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessing}
                className="rounded-full bg-stone-900 px-5 py-2 text-xs font-medium text-stone-50 transition-colors hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white cursor-pointer"
              >
                {editingPage
                  ? 'Save Changes'
                  : mode === 'blank'
                  ? 'Add Blank Page'
                  : mode === 'spread'
                  ? 'Place on Spread'
                  : 'Place in Sketchbook'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-stone-600 dark:text-stone-400">{label}</span>
        <span className="font-mono text-stone-500 tabular-nums dark:text-stone-400">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-stone-300 accent-stone-900 dark:bg-stone-700 dark:accent-stone-100"
      />
    </label>
  );
}

function formatToday(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}
