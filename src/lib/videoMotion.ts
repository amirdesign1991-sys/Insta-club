export interface MotionTransform {
  /** Pan offset as percentage of rendered media width (-max..+max) */
  txPct: number;
  /** Pan offset as percentage of rendered media height (-max..+max) */
  tyPct: number;
  /** Overscan zoom factor (>= 1.0) so black edges never show */
  scale: number;
  /** Normalized detected face/head center (0..1) if active */
  faceX: number;
  faceY: number;
  faceDetected: boolean;
}

export interface MotionOptions {
  faceTrack: boolean;
  faceStrength: number; // 0..100
  stabilize: boolean;
  stabilizeStrength: number; // 0..100
}

interface NativeFaceDetector {
  detect: (src: CanvasImageSource) => Promise<
    { boundingBox: { x: number; y: number; width: number; height: number } }[]
  >;
}

export interface MotionTrackerState {
  workCanvas: HTMLCanvasElement;
  workCtx: CanvasRenderingContext2D | null;
  prevLuma: Float32Array | null;
  // Face tracking EMA state (0..1 normalized)
  faceX: number;
  faceY: number;
  lastFaceDetectMs: number;
  faceBusy: boolean;
  faceDetected: boolean;
  detector: NativeFaceDetector | null;
  // Stabilizer high-pass jitter compensation state (in work-canvas pixels)
  stabOffX: number;
  stabOffY: number;
}

const WORK_W = 48;
const WORK_H = 36;

export function createMotionTracker(): MotionTrackerState {
  const workCanvas = document.createElement('canvas');
  workCanvas.width = WORK_W;
  workCanvas.height = WORK_H;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  let detector: NativeFaceDetector | null = null;
  const w = window as unknown as {
    FaceDetector?: new (opts?: { maxDetectedFaces?: number; fastMode?: boolean }) => NativeFaceDetector;
  };
  if (typeof w.FaceDetector === 'function') {
    try {
      detector = new w.FaceDetector({ maxDetectedFaces: 1, fastMode: true });
    } catch {
      detector = null;
    }
  }

  return {
    workCanvas,
    workCtx,
    prevLuma: null,
    faceX: 0.5,
    faceY: 0.35,
    lastFaceDetectMs: 0,
    faceBusy: false,
    faceDetected: false,
    detector,
    stabOffX: 0,
    stabOffY: 0,
  };
}

export function resetMotionTracker(state: MotionTrackerState): void {
  state.prevLuma = null;
  state.faceX = 0.5;
  state.faceY = 0.35;
  state.faceDetected = false;
  state.stabOffX = 0;
  state.stabOffY = 0;
}

/**
 * Fast universal YCbCr skin-tone centroid detector biased toward upper-center frame (head region).
 * Runs in < 0.5ms on a 48x36 frame as fallback whenever native FaceDetector is unavailable.
 */
function detectHeadCentroidFallback(rgba: Uint8ClampedArray): { x: number; y: number; confidence: number } {
  let sumW = 0;
  let sumX = 0;
  let sumY = 0;

  for (let y = 0; y < Math.floor(WORK_H * 0.78); y += 1) {
    const ny = y / WORK_H;
    // Slightly prioritize typical head height (15%..55%)
    const yPrior = ny >= 0.1 && ny <= 0.6 ? 1.25 : 0.7;
    for (let x = 0; x < WORK_W; x += 1) {
      const idx = (y * WORK_W + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];

      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma < 45 || luma > 240) continue;

      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

      // Broad human skin-tone chrominance range
      if (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173) {
        const nx = x / WORK_W;
        const w = yPrior * (1 - Math.abs(nx - 0.5) * 0.35);
        sumW += w;
        sumX += nx * w;
        sumY += ny * w;
      }
    }
  }

  if (sumW < 18) {
    return { x: 0.5, y: 0.36, confidence: 0 };
  }
  return {
    x: Math.min(0.85, Math.max(0.15, sumX / sumW)),
    y: Math.min(0.68, Math.max(0.14, sumY / sumW)),
    confidence: Math.min(1, sumW / 120),
  };
}

/**
 * Estimates frame-to-frame global camera shift (dx, dy) in work-canvas pixels via coarse MAD matching.
 */
