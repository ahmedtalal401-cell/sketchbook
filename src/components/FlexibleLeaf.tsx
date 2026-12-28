import { forwardRef, useImperativeHandle, useMemo, useRef, type ReactNode } from 'react';

export const CURL_STRIPS = 16;

export interface FlexibleLeafHandle {
  applyCurl: (progress: number, grabY?: number) => void;
}

interface FlexibleLeafProps {
  hinge: 'left' | 'right';
  frontNode: ReactNode;
  backNode: ReactNode;
  paperBg: string;
  initialProgress: number;
  initialGrabY?: number;
}

/**
 * Evaluates a single unbroken light/shadow alpha across normalized page width t ∈ [0..1]
 * (0 = spine, 1 = outer edge). Using edge(t0) -> edge(t1) per strip guarantees adjacent
 * strips share the EXACT same color at every join — zero vertical stripe seams!
 */
function sampleFrontShade(t: number, p: number, bell: number): number {
  const sinArc = Math.sin(p * Math.PI);
  // Soft crease darkening near the spine lifting cleanly into open studio light near edge
  const spineShadow = Math.pow(1 - t, 1.8) * sinArc * 0.2;
  // Subtle rounded bend shadow rolling outward across the page crest
  const crestCenter = Math.max(0.12, Math.min(0.88, 1 - p * 0.72));
  const dist = (t - crestCenter) / 0.34;
  const rollingShadow = Math.exp(-dist * dist) * bell * 0.14;
  return Math.max(0, Math.min(0.32, spineShadow + rollingShadow));
}

function sampleFrontHighlight(t: number, p: number, bell: number): number {
  const crestCenter = Math.max(0.08, Math.min(0.92, 0.88 - p * 0.62));
  const dist = (t - crestCenter) / 0.22;
  return Math.max(0, Math.min(0.22, Math.exp(-dist * dist) * bell * 0.16));
}

function sampleBackShade(t: number, p: number, bell: number): number {
  // On the reverse side, t=0 is still closest to the spine for left-hinged leaves
  const spineShadow = Math.pow(1 - t, 1.6) * bell * 0.18;
  const crestCenter = Math.max(0.15, Math.min(0.85, p * 0.7));
  const dist = (t - crestCenter) / 0.36;
  const rollingShadow = Math.exp(-dist * dist) * bell * 0.11;
  return Math.max(0, Math.min(0.28, spineShadow + rollingShadow));
}

function rgbaShadeString(dark: number, light: number): string {
  // Blend subtle warm studio highlight against dark paper shadow into a single seamless pixel color
  if (light >= dark) {
    const a = Math.min(0.22, light - dark * 0.5);
    return `rgba(255, 252, 245, ${a.toFixed(4)})`;
  }
  const a = Math.min(0.32, dark - light * 0.45);
  return `rgba(26, 20, 14, ${a.toFixed(4)})`;
}

/**
 * Seamless 16-strip articulated 3D bending paper leaf.
 * Continuous edge-matched gradients + non-overlapping shade layers eliminate all vertical crease lines.
 */
