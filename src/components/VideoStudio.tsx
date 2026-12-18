import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Film,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import type {
  SocialPlatform,
  VideoAiEditPlan,
  VideoAspectRatio,
  VideoFilterId,
  VideoOverlayItem,
} from '../types';

interface VideoStudioProps {
  niche: string;
  onToast: (msg: string) => void;
}

const ASPECT_OPTIONS: { id: VideoAspectRatio; label: string; w: number; h: number }[] = [
  { id: '9:16', label: '9:16 ریلز', w: 720, h: 1280 },
  { id: '4:5', label: '4:5 پست', w: 720, h: 900 },
  { id: '1:1', label: '1:1 مربع', w: 720, h: 720 },
  { id: '16:9', label: '16:9 افقی', w: 1280, h: 720 },
];

const FILTER_PRESETS: { id: VideoFilterId; label: string; css: string }[] = [
  { id: 'original', label: 'اصلی', css: 'none' },
  { id: 'warm', label: 'گرم فروشگاهی', css: 'sepia(0.18) saturate(1.22) contrast(1.06) brightness(1.04)' },
  { id: 'cinema', label: 'سینمایی تیره', css: 'contrast(1.18) saturate(0.92) brightness(0.94)' },
  { id: 'vivid', label: 'پررنگ ریلز', css: 'saturate(1.38) contrast(1.1) brightness(1.05)' },
  { id: 'bright', label: 'روشن شفاف', css: 'brightness(1.14) contrast(1.06) saturate(1.08)' },
  { id: 'noir', label: 'سیاه‌وسفید', css: 'grayscale(1) contrast(1.2)' },
];

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const PERSIAN_FONTS = [
  { label: 'وزیرمتن', family: 'Vazirmatn' },
  { label: 'لاله‌زار', family: 'Lalezar' },
  { label: 'رویک', family: 'Rubik' },
  { label: 'قاهره', family: 'Cairo' },
  { label: 'گلزار', family: 'Gulzar' },
  { label: 'دست‌نویس', family: 'Playpen Sans Arabic' },
];

function formatTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

function buildCombinedFilter(
  filterId: VideoFilterId,
  brightness: number,
  contrast: number,
  saturation: number,
): string {
  const base = FILTER_PRESETS.find((f) => f.id === filterId)?.css;
  const parts: string[] = [];
  if (base && base !== 'none') parts.push(base);
  if (brightness !== 100) parts.push(`brightness(${(brightness / 100).toFixed(2)})`);
  if (contrast !== 100) parts.push(`contrast(${(contrast / 100).toFixed(2)})`);
  if (saturation !== 100) parts.push(`saturate(${(saturation / 100).toFixed(2)})`);
  return parts.length ? parts.join(' ') : 'none';
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  lineHeight: number,
  hasBox: boolean,
  bgColor: string,
  textColor: string,
) {
  const words = text.split(/\s+/).filter(Boolean);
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
  const padX = 22;
  const padY = 12;

  if (hasBox) {
    ctx.save();
    ctx.fillStyle = bgColor;
    ctx.globalAlpha = 0.84;
    const rx = cx - maxLineW / 2 - padX;
    const ry = cy - totalH / 2 - padY;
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
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!hasBox) {
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 10;
  }
  const startY = cy - totalH / 2 + lineHeight / 2;
  lines.forEach((l, idx) => {
    ctx.fillText(l, cx, startY + idx * lineHeight);
  });
  ctx.restore();
}

