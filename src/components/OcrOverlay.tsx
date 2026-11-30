import type { OcrResult } from '../../shared/types.ts';

interface OcrOverlayProps {
  ocrResult: OcrResult | null;
}

/**
 * Renders live PaddleOCR bounding polygons, recognized text, per-line confidence scores,
 * and unreadable region markers directly over the rear camera preview.
 */
export function OcrOverlay({ ocrResult }: OcrOverlayProps) {
  if (!ocrResult) return null;
  if (ocrResult.lines.length === 0 && ocrResult.unreadable_regions.length === 0) {
    return null;
  }

  const vw = ocrResult.image_width || 640;
  const vh = ocrResult.image_height || 480;

  return (
    <div
      data-testid="ocr-camera-overlay"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5] overflow-hidden"
    >
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        {ocrResult.lines.map((line, idx) => {
          const pts = line.bbox.map((p) => `${p[0]},${p[1]}`).join(' ');
          const anchor = line.bbox[0] ?? [16, 32];
          const labelY = Math.max(20, anchor[1] - 6);
          const color = line.readable ? '#34D399' : '#FBBF24';

          return (
            <g key={`ocr-line-${idx}`}>
              <polygon
                points={pts}
                fill="rgba(16, 185, 129, 0.12)"
                stroke={color}
                strokeWidth="2.5"
              />
              <rect
                x={anchor[0]}
                y={Math.max(2, labelY - 16)}
                width={Math.min(vw - anchor[0] - 4, Math.max(90, line.text.length * 8 + 48))}
                height="20"
                rx="4"
                fill="rgba(7, 11, 18, 0.85)"
              />
              <text
                x={anchor[0] + 6}
                y={Math.max(16, labelY - 2)}
                fill={color}
                fontSize="13"
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                {line.text.slice(0, 32)} ({Math.round(line.confidence * 100)}%)
              </text>
            </g>
          );
        })}

        {ocrResult.unreadable_regions.map((reg, idx) => {
          const pts = reg.bbox.map((p) => `${p[0]},${p[1]}`).join(' ');
          const anchor = reg.bbox[0] ?? [16, 32];
          return (
            <g key={`ocr-unreadable-${idx}`}>
              <polygon
                points={pts}
                fill="rgba(244, 63, 94, 0.14)"
                stroke="#FB7185"
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              <text
                x={anchor[0] + 4}
                y={Math.max(18, anchor[1] - 6)}
                fill="#FDA4AF"
                fontSize="12"
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                Unreadable ({Math.round(reg.confidence * 100)}%)
              </text>
            </g>
          );
        })}
      </svg>

      <div className="absolute bottom-2 right-3 rounded-xl border border-emerald-400/60 bg-black/80 px-3 py-1 text-sm font-bold text-emerald-200">
        OCR: {ocrResult.recognition_model} • {ocrResult.lines.length} lines •{' '}
        {Math.round(ocrResult.latency_ms)} ms
      </div>
    </div>
  );
}
