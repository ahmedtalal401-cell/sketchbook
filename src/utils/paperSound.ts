import pageFlipUrl from '../assets/audio/page_flip.mp3';
import bookOpenUrl from '../assets/audio/book_open.mp3';
import bookCloseUrl from '../assets/audio/book_close.mp3';

// Real CC0 1.0 Public Domain microphone Foley recordings from OpenGameArt (Voltiment555):
// - page_flip.mp3: BookFlip2.wav (crisp single page turn)
// - book_open.mp3: BookFlip1.wav (softened, warm hardcover opening)
// - book_close.mp3: BookFlip4.wav (deepened, gentle hardcover close)

const MUTE_KEY = 'folio-sound-muted';

let audioCtx: AudioContext | null = null;
let cachedMuted: boolean | null = null;
const decodedBuffers = new Map<string, AudioBuffer>();
const rawBuffers = new Map<string, ArrayBuffer>();
const fallbackElements = new Map<string, HTMLAudioElement>();
let loadingPromise: Promise<void> | null = null;
let prefetchStarted = false;

export function isSoundMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  try {
    cachedMuted = localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    cachedMuted = false;
  }
  return cachedMuted;
}

export function setSoundMuted(muted: boolean): void {
  cachedMuted = muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

async function prefetchAsset(url: string): Promise<void> {
  if (rawBuffers.has(url)) return;
  try {
    const res = await fetch(url);
    if (!res.ok) return;
    rawBuffers.set(url, await res.arrayBuffer());
  } catch {
    // ignore network errors
  }
}

function ensureFallbackElements(): void {
  if (typeof window === 'undefined') return;
  for (const url of [pageFlipUrl, bookOpenUrl, bookCloseUrl]) {
    if (!fallbackElements.has(url)) {
      const el = new Audio(url);
      el.preload = 'auto';
      el.load();
      fallbackElements.set(url, el);
    }
  }
}

async function decodeAsset(ctx: AudioContext, url: string): Promise<void> {
  if (decodedBuffers.has(url)) return;
  try {
    let arr = rawBuffers.get(url);
    if (!arr) {
      const res = await fetch(url);
      if (!res.ok) return;
      arr = await res.arrayBuffer();
      rawBuffers.set(url, arr);
    }
    // Clone buffer because decodeAudioData detaches its input
    const buf = await ctx.decodeAudioData(arr.slice(0));
    decodedBuffers.set(url, buf);
  } catch {
    // fallback handled by HTMLAudioElement
  }
}

function ensureBuffersLoaded(): void {
  const ctx = getContext();
  if (!ctx || loadingPromise) return;
  loadingPromise = Promise.all([
    decodeAsset(ctx, pageFlipUrl),
    decodeAsset(ctx, bookOpenUrl),
    decodeAsset(ctx, bookCloseUrl),
  ]).then(() => {});
}

// Eagerly prefetch tiny MP3 bytes (24 KB total) & warm audio elements so the VERY FIRST click plays immediately
if (typeof window !== 'undefined' && !prefetchStarted) {
  prefetchStarted = true;
  ensureFallbackElements();
  void Promise.all([
    prefetchAsset(pageFlipUrl),
    prefetchAsset(bookOpenUrl),
    prefetchAsset(bookCloseUrl),
  ]);

  const unlock = () => {
    ensureBuffersLoaded();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}

function playClip(url: string, volume: number, rateMin: number, rateMax: number): void {
  if (isSoundMuted()) return;
  const rate = rateMin + Math.random() * (rateMax - rateMin);
  const clampedVol = Math.max(0, Math.min(1, volume));
  const ctx = getContext();

  if (ctx) {
    const buffer = decodedBuffers.get(url);
    if (buffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.setValueAtTime(rate, ctx.currentTime);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(clampedVol, ctx.currentTime);

        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(0);
        return;
      } catch {
        // fall through to HTMLAudioElement
      }
    } else {
      ensureBuffersLoaded();
    }
  }

  try {
    const base = fallbackElements.get(url);
    const el = base ? (base.cloneNode() as HTMLAudioElement) : new Audio(url);
    el.volume = clampedVol;
    el.playbackRate = rate;
    el.currentTime = 0;
    void el.play().catch(() => {});
  } catch {
    // ignore autoplay blocks
  }
}

/** Real CC0 microphone-recorded book page flip sound */
export function playPageFlipSound(intensity = 1): void {
  const vol = Math.max(0.08, Math.min(0.65, 0.44 * intensity));
  playClip(pageFlipUrl, vol, 0.94, 1.07);
}

/** Softer whisper settle when a dragged page falls back */
export function playPageSettleSound(): void {
  playClip(pageFlipUrl, 0.2, 0.86, 0.96);
}

/** Subtle, warm hardcover book opening / closing Foley recording */
export function playCoverSound(opening: boolean): void {
  if (opening) {
    playClip(bookOpenUrl, 0.65, 0.96, 1.03);
  } else {
    playClip(bookCloseUrl, 0.58, 0.96, 1.03);
  }
}
