import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Captions,
  CheckCircle2,
  Crown,
  Download,
  Film,
  Focus,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import { apiFetch } from '../lib/client';
import { shareMediaBlob } from '../lib/share';
import {
  analyzeFrameLighting,
  detectSilentSegments,
  extractCompactWavBase64,
} from '../lib/videoAudio';
import {
  createMotionTracker,
  resetMotionTracker,
  sampleFrameMotion,
  type MotionTrackerState,
  type MotionTransform,
} from '../lib/videoMotion';
import type {
  SubtitleEffect,
  VideoAspectRatio,
  VideoCutSegment,
  VideoFilterId,
  VideoOverlayItem,
  VideoQuotaState,
  VideoRgbAdjustments,
  VideoStylePreset,
} from '../types';

interface VideoStudioProps {
  isSignedIn?: boolean;
  videoQuota?: VideoQuotaState | null;
  incomingPreset?: VideoStylePreset | null;
  onConsumeQuota?: (nextQuota: VideoQuotaState) => void;
  onRequireSignIn?: () => void;
  onOpenSubscription?: () => void;
  onToast: (msg: string) => void;
}

const MIN_DURATION_SEC = 15;
const MAX_DURATION_SEC = 30;
const IDEAL_DURATION_SEC = 20;

const DEFAULT_RGB: VideoRgbAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  sharpness: 0,
  warmth: 0,
  r: 100,
  g: 100,
  b: 100,
  ambientColor: '#7B42F6',
  ambientIntensity: 0,
  vignette: 0,
};

const ASPECT_OPTIONS: { id: VideoAspectRatio; label: string; w: number; h: number }[] = [
  { id: '9:16', label: '9:16 ریلز', w: 720, h: 1280 },
  { id: '4:5', label: '4:5 پست', w: 720, h: 900 },
  { id: '1:1', label: '1:1 مربع', w: 720, h: 720 },
  { id: '16:9', label: '16:9 افقی', w: 1280, h: 720 },
];

const FILTER_PRESETS: {
  id: VideoFilterId;
  label: string;
  patch: Partial<VideoRgbAdjustments>;
}[] = [
  {
    id: 'original',
    label: 'اصلی',
    patch: { ...DEFAULT_RGB },
  },
  {
    id: 'studio_cool',
    label: 'استودیویی سرد',
    patch: {
      brightness: 108,
      contrast: 112,
      saturation: 106,
      sharpness: 25,
      warmth: -14,
      r: 95,
      g: 102,
      b: 114,
      ambientColor: '#00D4FF',
      ambientIntensity: 18,
      vignette: 12,
    },
  },
  {
    id: 'warm',
    label: 'گرم فروشگاهی',
    patch: {
      brightness: 106,
      contrast: 108,
      saturation: 118,
      sharpness: 18,
      warmth: 18,
      r: 112,
      g: 102,
      b: 90,
      ambientColor: '#FF9E44',
      ambientIntensity: 14,
      vignette: 10,
    },
  },
  {
    id: 'rgb_neon',
    label: 'نئون RGB',
    patch: {
      brightness: 104,
      contrast: 118,
      saturation: 132,
      sharpness: 30,
      warmth: -6,
      r: 114,
      g: 94,
      b: 122,
      ambientColor: '#FF3E6C',
      ambientIntensity: 32,
      vignette: 26,
    },
  },
  {
    id: 'cinema',
    label: 'سینمایی تیره',
    patch: {
      brightness: 96,
      contrast: 122,
      saturation: 92,
      sharpness: 22,
      warmth: -4,
      r: 104,
      g: 100,
      b: 106,
      ambientColor: '#7B42F6',
      ambientIntensity: 16,
      vignette: 32,
    },
  },
  {
    id: 'vivid',
    label: 'پررنگ ریلز',
    patch: {
      brightness: 106,
      contrast: 114,
      saturation: 138,
      sharpness: 28,
      warmth: 4,
      r: 106,
      g: 104,
      b: 104,
      ambientColor: '#FF3E6C',
      ambientIntensity: 10,
      vignette: 8,
    },
  },
  {
    id: 'bright',
    label: 'روشن شفاف',
    patch: {
      brightness: 118,
      contrast: 110,
      saturation: 110,
      sharpness: 35,
      warmth: 2,
      r: 104,
      g: 104,
      b: 104,
      ambientColor: '#FFFFFF',
      ambientIntensity: 10,
      vignette: 0,
    },
  },
  {
    id: 'noir',
    label: 'سیاه‌وسفید',
    patch: {
      brightness: 102,
      contrast: 126,
      saturation: 0,
      sharpness: 28,
      warmth: 0,
      r: 100,
      g: 100,
      b: 100,
      ambientColor: '#FFFFFF',
      ambientIntensity: 0,
      vignette: 28,
    },
  },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

const PERSIAN_FONTS = [
  { label: 'وزیرمتن', family: 'Vazirmatn' },
  { label: 'لاله‌زار', family: 'Lalezar' },
  { label: 'رویک', family: 'Rubik' },
  { label: 'قاهره', family: 'Cairo' },
  { label: 'گلزار', family: 'Gulzar' },
  { label: 'دست‌نویس', family: 'Playpen Sans Arabic' },
];

const SUBTITLE_EFFECTS: { id: SubtitleEffect; label: string }[] = [
  { id: 'none', label: 'ثابت' },
  { id: 'float', label: 'شناور' },
  { id: 'neon', label: 'نئونی' },
  { id: 'neon_float', label: 'نئون + شناور' },
  { id: 'pop', label: 'پاپ' },
];

const NEON_COLORS = ['#FF3E6C', '#00F0FF', '#A855F7', '#39FF14', '#FFD60A'];

function formatTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

function buildCssFilter(adj: VideoRgbAdjustments): string {
  const sharpnessBoost = adj.sharpness > 0 ? 1 + (adj.sharpness / 100) * 0.14 : 1;
  const br = (adj.brightness / 100).toFixed(3);
  const ct = ((adj.contrast / 100) * sharpnessBoost).toFixed(3);
  const sat = (adj.saturation / 100).toFixed(3);
  const parts = [`brightness(${br})`, `contrast(${ct})`, `saturate(${sat})`];
  if (adj.warmth > 0) {
    parts.push(`sepia(${((adj.warmth / 40) * 0.28).toFixed(3)})`);
  } else if (adj.warmth < 0) {
    parts.push(`hue-rotate(${((adj.warmth / 40) * 14).toFixed(1)}deg)`);
  }
  return parts.join(' ');
}

function computeRgbTintOverlay(adj: VideoRgbAdjustments): { color: string; opacity: number } | null {
  const dr = adj.r - 100;
  const dg = adj.g - 100;
  const db = adj.b - 100;
  const maxDelta = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));
  if (maxDelta < 2) return null;
  const r = Math.min(255, Math.max(0, Math.round(128 + dr * 2.55)));
  const g = Math.min(255, Math.max(0, Math.round(128 + dg * 2.55)));
  const b = Math.min(255, Math.max(0, Math.round(128 + db * 2.55)));
  return {
    color: `rgb(${r}, ${g}, ${b})`,
    opacity: Math.min(0.45, (maxDelta / 50) * 0.34),
  };
}

