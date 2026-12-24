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
 * خريطة الجسم التفاعلية للفحص الإكلينيكي (رأس، صدر، بطن، ذراعان، ساقان، وعلامتا الكلى اليمنى واليسرى)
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
      className="flex flex-col items-center justify-start p-2 bg-slate-50/70 border border-slate-200 rounded-2xl select-none print:border-none print:p-0 print:bg-transparent"
    >
      <span className="text-[11px] font-black text-[#074C3A] tracking-tight mb-1 text-center print:hidden">
        {tr(
          'خريطة الجسم والفحص (علّم بالقلم ✍️ أو الكلى)',
          'Body Exam Map (Draw ✍️ or Mark Kidneys)'
        )}
      </span>

      <DrawingCanvasOverlay
        initialDrawing={drawing}
        onSaveDrawing={onSaveDrawing}
        drawingHistory={drawingHistory}
        onAddSnapshot={onAddSnapshot}
        width={236}
        height={332}
        readOnly={readOnly}
      >
        <div
          dir="ltr"
          className="relative w-full h-full flex items-center justify-center bg-white/80 rounded-xl print:bg-white"
        >
          <svg
            viewBox="0 0 240 340"
            className="w-full h-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label={tr('رسم تشريحي للجسم البشري والكليتين', 'Human body and kidneys anatomical diagram')}
          >
            {/* اتجاه المريض التشريحي */}
            <text x="16" y="22" fontSize="10.5" fontWeight="800" fill="#475569" fontFamily="sans-serif">
              Rt
            </text>
            <text x="210" y="22" fontSize="10.5" fontWeight="800" fill="#475569" fontFamily="sans-serif">
              Lt
            </text>

            {/* الرأس والرقبة */}
            <ellipse
              cx="120"
              cy="34"
              rx="20"
              ry="24"
              fill="#F8FAFC"
              stroke="#334155"
              strokeWidth="2"
            />
            <path
              d="M110 56 L110 70 L130 70 L130 56"
              fill="#F8FAFC"
              stroke="#334155"
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* الجذع والأطراف (الصدر، البطن، الذراعين، الساقين) */}
            <path
              d="
                M110 70
                C96 71, 76 74, 68 84
                L44 134
                L30 184
                C27 191, 31 198, 37 198
                C42 198, 46 193, 48 186
                L63 142
                L75 112
                L77 166
                L75 210
                L77 272
                L74 322
                C74 330, 81 334, 88 334
                C95 334, 100 329, 100 322
                L104 268
                L111 224
                C114 218, 126 218, 129 224
                L136 268
                L140 322
                C140 329, 145 334, 152 334
                C159 334, 166 330, 166 322
                L163 272
                L165 210
                L163 166
                L165 112
                L177 142
                L192 186
                C194 193, 198 198, 203 198
                C209 198, 213 191, 210 184
                L196 134
                L172 84
                C164 74, 144 71, 130 70
                Z
              "
              fill="#F8FAFC"
              stroke="#334155"
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* خطوط إرشادية خفيفة للصدر والقلب */}
            <path
              d="M90 88 C90 110, 92 128, 120 130 C148 128, 150 110, 150 88"
              stroke="#94A3B8"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
            <path
              d="M120 74 L120 205"
              stroke="#CBD5E1"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1="78"
              y1="136"
              x2="162"
              y2="136"
              stroke="#CBD5E1"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1="78"
              y1="176"
              x2="162"
              y2="176"
              stroke="#CBD5E1"
              strokeWidth="1"
              strokeDasharray="3 3"
            />

            {/* علامة الكلى اليمنى (موضع تشريحي على جانب Rt) */}
            <g>
              {rtMarked && (
                <circle
                  cx="96"
                  cy="158"
                  r="14"
                  fill="rgba(220, 38, 38, 0.14)"
                  stroke="#DC2626"
                  strokeWidth="1.5"
                  strokeDasharray="2.5 2"
                />
              )}
              <path
                d="M98 148 C90 147, 86 153, 87 160 C88 166, 94 169, 99 167 C102 165, 101 162, 99 160 C97 158, 97 156, 99 154 C101 152, 101 149, 98 148 Z"
                fill={rtMarked ? '#FCA5A5' : '#E0F2FE'}
                stroke={rtMarked ? '#DC2626' : '#0284C7'}
                strokeWidth={rtMarked ? '2.2' : '1.4'}
              />
              {rtMarked && (
                <text x="93" y="161" fontSize="9" fontWeight="900" fill="#991B1B">
                  ✓
                </text>
              )}
            </g>

            {/* علامة الكلى اليسرى (موضع تشريحي على جانب Lt) */}
            <g>
              {ltMarked && (
                <circle
                  cx="144"
                  cy="154"
                  r="14"
                  fill="rgba(220, 38, 38, 0.14)"
                  stroke="#DC2626"
                  strokeWidth="1.5"
                  strokeDasharray="2.5 2"
                />
              )}
              <path
                d="M142 144 C150 143, 154 149, 153 156 C152 162, 146 165, 141 163 C138 161, 139 158, 141 156 C143 154, 143 152, 141 150 C139 148, 139 145, 142 144 Z"
                fill={ltMarked ? '#FCA5A5' : '#E0F2FE'}
                stroke={ltMarked ? '#DC2626' : '#0284C7'}
                strokeWidth={ltMarked ? '2.2' : '1.4'}
              />
              {ltMarked && (
                <text x="140" y="157" fontSize="9" fontWeight="900" fill="#991B1B">
                  ✓
                </text>
              )}
            </g>

            {/* تسميات المناطق التشريحية بلطف */}
            <text x="120" y="106" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#64748B">
              Chest
            </text>
            <text x="120" y="164" textAnchor="middle" fontSize="8" fontWeight="700" fill="#64748B">
              Abd
            </text>
            <text x="89" y="280" textAnchor="middle" fontSize="8" fontWeight="700" fill="#94A3B8">
              Rt
            </text>
            <text x="151" y="280" textAnchor="middle" fontSize="8" fontWeight="700" fill="#94A3B8">
              Lt
            </text>
          </svg>
        </div>
      </DrawingCanvasOverlay>

      {/* أزرار التأشير السريع على علامة الكلى اليمنى واليسرى */}
      {!readOnly ? (
        <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2 w-full print:hidden">
          <button
            type="button"
            onClick={() => onToggleKidney?.('rt')}
            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black border transition-all inline-flex items-center gap-1 cursor-pointer ${
              rtMarked
                ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300'
            }`}
            title={tr('تحديد / إلغاء تحديد علامة الكلى اليمنى', 'Mark / unmark Right Kidney')}
          >
            {rtMarked && <Check className="w-3 h-3 stroke-[3]" />}
            <span>{tr('الكلى اليمنى (Rt)', 'Rt Kidney')}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleKidney?.('lt')}
            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black border transition-all inline-flex items-center gap-1 cursor-pointer ${
              ltMarked
                ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300'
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