function estimateGlobalShift(
  prev: Float32Array,
  curr: Float32Array,
  maxShift = 4,
): { dx: number; dy: number } {
  let bestDx = 0;
  let bestDy = 0;
  let bestError = Number.POSITIVE_INFINITY;

  const pad = maxShift + 1;
  for (let dy = -maxShift; dy <= maxShift; dy += 1) {
    for (let dx = -maxShift; dx <= maxShift; dx += 1) {
      let err = 0;
      let count = 0;
      for (let y = pad; y < WORK_H - pad; y += 2) {
        const rowOffset = y * WORK_W;
        const prevRowOffset = (y - dy) * WORK_W;
        for (let x = pad; x < WORK_W - pad; x += 2) {
          err += Math.abs(curr[rowOffset + x] - prev[prevRowOffset + (x - dx)]);
          count += 1;
        }
      }
      const avgErr = count > 0 ? err / count : Number.POSITIVE_INFINITY;
      if (avgErr < bestError) {
        bestError = avgErr;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Ignore huge jumps (scene cuts)
  if (Math.abs(bestDx) >= maxShift && Math.abs(bestDy) >= maxShift && bestError > 28) {
    return { dx: 0, dy: 0 };
  }
  return { dx: bestDx, dy: bestDy };
}

/**
 * Processes one video frame for both Head/Face Auto-Tracking and Digital Video Stabilization.
 * Returns normalized translation percentages & overscan scale safe for both CSS preview and Canvas export.
 */
export function sampleFrameMotion(
  video: HTMLVideoElement,
  state: MotionTrackerState,
  options: MotionOptions,
): MotionTransform {
  if (!options.faceTrack && !options.stabilize) {
    return { txPct: 0, tyPct: 0, scale: 1, faceX: 0.5, faceY: 0.35, faceDetected: false };
  }

  const ctx = state.workCtx;
  if (!ctx || video.readyState < 2 || !video.videoWidth) {
    return {
      txPct: 0,
      tyPct: 0,
      scale: 1,
      faceX: state.faceX,
      faceY: state.faceY,
      faceDetected: state.faceDetected,
    };
  }

  ctx.drawImage(video, 0, 0, WORK_W, WORK_H);
  const rgba = ctx.getImageData(0, 0, WORK_W, WORK_H).data;

  // Compute current grayscale luma for stabilization
  let stabTx = 0;
  let stabTy = 0;
  let stabScale = 1;
  if (options.stabilize) {
    const strength = Math.max(0.15, Math.min(1, options.stabilizeStrength / 100));
    const currLuma = new Float32Array(WORK_W * WORK_H);
    for (let i = 0, p = 0; i < rgba.length; i += 4, p += 1) {
      currLuma[p] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    }

    if (state.prevLuma) {
      const { dx, dy } = estimateGlobalShift(state.prevLuma, currLuma, 4);
      // High-pass jitter compensation: counter recent shift while decaying smoothly back to center
      const decay = 0.72 + strength * 0.14;
      state.stabOffX = state.stabOffX * decay - dx * strength;
      state.stabOffY = state.stabOffY * decay - dy * strength;

      const maxPx = 2.6 + strength * 2.2;
      state.stabOffX = Math.max(-maxPx, Math.min(maxPx, state.stabOffX));
      state.stabOffY = Math.max(-maxPx, Math.min(maxPx, state.stabOffY));
    }
    state.prevLuma = currLuma;

    stabTx = (state.stabOffX / WORK_W) * 100;
    stabTy = (state.stabOffY / WORK_H) * 100;
    stabScale = 1 + 0.08 + strength * 0.1; // ensures zero black edges while stabilizing
  } else {
    state.prevLuma = null;
    state.stabOffX = 0;
    state.stabOffY = 0;
  }

  // Head / Face Focus Tracking
  let faceTx = 0;
  let faceTy = 0;
  let faceScale = 1;
  if (options.faceTrack) {
    const strength = Math.max(0.2, Math.min(1, options.faceStrength / 100));
    const now = performance.now();

    // Throttle native FaceDetector to ~12Hz for smooth mobile performance
    if (state.detector && !state.faceBusy && now - state.lastFaceDetectMs > 85) {
      state.faceBusy = true;
      state.lastFaceDetectMs = now;
      state.detector
        .detect(state.workCanvas)
        .then((faces) => {
          if (faces && faces.length > 0) {
            const box = faces[0].boundingBox;
            const targetX = (box.x + box.width / 2) / WORK_W;
            const targetY = (box.y + box.height / 2) / WORK_H;
            const alpha = 0.22 + strength * 0.18;
            state.faceX += (targetX - state.faceX) * alpha;
            state.faceY += (targetY - state.faceY) * alpha;
            state.faceDetected = true;
          } else {
            state.faceDetected = false;
          }
        })
        .catch(() => {
          state.faceDetected = false;
        })
        .finally(() => {
          state.faceBusy = false;
        });
    } else if (!state.detector) {
      // Instant fallback skin/head centroid detector
      const c = detectHeadCentroidFallback(rgba);
      if (c.confidence > 0.15) {
        const alpha = 0.12 + strength * 0.16;
        state.faceX += (c.x - state.faceX) * alpha;
        state.faceY += (c.y - state.faceY) * alpha;
        state.faceDetected = true;
      } else {
        state.faceDetected = false;
      }
    }

    // Zoom in slightly to create panning headroom and keep head framed around upper-center (0.5, 0.36)
    faceScale = 1 + 0.14 + strength * 0.18;
    const maxPanPct = ((faceScale - 1) / (2 * faceScale)) * 100 * 0.92;
    const rawPanX = (0.5 - state.faceX) * 100 * (0.65 + strength * 0.45);
    const rawPanY = (0.36 - state.faceY) * 100 * (0.65 + strength * 0.45);

    faceTx = Math.max(-maxPanPct, Math.min(maxPanPct, rawPanX));
    faceTy = Math.max(-maxPanPct, Math.min(maxPanPct, rawPanY));
  }

  // Combine both safely so combined scale always covers any combined pan offset
  const combinedScale = Math.max(faceScale, stabScale, options.faceTrack && options.stabilize ? faceScale + 0.06 : 1);
  const safeLimit = ((combinedScale - 1) / (2 * combinedScale)) * 100 * 0.95;
  const txPct = Math.max(-safeLimit, Math.min(safeLimit, faceTx + stabTx));
  const tyPct = Math.max(-safeLimit, Math.min(safeLimit, faceTy + stabTy));

  return {
    txPct,
    tyPct,
    scale: combinedScale,
    faceX: state.faceX,
    faceY: state.faceY,
    faceDetected: state.faceDetected,
  };
}