function drawVignetteAndAmbient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  adj: VideoRgbAdjustments,
) {
  const rgbTint = computeRgbTintOverlay(adj);
  if (rgbTint) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = rgbTint.opacity;
    ctx.fillStyle = rgbTint.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (adj.ambientIntensity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const alpha = Math.min(0.55, adj.ambientIntensity / 100);
    const topGlow = ctx.createRadialGradient(w * 0.15, h * 0.1, 0, w * 0.15, h * 0.1, Math.max(w, h) * 0.65);
    topGlow.addColorStop(0, adj.ambientColor);
    topGlow.addColorStop(1, 'transparent');
    ctx.globalAlpha = alpha * 0.75;
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, w, h);

    const botGlow = ctx.createRadialGradient(w * 0.85, h * 0.9, 0, w * 0.85, h * 0.9, Math.max(w, h) * 0.6);
    botGlow.addColorStop(0, adj.ambientColor);
    botGlow.addColorStop(1, 'transparent');
    ctx.globalAlpha = alpha * 0.55;
    ctx.fillStyle = botGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (adj.vignette > 0) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.28,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.74,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(adj.vignette / 100).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function drawStyledSubtitle(
  ctx: CanvasRenderingContext2D,
  overlay: VideoOverlayItem,
  cx: number,
  baseY: number,
  maxWidth: number,
  videoTime: number,
) {
  const effect: SubtitleEffect = overlay.effect || 'none';
  const neon = overlay.neonColor || '#FF3E6C';
  const elapsed = Math.max(0, videoTime - overlay.startSec);

  let yOffset = 0;
  let scale = 1;
  if (effect === 'float' || effect === 'neon_float') {
    yOffset = Math.sin(videoTime * 4.2 + overlay.startSec) * 9;
  }
  if (effect === 'pop' && elapsed < 0.22) {
    const p = elapsed / 0.22;
    scale = 0.72 + Math.sin(p * Math.PI * 0.65) * 0.36;
  }

  const cy = baseY + yOffset;
  const lineHeight = overlay.fontSize * 1.38;
  const words = overlay.text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length === 0) return;

  const totalH = lines.length * lineHeight;
  const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const padX = 24;
  const padY = 12;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (overlay.hasBox) {
    ctx.save();
    ctx.fillStyle = overlay.bgColor;
    ctx.globalAlpha = 0.84;
    if (effect === 'neon' || effect === 'neon_float') {
      ctx.shadowColor = neon;
      ctx.shadowBlur = 22;
      ctx.strokeStyle = neon;
      ctx.lineWidth = 2.5;
    }
    const rx = -maxLineW / 2 - padX;
    const ry = -totalH / 2 - padY;
    const rw = maxLineW + padX * 2;
    const rh = totalH + padY * 2;
    const r = 18;
    ctx.beginPath();
    ctx.moveTo(rx + r, ry);
    ctx.lineTo(rx + rw - r, ry);
    ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
    ctx.lineTo(rx + rw, ry + rh - r);
    ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
    ctx.lineTo(rx + r, ry + rh);
    ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
    ctx.lineTo(rx, ry + r);
    ctx.quadraticCurveTo(rx, ry, rx + r, ry);
    ctx.closePath();
    ctx.fill();
    if (effect === 'neon' || effect === 'neon_float') {
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const startY = -totalH / 2 + lineHeight / 2;

  if (effect === 'neon' || effect === 'neon_float') {
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = neon;
    ctx.shadowBlur = 24;
    lines.forEach((l, idx) => ctx.fillText(l, 0, startY + idx * lineHeight));
    ctx.shadowBlur = 10;
    lines.forEach((l, idx) => ctx.fillText(l, 0, startY + idx * lineHeight));
  } else {
    ctx.fillStyle = overlay.color;
    if (!overlay.hasBox) {
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 12;
    }
    lines.forEach((l, idx) => ctx.fillText(l, 0, startY + idx * lineHeight));
  }

  ctx.restore();
}

export const VideoStudio: React.FC<VideoStudioProps> = ({
  isSignedIn = false,
  videoQuota,
  incomingPreset,
  onConsumeQuota,
  onRequireSignIn,
  onOpenSubscription,
  onToast,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoName, setVideoName] = useState('');
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [durationError, setDurationError] = useState('');

  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16');
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [speed, setSpeed] = useState(1);

  // Lighting, RGB & Quality controls
  const [filterId, setFilterId] = useState<VideoFilterId>('original');
  const [rgb, setRgb] = useState<VideoRgbAdjustments>({ ...DEFAULT_RGB });
  const [autoLightNote, setAutoLightNote] = useState('');

  // Silence / dead-air auto-cut
  const [cutSegments, setCutSegments] = useState<VideoCutSegment[]>([]);
  const [silenceSensitivity, setSilenceSensitivity] = useState<'low' | 'medium' | 'high'>('medium');
  const [detectingSilence, setDetectingSilence] = useState(false);

  // Audio & Music
  const [videoVolume, setVideoVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [musicUrl, setMusicUrl] = useState('');
  const [musicName, setMusicName] = useState('');
  const [musicVolume, setMusicVolume] = useState(0.5);

  // Head/Face Focus Tracking & Digital Video Stabilizer (100% free on-device)
  const [faceTrack, setFaceTrack] = useState(false);
  const [faceStrength, setFaceStrength] = useState(65);
  const [stabilize, setStabilize] = useState(false);
  const [stabilizeStrength, setStabilizeStrength] = useState(65);
  const [motionTransform, setMotionTransform] = useState<MotionTransform>({
    txPct: 0,
    tyPct: 0,
    scale: 1,
    faceX: 0.5,
    faceY: 0.35,
    faceDetected: false,
  });
  const motionTrackerRef = useRef<MotionTrackerState | null>(null);

  // Tabs (Zero prompt-based AI video generator, zero background changer!)
  const [activeTool, setActiveTool] = useState<'light' | 'focus' | 'subtitles' | 'trim' | 'audio'>('light');

  // Auto & manual subtitles with font, size, floating & neon effects
  const [overlays, setOverlays] = useState<VideoOverlayItem[]>([]);
  const [subFont, setSubFont] = useState('Lalezar');
  const [subFontSize, setSubFontSize] = useState(38);
  const [subPos, setSubPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [subColor, setSubColor] = useState('#FFFFFF');
  const [subBg, setSubBg] = useState('#0B0D14');
  const [subHasBox, setSubHasBox] = useState(true);
  const [subEffect, setSubEffect] = useState<SubtitleEffect>('neon_float');
  const [subNeonColor, setSubNeonColor] = useState('#FF3E6C');
  const [newOverlayText, setNewOverlayText] = useState('');
  const [transcribing, setTranscribing] = useState(false);

  // Export state
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  // Real-time preview loop for Head/Face Focus Tracking & Digital Stabilization
  useEffect(() => {
    if (!videoUrl || exporting || (!faceTrack && !stabilize)) {
      setMotionTransform({
        txPct: 0,
        tyPct: 0,
        scale: 1,
        faceX: 0.5,
        faceY: 0.35,
        faceDetected: false,
      });
      if (motionTrackerRef.current) resetMotionTracker(motionTrackerRef.current);
      return;
    }

    if (!motionTrackerRef.current) {
      motionTrackerRef.current = createMotionTracker();
    }
    const tracker = motionTrackerRef.current;
    let rafId = 0;

    const tick = () => {
      const v = videoRef.current;
      if (v && v.readyState >= 2) {
        const next = sampleFrameMotion(v, tracker, {
          faceTrack,
          faceStrength,
          stabilize,
          stabilizeStrength,
        });
        setMotionTransform(next);
      }
      if (isPlaying) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    tick();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [videoUrl, isPlaying, exporting, faceTrack, faceStrength, stabilize, stabilizeStrength]);

  // Apply incoming style preset from Top-Video Pattern Analyzer in MyPageView
  useEffect(() => {
    if (!incomingPreset) return;
    const presetObj = FILTER_PRESETS.find((f) => f.id === incomingPreset.filterId);
    setFilterId(incomingPreset.filterId);
    setRgb({
      ...DEFAULT_RGB,
      ...(presetObj?.patch || {}),
      ambientColor: incomingPreset.ambientColor || presetObj?.patch.ambientColor || '#7B42F6',
      ambientIntensity:
        incomingPreset.ambientIntensity ?? presetObj?.patch.ambientIntensity ?? 18,
    });
    setSubEffect(incomingPreset.subtitleEffect || 'neon_float');
    setSubNeonColor(incomingPreset.neonColor || '#FF3E6C');
    setActiveTool('light');
    onToast(
      `استایل «${incomingPreset.label || presetObj?.label || 'پیشنهادی'}» روی ویدیوساز اعمال شد.`,
    );
  }, [incomingPreset, onToast]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (musicUrl) URL.revokeObjectURL(musicUrl);
    };
  }, [videoUrl, musicUrl]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = speed;
    v.volume = muted ? 0 : videoVolume;
    v.muted = muted;
  }, [speed, videoVolume, muted, videoUrl]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = muted ? 0 : musicVolume;
  }, [musicVolume, muted, musicUrl]);

  // Compute effective duration (trimmed span minus enabled silent cuts) divided by playback speed
  const skippedSeconds = useMemo(() => {
    const baseEnd = trimEnd > trimStart ? trimEnd : duration;
    return cutSegments.reduce((sum, seg) => {
      if (!seg.enabled) return sum;
      const s = Math.max(trimStart, seg.startSec);
      const e = Math.min(baseEnd, seg.endSec);
      return sum + Math.max(0, e - s);
    }, 0);
  }, [cutSegments, trimStart, trimEnd, duration]);

  const rawTrimmedSec = Math.max(0, (trimEnd > trimStart ? trimEnd : duration) - trimStart);
  const effectiveDurationSec = duration > 0 ? Math.max(0, (rawTrimmedSec - skippedSeconds) / speed) : 0;
  const isDurationValid =
    effectiveDurationSec >= MIN_DURATION_SEC && effectiveDurationSec <= MAX_DURATION_SEC;

  const isQuotaBlocked = Boolean(
    isSignedIn && videoQuota && !videoQuota.isUnlimited && videoQuota.remaining <= 0,
  );

  const handleSelectVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(file);
    setVideoUrl(URL.createObjectURL(file));
    setVideoName(file.name);
    setIsPlaying(false);
    setCurrentTime(0);
    setTrimStart(0);
    setTrimEnd(0);
    setDuration(0);
    setCutSegments([]);
    setDurationError('');
    setAutoLightNote('');
  };

  const handleSelectMusic = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (musicUrl) URL.revokeObjectURL(musicUrl);
    setMusicUrl(URL.createObjectURL(file));
    setMusicName(file.name);
    onToast('موزیک پس‌زمینه اضافه شد.');
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    const dur = v.duration;

    // Enforce strict 15-30s rule!
    if (dur < MIN_DURATION_SEC) {
      const msg = `مدت این ویدیو ${dur.toFixed(1)} ثانیه است؛ فقط ویدیوهای بین ۱۵ تا ۳۰ ثانیه پذیرفته می‌شوند.`;
      setDurationError(msg);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl('');
      setVideoFile(null);
      setVideoName('');
      setDuration(0);
      onToast(msg);
      return;
    }

    setDurationError('');
    setDuration(dur);
    setTrimStart(0);
    if (dur > MAX_DURATION_SEC) {
      setTrimEnd(IDEAL_DURATION_SEC);
      onToast(
        `ویدیوی شما ${dur.toFixed(0)} ثانیه است؛ به‌صورت خودکار روی ۲۰ ثانیه اول تنظیم شد (مجاز: ۱۵ تا ۳۰ ثانیه).`,
      );
    } else {
      setTrimEnd(dur);
      onToast('ویدیو آماده ادیت است! می‌توانید نور RGB، حذف سکوت و زیرنویس خودکار را بزنید.');
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    const endCap = trimEnd > 0 ? trimEnd : v.duration || 0;

    // Live skip over enabled silent segments
    if (!exporting) {
      const hitCut = cutSegments.find(
        (c) => c.enabled && t >= c.startSec && t < c.endSec - 0.05,
      );
      if (hitCut) {
        v.currentTime = Math.min(endCap, hitCut.endSec);
        setCurrentTime(v.currentTime);
        return;
      }
    }

    if (endCap > 0 && t >= endCap) {
      v.currentTime = trimStart;
      if (audioRef.current) audioRef.current.currentTime = 0;
      if (!exporting && isPlaying) void v.play().catch(() => {});
    }
    setCurrentTime(v.currentTime);
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (isPlaying) {
      v.pause();
      audioRef.current?.pause();
      setIsPlaying(false);
    } else {
      if (v.currentTime < trimStart || (trimEnd > 0 && v.currentTime >= trimEnd)) {
        v.currentTime = trimStart;
      }
      try {
        await v.play();
        if (audioRef.current && musicUrl) {
          audioRef.current.currentTime = Math.max(0, v.currentTime - trimStart);
          await audioRef.current.play().catch(() => {});
        }
        setIsPlaying(true);
      } catch {
        onToast('پخش ویدیو امکان‌پذیر نشد.');
      }
    }
  };

  const seekTo = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.min(duration || 0, Math.max(0, t));
    v.currentTime = clamped;
    setCurrentTime(clamped);
    if (audioRef.current && musicUrl) {
      audioRef.current.currentTime = Math.max(0, clamped - trimStart);
    }
  };

  const applyFilterPreset = (id: VideoFilterId) => {
    const preset = FILTER_PRESETS.find((f) => f.id === id);
    if (!preset) return;
    setFilterId(id);
    setRgb({ ...DEFAULT_RGB, ...preset.patch });
    setAutoLightNote('');
  };

  const runAutoEnhanceLighting = () => {
    const v = videoRef.current;
    if (!v) {
      onToast('ابتدا یک ویدیو انتخاب کنید.');
      return;
    }
    const { patch, summary } = analyzeFrameLighting(v);
    setFilterId('original');
    setRgb((prev) => ({ ...prev, ...patch }));
    setAutoLightNote(summary);
    onToast(`نور و وضوح بهینه شد: ${summary}`);
  };

  const runSilenceDetection = async () => {
    if (!videoFile) {
      onToast('ابتدا یک ویدیو انتخاب کنید.');
      return;
    }
    setDetectingSilence(true);
    try {
      const endCap = trimEnd > trimStart ? trimEnd : duration;
      const found = await detectSilentSegments(videoFile, trimStart, endCap, silenceSensitivity);
      setCutSegments(found);
      if (found.length === 0) {
        onToast('سکوت یا بخش اضافه قابل‌توجهی در این بازه پیدا نشد.');
      } else {
        const totalCut = found.reduce((a, b) => a + (b.endSec - b.startSec), 0);
        onToast(
          `${found.length.toLocaleString('fa-IR')} بخش ساکت/اضافه (${totalCut.toFixed(1)} ثانیه) برای حذف خودکار شناسایی شد.`,
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تحلیل صدا ناموفق بود.');
    } finally {
      setDetectingSilence(false);
    }
  };

  const runAutoSubtitles = async () => {
    if (!videoFile) {
      onToast('ابتدا یک ویدیو انتخاب کنید.');
      return;
    }
    const endCap = trimEnd > trimStart ? trimEnd : duration;
    const span = endCap - trimStart;
    if (span < MIN_DURATION_SEC || span > MAX_DURATION_SEC) {
      onToast('بازه برش ویدیو باید بین ۱۵ تا ۳۰ ثانیه باشد تا زیرنویس خودکار ساخته شود.');
      return;
    }
    setTranscribing(true);
    try {
      const { base64, mimeType, durationSec } = await extractCompactWavBase64(
        videoFile,
        trimStart,
        endCap,
      );
      const res = await fetch(apiUrl('/api/video/transcribe'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType,
          durationSec,
        }),
      });
      const data = (await res.json()) as {
        segments?: { startSec: number; endSec: number; text: string }[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'خطا در تبدیل صدا به زیرنویس.');
      const segs = data.segments || [];
      if (segs.length === 0) {
        onToast('گفتار فارسی واضحی در صدا شناسایی نشد (شاید فقط موزیک دارد).');
        return;
      }
      setOverlays(
        segs.map((s, idx) => ({
          id: `auto_sub_${Date.now()}_${idx}`,
          text: s.text,
          startSec: Number((trimStart + s.startSec).toFixed(1)),
          endSec: Number((trimStart + s.endSec).toFixed(1)),
          position: subPos,
          fontFamily: subFont,
          fontSize: subFontSize,
          color: subColor,
          bgColor: subBg,
          hasBox: subHasBox,
          effect: subEffect,
          neonColor: subNeonColor,
        })),
      );
      onToast(`${segs.length.toLocaleString('fa-IR')} خط زیرنویس فارسی خودکار اضافه شد!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در تولید زیرنویس خودکار.');
    } finally {
      setTranscribing(false);
    }
  };

  const applyStyleToAllSubtitles = (patch: Partial<VideoOverlayItem>) => {
    setOverlays((prev) => prev.map((o) => ({ ...o, ...patch })));
  };

  const addManualOverlay = () => {
    if (!newOverlayText.trim()) {
      onToast('متن زیرنویس یا تیتر روی ویدیو را بنویسید.');
      return;
    }
    const baseEnd = trimEnd > 0 ? trimEnd : Math.max(5, duration);
    const start = Math.min(Math.max(trimStart, currentTime), Math.max(trimStart, baseEnd - 1));
    const end = Math.min(baseEnd, start + Math.min(4, Math.max(1.5, baseEnd - start)));
    setOverlays((prev) => [
      ...prev,
      {
        id: `ov_${Date.now()}`,
        text: newOverlayText.trim().slice(0, 90),
        startSec: Number(start.toFixed(1)),
        endSec: Number(end.toFixed(1)),
        position: subPos,
        fontFamily: subFont,
        fontSize: subFontSize,
        color: subColor,
        bgColor: subBg,
        hasBox: subHasBox,
        effect: subEffect,
        neonColor: subNeonColor,
      },
    ]);
    setNewOverlayText('');
    onToast('زیرنویس به ویدیو اضافه شد.');
  };

  const resetAdjustments = () => {
    setFilterId('original');
    setRgb({ ...DEFAULT_RGB });
    setSpeed(1);
    setAutoLightNote('');
    onToast('تنظیمات نور، RGB و سرعت بازنشانی شد.');
  };

  const exportEditedVideo = async (shareAfterExport = false) => {
    const v = videoRef.current;
    if (!videoUrl || !v) {
      onToast('ابتدا یک ویدیو انتخاب کنید.');
      return;
    }
    if (!isDurationValid) {
      onToast(
        `مدت نهایی ویدیو (${effectiveDurationSec.toFixed(1)} ثانیه) باید دقیقاً بین ۱۵ تا ۳۰ ثانیه باشد.`,
      );
      return;
    }
    if (!isSignedIn) {
      onToast('برای خروجی گرفتن و ثبت سهمیه هفتگی، ابتدا وارد حساب خود شوید.');
      onRequireSignIn?.();
      return;
    }
    if (isQuotaBlocked) {
      onToast(
        videoQuota?.planTier === 'pro'
          ? 'سهمیه هفتگی شما (۲ ویدیو در هفته) تمام شده است.'
          : 'سهمیه رایگان این هفته تمام شده است. برای ۲ ویدیو در هفته اشتراک Pro بگیرید.',
      );
      onOpenSubscription?.();
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      onToast('مرورگر این دستگاه از رندر مستقیم ویدیو پشتیبانی نمی‌کند.');
      return;
    }

    const spec = ASPECT_OPTIONS.find((a) => a.id === aspectRatio) || ASPECT_OPTIONS[0];
    const startT = trimStart;
    const endT = trimEnd > startT ? trimEnd : v.duration || IDEAL_DURATION_SEC;
    const filterCss = buildCssFilter(rgb);
    const activeCuts = cutSegments.filter((c) => c.enabled);

    setExporting(true);
    setExportProgress(1);
    setIsPlaying(false);
    v.pause();
    audioRef.current?.pause();

    let audioCtx: AudioContext | null = null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = spec.w;
      canvas.height = spec.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

      const canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          audioCtx = new AudioCtor();
          const dest = audioCtx.createMediaStreamDestination();
          let hasAudioTrack = false;
          if (!muted && videoVolume > 0) {
            const vAny = v as HTMLVideoElement & { captureStream?: () => MediaStream };
            if (typeof vAny.captureStream === 'function') {
              const vs = vAny.captureStream();
              if (vs.getAudioTracks().length > 0) {
                const vSrc = audioCtx.createMediaStreamSource(vs);
                const vGain = audioCtx.createGain();
                vGain.gain.value = videoVolume;
                vSrc.connect(vGain);
                vGain.connect(dest);
                hasAudioTrack = true;
              }
            }
          }
          if (!muted && musicUrl && audioRef.current && musicVolume > 0) {
            const aAny = audioRef.current as HTMLAudioElement & { captureStream?: () => MediaStream };
            if (typeof aAny.captureStream === 'function') {
              const as = aAny.captureStream();
              if (as.getAudioTracks().length > 0) {
                const aSrc = audioCtx.createMediaStreamSource(as);
                const aGain = audioCtx.createGain();
                aGain.gain.value = musicVolume;
                aSrc.connect(aGain);
                aGain.connect(dest);
                hasAudioTrack = true;
              }
            }
          }
          if (hasAudioTrack) {
            dest.stream.getAudioTracks().forEach((t) => tracks.push(t));
          }
        }
      } catch {
        // Proceed with video-only export if audio graph blocked
      }

      const mixedStream = new MediaStream(tracks);
      const mimeCandidates = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const recorder = new MediaRecorder(
        mixedStream,
        mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : undefined,
      );

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        recorder.onerror = () => reject(new Error('RECORDER_ERROR'));
      });

      v.currentTime = startT;
      v.playbackRate = speed;
      await new Promise<void>((res) => {
        const onSeeked = () => {
          v.removeEventListener('seeked', onSeeked);
          res();
        };
        v.addEventListener('seeked', onSeeked);
        window.setTimeout(res, 400);
      });

      if (audioRef.current && musicUrl) audioRef.current.currentTime = 0;

      recorder.start(150);
      await v.play();
      if (audioRef.current && musicUrl && !muted) {
        await audioRef.current.play().catch(() => {});
      }

      const exportTracker = createMotionTracker();
      let rafId = 0;
      const drawFrame = () => {
        const t = v.currentTime;
        const hitCut = activeCuts.find((c) => t >= c.startSec && t < c.endSec - 0.04);
        if (hitCut) {
          v.currentTime = Math.min(endT, hitCut.endSec);
          rafId = window.requestAnimationFrame(drawFrame);
          return;
        }

        // Real-time Face/Head Focus Tracking + Digital Stabilizer baked into export
        const mt =
          faceTrack || stabilize
            ? sampleFrameMotion(v, exportTracker, {
                faceTrack,
                faceStrength,
                stabilize,
                stabilizeStrength,
              })
            : { txPct: 0, tyPct: 0, scale: 1, faceX: 0.5, faceY: 0.35, faceDetected: false };

        ctx.clearRect(0, 0, spec.w, spec.h);
        ctx.fillStyle = '#07080D';
        ctx.fillRect(0, 0, spec.w, spec.h);

        const vw = v.videoWidth || spec.w;
        const vh = v.videoHeight || spec.h;
        const scaleCover = Math.max(spec.w / vw, spec.h / vh);
        const scaleContain = Math.min(spec.w / vw, spec.h / vh);

        if (fitMode === 'contain') {
          ctx.save();
          ctx.filter = `${filterCss} blur(26px) brightness(0.55)`;
          const bw = vw * scaleCover;
          const bh = vh * scaleCover;
          ctx.drawImage(v, (spec.w - bw) / 2, (spec.h - bh) / 2, bw, bh);
          ctx.restore();

          ctx.save();
          ctx.filter = filterCss;
          const fw = vw * scaleContain * mt.scale;
          const fh = vh * scaleContain * mt.scale;
          const dx = (mt.txPct / 100) * fw;
          const dy = (mt.tyPct / 100) * fh;
          ctx.drawImage(v, (spec.w - fw) / 2 + dx, (spec.h - fh) / 2 + dy, fw, fh);
          ctx.restore();
        } else {
          ctx.save();
          ctx.filter = filterCss;
          const fw = vw * scaleCover * mt.scale;
          const fh = vh * scaleCover * mt.scale;
          const dx = (mt.txPct / 100) * fw;
          const dy = (mt.tyPct / 100) * fh;
          ctx.drawImage(v, (spec.w - fw) / 2 + dx, (spec.h - fh) / 2 + dy, fw, fh);
          ctx.restore();
        }

        // Bake RGB tint, ambient rim light & vignette
        drawVignetteAndAmbient(ctx, spec.w, spec.h, rgb);

        // Bake animated Persian subtitles (floating / neon / pop)
        const activeList = overlays.filter((o) => t >= o.startSec && t <= o.endSec);
        for (const o of activeList) {
          ctx.save();
          ctx.font = `800 ${o.fontSize}px "${o.fontFamily}", Vazirmatn, sans-serif`;
          ctx.direction = 'rtl';
          const yPos =
            o.position === 'top'
              ? spec.h * 0.16
              : o.position === 'center'
                ? spec.h * 0.5
                : spec.h * 0.8;
          drawStyledSubtitle(ctx, o, spec.w / 2, yPos, spec.w * 0.84, t);
          ctx.restore();
        }

        const pct = Math.min(
          99,
          Math.max(1, Math.round(((t - startT) / Math.max(0.5, endT - startT)) * 100)),
        );
        setExportProgress(pct);

        if (v.currentTime >= endT || v.ended) {
          v.pause();
          audioRef.current?.pause();
          if (recorder.state !== 'inactive') recorder.stop();
          return;
        }
        rafId = window.requestAnimationFrame(drawFrame);
      };

      rafId = window.requestAnimationFrame(drawFrame);
      const blob = await donePromise;
      window.cancelAnimationFrame(rafId);

      // Consume weekly quota slot only after successful render!
      try {
        const qRes = await apiFetch<{ quota: VideoQuotaState }>('/api/video/quota/consume', {
          method: 'POST',
        });
        if (qRes?.quota) onConsumeQuota?.(qRes.quota);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'ثبت سهمیه انجام نشد.');
        return;
      }

      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const filename = `instaclub-reel-${Date.now()}.${ext}`;
      if (shareAfterExport) {
        const result = await shareMediaBlob({
          blob,
          filename,
          title: 'ریلز اینستا کلاب',
          text: 'ساخته‌شده با استودیوی اینستا کلاب',
        });
        setExportProgress(100);
        if (result === 'shared') {
          onToast('پنجره اشتراک‌گذاری باز شد؛ اینستاگرام یا استوری را انتخاب کنید.');
        } else if (result === 'downloaded') {
          onToast(`ویدیو با کیفیت بالا ذخیره شد (.${ext}).`);
        }
      } else {
        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
        setExportProgress(100);
        onToast(`ویدیوی باکیفیت (${effectiveDurationSec.toFixed(1)} ثانیه) دانلود شد (.${ext}).`);
      }
    } catch {
      onToast('رندر ویدیو ناموفق بود. با یک ویدیوی ۱۵ تا ۲۰ ثانیه‌ای دوباره امتحان کنید.');
    } finally {
      if (audioCtx) void audioCtx.close().catch(() => {});
      setExporting(false);
    }
  };

  const combinedFilter = buildCssFilter(rgb);
  const rgbTint = computeRgbTintOverlay(rgb);
  const activeOverlays = overlays.filter((o) => currentTime >= o.startSec && currentTime <= o.endSec);
  const activeAspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[460px]'
      : aspectRatio === '4:5'
        ? 'aspect-[4/5] max-h-[460px]'
        : aspectRatio === '1:1'
          ? 'aspect-square max-h-[420px]'
          : 'aspect-video max-h-[380px]';

  return (
    <div className="space-y-4">
      <style>{`
        @keyframes icSubFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-7px); }
        }
        @keyframes icSubPop {
          0% { transform: scale(0.75); opacity: 0.7; }
          65% { transform: scale(1.06); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>

      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        onChange={handleSelectVideo}
        className="hidden"
      />
      <input
        ref={musicInputRef}
        type="file"
        accept="audio/*"
        onChange={handleSelectMusic}
        className="hidden"
      />
      {musicUrl && <audio ref={audioRef} src={musicUrl} loop className="hidden" />}

      {/* Quota + Duration Policy Strip */}
      <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold">
          <Film className="w-4 h-4 text-[#FF3E6C] shrink-0" />
          <span>استاندارد ویدیو: ۱۵ تا ۳۰ ثانیه (ایده‌آل: ۲۰ ثانیه)</span>
        </div>
        <div className="flex items-center gap-2">
          {videoQuota ? (
            <span
              className={`px-2.5 py-1 rounded-lg font-bold tabular-nums ${
                videoQuota.isUnlimited
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : videoQuota.remaining > 0
                    ? 'bg-[#7B42F6]/15 text-[#7B42F6]'
                    : 'bg-rose-500/15 text-rose-500'
              }`}
            >
              {videoQuota.isUnlimited
                ? 'سهمیه مدیر: نامحدود'
                : `سهمیه این هفته: ${videoQuota.remaining.toLocaleString('fa-IR')} از ${videoQuota.limit.toLocaleString('fa-IR')} ویدیو`}
            </span>
          ) : (
            <span className="text-slate-500">اشتراک ماهانه Pro: ۲ ویدیو در هفته</span>
          )}
          {isQuotaBlocked && onOpenSubscription && (
            <button
              type="button"
              onClick={onOpenSubscription}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FF3E6C] text-white font-bold cursor-pointer"
            >
              <Crown className="w-3 h-3" />
              <span>ارتقا</span>
            </button>
          )}
        </div>
      </div>

      {durationError && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-center gap-2 text-xs font-bold text-rose-500">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{durationError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Live Monitor */}
        <div className="lg:col-span-6 surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black flex items-center gap-2">
                <Sun className="w-4 h-4 text-[#FF3E6C]" />
                <span>تدوینگر رایگان نور، RGB و زیرنویس</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[260px]">
                {videoName || 'فقط ویدیوهای ۱۵ تا ۳۰ ثانیه‌ای · پردازش مستقیم روی گوشی'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 rounded-xl surface-recessed text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {videoUrl ? 'تغییر ویدیو' : 'انتخاب ویدیو'}
            </button>
          </div>

          {/* Preview Stage */}
          <div className="flex items-center justify-center bg-[#07080D] rounded-2xl p-3 border border-white/10 min-h-[300px]">
            {videoUrl ? (
              <div
                className={`relative w-full mx-auto rounded-xl overflow-hidden bg-black ${activeAspectClass}`}
              >
                {fitMode === 'contain' && (
                  <video
                    src={videoUrl}
                    muted
                    playsInline
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-45 scale-110 pointer-events-none"
                    style={{ filter: `${combinedFilter} blur(24px)` }}
                  />
                )}
                <video
                  ref={videoRef}
                  src={videoUrl}
                  playsInline
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={handleTimeUpdate}
                  onClick={() => void togglePlay()}
                  className={`relative z-10 w-full h-full cursor-pointer ${
                    fitMode === 'contain' ? 'object-contain' : 'object-cover'
                  }`}
                  style={{
                    filter: combinedFilter,
                    transform:
                      faceTrack || stabilize
                        ? `translate(${motionTransform.txPct.toFixed(2)}%, ${motionTransform.tyPct.toFixed(2)}%) scale(${motionTransform.scale.toFixed(3)})`
                        : undefined,
                    transformOrigin: 'center center',
                    transition: isPlaying ? 'transform 80ms linear' : 'transform 180ms ease-out',
                  }}
                />
                {faceTrack && videoUrl && (
                  <div
                    aria-hidden="true"
                    className="absolute z-20 pointer-events-none w-10 h-10 -ml-5 -mt-5 rounded-xl border-2 border-[#00F0FF]/85 shadow-[0_0_12px_rgba(0,240,255,0.65)] transition-all duration-100"
                    style={{
                      left: `${Math.min(90, Math.max(10, motionTransform.faceX * 100))}%`,
                      top: `${Math.min(82, Math.max(12, motionTransform.faceY * 100))}%`,
                    }}
                  />
                )}

                {/* RGB Channel Tint Overlay */}
                {rgbTint && (
                  <div
                    className="absolute inset-0 z-15 pointer-events-none"
                    style={{
                      backgroundColor: rgbTint.color,
                      opacity: rgbTint.opacity,
                      mixBlendMode: 'soft-light',
                    }}
                  />
                )}

                {/* Ambient RGB Edge Glow */}
                {rgb.ambientIntensity > 0 && (
                  <div
                    className="absolute inset-0 z-15 pointer-events-none"
                    style={{
                      mixBlendMode: 'screen',
                      opacity: Math.min(0.65, rgb.ambientIntensity / 100),
                      background: `radial-gradient(circle at 15% 10%, ${rgb.ambientColor} 0%, transparent 55%), radial-gradient(circle at 85% 90%, ${rgb.ambientColor} 0%, transparent 50%)`,
                    }}
                  />
                )}

                {/* Soft Vignette */}
                {rgb.vignette > 0 && (
                  <div
                    className="absolute inset-0 z-15 pointer-events-none"
                    style={{
                      background: `radial-gradient(circle, transparent 42%, rgba(0,0,0,${(rgb.vignette / 100).toFixed(2)}) 100%)`,
                    }}
                  />
                )}

                {/* Animated Timed Persian Subtitles */}
                {activeOverlays.map((o) => {
                  const posClass =
                    o.position === 'top'
                      ? 'top-[12%]'
                      : o.position === 'center'
                        ? 'top-1/2 -translate-y-1/2'
                        : 'bottom-[14%]';
                  const eff: SubtitleEffect = o.effect || 'none';
                  const neon = o.neonColor || '#FF3E6C';
                  const isNeon = eff === 'neon' || eff === 'neon_float';
                  const isFloat = eff === 'float' || eff === 'neon_float';
                  const animStyle = isFloat
                    ? 'icSubFloat 1.5s ease-in-out infinite'
                    : eff === 'pop'
                      ? 'icSubPop 0.25s ease-out both'
                      : undefined;
                  return (
                    <div
                      key={o.id}
                      className={`absolute left-4 right-4 z-20 flex justify-center pointer-events-none ${posClass}`}
                    >
                      <span
                        className="px-4 py-1.5 rounded-xl text-center leading-snug max-w-[92%]"
                        style={{
                          fontFamily: `"${o.fontFamily}", Vazirmatn, sans-serif`,
                          fontSize: `${Math.max(13, Math.round(o.fontSize * 0.56))}px`,
                          fontWeight: 800,
                          color: isNeon ? '#FFFFFF' : o.color,
                          backgroundColor: o.hasBox ? `${o.bgColor}D9` : 'transparent',
                          border: isNeon && o.hasBox ? `1.5px solid ${neon}` : 'none',
                          boxShadow: isNeon && o.hasBox ? `0 0 18px ${neon}` : 'none',
                          textShadow: isNeon
                            ? `0 0 10px ${neon}, 0 0 22px ${neon}`
                            : o.hasBox
                              ? 'none'
                              : '0 2px 10px rgba(0,0,0,0.85)',
                          animation: animStyle,
                        }}
                      >
                        {o.text}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="btn-tactile flex flex-col items-center justify-center gap-3 text-center p-8 rounded-2xl border border-dashed border-white/20 hover:border-[#FF3E6C]/60 w-full cursor-pointer"
              >
                <div className="w-14 h-14 rounded-2xl bg-[#FF3E6C]/15 text-[#FF3E6C] flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="text-sm font-extrabold text-white">
                  ویدیوی ۱۵ تا ۳۰ ثانیه‌ای خود را انتخاب کنید
                </div>
                <div className="text-xs text-slate-400 max-w-xs leading-relaxed">
                  اصلاح هوشمند نور محیط، تنظیم RGB، حذف خودکار سکوت و زیرنویس فارسی با افکت نئونی و شناور (کاملاً رایگان)
                </div>
              </button>
            )}
          </div>

          {/* Playback & Effective Duration Meter */}
          {videoUrl && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  className="btn-primary w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label={isPlaying ? 'توقف' : 'پخش'}
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                </button>
                <div className="flex-1 space-y-1">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.1, duration)}
                    step={0.1}
                    value={currentTime}
                    onChange={(e) => seekTo(Number(e.target.value))}
                    className="w-full accent-[#FF3E6C] cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span>{formatTime(currentTime)}</span>
                    <span className={isDurationValid ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                      خروجی نهایی: {effectiveDurationSec.toFixed(1)} ثانیه{' '}
                      {isDurationValid ? '✓ مجاز' : '(باید ۱۵ تا ۳۰ باشد)'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMuted((v) => !v)}
                  className="btn-tactile w-10 h-10 rounded-xl surface-recessed flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="صدا"
                >
                  {muted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {/* Export & One-Tap Native Share */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!videoUrl || exporting || !isDurationValid}
              onClick={() => void exportEditedVideo(true)}
              className="btn-primary flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer min-h-[46px]"
            >
              <Share2 className="w-4 h-4" />
              {exporting
                ? `در حال رندر باکیفیت... ${exportProgress}%`
                : 'ارسال یک‌لمسی به ریلز / استوری'}
            </button>
            <button
              type="button"
              disabled={!videoUrl || exporting || !isDurationValid}
              onClick={() => void exportEditedVideo(false)}
              className="btn-tactile py-3 px-3.5 rounded-xl surface-recessed text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer min-h-[46px]"
              title="دانلود ویدیوی ادیت‌شده"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">دانلود</span>
            </button>
            <button
              type="button"
              onClick={resetAdjustments}
              className="btn-tactile p-3 rounded-xl surface-recessed cursor-pointer min-h-[46px]"
              title="بازنشانی نور و RGB"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
          {exporting && (
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-[#FF3E6C] to-[#8B5CF6] transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
          )}
        </div>

        {/* Right: Free Editing Console (5 Clean Tabs) */}
        <div className="lg:col-span-6 surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-5 gap-1 p-1 rounded-xl surface-recessed">
            {[
              { id: 'light' as const, label: 'نور و RGB', icon: Sun },
              { id: 'focus' as const, label: 'فوکوس/لرزش', icon: Focus },
              { id: 'subtitles' as const, label: 'زیرنویس', icon: Captions },
              { id: 'trim' as const, label: 'برش و سکوت', icon: Scissors },
              { id: 'audio' as const, label: 'موزیک', icon: Music },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTool(t.id)}
                  className={`btn-tactile flex flex-col items-center justify-center py-2 px-1 rounded-lg text-[10px] font-bold cursor-pointer min-h-[48px] ${
                    active
                      ? 'bg-[#FF3E6C] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-1 shrink-0" />
                  <span className="whitespace-nowrap">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB: Head/Face Focus Tracking & Digital Video Stabilizer */}
          {activeTool === 'focus' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl surface-recessed p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-black flex items-center gap-1.5">
                      <Focus className="w-4 h-4 text-[#00D4FF]" />
                      <span>فوکوس و تعقیب سر مخاطب (Auto Reframe)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      وقتی مخاطب سر یا صورتش را تکان می‌دهد، کادر ویدیو هوشمندانه همراه او حرکت می‌کند و سر را همیشه وسط تصویر نگه می‌دارد (کاملاً رایگان روی گوشی).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !faceTrack;
                      setFaceTrack(next);
                      onToast(
                        next
                          ? 'فوکوس و تعقیب سر مخاطب فعال شد. ویدیو را پخش کنید تا کادر همراه او حرکت کند.'
                          : 'تعقیب سر مخاطب خاموش شد.',
                      );
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer shrink-0 ${
                      faceTrack ? 'bg-[#00D4FF] text-slate-950' : 'bg-black/15 dark:bg-white/10 text-slate-400'
                    }`}
                  >
                    {faceTrack ? 'فعال' : 'خاموش'}
                  </button>
                </div>

                {faceTrack && (
                  <label className="block space-y-1 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div className="flex justify-between font-semibold">
                      <span>شدت تعقیب و زوم هوشمند روی سر</span>
                      <span className="tabular-nums">{faceStrength}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      value={faceStrength}
                      onChange={(e) => setFaceStrength(Number(e.target.value))}
                      className="w-full accent-[#00D4FF]"
                    />
                    <div className="text-[10px] text-slate-400">
                      وضعیت تشخیص: {motionTransform.faceDetected ? 'صورت/سر قفل شد ✓' : 'در حال اسکن چهره در کادر...'}
                    </div>
                  </label>
                )}
              </div>

              <div className="rounded-xl surface-recessed p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-black flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#7B42F6]" />
                      <span>لرزش‌گیر دیجیتال (Stabilizer)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      لرزش دست و تکان‌های ریز دوربین را بدون افت محسوس کیفیت و بدون حاشیه سیاه در پخش و خروجی نهایی صاف می‌کند.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !stabilize;
                      setStabilize(next);
                      onToast(
                        next
                          ? 'لرزش‌گیر دیجیتال فعال شد.'
                          : 'لرزش‌گیر دیجیتال خاموش شد.',
                      );
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer shrink-0 ${
                      stabilize ? 'bg-[#7B42F6] text-white' : 'bg-black/15 dark:bg-white/10 text-slate-400'
                    }`}
                  >
                    {stabilize ? 'فعال' : 'خاموش'}
                  </button>
                </div>

                {stabilize && (
                  <label className="block space-y-1 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div className="flex justify-between font-semibold">
                      <span>قدرت لرزش‌گیر</span>
                      <span className="tabular-nums">{stabilizeStrength}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      value={stabilizeStrength}
                      onChange={(e) => setStabilizeStrength(Number(e.target.value))}
                      className="w-full accent-[#7B42F6]"
                    />
                  </label>
                )}
              </div>

              <div className="rounded-xl border border-black/10 dark:border-white/10 p-3 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                نکته: مربع آبی روی پیش‌نمایش فقط برای نمایش قفل‌شدن فوکوس است و در ویدیوی خروجی نهایی نمایش داده نمی‌شود.
              </div>
            </div>
          )}

          {/* TAB 1: Lighting, RGB, Auto-Enhance & Clarity */}
          {activeTool === 'light' && (
            <div className="space-y-4">
              <button
                type="button"
                disabled={!videoUrl}
                onClick={runAutoEnhanceLighting}
                className="btn-primary w-full py-3 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                <span>اصلاح هوشمند نور محیط، تعادل رنگ و وضوح (رایگان)</span>
              </button>

              {autoLightNote && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-[11px] font-semibold text-emerald-500 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{autoLightNote}</span>
                </div>
              )}

              <div className="grid grid-cols-4 gap-1.5">
                {FILTER_PRESETS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => applyFilterPreset(f.id)}
                    className={`btn-tactile py-2 px-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      filterId === f.id ? 'bg-[#FF3E6C] text-white' : 'surface-recessed'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>روشنایی</span>
                    <span className="tabular-nums">{rgb.brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={155}
                    value={rgb.brightness}
                    onChange={(e) => setRgb((p) => ({ ...p, brightness: Number(e.target.value) }))}
                    className="w-full accent-[#FF3E6C]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>کنتراست</span>
                    <span className="tabular-nums">{rgb.contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={165}
                    value={rgb.contrast}
                    onChange={(e) => setRgb((p) => ({ ...p, contrast: Number(e.target.value) }))}
                    className="w-full accent-[#8B5CF6]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>غلظت رنگ</span>
                    <span className="tabular-nums">{rgb.saturation}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={190}
                    value={rgb.saturation}
                    onChange={(e) => setRgb((p) => ({ ...p, saturation: Number(e.target.value) }))}
                    className="w-full accent-emerald-500"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>وضوح و شفافیت تصویر</span>
                    <span className="tabular-nums">{rgb.sharpness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={rgb.sharpness}
                    onChange={(e) => setRgb((p) => ({ ...p, sharpness: Number(e.target.value) }))}
                    className="w-full accent-sky-500"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <div className="flex justify-between font-semibold">
                    <span>دمای رنگ (سرد ↔ گرم)</span>
                    <span className="tabular-nums">{rgb.warmth > 0 ? `+${rgb.warmth}` : rgb.warmth}</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={rgb.warmth}
                    onChange={(e) => setRgb((p) => ({ ...p, warmth: Number(e.target.value) }))}
                    className="w-full accent-amber-500"
                  />
                </label>
              </div>

              {/* RGB Channel Controls */}
              <div className="rounded-xl surface-recessed p-3.5 space-y-2.5 text-xs">
                <div className="font-bold">تنظیم دقیق کانال‌های نور RGB</div>
                <div className="grid grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <div className="flex justify-between font-semibold text-rose-500">
                      <span>قرمز R</span>
                      <span className="tabular-nums">{rgb.r}%</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={150}
                      value={rgb.r}
                      onChange={(e) => setRgb((p) => ({ ...p, r: Number(e.target.value) }))}
                      className="w-full accent-rose-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between font-semibold text-emerald-500">
                      <span>سبز G</span>
                      <span className="tabular-nums">{rgb.g}%</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={150}
                      value={rgb.g}
                      onChange={(e) => setRgb((p) => ({ ...p, g: Number(e.target.value) }))}
                      className="w-full accent-emerald-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between font-semibold text-sky-500">
                      <span>آبی B</span>
                      <span className="tabular-nums">{rgb.b}%</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={150}
                      value={rgb.b}
                      onChange={(e) => setRgb((p) => ({ ...p, b: Number(e.target.value) }))}
                      className="w-full accent-sky-500"
                    />
                  </label>
                </div>

                {/* Ambient RGB Edge Light & Vignette */}
                <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.07] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">حاله نور محیطی RGB</span>
                      <input
                        type="color"
                        value={rgb.ambientColor}
                        onChange={(e) => setRgb((p) => ({ ...p, ambientColor: e.target.value }))}
                        className="w-6 h-6 rounded cursor-pointer bg-transparent"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={rgb.ambientIntensity}
                      onChange={(e) =>
                        setRgb((p) => ({ ...p, ambientIntensity: Number(e.target.value) }))
                      }
                      className="w-full accent-[#FF3E6C]"
                    />
                  </div>
                  <label className="space-y-1.5">
                    <div className="flex justify-between font-semibold">
                      <span>وینیت سینمایی</span>
                      <span className="tabular-nums">{rgb.vignette}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={rgb.vignette}
                      onChange={(e) => setRgb((p) => ({ ...p, vignette: Number(e.target.value) }))}
                      className="w-full accent-[#7B42F6]"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Auto Persian Subtitles + Font + Size + Floating & Neon Effects */}
          {activeTool === 'subtitles' && (
            <div className="space-y-3.5">
              <button
                type="button"
                disabled={!videoUrl || transcribing}
                onClick={() => void runAutoSubtitles()}
                className="btn-primary w-full py-3 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {transcribing
                  ? 'در حال تشخیص گفتار فارسی و زمان‌بندی...'
                  : 'تولید خودکار زیرنویس فارسی از روی صدای ویدیو'}
              </button>

              {/* Effects Picker */}
              <div className="space-y-2 text-xs">
                <div className="font-bold">افکت حرکتی و نئونی زیرنویس</div>
                <div className="grid grid-cols-5 gap-1">
                  {SUBTITLE_EFFECTS.map((ef) => (
                    <button
                      key={ef.id}
                      type="button"
                      onClick={() => {
                        setSubEffect(ef.id);
                        applyStyleToAllSubtitles({ effect: ef.id });
                      }}
                      className={`btn-tactile py-2 px-1 rounded-xl text-[10px] font-bold cursor-pointer ${
                        subEffect === ef.id ? 'bg-[#7B42F6] text-white' : 'surface-recessed'
                      }`}
                    >
                      {ef.label}
                    </button>
                  ))}
                </div>

                {(subEffect === 'neon' || subEffect === 'neon_float') && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[11px] font-semibold">رنگ نئون:</span>
                    {NEON_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setSubNeonColor(c);
                          applyStyleToAllSubtitles({ neonColor: c });
                        }}
                        className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                          subNeonColor === c ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c, boxShadow: `0 0 10px ${c}` }}
                        aria-label={`نئون ${c}`}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Font & Size Controls */}
              <div className="grid grid-cols-3 gap-1.5">
                {PERSIAN_FONTS.map((f) => (
                  <button
                    key={f.family}
                    type="button"
                    onClick={() => {
                      setSubFont(f.family);
                      applyStyleToAllSubtitles({ fontFamily: f.family });
                    }}
                    className={`btn-tactile py-1.5 rounded-xl text-xs cursor-pointer ${
                      subFont === f.family ? 'bg-[#FF3E6C] text-white font-bold' : 'surface-recessed'
                    }`}
                    style={{ fontFamily: f.family }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs items-center">
                <label className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>سایز فونت</span>
                    <span className="tabular-nums">{subFontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={68}
                    value={subFontSize}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSubFontSize(val);
                      applyStyleToAllSubtitles({ fontSize: val });
                    }}
                    className="w-full accent-[#FF3E6C]"
                  />
                </label>

                <div className="grid grid-cols-3 gap-1">
                  {(['top', 'center', 'bottom'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => {
                        setSubPos(pos);
                        applyStyleToAllSubtitles({ position: pos });
                      }}
                      className={`btn-tactile py-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                        subPos === pos ? 'bg-[#7B42F6] text-white' : 'surface-recessed'
                      }`}
                    >
                      {pos === 'top' ? 'بالا' : pos === 'center' ? 'وسط' : 'پایین'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-1.5">
                  <span>رنگ متن</span>
                  <input
                    type="color"
                    value={subColor}
                    onChange={(e) => {
                      setSubColor(e.target.value);
                      applyStyleToAllSubtitles({ color: e.target.value });
                    }}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>کادر</span>
                  <input
                    type="color"
                    value={subBg}
                    onChange={(e) => {
                      setSubBg(e.target.value);
                      applyStyleToAllSubtitles({ bgColor: e.target.value });
                    }}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const next = !subHasBox;
                    setSubHasBox(next);
                    applyStyleToAllSubtitles({ hasBox: next });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    subHasBox ? 'bg-emerald-500/20 text-emerald-500' : 'surface-recessed text-slate-400'
                  }`}
                >
                  {subHasBox ? 'با کادر' : 'بدون کادر'}
                </button>
              </div>

              {/* Add manual subtitle line */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newOverlayText}
                  onChange={(e) => setNewOverlayText(e.target.value)}
                  placeholder="افزودن دستی یک خط زیرنویس یا تیتر..."
                  className="flex-1 rounded-xl surface-recessed px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={addManualOverlay}
                  className="px-3.5 py-2 rounded-xl bg-[#FF3E6C] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  افزودن
                </button>
              </div>

              {/* Editable subtitle segments */}
              {overlays.length > 0 && (
                <div className="space-y-2 max-h-56 overflow-y-auto pt-1">
                  {overlays.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl surface-recessed p-2.5 flex items-center gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => seekTo(o.startSec)}
                        className="font-mono text-[10px] text-[#FF3E6C] font-bold tabular-nums shrink-0 cursor-pointer"
                        title="رفتن به این لحظه"
                      >
                        {formatTime(o.startSec)}
                      </button>
                      <input
                        type="text"
                        value={o.text}
                        onChange={(e) =>
                          setOverlays((prev) =>
                            prev.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)),
                          )
                        }
                        className="flex-1 min-w-0 bg-transparent text-xs font-semibold focus:outline-none border-b border-transparent focus:border-[#FF3E6C]"
                      />
                      <button
                        type="button"
                        onClick={() => setOverlays((prev) => prev.filter((x) => x.id !== o.id))}
                        className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer shrink-0"
                        aria-label="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Trim (15-30s rule) + Auto Dead-Air Removal + Aspect & Speed */}
          {activeTool === 'trim' && (
            <div className="space-y-4">
              {/* Auto-cut silent/extra segments */}
              <div className="rounded-xl surface-recessed p-3.5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">حذف خودکار سکوت و قسمت‌های اضافه</span>
                  <div className="flex gap-1">
                    {(['low', 'medium', 'high'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setSilenceSensitivity(lvl)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                          silenceSensitivity === lvl ? 'bg-[#7B42F6] text-white' : 'bg-black/10 dark:bg-white/10'
                        }`}
                      >
                        {lvl === 'low' ? 'کم' : lvl === 'medium' ? 'متوسط' : 'دقیق'}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!videoFile || detectingSilence}
                  onClick={() => void runSilenceDetection()}
                  className="btn-primary w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  {detectingSilence
                    ? 'در حال اسکن صدا و سکوت‌ها...'
                    : 'شناسایی و حذف خودکار قسمت‌های اضافه'}
                </button>

                {cutSegments.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                    {cutSegments.map((seg) => (
                      <label
                        key={seg.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/50 dark:bg-white/[0.04] px-2.5 py-1.5 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={seg.enabled}
                            onChange={() =>
                              setCutSegments((prev) =>
                                prev.map((c) => (c.id === seg.id ? { ...c, enabled: !c.enabled } : c)),
                              )
                            }
                            className="accent-[#FF3E6C]"
                          />
                          <span className="font-mono tabular-nums text-[11px]">
                            {formatTime(seg.startSec)} → {formatTime(seg.endSec)}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            ({(seg.endSec - seg.startSec).toFixed(1)} ثانیه)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            seekTo(seg.startSec);
                          }}
                          className="text-[10px] text-[#7B42F6] font-bold cursor-pointer"
                        >
                          بازبینی
                        </button>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold">نسبت تصویر (بوم خروجی)</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {ASPECT_OPTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAspectRatio(a.id)}
                      className={`btn-tactile py-2.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                        aspectRatio === a.id ? 'bg-[#FF3E6C] text-white' : 'surface-recessed'
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFitMode('contain')}
                    className={`btn-tactile py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      fitMode === 'contain' ? 'bg-[#7B42F6] text-white' : 'surface-recessed'
                    }`}
                  >
                    فیت کامل + حاشیه تار
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode('cover')}
                    className={`btn-tactile py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      fitMode === 'cover' ? 'bg-[#7B42F6] text-white' : 'surface-recessed'
                    }`}
                  >
                    تمام‌صفحه (Crop)
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold">
                  <span>برش شروع</span>
                  <span className="font-mono tabular-nums">{formatTime(trimStart)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.5, (trimEnd || duration) - 1)}
                  step={0.1}
                  value={trimStart}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setTrimStart(val);
                    seekTo(val);
                  }}
                  className="w-full accent-[#FF3E6C]"
                />
                <div className="flex justify-between text-xs font-bold">
                  <span>برش پایان</span>
                  <span className="font-mono tabular-nums">{formatTime(trimEnd || duration)}</span>
                </div>
                <input
                  type="range"
                  min={Math.min(duration || 1, trimStart + 1)}
                  max={Math.max(1, duration)}
                  step={0.1}
                  value={trimEnd || duration}
                  onChange={(e) => setTrimEnd(Number(e.target.value))}
                  className="w-full accent-[#8B5CF6]"
                />
                <div className="text-[11px] font-semibold flex items-center justify-between pt-0.5">
                  <span className={isDurationValid ? 'text-emerald-500' : 'text-rose-500'}>
                    مدت نهایی پس از حذف سکوت و سرعت: {effectiveDurationSec.toFixed(1)} ثانیه
                  </span>
                  <span className="text-slate-400">مجاز: ۱۵ تا ۳۰ ثانیه</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold">سرعت پخش</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`btn-tactile py-2 rounded-xl text-xs font-bold tabular-nums cursor-pointer ${
                        speed === sp ? 'bg-[#FF3E6C] text-white' : 'surface-recessed'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Audio & Background Music */}
          {activeTool === 'audio' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex justify-between font-bold">
                  <span>صدای اصلی ویدیو</span>
                  <span className="tabular-nums">{muted ? '۰٪' : `${Math.round(videoVolume * 100)}%`}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={videoVolume}
                  onChange={(e) => setVideoVolume(Number(e.target.value))}
                  className="w-full accent-[#FF3E6C]"
                />
              </div>

              <div className="rounded-xl surface-recessed p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold truncate">
                    {musicName || 'موزیک پس‌زمینه انتخاب نشده'}
                  </span>
                  <button
                    type="button"
                    onClick={() => musicInputRef.current?.click()}
                    className="btn-tactile px-3 py-1.5 rounded-lg bg-[#7B42F6] text-white font-bold cursor-pointer shrink-0"
                  >
                    {musicUrl ? 'تعویض موزیک' : 'افزودن موزیک'}
                  </button>
                </div>
                {musicUrl && (
                  <div className="space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>بلندی موزیک</span>
                      <span className="tabular-nums">{Math.round(musicVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={musicVolume}
                      onChange={(e) => setMusicVolume(Number(e.target.value))}
                      className="w-full accent-[#8B5CF6]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(musicUrl);
                        setMusicUrl('');
                        setMusicName('');
                      }}
                      className="text-rose-500 font-semibold cursor-pointer pt-1"
                    >
                      حذف موزیک پس‌زمینه
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