export const FlexibleLeaf = forwardRef<FlexibleLeafHandle, FlexibleLeafProps>(
  function FlexibleLeaf(
    { hinge, frontNode, backNode, paperBg, initialProgress, initialGrabY = 0.65 },
    ref
  ) {
    const stripRefs = useRef<(HTMLDivElement | null)[]>([]);
    const frontShadeRefs = useRef<(HTMLDivElement | null)[]>([]);
    const backShadeRefs = useRef<(HTMLDivElement | null)[]>([]);

    const isLeftHinge = hinge === 'left';
    const indices = useMemo(
      () => Array.from({ length: CURL_STRIPS }, (_, i) => i),
      []
    );

    const applyCurl = (rawProgress: number, grabY = initialGrabY) => {
      const p = Math.max(0, Math.min(1, rawProgress));
      const sign = isLeftHinge ? -1 : 1;

      const vBias = Math.max(-1, Math.min(1, (grabY - 0.5) * 2));
      const bell = Math.sin(p * Math.PI);

      // Gentle spine lag so outer edge peels up first, arches smoothly, and lands flat
      const rootMag = Math.pow(p, 1.18) * 180;
      const peel = Math.sin(Math.pow(p, 0.72) * Math.PI) * Math.pow(1 - p, 0.75);
      const trail = bell * Math.pow(p, 0.9);
      const rootCornerTiltX = vBias * bell * 7.5;
      const rootCornerTiltZ = sign * vBias * bell * 3.0;
      const rootLift = bell * 16;

      // Exact per-strip step scaled for 16 smooth segments (zero jagged kinks)
      const baseDelta = sign * (peel * 6.4 - trail * 8.2);

      for (let i = 0; i < CURL_STRIPS; i++) {
        const el = stripRefs.current[i];
        if (!el) continue;

        const t0 = i / CURL_STRIPS;
        const t1 = (i + 1) / CURL_STRIPS;
        const tMid = (t0 + t1) * 0.5;

        if (i === 0) {
          el.style.transform = `translate3d(0, 0, ${rootLift.toFixed(2)}px) rotateX(${rootCornerTiltX.toFixed(2)}deg) rotateZ(${rootCornerTiltZ.toFixed(2)}deg) rotateY(${(sign * rootMag).toFixed(2)}deg)`;
        } else {
          // Smooth quadratic flexibility profile — no harsh jumps between adjacent strips
          const flexWeight = 0.55 + tMid * 0.85;
          const localDeg = baseDelta * flexWeight;
          el.style.transform = `rotateY(${localDeg.toFixed(3)}deg)`;
        }

        // Seamless continuous gradient: strip i ends on EXACT SAME rgba as strip i+1 starts!
        const fShade = frontShadeRefs.current[i];
        if (fShade) {
          const c0 = rgbaShadeString(
            sampleFrontShade(t0, p, bell),
            sampleFrontHighlight(t0, p, bell)
          );
          const c1 = rgbaShadeString(
            sampleFrontShade(t1, p, bell),
            sampleFrontHighlight(t1, p, bell)
          );
          fShade.style.background = isLeftHinge
            ? `linear-gradient(90deg, ${c0} 0%, ${c1} 100%)`
            : `linear-gradient(270deg, ${c0} 0%, ${c1} 100%)`;
        }

        const bShade = backShadeRefs.current[i];
        if (bShade) {
          const c0 = rgbaShadeString(sampleBackShade(t0, p, bell), 0);
          const c1 = rgbaShadeString(sampleBackShade(t1, p, bell), 0);
          bShade.style.background = isLeftHinge
            ? `linear-gradient(270deg, ${c0} 0%, ${c1} 100%)`
            : `linear-gradient(90deg, ${c0} 0%, ${c1} 100%)`;
        }
      }
    };

    useImperativeHandle(ref, () => ({ applyCurl }));

    const renderStrip = (index: number): ReactNode => {
      if (index >= CURL_STRIPS) return null;

      const isRoot = index === 0;
      const stripWidthPct = 100 / CURL_STRIPS;

      const frontSliceIndex = isLeftHinge ? index : CURL_STRIPS - 1 - index;
      const backSliceIndex = isLeftHinge ? CURL_STRIPS - 1 - index : index;

      const sign = isLeftHinge ? -1 : 1;
      const initTransform = isRoot
        ? `rotateY(${(sign * Math.pow(initialProgress, 1.18) * 180).toFixed(2)}deg)`
        : 'rotateY(0deg)';

      return (
        <div
          key={index}
          ref={(el) => {
            stripRefs.current[index] = el;
          }}
          className="preserve-3d pointer-events-none absolute top-0 bottom-0"
          style={{
            width: isRoot ? `${stripWidthPct}%` : '100%',
            left: isLeftHinge ? (isRoot ? '0%' : '100%') : undefined,
            right: !isLeftHinge ? (isRoot ? '0%' : '100%') : undefined,
            transformOrigin: isLeftHinge ? 'left center' : 'right center',
            transform: initTransform,
            willChange: 'transform',
          }}
        >
          {/* Opaque front paper slice — tiny 0.5px tuck strictly on trailing edge closes sub-pixel gaps */}
          <div
            className="backface-hidden pointer-events-none absolute top-0 bottom-0 overflow-hidden"
            style={{
              left: isLeftHinge ? '0px' : '-0.5px',
              right: isLeftHinge ? '-0.5px' : '0px',
              backgroundColor: paperBg,
            }}
          >
            <div
              className="pointer-events-none absolute top-0 bottom-0"
              style={{
                width: `${CURL_STRIPS * 100}%`,
                left: `${-frontSliceIndex * 100}%`,
              }}
            >
              {frontNode}
            </div>
            {/* Non-overlapping continuous lighting overlay (exact 0..100% strip bounds) */}
            <div
              ref={(el) => {
                frontShadeRefs.current[index] = el;
              }}
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 right-0 z-30"
              style={{
                right: isLeftHinge ? '0.5px' : '0px',
                left: isLeftHinge ? '0px' : '0.5px',
              }}
            />
          </div>

          {/* Opaque back paper slice (180deg reverse face) */}
          <div
            className="backface-hidden pointer-events-none absolute top-0 bottom-0 overflow-hidden"
            style={{
              left: isLeftHinge ? '-0.5px' : '0px',
              right: isLeftHinge ? '0px' : '-0.5px',
              backgroundColor: paperBg,
              transform: 'rotateY(180deg)',
            }}
          >
            <div
              className="pointer-events-none absolute top-0 bottom-0"
              style={{
                width: `${CURL_STRIPS * 100}%`,
                left: `${-backSliceIndex * 100}%`,
              }}
            >
              {backNode}
            </div>
            <div
              ref={(el) => {
                backShadeRefs.current[index] = el;
              }}
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 right-0 z-30"
              style={{
                left: isLeftHinge ? '0.5px' : '0px',
                right: isLeftHinge ? '0px' : '0.5px',
              }}
            />
          </div>

          {renderStrip(index + 1)}
        </div>
      );
    };

    void indices;

    return <>{renderStrip(0)}</>;
  }
);
