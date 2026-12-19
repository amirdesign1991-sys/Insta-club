import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  CalendarClock,
  Copy,
  Download,
  ImagePlus,
  Layers,
  Palette,
  Plus,
  Share2,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type { StorySlideDraft } from '../types';

export interface StoryTextLayer {
  id: string;
  text: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  useGradient: boolean;
  gradientTo: string;
  align: 'right' | 'center' | 'left';
  bgColor: string;
  bgOpacity: number;
  bgRadius: number;
  bgPadding: number;
  strokeColor: string;
  strokeWidth: number;
  shadowColor: string;
  shadowBlur: number;
  lineHeight: number;
  rotation: number;
  opacity: number;
}

interface FontOption {
  id: string;
  label: string;
  family: string;
  preview: string;
}

const BUILTIN_FONTS: FontOption[] = [
  { id: 'vazirmatn', label: 'وزیرمتن (مدرن)', family: 'Vazirmatn', preview: 'داستان برند شما' },
  { id: 'lalezar', label: 'لاله‌زار (تیتر ضخیم)', family: 'Lalezar', preview: 'تیتر جنجالی ریلز' },
  { id: 'gulzar', label: 'گلزار (نستعلیق)', family: 'Gulzar', preview: 'زیبایی در سادگی است' },
  { id: 'playpen', label: 'دست‌نویس فارسی', family: 'Playpen Sans Arabic', preview: 'نکته خودمونی امروز' },
  { id: 'rubik', label: 'رویک (تیتر نرم)', family: 'Rubik', preview: 'رشد واقعی پیج' },
  { id: 'cairo', label: 'قاهره (محکم)', family: 'Cairo', preview: 'فروش ویژه امشب' },
  { id: 'changa', label: 'چانگا (گرافیکی)', family: 'Changa', preview: 'استوری حرفه‌ای' },
  { id: 'amiri', label: 'امیری (کتابی)', family: 'Amiri', preview: 'متن ادبی و خاص' },
  { id: 'kufi', label: 'کوفی (هندسی)', family: 'Noto Kufi Arabic', preview: 'طراحی مینیمال' },
  { id: 'naskh', label: 'نسخ (کلاسیک)', family: 'Noto Naskh Arabic', preview: 'خوانایی بالا' },
  { id: 'outfit', label: 'Outfit (انگلیسی)', family: 'Outfit', preview: 'CREATOR STUDIO' },
  { id: 'playfair', label: 'Playfair (لوکس)', family: 'Playfair Display', preview: 'Luxury Story' },
  { id: 'pacifico', label: 'Pacifico (فانتزی)', family: 'Pacifico', preview: 'Daily Vibes' },
  { id: 'oswald', label: 'Oswald (پوستر)', family: 'Oswald', preview: 'REELS COVER' },
];

interface BgPreset {
  id: string;
  label: string;
  kind: 'image' | 'gradient' | 'solid';
  src?: string;
  colors?: [string, string];
  solid?: string;
}

const BG_PRESETS: BgPreset[] = [
  {
    id: 'neon',
    label: 'استودیو نئون',
    kind: 'image',
    src: '/src/assets/images/story_bg_neon_creator_1797524423819.jpg',
  },
  {
    id: 'luxury',
    label: 'لوکس مینیمال',
    kind: 'image',
    src: '/src/assets/images/story_bg_minimal_luxury_1797524423630.jpg',
  },
  {
    id: 'cafe',
    label: 'کافه لایف‌استایل',
    kind: 'image',
    src: '/src/assets/images/story_bg_cafe_lifestyle_1797524423437.jpg',
  },
  {
    id: 'paper',
    label: 'کاغذ تحریری',
    kind: 'image',
    src: '/src/assets/images/story_bg_editorial_paper_1797524423571.jpg',
  },
  { id: 'grad-coral', label: 'مرجانی کلاب', kind: 'gradient', colors: ['#1A1025', '#FF3E6C'] },
  { id: 'grad-violet', label: 'بنفش عمیق', kind: 'gradient', colors: ['#0B0D14', '#5B21B6'] },
  { id: 'grad-sunset', label: 'غروب گرم', kind: 'gradient', colors: ['#F97316', '#DB2777'] },
  { id: 'grad-emerald', label: 'سبز مدرن', kind: 'gradient', colors: ['#064E3B', '#0F172A'] },
  { id: 'solid-obsidian', label: 'مشکی ذغالی', kind: 'solid', solid: '#0B0D14' },
  { id: 'solid-cream', label: 'کرم گرم', kind: 'solid', solid: '#F3EFE6' },
];

const TITLE_BADGES = [
  'پیشنهاد ویژه امروز',
  'ورق بزنید ←',
  'کلمه «شروع» رو دایرکت کن',
  'نکته طلایی الگوریتم',
  'تخفیف فقط تا امشب',
  'کاور ریلز آموزشی',
];

