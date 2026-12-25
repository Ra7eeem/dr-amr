'use client';

import React from 'react';
import { DrawingCanvasOverlay } from './drawing-canvas-overlay';
import { DrawingSnapshot } from '../types/ent-examination.types';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { Check } from 'lucide-react';

interface BodyExaminationDiagramProps {
  drawing?: string;
  onSaveDrawing?: (dataUrl: string) => void;
  drawingHistory?: DrawingSnapshot[];
  onAddSnapshot?: (snapshot: DrawingSnapshot) => void;
  markedKidneys?: { rt?: boolean; lt?: boolean };
  onToggleKidney?: (side: 'rt' | 'lt') => void;
  readOnly?: boolean;
}

/**
 * خريطة الجسم التشريحية الواقعية للفحص الإكلينيكي (رأس، صدر، بطن، أطراف، وعلامتا الكلى اليمنى واليسرى)
 * تتيح للطبيب الرسم والتأشير الحر بالقلم أو تحديد علامة الكلى بنقرة واحدة
 */
export function BodyExaminationDiagram({
  drawing,
  onSaveDrawing,
  drawingHistory = [],
  onAddSnapshot,
  markedKidneys = {},
  onToggleKidney,
  readOnly = false,
}: BodyExaminationDiagramProps) {
  const { dir, tr } = useAppLocale();
  const rtMarked = Boolean(markedKidneys?.rt);
  const ltMarked = Boolean(markedKidneys?.lt);

  return (
    <div
      dir={dir}
      className="flex flex-col items-center justify-between w-full h-full p-2.5 bg-white border border-slate-200/90 rounded-2xl shadow-2xs select-none print:border-none print:shadow-none print:p-0 print:bg-transparent"
    >
      <div className="flex items-center justify-between w-full px-1 mb-1 print:hidden">
        <span className="text-[11px] font-black text-[#074C3A] tracking-tight">
          {tr('خريطة الفحص التشريحي', 'Anatomical Exam Map')}
        </span>
        <span className="text-[10px] font-bold text-slate-400">
          {tr('ارسم بالقلم ✍️', 'Draw ✍️')}
        </span>
      </div>

      <DrawingCanvasOverlay
        initialDrawing={drawing}
        onSaveDrawing={onSaveDrawing}
        drawingHistory={drawingHistory}
        onAddSnapshot={onAddSnapshot}
        width={248}
        height={372}
        readOnly={readOnly}
      >
        <div
          dir="ltr"
          className="relative w-full h-full flex items-center justify-center bg-white rounded-xl overflow-hidden"
        >
          {/* صورة تشريحية طبية واقعية للجسم والكليتين (نسبة 2:3 مطابقة تماماً) */}
          <img
            src="/images/body-exam-anatomy.jpg"
            alt={tr('رسم تشريحي واقعي للجسم البشري والكليتين', 'Realistic human body and kidneys anatomical diagram')}
            draggable={false}
            className="w-full h-full object-contain pointer-events-none select-none"
          />

          {/* طبقة العلامات الاتجاهية وتحديد الكلى اليمنى واليسرى فوق الرسم */}
          <svg
            viewBox="0 0 248 372"
            className="absolute inset-0 w-full h-full pointer-events-none"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* اتجاه المريض التشريحي */}
            <rect x="8" y="8" width="24" height="16" rx="5" fill="rgba(241,245,249,0.92)" stroke="#CBD5E1" strokeWidth="0.9" />
            <text x="20" y="19.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155" fontFamily="sans-serif">
              Rt
            </text>

            <rect x="216" y="8" width="24" height="16" rx="5" fill="rgba(241,245,249,0.92)" stroke="#CBD5E1" strokeWidth="0.9" />
            <text x="228" y="19.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155" fontFamily="sans-serif">
              Lt
            </text>

            {/* علامة الكلى اليمنى (موضع تشريحي على يسار الصورة) */}
            {rtMarked && (
              <g>
                <circle
                  cx="109"
                  cy="150"
                  r="15"
                  fill="rgba(220, 38, 38, 0.16)"
                  stroke="#DC2626"
                  strokeWidth="2"
                  strokeDasharray="3 2"
                />
                <circle cx="109" cy="150" r="7.5" fill="#DC2626" />
                <text
                  x="109"
                  y="153.5"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="900"
                  fill="#FFFFFF"
                >
                  ✓
                </text>
              </g>
            )}

            {/* علامة الكلى اليسرى (موضع تشريحي على يمين الصورة) */}
            {ltMarked && (
              <g>
                <circle
                  cx="139"
                  cy="147"
                  r="15"
                  fill="rgba(220, 38, 38, 0.16)"
                  stroke="#DC2626"
                  strokeWidth="2"
                  strokeDasharray="3 2"
                />
                <circle cx="139" cy="147" r="7.5" fill="#DC2626" />
                <text
                  x="139"
                  y="150.5"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="900"
                  fill="#FFFFFF"
                >
                  ✓
                </text>
              </g>
            )}
          </svg>
        </div>
      </DrawingCanvasOverlay>

      {/* أزرار التأشير السريع على علامة الكلى اليمنى واليسرى */}
      {!readOnly ? (
        <div className="grid grid-cols-2 gap-1.5 mt-2 w-full print:hidden">
          <button
            type="button"
            onClick={() => onToggleKidney?.('rt')}
            className={`px-2 py-1.5 rounded-xl text-[10.5px] font-black border transition-all inline-flex items-center justify-center gap-1 cursor-pointer ${
              rtMarked
                ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-rose-300 hover:bg-rose-50/60'
            }`}
            title={tr('تحديد / إلغاء تحديد علامة الكلى اليمنى', 'Mark / unmark Right Kidney')}
          >
            {rtMarked && <Check className="w-3 h-3 stroke-[3]" />}
            <span>{tr('الكلى اليمنى (Rt)', 'Rt Kidney')}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleKidney?.('lt')}
            className={`px-2 py-1.5 rounded-xl text-[10.5px] font-black border transition-all inline-flex items-center justify-center gap-1 cursor-pointer ${
              ltMarked
                ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-rose-300 hover:bg-rose-50/60'
            }`}
            title={tr('تحديد / إلغاء تحديد علامة الكلى اليسرى', 'Mark / unmark Left Kidney')}
          >
            {ltMarked && <Check className="w-3 h-3 stroke-[3]" />}
            <span>{tr('الكلى اليسرى (Lt)', 'Lt Kidney')}</span>
          </button>
        </div>
      ) : (rtMarked || ltMarked) ? (
        <div className="mt-1 text-[10px] font-black text-rose-800">
          {tr('تأشير الكلى:', 'Marked Kidneys:')}{' '}
          {[rtMarked ? tr('اليمنى (Rt)', 'Rt') : '', ltMarked ? tr('اليسرى (Lt)', 'Lt') : '']
            .filter(Boolean)
            .join(' + ')}
        </div>
      ) : null}
    </div>
  );
}