export const VideoStudio: React.FC<VideoStudioProps> = ({ niche, onToast }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);

  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoName, setVideoName] = useState('');
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16');
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [speed, setSpeed] = useState(1);

  const [filterId, setFilterId] = useState<VideoFilterId>('original');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);

  const [videoVolume, setVideoVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [musicUrl, setMusicUrl] = useState('');
  const [musicName, setMusicName] = useState('');
  const [musicVolume, setMusicVolume] = useState(0.5);

  const [activeTool, setActiveTool] = useState<'ai' | 'trim' | 'filter' | 'text' | 'audio'>('ai');
  const [overlays, setOverlays] = useState<VideoOverlayItem[]>([]);
  const [newOverlayText, setNewOverlayText] = useState('');
  const [newOverlayFont, setNewOverlayFont] = useState('Lalezar');
  const [newOverlayPos, setNewOverlayPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [newOverlayColor, setNewOverlayColor] = useState('#FFFFFF');
  const [newOverlayBg, setNewOverlayBg] = useState('#0B0D14');
  const [newOverlayHasBox, setNewOverlayHasBox] = useState(true);

  // AI Video Director state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiPlatform, setAiPlatform] = useState<SocialPlatform>('instagram');
  const [aiGoal, setAiGoal] = useState('افزایش فروش محصول');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPlan, setAiPlan] = useState<VideoAiEditPlan | null>(null);

  // Export state
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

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

  const handleSelectVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoUrl(nextUrl);
    setVideoName(file.name);
    setIsPlaying(false);
    setCurrentTime(0);
    setTrimStart(0);
    setTrimEnd(0);
    setDuration(0);
    onToast('ویدیو بارگذاری شد. می‌توانید با هوش مصنوعی یا ابزارهای پایین ادیت کنید.');
  };

  const handleSelectMusic = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (musicUrl) URL.revokeObjectURL(musicUrl);
    setMusicUrl(URL.createObjectURL(file));
    setMusicName(file.name);
    onToast('موزیک پس‌زمینه اضافه شد.');
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    setDuration(v.duration);
    setTrimStart(0);
    setTrimEnd(v.duration);
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const endCap = trimEnd > 0 ? trimEnd : v.duration || 0;
    if (endCap > 0 && v.currentTime >= endCap) {
      v.currentTime = trimStart;
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      if (!exporting && isPlaying) {
        void v.play().catch(() => {});
      }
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
        text: newOverlayText.trim().slice(0, 80),
        startSec: Number(start.toFixed(1)),
        endSec: Number(end.toFixed(1)),
        position: newOverlayPos,
        fontFamily: newOverlayFont,
        fontSize: newOverlayFont === 'Lalezar' ? 38 : 30,
        color: newOverlayColor,
        bgColor: newOverlayBg,
        hasBox: newOverlayHasBox,
      },
    ]);
    setNewOverlayText('');
    onToast('متن زمان‌بندی‌شده به ویدیو اضافه شد.');
  };

  const runAiVideoDirector = async (customPrompt?: string) => {
    const promptToSend = (customPrompt ?? aiPrompt).trim();
    if (!promptToSend && !niche) {
      onToast('موضوع ویدیو یا هدف ادیت را وارد کنید.');
      return;
    }
    setAiLoading(true);
    try {
      const effectiveDur =
        trimEnd > trimStart ? trimEnd - trimStart : duration > 0 ? duration : 15;
      const res = await fetch(apiUrl('/api/video/ai-edit'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptToSend || `ادیت حرفه‌ای ریلز در حوزه ${niche}`,
          niche,
          platform: aiPlatform,
          goal: aiGoal,
          durationSec: effectiveDur,
        }),
      });
      const data = (await res.json()) as VideoAiEditPlan & { error?: string };
      if (!res.ok) throw new Error(data.error || 'خطا در تحلیل ادیت هوشمند');

      setAiPlan(data);
      setFilterId(data.filterId);
      setSpeed(data.speed);
      setAspectRatio(data.aspectRatio);

      const startBase = trimStart;
      const span = Math.max(3, effectiveDur);
      const mappedOverlays: VideoOverlayItem[] = (data.overlays || []).map((o, idx) => ({
        id: `ai_ov_${Date.now()}_${idx}`,
        text: o.text,
        startSec: Number((startBase + o.startRatio * span).toFixed(1)),
        endSec: Number((startBase + Math.max(o.startRatio + 0.1, o.endRatio) * span).toFixed(1)),
        position: o.position,
        fontFamily: idx === 0 ? 'Lalezar' : 'Vazirmatn',
        fontSize: idx === 0 ? 40 : 30,
        color: o.color || '#FFFFFF',
        bgColor: o.bgColor || '#0B0D14',
        hasBox: true,
      }));
      setOverlays(mappedOverlays);
      onToast('ادیت هوشمند روی ویدیو اعمال شد! همین الان پخش یا خروجی بگیرید.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در ارتباط با هوش مصنوعی');
    } finally {
      setAiLoading(false);
    }
  };

  const resetAdjustments = () => {
    setFilterId('original');
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setSpeed(1);
    onToast('تنظیمات رنگ و سرعت بازنشانی شد.');
  };

  const exportEditedVideo = async () => {
    const v = videoRef.current;
    if (!videoUrl || !v) {
      onToast('ابتدا یک ویدیو از گوشی یا کامپیوتر انتخاب کنید.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      onToast('مرورگر این دستگاه از رندر مستقیم ویدیو پشتیبانی نمی‌کند.');
      return;
    }

    const spec = ASPECT_OPTIONS.find((a) => a.id === aspectRatio) || ASPECT_OPTIONS[0];
    const startT = trimStart;
    const endT = trimEnd > startT ? trimEnd : v.duration || 10;
    const filterCss = buildCombinedFilter(filterId, brightness, contrast, saturation);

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

      // Mix original video audio + optional background music
      try {
        const AudioCtor =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
        mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined,
      );

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        };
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

      if (audioRef.current && musicUrl) {
        audioRef.current.currentTime = 0;
      }

      recorder.start(150);
      await v.play();
      if (audioRef.current && musicUrl && !muted) {
        await audioRef.current.play().catch(() => {});
      }

      let rafId = 0;
      const drawFrame = () => {
        ctx.clearRect(0, 0, spec.w, spec.h);
        ctx.fillStyle = '#07080D';
        ctx.fillRect(0, 0, spec.w, spec.h);

        const vw = v.videoWidth || spec.w;
        const vh = v.videoHeight || spec.h;
        const scaleCover = Math.max(spec.w / vw, spec.h / vh);
        const scaleContain = Math.min(spec.w / vw, spec.h / vh);

        if (fitMode === 'contain') {
          ctx.save();
          ctx.filter = `${filterCss === 'none' ? '' : filterCss + ' '}blur(26px) brightness(0.55)`.trim();
          const bw = vw * scaleCover;
          const bh = vh * scaleCover;
          ctx.drawImage(v, (spec.w - bw) / 2, (spec.h - bh) / 2, bw, bh);
          ctx.restore();

          ctx.save();
          ctx.filter = filterCss;
          const fw = vw * scaleContain;
          const fh = vh * scaleContain;
          ctx.drawImage(v, (spec.w - fw) / 2, (spec.h - fh) / 2, fw, fh);
          ctx.restore();
        } else {
          ctx.save();
          ctx.filter = filterCss;
          const fw = vw * scaleCover;
          const fh = vh * scaleCover;
          ctx.drawImage(v, (spec.w - fw) / 2, (spec.h - fh) / 2, fw, fh);
          ctx.restore();
        }

        // Draw active timed Persian text overlays
        const t = v.currentTime;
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
          drawWrappedText(
            ctx,
            o.text,
            spec.w / 2,
            yPos,
            spec.w * 0.82,
            o.fontSize * 1.38,
            o.hasBox,
            o.bgColor,
            o.color,
          );
          ctx.restore();
        }

        const pct = Math.min(99, Math.max(1, Math.round(((t - startT) / Math.max(0.5, endT - startT)) * 100)));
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

      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `instaclub-reel-${Date.now()}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
      setExportProgress(100);
      onToast(`ویدیوی ادیت‌شده با موفقیت دانلود شد (.${ext})`);
    } catch {
      onToast('رندر ویدیو ناموفق بود. با یک ویدیوی کوتاه‌تر دوباره امتحان کنید.');
    } finally {
      if (audioCtx) void audioCtx.close().catch(() => {});
      setExporting(false);
    }
  };

  const combinedFilter = buildCombinedFilter(filterId, brightness, contrast, saturation);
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
    <div className="space-y-5">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Live Video Monitor & Transport */}
        <div className="lg:col-span-6 surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black flex items-center gap-2">
                <Film className="w-4 h-4 text-[#FF3E6C]" />
                <span>تدوینگر ویدیو و ریلز هوشمند</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[260px]">
                {videoName || 'ویدیو از گالری انتخاب کنید · برش، فیلتر، زیرنویس، موزیک و AI'}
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

          {/* Aspect Preview Stage */}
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
                    style={{ filter: `${combinedFilter === 'none' ? '' : combinedFilter + ' '}blur(24px)`.trim() }}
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
                  style={{ filter: combinedFilter }}
                />

                {/* Timed Persian Text Overlays */}
                {activeOverlays.map((o) => {
                  const posClass =
                    o.position === 'top'
                      ? 'top-[12%]'
                      : o.position === 'center'
                        ? 'top-1/2 -translate-y-1/2'
                        : 'bottom-[14%]';
                  return (
                    <div
                      key={o.id}
                      className={`absolute left-4 right-4 z-20 flex justify-center pointer-events-none ${posClass}`}
                    >
                      <span
                        className="px-4 py-1.5 rounded-xl text-center leading-snug max-w-[90%]"
                        style={{
                          fontFamily: `"${o.fontFamily}", Vazirmatn, sans-serif`,
                          fontSize: `${Math.max(15, Math.round(o.fontSize * 0.56))}px`,
                          fontWeight: 800,
                          color: o.color,
                          backgroundColor: o.hasBox ? `${o.bgColor}D9` : 'transparent',
                          textShadow: o.hasBox ? 'none' : '0 2px 10px rgba(0,0,0,0.85)',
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
                  ویدیوی خود را از گالری انتخاب کنید
                </div>
                <div className="text-xs text-slate-400 max-w-xs leading-relaxed">
                  پشتیبانی از برش، سرعت، فیلتر رنگی، موزیک پس‌زمینه، زیرنویس فارسی و کارگردان ادیت هوش مصنوعی
                </div>
              </button>
            )}
          </div>

          {/* Playback & Timeline Scrubber */}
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
                    <span>
                      برش: {formatTime(trimStart)} تا {formatTime(trimEnd || duration)} · {speed}x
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

          {/* Export CTA */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!videoUrl || exporting}
              onClick={() => void exportEditedVideo()}
              className="btn-primary flex-1 py-3 px-4 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer min-h-[46px]"
            >
              <Download className="w-4 h-4" />
              {exporting
                ? `در حال رندر و ذخیره... ${exportProgress}%`
                : 'خروجی و دانلود ویدیوی ادیت‌شده'}
            </button>
            <button
              type="button"
              onClick={resetAdjustments}
              className="btn-tactile p-3 rounded-xl surface-recessed cursor-pointer min-h-[46px]"
              title="بازنشانی فیلتر و سرعت"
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

        {/* Right: InShot Editing Console */}
        <div className="lg:col-span-6 surface-card rounded-2xl p-4 sm:p-5 space-y-4">
          {/* Tool Switcher */}
          <div className="grid grid-cols-5 gap-1 p-1 rounded-xl surface-recessed">
            {[
              { id: 'ai' as const, label: 'هوش مصنوعی', icon: Sparkles },
              { id: 'trim' as const, label: 'برش/سرعت', icon: Scissors },
              { id: 'filter' as const, label: 'فیلتر', icon: SlidersHorizontal },
              { id: 'text' as const, label: 'متن/تیتر', icon: Type },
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

          {/* Tool Panel: AI Video Edit Director */}
          {activeTool === 'ai' && (
            <div className="space-y-3.5">
              <div>
                <h3 className="text-sm font-black">کارگردان ادیت با هوش مصنوعی</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  موضوع ویدیو را بنویسید؛ هوش مصنوعی بهترین فیلتر، سرعت، سایز و ۴ زیرنویس/قلاب زمان‌بندی‌شده را مستقیم روی ویدیو اعمال می‌کند.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(['instagram', 'eitaa', 'rubika', 'bale'] as SocialPlatform[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAiPlatform(p)}
                    className={`btn-tactile py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      aiPlatform === p ? 'bg-[#7B42F6] text-white' : 'surface-recessed text-slate-500'
                    }`}
                  >
                    {p === 'instagram'
                      ? 'اینستاگرام'
                      : p === 'eitaa'
                        ? 'ایتا'
                        : p === 'rubika'
                          ? 'روبیکا'
                          : 'بله'}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="مثال: ویدیوی معرفی کیف چرم دست‌دوز جدید با تخفیف افتتاحیه، مخاطب خانوم‌های شیک‌پوش..."
                className="w-full rounded-xl surface-recessed p-3 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-[#FF3E6C]/50"
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  'معرفی سریع محصول پرفروش',
                  'آموزش ۳۰ ثانیه‌ای وایرال',
                  'پشت‌صحنه و اعتمادسازی مشتری',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAiPrompt(preset);
                      setAiGoal(preset);
                      void runAiVideoDirector(preset);
                    }}
                    className="btn-tactile px-2.5 py-1.5 rounded-lg surface-recessed text-[11px] font-semibold hover:border-[#FF3E6C]/60 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void runAiVideoDirector()}
                className="btn-primary w-full py-3 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer min-h-[44px]"
              >
                <Sparkles className="w-4 h-4" />
                {aiLoading ? 'در حال کارگردانی و چیدن زیرنویس‌ها...' : 'اعمال خودکار ادیت هوش مصنوعی'}
              </button>

              {aiPlan && (
                <div className="rounded-xl surface-recessed p-3.5 space-y-2 text-xs">
                  <div className="font-bold text-[#FF3E6C]">
                    پیشنهاد کارگردان AI · موزیک: {aiPlan.musicMood}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {aiPlan.rationale}
                  </p>
                  {aiPlan.caption && (
                    <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.07] space-y-1.5">
                      <div className="font-bold">کپشن پیشنهادی ریلز:</div>
                      <p className="whitespace-pre-wrap text-slate-600 dark:text-slate-300 leading-relaxed">
                        {aiPlan.caption}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(aiPlan.caption);
                          onToast('کپشن ریلز کپی شد.');
                        }}
                        className="inline-flex items-center gap-1 text-[#FF3E6C] font-bold cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        کپی کپشن
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tool Panel: Trim, Ratio & Speed */}
          {activeTool === 'trim' && (
            <div className="space-y-4">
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
                    فیت کامل + بک‌گراند بلور (InShot)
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
                  max={Math.max(0.5, (trimEnd || duration) - 0.5)}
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
                  min={Math.min(duration || 1, trimStart + 0.5)}
                  max={Math.max(1, duration)}
                  step={0.1}
                  value={trimEnd || duration}
                  onChange={(e) => setTrimEnd(Number(e.target.value))}
                  className="w-full accent-[#8B5CF6]"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold">سرعت پخش (تند/کند کردن ویدیو)</div>
                <div className="grid grid-cols-6 gap-1.5">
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

          {/* Tool Panel: Filters & Color Grading */}
          {activeTool === 'filter' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {FILTER_PRESETS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterId(f.id)}
                    className={`btn-tactile py-2.5 px-2 rounded-xl text-xs font-bold cursor-pointer ${
                      filterId === f.id ? 'bg-[#FF3E6C] text-white' : 'surface-recessed'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="space-y-2.5 text-xs">
                <label className="block space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>روشنایی</span>
                    <span className="tabular-nums">{brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-[#FF3E6C]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>کنتراست</span>
                    <span className="tabular-nums">{contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={160}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-[#8B5CF6]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>غلظت رنگ</span>
                    <span className="tabular-nums">{saturation}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Tool Panel: Timed Persian Text / Subtitles */}
          {activeTool === 'text' && (
            <div className="space-y-3.5">
              <textarea
                rows={2}
                value={newOverlayText}
                onChange={(e) => setNewOverlayText(e.target.value)}
                placeholder="متن تیتر یا زیرنویس روی ویدیو..."
                className="w-full rounded-xl surface-recessed p-2.5 text-xs resize-none"
              />
              <div className="grid grid-cols-3 gap-1.5">
                {(['top', 'center', 'bottom'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setNewOverlayPos(pos)}
                    className={`btn-tactile py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      newOverlayPos === pos ? 'bg-[#7B42F6] text-white' : 'surface-recessed'
                    }`}
                  >
                    {pos === 'top' ? 'بالا' : pos === 'center' ? 'وسط' : 'پایین'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PERSIAN_FONTS.map((f) => (
                  <button
                    key={f.family}
                    type="button"
                    onClick={() => setNewOverlayFont(f.family)}
                    className={`btn-tactile py-1.5 rounded-xl text-xs cursor-pointer ${
                      newOverlayFont === f.family ? 'bg-[#FF3E6C] text-white font-bold' : 'surface-recessed'
                    }`}
                    style={{ fontFamily: f.family }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-1.5">
                  <span>رنگ متن</span>
                  <input
                    type="color"
                    value={newOverlayColor}
                    onChange={(e) => setNewOverlayColor(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>کادر</span>
                  <input
                    type="color"
                    value={newOverlayBg}
                    onChange={(e) => setNewOverlayBg(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setNewOverlayHasBox((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    newOverlayHasBox ? 'bg-emerald-500/20 text-emerald-400' : 'surface-recessed text-slate-400'
                  }`}
                >
                  {newOverlayHasBox ? 'با پس‌زمینه' : 'بدون کادر'}
                </button>
              </div>
              <button
                type="button"
                onClick={addManualOverlay}
                className="btn-primary w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                افزودن متن در زمان {formatTime(currentTime)}
              </button>

              {overlays.length > 0 && (
                <div className="space-y-2 max-h-52 overflow-y-auto pt-1">
                  {overlays.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl surface-recessed p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{o.text}</div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-400">
                          {formatTime(o.startSec)} → {formatTime(o.endSec)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOverlays((prev) => prev.filter((x) => x.id !== o.id))}
                        className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer shrink-0"
                        aria-label="حذف متن"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tool Panel: Audio & Background Music Mixer */}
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