const COLOR_SWATCHES = [
  '#FFFFFF',
  '#0B0D14',
  '#FF3E6C',
  '#7B42F6',
  '#F59E0B',
  '#10B981',
  '#38BDF8',
  '#FDE047',
  '#F43F5E',
  '#E5E7EB',
];

function createLayer(partial: Partial<StoryTextLayer> = {}): StoryTextLayer {
  return {
    id: `lyr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text: 'متن استوری شما',
    x: 0.5,
    y: 0.45,
    fontFamily: 'Lalezar',
    fontSize: 64,
    fontWeight: 700,
    color: '#FFFFFF',
    useGradient: false,
    gradientTo: '#FF3E6C',
    align: 'center',
    bgColor: '#0B0D14',
    bgOpacity: 0,
    bgRadius: 24,
    bgPadding: 28,
    strokeColor: '#000000',
    strokeWidth: 0,
    shadowColor: '#000000',
    shadowBlur: 12,
    lineHeight: 1.35,
    rotation: 0,
    opacity: 1,
    ...partial,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface StoryStudioProps {
  incomingDrafts: StorySlideDraft[];
  scheduledCountToday: number;
  onSaveScheduledStory: (payload: {
    title: string;
    captionText: string;
    scheduledDate: string;
    scheduledTime: string;
    status: 'draft' | 'scheduled';
    canvasDataUrl: string;
    aspectRatio: '9:16' | '4:5' | '1:1';
  }) => Promise<void>;
  onToast: (msg: string) => void;
}

export const StoryStudio: React.FC<StoryStudioProps> = ({
  incomingDrafts,
  scheduledCountToday,
  onSaveScheduledStory,
  onToast,
}) => {
  const [aspect, setAspect] = useState<'9:16' | '4:5' | '1:1'>('9:16');
  const [showReelSafeGuide, setShowReelSafeGuide] = useState(false);
  const [bgPresetId, setBgPresetId] = useState<string>('neon');
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [bgBlur, setBgBlur] = useState<number>(0);
  const [bgScrim, setBgScrim] = useState<number>(0.22);
  const [fonts, setFonts] = useState<FontOption[]>(BUILTIN_FONTS);
  const [layers, setLayers] = useState<StoryTextLayer[]>(() => [
    createLayer({
      text: '۳ راز رشد واقعی پیج',
      y: 0.36,
      fontFamily: 'Lalezar',
      fontSize: 82,
      color: '#FFFFFF',
      shadowBlur: 18,
    }),
    createLayer({
      text: 'این نکته رو همین امروز روی استوری‌هات تست کن',
      y: 0.54,
      fontFamily: 'Vazirmatn',
      fontSize: 38,
      fontWeight: 600,
      color: '#FFFFFF',
      bgColor: '#FF3E6C',
      bgOpacity: 0.92,
      bgRadius: 24,
      bgPadding: 24,
      shadowBlur: 0,
    }),
  ]);
  const [selectedId, setSelectedId] = useState<string>(layers[0].id);
  const [studioTab, setStudioTab] = useState<'text' | 'fonts' | 'bg' | 'templates'>('text');
  const [scheduleDate, setScheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduleTime, setScheduleTime] = useState('20:30');
  const [storyTitle, setStoryTitle] = useState('استوری جدید اینستا کلاب');
  const [savingSchedule, setSavingSchedule] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<Record<string, HTMLImageElement>>({});
  const dragRef = useRef<{ layerId: string; offsetX: number; offsetY: number } | null>(null);

  const dims = useMemo(() => {
    if (aspect === '4:5') return { w: 1080, h: 1350 };
    if (aspect === '1:1') return { w: 1080, h: 1080 };
    return { w: 1080, h: 1920 };
  }, [aspect]);

  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedId) || layers[0] || null,
    [layers, selectedId],
  );

  // Load incoming AI slides when sent from Council/Studio
  const applyDraftSlide = useCallback(
    (slide: StorySlideDraft) => {
      const next: StoryTextLayer[] = [
        createLayer({
          text: slide.headline,
          y: 0.34,
          fontFamily: 'Lalezar',
          fontSize: 78,
          color: '#FFFFFF',
          shadowBlur: 18,
        }),
        createLayer({
          text: slide.body,
          y: 0.52,
          fontFamily: 'Vazirmatn',
          fontSize: 38,
          fontWeight: 500,
          color: '#F4F5F8',
          bgColor: '#0B0D14',
          bgOpacity: 0.72,
          bgRadius: 24,
          bgPadding: 26,
        }),
      ];
      if (slide.cta) {
        next.push(
          createLayer({
            text: slide.cta,
            y: 0.74,
            fontFamily: 'Vazirmatn',
            fontSize: 34,
            fontWeight: 700,
            color: '#FFFFFF',
            bgColor: '#FF3E6C',
            bgOpacity: 0.95,
            bgRadius: 20,
            bgPadding: 22,
            shadowBlur: 0,
          }),
        );
      }
      setLayers(next);
      setSelectedId(next[0].id);
      setStoryTitle(slide.headline.slice(0, 60));
      onToast('متن اسلاید وارد استودیو شد.');
    },
    [onToast],
  );

  const renderCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, transparentOnly = false, includeSelectionGuide = false) => {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      targetCanvas.width = dims.w;
      targetCanvas.height = dims.h;
      ctx.clearRect(0, 0, dims.w, dims.h);

      if (!transparentOnly) {
        const activePreset = BG_PRESETS.find((b) => b.id === bgPresetId) || BG_PRESETS[0];
        const imgSrc = customBgUrl || (activePreset.kind === 'image' ? activePreset.src : undefined);

        if (imgSrc) {
          const cached = loadedImageRef.current[imgSrc];
          if (cached && cached.complete && cached.naturalWidth > 0) {
            ctx.save();
            if (bgBlur > 0) {
              ctx.filter = `blur(${bgBlur * 2}px)`;
            }
            const scale = Math.max(dims.w / cached.width, dims.h / cached.height);
            const dw = cached.width * scale;
            const dh = cached.height * scale;
            ctx.drawImage(cached, (dims.w - dw) / 2, (dims.h - dh) / 2, dw, dh);
            ctx.restore();
          } else {
            ctx.fillStyle = '#0B0D14';
            ctx.fillRect(0, 0, dims.w, dims.h);
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              loadedImageRef.current[imgSrc] = img;
              if (canvasRef.current) renderCanvas(canvasRef.current, false, true);
            };
            img.src = imgSrc;
          }
        } else if (activePreset.kind === 'gradient' && activePreset.colors) {
          const g = ctx.createLinearGradient(0, 0, dims.w, dims.h);
          g.addColorStop(0, activePreset.colors[0]);
          g.addColorStop(1, activePreset.colors[1]);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, dims.w, dims.h);
        } else {
          ctx.fillStyle = activePreset.solid || '#0B0D14';
          ctx.fillRect(0, 0, dims.w, dims.h);
        }

        if (bgScrim > 0) {
          ctx.fillStyle = `rgba(0, 0, 0, ${bgScrim})`;
          ctx.fillRect(0, 0, dims.w, dims.h);
        }

        if (includeSelectionGuide && showReelSafeGuide && aspect === '9:16') {
          const topCrop = (1920 - 1080) / 2;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 62, 108, 0.7)';
          ctx.lineWidth = 4;
          ctx.setLineDash([18, 12]);
          ctx.strokeRect(12, topCrop, dims.w - 24, 1080);
          ctx.restore();
        }
      }

      // Draw text layers
      for (const layer of layers) {
        ctx.save();
        ctx.globalAlpha = layer.opacity;
        const cx = layer.x * dims.w;
        const cy = layer.y * dims.h;
        ctx.translate(cx, cy);
        ctx.rotate((layer.rotation * Math.PI) / 180);

        ctx.font = `${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily}", Vazirmatn, sans-serif`;
        ctx.textAlign = layer.align;
        ctx.textBaseline = 'middle';
        ctx.direction = /[\u0600-\u06FF]/.test(layer.text) ? 'rtl' : 'ltr';

        // Wrap text nicely inside safe width
        const maxWidth = dims.w * 0.84;
        const rawLines = layer.text.split('\n');
        const lines: string[] = [];
        for (const raw of rawLines) {
          const words = raw.split(' ');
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
          lines.push(line);
        }

        const lineStep = layer.fontSize * layer.lineHeight;
        const totalH = lines.length * lineStep;
        let maxLineW = 0;
        for (const ln of lines) {
          maxLineW = Math.max(maxLineW, ctx.measureText(ln).width);
        }

        // Background highlight box (StoryFont signature)
        if (layer.bgOpacity > 0) {
          const pad = layer.bgPadding;
          const bw = maxLineW + pad * 2;
          const bh = totalH + pad * 1.4;
          const bx =
            layer.align === 'center' ? -bw / 2 : layer.align === 'left' ? -pad : -bw + pad;
          const by = -bh / 2;
          ctx.fillStyle = hexToRgba(layer.bgColor, layer.bgOpacity);
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, layer.bgRadius);
          ctx.fill();
        }

        // Shadow
        ctx.shadowColor = layer.shadowBlur > 0 ? layer.shadowColor : 'transparent';
        ctx.shadowBlur = layer.shadowBlur;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = layer.shadowBlur > 0 ? 4 : 0;

        // Fill or Gradient
        if (layer.useGradient) {
          const grad = ctx.createLinearGradient(-maxLineW / 2, -totalH / 2, maxLineW / 2, totalH / 2);
          grad.addColorStop(0, layer.color);
          grad.addColorStop(1, layer.gradientTo);
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = layer.color;
        }

        lines.forEach((ln, idx) => {
          const ly = -totalH / 2 + lineStep * (idx + 0.5);
          if (layer.strokeWidth > 0) {
            ctx.lineJoin = 'round';
            ctx.strokeStyle = layer.strokeColor;
            ctx.lineWidth = layer.strokeWidth * 2;
            ctx.strokeText(ln, 0, ly);
          }
          ctx.fillText(ln, 0, ly);
        });

        // Subtle selection frame in editor preview
        if (includeSelectionGuide && layer.id === selectedId) {
          ctx.shadowBlur = 0;
          ctx.strokeStyle = 'rgba(255, 62, 108, 0.85)';
          ctx.lineWidth = 3;
          ctx.setLineDash([10, 8]);
          const boxW = Math.max(maxLineW + 44, 160);
          const boxH = totalH + 36;
          const boxX =
            layer.align === 'center' ? -boxW / 2 : layer.align === 'left' ? -22 : -boxW + 22;
          ctx.strokeRect(boxX, -boxH / 2, boxW, boxH);
        }

        ctx.restore();
      }
    },
    [aspect, bgBlur, bgPresetId, bgScrim, customBgUrl, dims, layers, selectedId, showReelSafeGuide],
  );

  useEffect(() => {
    if (canvasRef.current) {
      renderCanvas(canvasRef.current, false, true);
    }
  }, [renderCanvas]);

  const updateSelected = (patch: Partial<StoryTextLayer>) => {
    if (!selectedLayer) return;
    setLayers((prev) => prev.map((l) => (l.id === selectedLayer.id ? { ...l, ...patch } : l)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    // Pick closest layer center
    let closest: StoryTextLayer | null = null;
    let bestDist = Infinity;
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      const dist = Math.hypot(l.x - nx, l.y - ny);
      if (dist < 0.24 && dist < bestDist) {
        bestDist = dist;
        closest = l;
      }
    }
    if (closest) {
      setSelectedId(closest.id);
      dragRef.current = { layerId: closest.id, offsetX: closest.x - nx, offsetY: closest.y - ny };
      canvas.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.min(0.92, Math.max(0.08, (e.clientX - rect.left) / rect.width + drag.offsetX));
    const ny = Math.min(0.92, Math.max(0.08, (e.clientY - rect.top) / rect.height + drag.offsetY));
    setLayers((prev) => prev.map((l) => (l.id === drag.layerId ? { ...l, x: nx, y: ny } : l)));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleCustomFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const cleanName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').slice(0, 32);
      const fontFamily = `UserFont_${Date.now()}`;
      const face = new FontFace(fontFamily, buf);
      await face.load();
      document.fonts.add(face);
      setFonts((prev) => [
        { id: fontFamily, label: `${cleanName} (شخصی)`, family: fontFamily, preview: 'فونت اختصاصی شما' },
        ...prev,
      ]);
      updateSelected({ fontFamily });
      onToast(`فونت «${cleanName}» با موفقیت اضافه شد.`);
    } catch {
      onToast('فایل فونت معتبر نیست (فرمت‌های مجاز: TTF, OTF, WOFF2).');
    }
  };

  const handleCustomBgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomBgUrl(reader.result);
        onToast('تصویر پس‌زمینه اضافه شد.');
      }
    };
    reader.readAsDataURL(file);
  };

  const renderExportBlob = async (transparentOnly: boolean): Promise<Blob | null> => {
    const offscreen = document.createElement('canvas');
    renderCanvas(offscreen, transparentOnly, false);
    return new Promise((resolve) => offscreen.toBlob((blob) => resolve(blob), 'image/png', 1));
  };

  const handleDownload = async (transparentOnly: boolean) => {
    const blob = await renderExportBlob(transparentOnly);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = transparentOnly
      ? `instaclub-sticker-${Date.now()}.png`
      : `instaclub-story-${Date.now()}.png`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(
      transparentOnly
        ? 'استیکر متن شفاف (PNG) دانلود شد؛ داخل استوری اینستاگرام بچسبانید!'
        : 'تصویر باکیفیت استوری دانلود شد.',
    );
  };

  const handleCopySticker = async () => {
    const blob = await renderExportBlob(true);
    if (!blob) return;
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        onToast('استیکر شفاف کپی شد! در استوری اینستاگرام Paste کنید.');
        return;
      } catch {
        // Fallback to download
      }
    }
    await handleDownload(true);
  };

  const handleShare = async () => {
    const blob = await renderExportBlob(false);
    if (!blob) return;
    const { shareMediaBlob } = await import('../lib/share');
    const result = await shareMediaBlob({
      blob,
      filename: `instaclub-story-${Date.now()}.png`,
      title: storyTitle || 'استوری اینستا کلاب',
      text: layers.map((l) => l.text).join(' — ').slice(0, 220) || 'ساخته‌شده با استودیوی اینستا کلاب',
    });
    if (result === 'shared') {
      onToast('پنجره اشتراک‌گذاری باز شد؛ استوری اینستاگرام را انتخاب کنید.');
    } else if (result === 'downloaded') {
      onToast('تصویر باکیفیت استوری دانلود شد؛ داخل اینستاگرام بارگذاری کنید.');
    }
  };

  const handleScheduleStory = async () => {
    if (scheduledCountToday >= 5) {
      onToast('سقف ۵ استوری زمان‌بندی‌شده امروز تکمیل شده است.');
      return;
    }
    setSavingSchedule(true);
    try {
      const offscreen = document.createElement('canvas');
      renderCanvas(offscreen, false, false);
      // Scaled preview thumbnail for Firestore storage cap
      const thumb = document.createElement('canvas');
      thumb.width = 450;
      thumb.height = Math.round((450 * dims.h) / dims.w);
      const tCtx = thumb.getContext('2d');
      tCtx?.drawImage(offscreen, 0, 0, thumb.width, thumb.height);
      const dataUrl = thumb.toDataURL('image/jpeg', 0.82);

      await onSaveScheduledStory({
        title: storyTitle.trim() || layers[0]?.text.slice(0, 40) || 'استوری اینستا کلاب',
        captionText: layers.map((l) => l.text).join(' — ').slice(0, 800),
        scheduledDate: scheduleDate,
        scheduledTime: scheduleTime,
        status: 'scheduled',
        canvasDataUrl: dataUrl,
        aspectRatio: aspect,
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const applyTemplate = (preset: 'sale' | 'reel_cover' | 'quote' | 'qa') => {
    if (preset === 'sale') {
      setAspect('9:16');
      setBgPresetId('grad-coral');
      setCustomBgUrl(null);
      const next = [
        createLayer({
          text: 'فقط تا امشب ۲۴:۰۰',
          y: 0.25,
          fontFamily: 'Vazirmatn',
          fontSize: 34,
          bgColor: '#FFFFFF',
          bgOpacity: 0.95,
          color: '#FF3E6C',
          shadowBlur: 0,
        }),
        createLayer({
          text: '۳۰٪ تخفیف ویژه باشگاه مشتریان',
          y: 0.45,
          fontFamily: 'Lalezar',
          fontSize: 82,
          color: '#FFFFFF',
        }),
        createLayer({
          text: 'عدد «۱» رو دایرکت بفرست تا لینک خرید بیاد',
          y: 0.68,
          fontFamily: 'Vazirmatn',
          fontSize: 36,
          bgColor: '#0B0D14',
          bgOpacity: 0.85,
        }),
      ];
      setLayers(next);
      setSelectedId(next[0].id);
    } else if (preset === 'reel_cover') {
      setAspect('9:16');
      setShowReelSafeGuide(true);
      setBgPresetId('neon');
      setCustomBgUrl(null);
      const next = [
        createLayer({
          text: 'چرا ریلزت وایرال نمی‌شه؟',
          y: 0.46,
          fontFamily: 'Lalezar',
          fontSize: 88,
          color: '#FFFFFF',
          strokeColor: '#FF3E6C',
          strokeWidth: 2,
        }),
        createLayer({
          text: 'آپدیت جدید الگوریتم',
          y: 0.6,
          fontFamily: 'Vazirmatn',
          fontSize: 36,
          bgColor: '#7B42F6',
          bgOpacity: 0.92,
        }),
      ];
      setLayers(next);
      setSelectedId(next[0].id);
    } else if (preset === 'quote') {
      setAspect('9:16');
      setBgPresetId('paper');
      setCustomBgUrl(null);
      const next = [
        createLayer({
          text: 'ثبات روزانه، الگوریتم را شکست می‌دهد؛ نه یک پست شانسی.',
          y: 0.48,
          fontFamily: 'Gulzar',
          fontSize: 64,
          color: '#1E1B18',
          shadowBlur: 0,
        }),
      ];
      setLayers(next);
      setSelectedId(next[0].id);
    } else {
      setAspect('9:16');
      setBgPresetId('cafe');
      setCustomBgUrl(null);
      const next = [
        createLayer({
          text: 'بزرگ‌ترین چالش این هفته‌ت چیه؟',
          y: 0.38,
          fontFamily: 'Playpen Sans Arabic',
          fontSize: 58,
          color: '#FFFFFF',
          bgColor: '#0B0D14',
          bgOpacity: 0.78,
        }),
        createLayer({
          text: 'اینجا بنویس تا استوری بعدی راه‌حلشو بگم',
          y: 0.58,
          fontFamily: 'Vazirmatn',
          fontSize: 34,
          color: '#FDE047',
        }),
      ];
      setLayers(next);
      setSelectedId(next[0].id);
    }
    onToast('قالب آماده اعمال شد.');
  };

  return (
    <div className="space-y-5">
      {/* Incoming AI slides tray */}
      {incomingDrafts.length > 0 && (
        <div className="rounded-2xl border border-[#FF3E6C]/30 bg-[#FF3E6C]/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#FF3E6C]">
            <span>اسلایدهای پیشنهادی تیم ایجنت‌ها (برای طراحی روی هر اسلاید کلیک کنید)</span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {incomingDrafts.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => applyDraftSlide(s)}
                className="shrink-0 text-right rounded-xl border border-black/10 dark:border-white/15 bg-white/80 dark:bg-[#141824] px-3 py-2 text-xs hover:border-[#FF3E6C] transition cursor-pointer max-w-[220px]"
              >
                <div className="font-bold truncate">{s.headline}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{s.body}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left/Top: Live Interactive Canvas Preview */}
        <div className="lg:col-span-5 flex flex-col items-center gap-3 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4">
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/5">
              {(['9:16', '4:5', '1:1'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspect(ratio)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition whitespace-nowrap cursor-pointer ${
                    aspect === ratio
                      ? 'bg-[#FF3E6C] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {ratio === '9:16' ? 'استوری ۹:۱۶' : ratio === '4:5' ? 'پست ۴:۵' : 'مربع ۱:۱'}
                </button>
              ))}
            </div>
            {aspect === '9:16' && (
              <button
                type="button"
                onClick={() => setShowReelSafeGuide((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  showReelSafeGuide
                    ? 'border-[#FF3E6C] bg-[#FF3E6C]/15 text-[#FF3E6C]'
                    : 'border-black/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
                }`}
              >
                کادر کاور ریلز
              </button>
            )}
          </div>

          <div className="relative w-full max-w-[300px] rounded-2xl overflow-hidden shadow-2xl border border-black/10 dark:border-white/10 bg-black">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="w-full h-auto block touch-none cursor-grab active:cursor-grabbing"
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
            متن‌ها را با انگشت یا موس روی صفحه جابه‌جا کنید
          </p>

          {/* Primary Export Actions */}
          <div className="w-full grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleDownload(false)}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#FF3E6C] text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              دانلود استوری
            </button>
            <button
              type="button"
              onClick={() => void handleCopySticker()}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#7B42F6] text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              کپی استیکر شفاف
            </button>
            <button
              type="button"
              onClick={() => void handleDownload(true)}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-black/10 dark:border-white/15 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
            >
              <Sticker className="w-4 h-4" />
              فایل شفاف PNG
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-black/10 dark:border-white/15 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              اشتراک‌گذاری مستقیم
            </button>
          </div>
        </div>

        {/* Right/Bottom: Full StoryFont & Phonto Controls */}
        <div className="lg:col-span-7 space-y-4">
          {/* Layer strip */}
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Layers className="w-4 h-4 text-[#FF3E6C]" />
                <span>لایه‌های متن و تیتر</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nl = createLayer({ text: 'متن جدید', y: 0.65, fontSize: 46 });
                    setLayers((p) => [...p, nl]);
                    setSelectedId(nl.id);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FF3E6C] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  افزودن متن
                </button>
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {layers.map((l, idx) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setSelectedId(l.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer max-w-[160px] truncate ${
                    l.id === selectedLayer?.id
                      ? 'border-[#FF3E6C] bg-[#FF3E6C]/15 text-[#FF3E6C]'
                      : 'border-black/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {idx + 1}. {l.text || 'بدون متن'}
                </button>
              ))}
            </div>

            {/* Tool Sub-Tabs */}
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-black/5 dark:bg-white/5">
              {[
                { id: 'text', label: 'متن و استایل', icon: Type },
                { id: 'fonts', label: 'فونت‌ها', icon: Sparkles },
                { id: 'bg', label: 'پس‌زمینه', icon: Palette },
                { id: 'templates', label: 'قالب و تیتر', icon: Sticker },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStudioTab(t.id as typeof studioTab)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                      studioTab === t.id
                        ? 'bg-white dark:bg-[#1E2436] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {studioTab === 'text' && selectedLayer && (
              <div className="space-y-4 pt-1">
                <div className="flex gap-2 items-start">
                  <textarea
                    rows={2}
                    dir="auto"
                    value={selectedLayer.text}
                    onChange={(e) => updateSelected({ text: e.target.value })}
                    className="flex-1 rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] p-3 text-sm resize-none focus:outline-none focus:border-[#FF3E6C]"
                    placeholder="متن خود را بنویسید..."
                  />
                  {layers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const rest = layers.filter((l) => l.id !== selectedLayer.id);
                        setLayers(rest);
                        setSelectedId(rest[0]?.id || '');
                      }}
                      className="p-3 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="حذف لایه"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Color swatches & Alignment */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateSelected({ color: c })}
                        style={{ backgroundColor: c }}
                        className={`w-6 h-6 rounded-full border cursor-pointer transition ${
                          selectedLayer.color === c
                            ? 'ring-2 ring-[#FF3E6C] ring-offset-2 ring-offset-[#141824]'
                            : 'border-white/20'
                        }`}
                        aria-label={`رنگ ${c}`}
                      />
                    ))}
                    <input
                      type="color"
                      value={selectedLayer.color}
                      onChange={(e) => updateSelected({ color: e.target.value })}
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                      title="رنگ دلخواه"
                    />
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/5">
                    {(
                      [
                        { a: 'right', Icon: AlignRight },
                        { a: 'center', Icon: AlignCenter },
                        { a: 'left', Icon: AlignLeft },
                      ] as const
                    ).map(({ a, Icon }) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => updateSelected({ align: a })}
                        className={`p-2 rounded-lg cursor-pointer ${
                          selectedLayer.align === a
                            ? 'bg-[#FF3E6C] text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sliders grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>اندازه فونت</span>
                      <span className="tabular-nums">{selectedLayer.fontSize}</span>
                    </span>
                    <input
                      type="range"
                      min={20}
                      max={130}
                      value={selectedLayer.fontSize}
                      onChange={(e) => updateSelected({ fontSize: Number(e.target.value) })}
                      className="w-full accent-[#FF3E6C]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>هایلایت پشت متن</span>
                      <span className="tabular-nums">{Math.round(selectedLayer.bgOpacity * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(selectedLayer.bgOpacity * 100)}
                      onChange={(e) => updateSelected({ bgOpacity: Number(e.target.value) / 100 })}
                      className="w-full accent-[#FF3E6C]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>حاشیه (Stroke)</span>
                      <span className="tabular-nums">{selectedLayer.strokeWidth}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      value={selectedLayer.strokeWidth}
                      onChange={(e) => updateSelected({ strokeWidth: Number(e.target.value) })}
                      className="w-full accent-[#FF3E6C]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>سایه متن</span>
                      <span className="tabular-nums">{selectedLayer.shadowBlur}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={selectedLayer.shadowBlur}
                      onChange={(e) => updateSelected({ shadowBlur: Number(e.target.value) })}
                      className="w-full accent-[#FF3E6C]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>چرخش</span>
                      <span className="tabular-nums">{selectedLayer.rotation}°</span>
                    </span>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      value={selectedLayer.rotation}
                      onChange={(e) => updateSelected({ rotation: Number(e.target.value) })}
                      className="w-full accent-[#FF3E6C]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>فاصله خطوط</span>
                      <span className="tabular-nums">{selectedLayer.lineHeight}</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={2.2}
                      step={0.05}
                      value={selectedLayer.lineHeight}
                      onChange={(e) => updateSelected({ lineHeight: Number(e.target.value) })}
                      className="w-full accent-[#FF3E6C]"
                    />
                  </label>
                </div>

                {/* Highlight & Gradient toggles */}
                <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedLayer.useGradient}
                      onChange={(e) => updateSelected({ useGradient: e.target.checked })}
                      className="accent-[#FF3E6C]"
                    />
                    <span>گرادیانت دو رنگ متن</span>
                  </label>
                  {selectedLayer.useGradient && (
                    <input
                      type="color"
                      value={selectedLayer.gradientTo}
                      onChange={(e) => updateSelected({ gradientTo: e.target.value })}
                      className="w-6 h-6 rounded cursor-pointer"
                    />
                  )}

                  <span className="text-slate-500 dark:text-slate-400">رنگ کادر پشت متن:</span>
                  <input
                    type="color"
                    value={selectedLayer.bgColor}
                    onChange={(e) =>
                      updateSelected({
                        bgColor: e.target.value,
                        bgOpacity: selectedLayer.bgOpacity === 0 ? 0.85 : selectedLayer.bgOpacity,
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />

                  <button
                    type="button"
                    onClick={() => updateSelected({ x: 0.5 })}
                    className="px-2.5 py-1 rounded-lg border border-black/10 dark:border-white/15 cursor-pointer"
                  >
                    وسط‌چین افقی
                  </button>
                </div>
              </div>
            )}

            {studioTab === 'fonts' && selectedLayer && (
              <div className="space-y-3 pt-1">
                <label className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl border border-dashed border-[#FF3E6C]/50 bg-[#FF3E6C]/5 text-xs font-semibold text-[#FF3E6C] cursor-pointer hover:bg-[#FF3E6C]/10 transition">
                  <Upload className="w-4 h-4" />
                  <span>افزودن فونت اختصاصی از گوشی (TTF / OTF / WOFF2)</span>
                  <input
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    onChange={(e) => void handleCustomFontUpload(e)}
                    className="hidden"
                  />
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[280px] overflow-y-auto pr-1">
                  {fonts.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updateSelected({ fontFamily: f.family })}
                      className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                        selectedLayer.fontFamily === f.family
                          ? 'border-[#FF3E6C] bg-[#FF3E6C]/12'
                          : 'border-black/10 dark:border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{f.label}</div>
                      <div
                        style={{ fontFamily: `"${f.family}", Vazirmatn` }}
                        className="text-base mt-1 truncate"
                      >
                        {f.preview}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {studioTab === 'bg' && (
              <div className="space-y-3 pt-1">
                <label className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl border border-dashed border-[#7B42F6]/50 bg-[#7B42F6]/10 text-xs font-semibold text-[#7B42F6] dark:text-purple-300 cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  <span>انتخاب عکس پس‌زمینه از گالری گوشی</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCustomBgUpload}
                    className="hidden"
                  />
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {BG_PRESETS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => {
                        setBgPresetId(bg.id);
                        setCustomBgUrl(null);
                      }}
                      className={`rounded-xl overflow-hidden border text-center cursor-pointer transition ${
                        !customBgUrl && bgPresetId === bg.id
                          ? 'border-[#FF3E6C] ring-2 ring-[#FF3E6C]/40'
                          : 'border-black/10 dark:border-white/10'
                      }`}
                    >
                      <div
                        className="h-14 w-full bg-cover bg-center"
                        style={
                          bg.kind === 'image'
                            ? { backgroundImage: `url(${bg.src})` }
                            : bg.kind === 'gradient' && bg.colors
                              ? { background: `linear-gradient(135deg, ${bg.colors[0]}, ${bg.colors[1]})` }
                              : { backgroundColor: bg.solid }
                        }
                      />
                      <div className="text-[11px] py-1 px-1 truncate">{bg.label}</div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>تاری پس‌زمینه (Blur)</span>
                      <span className="tabular-nums">{bgBlur}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={15}
                      value={bgBlur}
                      onChange={(e) => setBgBlur(Number(e.target.value))}
                      className="w-full accent-[#FF3E6C]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>تیرگی خوانایی متن</span>
                      <span className="tabular-nums">{Math.round(bgScrim * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={75}
                      value={Math.round(bgScrim * 100)}
                      onChange={(e) => setBgScrim(Number(e.target.value) / 100)}
                      className="w-full accent-[#FF3E6C]"
                    />
                  </label>
                </div>
              </div>
            )}

            {studioTab === 'templates' && (
              <div className="space-y-4 pt-1">
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    قالب‌های آماده استوری و کاور ریلز
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => applyTemplate('sale')}
                      className="p-3 rounded-xl border border-black/10 dark:border-white/10 text-right text-xs font-semibold hover:border-[#FF3E6C] cursor-pointer"
                    >
                      قالب فروش و تخفیف فوری
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTemplate('reel_cover')}
                      className="p-3 rounded-xl border border-black/10 dark:border-white/10 text-right text-xs font-semibold hover:border-[#FF3E6C] cursor-pointer"
                    >
                      کاور ریلز آموزشی (با کادر وسط)
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTemplate('quote')}
                      className="p-3 rounded-xl border border-black/10 dark:border-white/10 text-right text-xs font-semibold hover:border-[#FF3E6C] cursor-pointer"
                    >
                      نقل‌قول مینیمال نستعلیق
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTemplate('qa')}
                      className="p-3 rounded-xl border border-black/10 dark:border-white/10 text-right text-xs font-semibold hover:border-[#FF3E6C] cursor-pointer"
                    >
                      استوری تعاملی پرسش و پاسخ
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    افزودن تیتر و برچسب آماده
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {TITLE_BADGES.map((badge) => (
                      <button
                        key={badge}
                        type="button"
                        onClick={() => {
                          const nl = createLayer({
                            text: badge,
                            y: 0.72,
                            fontFamily: 'Vazirmatn',
                            fontSize: 34,
                            bgColor: '#FF3E6C',
                            bgOpacity: 0.92,
                            shadowBlur: 0,
                          });
                          setLayers((p) => [...p, nl]);
                          setSelectedId(nl.id);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-black/10 dark:border-white/15 text-xs font-medium hover:border-[#FF3E6C] cursor-pointer"
                      >
                        + {badge}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Schedule to 5-Story Queue */}
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141824] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <CalendarClock className="w-4 h-4 text-[#FF3E6C]" />
                <span>زمان‌بندی انتشار در صف امروز</span>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {scheduledCountToday} از ۵ اسلات امروز
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={storyTitle}
                onChange={(e) => setStoryTitle(e.target.value)}
                placeholder="عنوان استوری برای یادآور"
                className="rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className="rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs tabular-nums"
              />
              <input
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                className="rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.04] px-3 py-2 text-xs tabular-nums"
              />
            </div>

            <button
              type="button"
              disabled={savingSchedule || scheduledCountToday >= 5}
              onClick={() => void handleScheduleStory()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF3E6C] disabled:opacity-50 text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer"
            >
              {savingSchedule
                ? 'در حال ذخیره در صف...'
                : scheduledCountToday >= 5
                  ? 'ظرفیت ۵ استوری امروز تکمیل است'
                  : 'ذخیره در صف ۵ استوری و فعال‌سازی یادآور ساعت انتشار'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
