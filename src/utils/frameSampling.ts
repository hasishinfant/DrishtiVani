export interface FrameQualityMetrics {
  sharpnessScore: number;
  glareRatio: number;
  isBlurry: boolean;
  hasGlare: boolean;
}

export interface SampledFrame {
  dataUrl: string;
  metrics: FrameQualityMetrics;
  capturedAt: number;
}

export const MAX_FRAME_WIDTH = 1024;
export const JPEG_QUALITY = 0.75;

/**
 * Lightweight blur & foil-glare heuristic over downscaled luminance samples.
 */
export function analyzeFrameQuality(imageData: ImageData): FrameQualityMetrics {
  const { data, width, height } = imageData;
  if (width < 4 || height < 4) {
    return { sharpnessScore: 0, glareRatio: 0, isBlurry: true, hasGlare: false };
  }

  let brightCount = 0;
  let sampleCount = 0;
  let edgeSum = 0;
  let edgeCount = 0;

  // Sample every 2nd pixel for speed on mobile devices
  const step = 2;
  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      sampleCount++;
      if (lum >= 245) brightCount++;

      const rightIdx = (y * width + (x + 1)) * 4;
      const downIdx = ((y + 1) * width + x) * 4;
      const lumRight =
        0.299 * data[rightIdx] + 0.587 * data[rightIdx + 1] + 0.114 * data[rightIdx + 2];
      const lumDown =
        0.299 * data[downIdx] + 0.587 * data[downIdx + 1] + 0.114 * data[downIdx + 2];

      edgeSum += Math.abs(lum - lumRight) + Math.abs(lum - lumDown);
      edgeCount++;
    }
  }

  const glareRatio = sampleCount > 0 ? brightCount / sampleCount : 0;
  const sharpnessScore = edgeCount > 0 ? edgeSum / edgeCount : 0;

  return {
    sharpnessScore,
    glareRatio,
    isBlurry: sharpnessScore < 5.5,
    hasGlare: glareRatio > 0.16,
  };
}

/**
 * Captures one frame from a video element onto an HTMLCanvasElement (max width 1024px, JPEG 0.75).
 */
export function captureFrameFromVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): SampledFrame | null {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  if (vw <= 0 || vh <= 0) return null;

  const scale = vw > MAX_FRAME_WIDTH ? MAX_FRAME_WIDTH / vw : 1;
  const targetWidth = Math.round(vw * scale);
  const targetHeight = Math.round(vh * scale);

  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const metrics = analyzeFrameQuality(imageData);
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);

  return {
    dataUrl,
    metrics,
    capturedAt: Date.now(),
  };
}

/**
 * Selects up to 3 sharpest, lowest-glare frames from a 5-second sampling burst.
 */
export function selectSharpestFrames(frames: SampledFrame[], maxCount = 3): string[] {
  if (frames.length === 0) return [];
  const ranked = [...frames].sort((a, b) => {
    const scoreA = a.metrics.sharpnessScore * Math.max(0.1, 1 - a.metrics.glareRatio * 2);
    const scoreB = b.metrics.sharpnessScore * Math.max(0.1, 1 - b.metrics.glareRatio * 2);
    return scoreB - scoreA;
  });
  return ranked.slice(0, maxCount).map((f) => f.dataUrl);
}
