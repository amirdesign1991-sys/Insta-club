import type { VideoCutSegment, VideoRgbAdjustments } from '../types';

function writeAscii(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // 16-bit
  writeAscii(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('خواندن فایل صوتی ناموفق بود.'));
    reader.readAsDataURL(blob);
  });
}

async function decodeVideoAudio(file: File): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('مرورگر این دستگاه از تحلیل صدا پشتیبانی نمی‌کند.');
  }
  const arrayBuf = await file.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    void ctx.close().catch(() => {});
  }
}

/**
 * Extracts trimmed 15-30s audio from the video as a compact 12kHz mono 16-bit WAV
 * for fast, low-bandwidth Persian auto-subtitle transcription.
 */
export async function extractCompactWavBase64(
  file: File,
  startSec: number,
  endSec: number,
): Promise<{ base64: string; mimeType: string; durationSec: number }> {
  const decoded = await decodeVideoAudio(file);
  const safeStart = Math.max(0, Math.min(decoded.duration - 1, startSec));
  const safeEnd = Math.max(safeStart + 1, Math.min(decoded.duration, endSec));
  const span = safeEnd - safeStart;
  const targetRate = 12000;
  const frameCount = Math.max(1, Math.floor(span * targetRate));

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!OfflineCtx) {
    throw new Error('مرورگر این دستگاه از تبدیل صدا پشتیبانی نمی‌کند.');
  }

  const offline = new OfflineCtx(1, frameCount, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0, safeStart, span);
  const rendered = await offline.startRendering();
  const wavBlob = encodeMonoWav(rendered.getChannelData(0), targetRate);
  const base64 = await blobToBase64(wavBlob);
  return { base64, mimeType: 'audio/wav', durationSec: span };
}

/**
 * On-device RMS silence detector: finds dead-air / extra silent segments inside the trim range.
 */
export async function detectSilentSegments(
  file: File,
  startSec: number,
  endSec: number,
  sensitivity: 'low' | 'medium' | 'high' = 'medium',
): Promise<VideoCutSegment[]> {
  const decoded = await decodeVideoAudio(file);
  const sr = decoded.sampleRate;
  const numChannels = decoded.numberOfChannels;
  const safeStart = Math.max(0, Math.min(decoded.duration, startSec));
  const safeEnd = Math.max(safeStart, Math.min(decoded.duration, endSec));
  const startIdx = Math.floor(safeStart * sr);
  const endIdx = Math.floor(safeEnd * sr);

  const windowSize = Math.floor(sr * 0.05); // 50ms windows
  const minSilenceSec = sensitivity === 'high' ? 0.35 : sensitivity === 'medium' ? 0.55 : 0.8;
  const factor = sensitivity === 'high' ? 0.28 : sensitivity === 'medium' ? 0.19 : 0.12;

  // Mix channels once per window to compute RMS energy envelope
  const energies: number[] = [];
  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) {
    channels.push(decoded.getChannelData(c));
  }

  let peak = 0;
  for (let i = startIdx; i + windowSize <= endIdx; i += windowSize) {
    let sumSq = 0;
    for (let j = 0; j < windowSize; j += 1) {
      let sample = 0;
      for (let c = 0; c < numChannels; c += 1) {
        sample += channels[c][i + j];
      }
      sample /= numChannels;
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / windowSize);
    energies.push(rms);
    if (rms > peak) peak = rms;
  }

  if (peak < 0.004) return []; // video has no meaningful audio track

  // Use a blend of absolute floor and relative peak threshold
  const threshold = Math.max(0.012, peak * factor);
  const segments: VideoCutSegment[] = [];
  let silenceStartWindow: number | null = null;

  for (let w = 0; w <= energies.length; w += 1) {
    const isSilent = w < energies.length && energies[w] < threshold;
    if (isSilent && silenceStartWindow === null) {
      silenceStartWindow = w;
    } else if (!isSilent && silenceStartWindow !== null) {
      const segStart = safeStart + silenceStartWindow * 0.05 + 0.06;
      const segEnd = safeStart + w * 0.05 - 0.06;
      if (segEnd - segStart >= minSilenceSec) {
        segments.push({
          id: `cut_${segments.length}_${Math.round(segStart * 10)}`,
          startSec: Number(segStart.toFixed(1)),
          endSec: Number(segEnd.toFixed(1)),
          enabled: true,
        });
      }
      silenceStartWindow = null;
    }
  }

  return segments.slice(0, 20);
}

