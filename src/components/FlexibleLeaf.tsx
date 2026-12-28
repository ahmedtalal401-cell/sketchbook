import { forwardRef, useImperativeHandle, useMemo, useRef, type ReactNode } from 'react';

export const CURL_STRIPS = 10;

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
 * Articulated multi-strip 3D paper sheet that physically peels, bows, waves, and unbends
 * like real supple cotton-rag paper — driven directly via DOM refs in requestAnimationFrame
 * for silky 60fps mobile & desktop flips with zero React re-render churn.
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

    // Pre-compute static strip indices once
    const indices = useMemo(
      () => Array.from({ length: CURL_STRIPS }, (_, i) => i),
      []
    );

    const applyCurl = (rawProgress: number, grabY = initialGrabY) => {
      const p = Math.max(0, Math.min(1, rawProgress));
      const sign = isLeftHinge ? -1 : 1;

      // Normalized vertical drag bias (-1 top corner, 0 center, +1 bottom corner)
      const vBias = Math.max(-1, Math.min(1, (grabY - 0.5) * 2));
      const bell = Math.sin(p * Math.PI);

      // Root spine angle eases gently at start so the outer edge lifts & curls FIRST
      const rootMag = Math.pow(p, 1.2) * 180;

      // Early concave scoop peel -> mid arch -> late trailing air wave -> flat settle
      const peel = Math.sin(Math.pow(p, 0.68) * Math.PI) * Math.pow(1 - p, 0.72);
      const trail = bell * Math.pow(p, 0.88);
      const rootCornerTiltX = vBias * bell * 9.5;
      const rootCornerTiltZ = sign * vBias * bell * 3.8;
      const rootLift = bell * 18;

      let cumulativeDeg = 0;

      for (let i = 0; i < CURL_STRIPS; i++) {
        const el = stripRefs.current[i];
        if (!el) continue;

        const t = i / (CURL_STRIPS - 1);
        let localDeg: number;

        if (i === 0) {
          localDeg = sign * rootMag;
          el.style.transform = `translate3d(0, 0, ${rootLift.toFixed(2)}px) rotateX(${rootCornerTiltX.toFixed(2)}deg) rotateZ(${rootCornerTiltZ.toFixed(2)}deg) rotateY(${localDeg.toFixed(2)}deg)`;
        } else {
          // Outer strips curve more sharply than inner spine strips for realistic 200gsm paper stiffness
          const flexWeight = 0.52 + t * 1.15;
          // Early peel bends outer edge toward viewer (+Z); late trail drags outer edge back in an S-wave
          const deltaMag = peel * 10.5 - trail * 13.5;
          localDeg = sign * deltaMag * flexWeight;
          // Subtle ripple flare at the very tip
          const tipFlutter = i >= CURL_STRIPS - 2 ? sign * bell * Math.sin(p * Math.PI * 2) * 2.2 : 0;
          el.style.transform = `rotateY(${(localDeg + tipFlutter).toFixed(2)}deg)`;
        }

        cumulativeDeg += localDeg;

        // Per-strip realistic curved shading + rolling specular paper crest
        const absAngle = Math.abs(cumulativeDeg);
        const rad = (Math.min(180, absAngle) * Math.PI) / 180;
        const slopeShadow = Math.sin(rad);
        const curvatureIntensity = Math.min(1, Math.abs(peel - trail) * 1.6 + bell * 0.4);

        const fShade = frontShadeRefs.current[i];
        if (fShade) {
          // Subtle shadow rises as strip faces away from overhead studio light
          const darkness = Math.max(0, Math.min(0.42, slopeShadow * (0.14 + 0.18 * t) + curvatureIntensity * 0.08));
          const shine = Math.max(0, Math.sin(rad * 2) * 0.22 * (1 - t * 0.35));
          fShade.style.background = isLeftHinge
            ? `linear-gradient(90deg, rgba(22,18,13,${(darkness * 0.92).toFixed(3)}) 0%, rgba(255,252,244,${shine.toFixed(3)}) 52%, rgba(22,18,13,${(darkness * 0.65).toFixed(3)}) 100%)`
            : `linear-gradient(270deg, rgba(22,18,13,${(darkness * 0.92).toFixed(3)}) 0%, rgba(255,252,244,${shine.toFixed(3)}) 52%, rgba(22,18,13,${(darkness * 0.65).toFixed(3)}) 100%)`;
        }

        const bShade = backShadeRefs.current[i];
        if (bShade) {
          const backDark = Math.max(0, Math.min(0.38, slopeShadow * (0.12 + 0.14 * (1 - t)) + 0.04 * bell));
          const backShine = Math.max(0, Math.sin(rad * 1.8) * 0.18);
          bShade.style.background = isLeftHinge
            ? `linear-gradient(270deg, rgba(22,18,13,${backDark.toFixed(3)}) 0%, rgba(255,252,244,${backShine.toFixed(3)}) 50%, rgba(22,18,13,${(backDark * 0.72).toFixed(3)}) 100%)`
            : `linear-gradient(90deg, rgba(22,18,13,${backDark.toFixed(3)}) 0%, rgba(255,252,244,${backShine.toFixed(3)}) 50%, rgba(22,18,13,${(backDark * 0.72).toFixed(3)}) 100%)`;
        }
      }
    };

    useImperativeHandle(ref, () => ({ applyCurl }));

    // Recursive nested articulated strip renderer (NO overflow:hidden on hinged wrapper!)
    const renderStrip = (index: number): ReactNode => {
      if (index >= CURL_STRIPS) return null;

      const isRoot = index === 0;
      const stripWidthPct = 100 / CURL_STRIPS;

      const frontSliceIndex = isLeftHinge ? index : CURL_STRIPS - 1 - index;
      const backSliceIndex = isLeftHinge ? CURL_STRIPS - 1 - index : index;

      // Initial transforms prevent flash before first rAF tick
      const sign = isLeftHinge ? -1 : 1;
      const initTransform = isRoot
        ? `rotateY(${(sign * Math.pow(initialProgress, 1.2) * 180).toFixed(2)}deg)`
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
          {/* Front paper face slice (overflow-hidden stays strictly inside this sibling!) */}
          <div
            className="backface-hidden pointer-events-none absolute top-0 bottom-0 overflow-hidden"
            style={{
              left: '-0.6px',
              right: '-0.6px',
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
            <div
              ref={(el) => {
                frontShadeRefs.current[index] = el;
              }}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30"
            />
          </div>

          {/* Back paper face slice (180deg flipped reverse side of the sheet) */}
          <div
            className="backface-hidden pointer-events-none absolute top-0 bottom-0 overflow-hidden"
            style={{
              left: '-0.6px',
              right: '-0.6px',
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
              className="pointer-events-none absolute inset-0 z-30"
            />
          </div>

          {/* Nested child strip continues the seamless 3D paper curve */}
          {renderStrip(index + 1)}
        </div>
      );
    };

    // Touch indices memo to keep eslint calm if unused otherwise
    void indices;

    return <>{renderStrip(0)}</>;
  }
);
