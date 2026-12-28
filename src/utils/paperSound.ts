// Procedural Web Audio foley for subtle, realistic cotton-rag paper flips & leather binding.
// Zero external audio files required — synthesizes warm, airy paper noise on demand.

const MUTE_KEY = 'folio-sound-muted';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let cachedMuted: boolean | null = null;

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
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Generates a warm pink-tinted paper noise buffer with subtle cotton-fiber micro texture
 * so filtering sounds like soft heavy paper sliding instead of harsh digital static.
 */
function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const durationSec = 0.7;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    // Soft Paul Kellet pink-noise approximation
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    const pink = (b0 + b1 + b2 + white * 0.14) * 0.85;
    // Occasional tiny dry fiber grain micro-ticks
    const grain = Math.random() > 0.996 ? (Math.random() * 2 - 1) * 0.35 : 0;
    data[i] = Math.max(-1, Math.min(1, pink + grain));
  }
  noiseBuffer = buffer;
  return buffer;
}

/** Subtle cotton-rag page turning sound (slight natural variation every flip) */
export function playPageFlipSound(intensity = 1): void {
  if (isSoundMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const buffer = getNoiseBuffer(ctx);
    const jitter = 0.9 + Math.random() * 0.22;
    const dur = 0.34 * jitter;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(0.94 + Math.random() * 0.14, now);

    // Shape 1: airy mid-high sweep as sheet lifts off the stack and arcs through air
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(520, now);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.Q.setValueAtTime(0.85, now);
    bandpass.frequency.setValueAtTime(1450 * jitter, now);
    bandpass.frequency.exponentialRampToValueAtTime(2850 * jitter, now + dur * 0.42);
    bandpass.frequency.exponentialRampToValueAtTime(980 * jitter, now + dur);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(6200, now);

    const gain = ctx.createGain();
    const peak = Math.min(0.22, 0.14 * intensity);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak * 0.55, now + 0.045);
    gain.gain.linearRampToValueAtTime(peak, now + dur * 0.42);
    gain.gain.exponentialRampToValueAtTime(peak * 0.36, now + dur * 0.78);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(highpass);
    highpass.connect(bandpass);
    bandpass.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(ctx.destination);

    const offset = Math.random() * 0.2;
    src.start(now, offset, dur + 0.05);

    // Shape 2: whisper-soft settle brush as sheet lands flat on the opposite stack
    const settle = ctx.createBufferSource();
    settle.buffer = buffer;
    settle.playbackRate.setValueAtTime(0.82 + Math.random() * 0.1, now + dur * 0.62);

    const settleFilter = ctx.createBiquadFilter();
    settleFilter.type = 'bandpass';
    settleFilter.frequency.setValueAtTime(760, now + dur * 0.62);
    settleFilter.Q.setValueAtTime(1.1, now + dur * 0.62);

    const settleGain = ctx.createGain();
    const settleStart = now + dur * 0.62;
    settleGain.gain.setValueAtTime(0.0001, settleStart);
    settleGain.gain.linearRampToValueAtTime(peak * 0.38, settleStart + 0.025);
    settleGain.gain.exponentialRampToValueAtTime(0.0001, settleStart + 0.11);

    settle.connect(settleFilter);
    settleFilter.connect(settleGain);
    settleGain.connect(ctx.destination);
    settle.start(settleStart, 0.1, 0.14);
  } catch {
    // silently ignore audio failures
  }
}

/** Gentle softer rustle when a dragged page falls back */
export function playPageSettleSound(): void {
  playPageFlipSound(0.42);
}

/** Warm muted leather-bound book open/close brush */
export function playCoverSound(opening: boolean): void {
  if (isSoundMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const buffer = getNoiseBuffer(ctx);
    const dur = opening ? 0.38 : 0.26;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(opening ? 0.72 : 0.58, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(0.75, now);
    filter.frequency.setValueAtTime(opening ? 480 : 620, now);
    filter.frequency.exponentialRampToValueAtTime(opening ? 1350 : 280, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(opening ? 0.12 : 0.16, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, 0.05, dur + 0.04);
  } catch {
    // ignore
  }
}