/**
 * Analyzes real brightness, contrast spread, and RGB channel balance from the video's current frame
 * and returns a balanced auto-enhanced lighting & clarity preset (100% free on-device).
 */
export function analyzeFrameLighting(video: HTMLVideoElement): {
  patch: Partial<VideoRgbAdjustments>;
  summary: string;
} {
  const sampleW = 96;
  const sampleH = 96;
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      patch: { brightness: 108, contrast: 112, saturation: 110, sharpness: 30 },
      summary: 'بهبود پایه نور و وضوح اعمال شد.',
    };
  }
  ctx.drawImage(video, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumLuma = 0;
  let sumLumaSq = 0;
  const totalPixels = sampleW * sampleH;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    sumR += r;
    sumG += g;
    sumB += b;
    sumLuma += luma;
    sumLumaSq += luma * luma;
  }

  const avgR = sumR / totalPixels;
  const avgG = sumG / totalPixels;
  const avgB = sumB / totalPixels;
  const avgLuma = sumLuma / totalPixels;
  const variance = Math.max(0, sumLumaSq / totalPixels - avgLuma * avgLuma);
  const stdDev = Math.sqrt(variance);

  // Target ideal studio luminance around 132/255
  const brightnessDelta = (132 - avgLuma) * 0.48;
  const brightness = Math.round(Math.max(85, Math.min(138, 100 + brightnessDelta)));

  // Target crisp contrast stdDev around 64
  const contrastDelta = (64 - stdDev) * 0.6;
  const contrast = Math.round(Math.max(98, Math.min(132, 104 + contrastDelta)));

  // Gray-world white balance correction (gentle so skin tones stay natural)
  const avgAll = Math.max(1, (avgR + avgG + avgB) / 3);
  const gainR = Math.round(Math.max(88, Math.min(114, 100 * (1 + (avgAll / Math.max(1, avgR) - 1) * 0.35))));
  const gainG = Math.round(Math.max(90, Math.min(112, 100 * (1 + (avgAll / Math.max(1, avgG) - 1) * 0.3))));
  const gainB = Math.round(Math.max(88, Math.min(116, 100 * (1 + (avgAll / Math.max(1, avgB) - 1) * 0.35))));

  const notes: string[] = [];
  if (avgLuma < 105) notes.push('نور محیط کم بود و تقویت شد');
  else if (avgLuma > 165) notes.push('نور زیاد بود و متعادل شد');
  else notes.push('نوردهی متعادل و شفاف‌تر شد');

  if (stdDev < 48) notes.push('کنتراست و وضوح افزایش یافت');
  if (Math.abs(gainR - gainB) >= 8) notes.push('تعادل رنگ RGB اصلاح شد');

  return {
    patch: {
      brightness,
      contrast,
      saturation: 112,
      sharpness: 38,
      warmth: 0,
      r: gainR,
      g: gainG,
      b: gainB,
      vignette: 12,
    },
    summary: notes.join(' · '),
  };
}

/**
 * Lightweight 3x3 unsharp sharpening kernel applied on exported canvas frame (zero external libs).
 */
export function applyCanvasSharpen(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amountPct: number,
) {
  if (amountPct <= 0) return;
  const strength = Math.min(0.8, (amountPct / 100) * 0.65);
  const imageData = ctx.getImageData(0, 0, w, h);
  const src = imageData.data;
  const copy = new Uint8ClampedArray(src);
  const rowStride = w * 4;

  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * rowStride + x * 4;
      for (let c = 0; c < 3; c += 1) {
        const center = copy[i + c] * 5;
        const neighbors =
          copy[i - 4 + c] +
          copy[i + 4 + c] +
          copy[i - rowStride + c] +
          copy[i + rowStride + c];
        const sharp = center - neighbors;
        const mixed = copy[i + c] * (1 - strength) + sharp * strength;
        src[i + c] = mixed < 0 ? 0 : mixed > 255 ? 255 : mixed;
      }
    }
  }
  ctx.putImageData(imageData, 0, 0);
}
