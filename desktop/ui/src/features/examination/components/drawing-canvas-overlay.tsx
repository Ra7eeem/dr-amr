'use client';

import React, { useRef, useState, useEffect } from 'react';
import {
  Pen,
  Eraser,
  RotateCcw,
  Trash2,
  Plus,
  Eye,
  History,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { DrawingSnapshot } from '../types/ent-examination.types';

interface DrawingCanvasOverlayProps {
  initialDrawing?: string;
  onSaveDrawing?: (dataUrl: string) => void;
  drawingHistory?: DrawingSnapshot[];
  onAddSnapshot?: (snapshot: DrawingSnapshot) => void;
  width?: number;
  height?: number;
  readOnly?: boolean;
  children: React.ReactNode; // الخلفية التشريحية (صورة حقيقية أو SVG)
  title?: string;
}

export function DrawingCanvasOverlay({
  initialDrawing,
  onSaveDrawing,
  drawingHistory = [],
  onAddSnapshot,
  width = 240,
  height = 140,
  readOnly = false,
  children,
  title,
}: DrawingCanvasOverlayProps) {
  const { dir, tr } = useAppLocale();
  const penColors = [
    { id: 'green', value: '#16A34A', label: tr('أخضر', 'Green') },
    { id: 'red', value: '#DC2626', label: tr('أحمر', 'Red') },
    { id: 'blue', value: '#2563EB', label: tr('أزرق', 'Blue') },
  ];

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [activeTool, setActiveTool] = useState<'pen' | 'eraser'>('pen');
  const [selectedColor, setSelectedColor] = useState<string>('#16A34A'); // أخضر افتراضي
  const [lineWidth, setLineWidth] = useState<number>(2.5);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [history, setHistory] = useState<ImageData[]>([]);

  // عرض رسمة سابقة من الأرشيف (null = الرسم الحالي النشط)
  const [viewingSnapshotId, setViewingSnapshotId] = useState<string | null>(null);

  const activeSnapshot = viewingSnapshotId
    ? drawingHistory.find((s) => s.id === viewingSnapshotId)
    : null;

  // تحميل الرسمة المحفوظة سابقاً
  useEffect(() => {
    if (viewingSnapshotId) return; // لا نكتب فوق الكانفاس إذا كنا نشاهد أرشيف
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (initialDrawing) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setHasDrawn(true);
      };
      img.src = initialDrawing;
    } else {
      setHasDrawn(false);
    }
  }, [initialDrawing, viewingSnapshotId]);

  // إحداثيات القلم الدقيقة نسبة إلى الكانفاس
  const getCoordinates = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  // بدء الرسم
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly || viewingSnapshotId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // حفظ الحالة في الـ history للتراجع
    try {
      const currentState = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setHistory((prev) => [...prev.slice(-10), currentState]);
    } catch (err) {
      // ignore
    }

    canvas.setPointerCapture(e.pointerId);
    setIsDrawing(true);

    const { x, y } = getCoordinates(e);

    ctx.beginPath();
    ctx.moveTo(x, y);

    if (activeTool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = lineWidth * 4;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = selectedColor;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
  };

  // حركة القلم أثناء الرسم
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || readOnly || viewingSnapshotId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawn(true);
  };

  // إنهاء خطوة الرسم وحفظ الصورة
  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || readOnly || viewingSnapshotId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.closePath();
    setIsDrawing(false);

    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (err) {
      // ignore
    }

    // تصدير الرسمة الشفافة كـ dataURL
    const dataUrl = canvas.toDataURL('image/png');
    onSaveDrawing?.(dataUrl);
  };

  // التراجع عن آخر خطوة
  const handleUndo = () => {
    if (history.length === 0 || readOnly || viewingSnapshotId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previousState = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    ctx.putImageData(previousState, 0, 0);

    const dataUrl = canvas.toDataURL('image/png');
    onSaveDrawing?.(dataUrl);
  };

  // مسح الرسم بالكامل
  const handleClear = () => {
    if (readOnly || viewingSnapshotId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // حفظ في history قبل المسح
    const currentState = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((prev) => [...prev.slice(-10), currentState]);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    onSaveDrawing?.('');
  };

  // أرشفة الرسمة الحالية (إن وُجدت) وفتح صورة جديدة فارغة تماماً بدون أي رسم
  const handleCreateNewSnapshot = () => {
    const canvas = canvasRef.current;
    const currentDrawing = canvas ? canvas.toDataURL('image/png') : initialDrawing || '';
    const today = new Date().toISOString().slice(0, 10);

    if (hasDrawn || initialDrawing) {
      const newSnapshot: DrawingSnapshot = {
        id: 'snap_' + Date.now(),
        date: today,
        drawing: currentDrawing,
        label: tr(`زيارة ${today}`, `Visit ${today}`),
      };
      onAddSnapshot?.(newSnapshot);
    }

    // مسح الكانفاس بالكامل لفتح الصورة نظيفة بدون أي رسم
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHistory([]);
    setHasDrawn(false);
    setViewingSnapshotId(null);
    onSaveDrawing?.('');
    toast.success(tr('تم فتح صورة جديدة نظيفة بدون أي رسم', 'Opened a clean new diagram'));
  };

  return (
    <div
      ref={containerRef}
      dir={dir}
      className="flex flex-col items-center justify-center select-none w-full"
    >
      {/* شريط تاريخ الزيارات والرسومات السابقة إن وجدت */}
      {(!readOnly || drawingHistory.length > 0) && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 mb-2 w-full print:hidden">
          {/* زر العودة للرسم الحالي النشط */}
          <button
            type="button"
            onClick={() => setViewingSnapshotId(null)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
              viewingSnapshotId === null
                ? 'bg-[#0B7B5E] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Pen className="w-3 h-3" />
            <span>{tr('الرسم الحالي (نشط)', 'Current Drawing (Active)')}</span>
          </button>

          {/* أزرار الرسومات السابقة المحفوظة للمريض بتواريخ الزيارات */}
          {drawingHistory.map((snap, idx) => (
            <button
              key={snap.id || idx}
              type="button"
              onClick={() => setViewingSnapshotId(snap.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                viewingSnapshotId === snap.id
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title={tr(`معاينة رسمة زيارة ${snap.date}`, `Preview visit drawing ${snap.date}`)}
            >
              <Eye className="w-3 h-3" />
              <span>{snap.label || tr(`رسمة ${snap.date}`, `Drawing ${snap.date}`)}</span>
            </button>
          ))}

          {/* خيار إضافة رسمة جديدة لهذه الزيارة وحفظ السابقة */}
          {!readOnly && onAddSnapshot && (
            <button
              type="button"
              onClick={handleCreateNewSnapshot}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-all flex items-center gap-1 cursor-pointer"
              title={tr(
                'حفظ نسخة من الرسمة الحالية بتاريخ اليوم وبدء رسمة جديدة لهذه الزيارة',
                'Archive current drawing for today and start a fresh drawing for this visit'
              )}
            >
              <Plus className="w-3 h-3" />
              <span>{tr('إضافة رسمة جديدة لهذه الزيارة', 'Add new drawing for this visit')}</span>
            </button>
          )}
        </div>
      )}

      {/* تنبيه معاينة رسمة قديمة */}
      {activeSnapshot && (
        <div className="mb-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[11px] font-bold flex items-center gap-1.5 print:hidden animate-in fade-in-50">
          <History className="w-3.5 h-3.5 text-amber-600" />
          <span>
            {tr(
              `أنت تشاهد الآن رسمة محفوظة بتاريخ: ${activeSnapshot.date}`,
              `Viewing archived drawing from: ${activeSnapshot.date}`
            )}
          </span>
          <button
            type="button"
            onClick={() => setViewingSnapshotId(null)}
            className="text-[#0B7B5E] underline text-[11px] ms-2 cursor-pointer font-bold"
          >
            {tr('(العودة للرسم الحالي)', '(Back to current drawing)')}
          </button>
        </div>
      )}

      {title && (
        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-tight mb-1 print:hidden">
          {title}
        </span>
      )}

      {/* الحاوية: الخلفية التشريحية وتحتها كانفاس الرسم التفاعلي مطابقة للأصل */}
      <div
        className="relative group border border-transparent hover:border-[#D0E5DC]/60 rounded-2xl overflow-hidden bg-transparent transition-all print:border-none print:shadow-none max-w-full print:max-w-full"
        style={{ width: `${width}px`, height: `${height}px` }}
      >
        {/* الطبقة 1: الرسم التشريحي الأساسي (صورة حقيقية أو SVG) */}
        <div className="absolute inset-0 w-full h-full flex items-center justify-center pointer-events-none z-0">
          {children}
        </div>

        {/* الطبقة 2: كانفاس الرسم الشفاف التفاعلي للطبيب أو لقطة الأرشيف */}
        {activeSnapshot ? (
          activeSnapshot.drawing && (
            <img
              src={activeSnapshot.drawing}
              alt="Historical Drawing"
              className="absolute inset-0 w-full h-full object-contain pointer-events-none z-10"
            />
          )
        ) : !readOnly ? (
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="absolute inset-0 w-full h-full z-10 touch-none cursor-crosshair"
            title={tr(
              'انقر واسحب للرسم وتحديد مكان الإصابة أو التثقب بالقلم',
              'Click and drag to draw and mark findings with the pen'
            )}
          />
        ) : (
          initialDrawing && (
            <img
              src={initialDrawing}
              alt="Doctor Drawing"
              className="absolute inset-0 w-full h-full object-contain pointer-events-none z-10"
            />
          )
        )}
      </div>

      {/* شريط أدوات الرسم (يُخفى تماماً عند الطباعة أو أثناء معاينة رسمة تاريخية) */}
      {!readOnly && !activeSnapshot && (
        <div
          className="flex items-center justify-between gap-1 mt-1.5 p-1 bg-slate-50 border border-slate-200 rounded-xl w-full text-[10px] print:hidden shadow-2xs"
          style={{ maxWidth: `${width}px` }}
        >
          {/* اختيار القلم والممحاة */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setActiveTool('pen')}
              className={`p-1 rounded-lg transition-all cursor-pointer ${
                activeTool === 'pen'
                  ? 'bg-[#0B7B5E] text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
              title={tr('قلم للكتابة والتأشير', 'Pen tool')}
            >
              <Pen className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTool('eraser')}
              className={`p-1 rounded-lg transition-all cursor-pointer ${
                activeTool === 'eraser'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
              title={tr('ممحاة لمسح الشخبطة فقط', 'Eraser tool')}
            >
              <Eraser className="w-3 h-3" />
            </button>
          </div>

          {/* ألوان القلم */}
          {activeTool === 'pen' && (
            <div className="flex items-center gap-1.5 px-1.5 border-x border-slate-200">
              {penColors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedColor(c.value)}
                  style={{ backgroundColor: c.value }}
                  className={`w-4 h-4 rounded-full transition-transform cursor-pointer shadow-2xs ${
                    selectedColor === c.value
                      ? 'ring-2 ring-offset-1 ring-slate-800 scale-125'
                      : 'opacity-80 hover:opacity-100 hover:scale-110'
                  }`}
                  title={c.label}
                />
              ))}
            </div>
          )}

          {/* تراجع ومسح الكل */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
              title={tr('تراجع عن آخر خطوة', 'Undo last stroke')}
            >
              <RotateCcw className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={handleClear}
              disabled={!hasDrawn && !initialDrawing}
              className="p-1 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
              title={tr('مسح رسمة القلم بالكامل', 'Clear all pen strokes')}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
