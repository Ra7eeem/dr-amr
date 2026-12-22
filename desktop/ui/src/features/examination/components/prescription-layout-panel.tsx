'use client';

import React, { useState } from 'react';
import { RotateCcw, Save, Clock, ChevronDown, ChevronUp, Move, SlidersHorizontal } from 'lucide-react';
import { RxLayout, DEFAULT_RX_LAYOUT } from '../hooks/use-prescription-layout';
import { useAppLocale } from '@/shared/hooks/use-app-locale';

interface FieldDef {
  key: keyof RxLayout;
  labelAr: string;
  labelEn: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

const FIELD_GROUPS: { groupAr: string; groupEn: string; fields: FieldDef[] }[] = [
  {
    groupAr: 'سطر البيانات (اسم / سن / تاريخ / كود)',
    groupEn: 'Data Row (Name / Age / Date / Code)',
    fields: [
      { key: 'nameTop', labelAr: 'ارتفاع السطر', labelEn: 'Row top', unit: 'cm', min: 0, max: 15, step: 0.05 },
      { key: 'nameRight', labelAr: 'الاسم — من اليمين', labelEn: 'Name — right', unit: 'cm', min: 0, max: 10, step: 0.05 },
      { key: 'nameMaxWidth', labelAr: 'الاسم — عرض أقصى', labelEn: 'Name — max width', unit: 'cm', min: 1, max: 10, step: 0.05 },
      { key: 'ageLeft', labelAr: 'السن — من اليسار', labelEn: 'Age — left', unit: 'cm', min: 0, max: 16, step: 0.05 },
      { key: 'codeLeft', labelAr: 'الكود — من اليسار', labelEn: 'Code — left', unit: 'cm', min: 0, max: 10, step: 0.05 },
      { key: 'dateYearLeft', labelAr: 'السنة — من اليسار', labelEn: 'Year — left', unit: 'cm', min: 0, max: 16, step: 0.05 },
      { key: 'dateMonthLeft', labelAr: 'الشهر — من اليسار', labelEn: 'Month — left', unit: 'cm', min: 0, max: 16, step: 0.05 },
      { key: 'dateDayLeft', labelAr: 'اليوم — من اليسار', labelEn: 'Day — left', unit: 'cm', min: 0, max: 16, step: 0.05 },
    ],
  },
  {
    groupAr: 'التشخيص',
    groupEn: 'Diagnosis',
    fields: [
      { key: 'diagTop', labelAr: 'ارتفاع من الأعلى', labelEn: 'Top', unit: 'cm', min: 0, max: 15, step: 0.05 },
      { key: 'diagLeft', labelAr: 'من اليسار', labelEn: 'Left', unit: 'cm', min: 0, max: 16, step: 0.05 },
    ],
  },
  {
    groupAr: 'الأدوية',
    groupEn: 'Medications',
    fields: [
      { key: 'drugPaddingLeft', labelAr: 'هامش أيسر', labelEn: 'Left padding', unit: 'cm', min: 0, max: 10, step: 0.05 },
      { key: 'drugPaddingRight', labelAr: 'هامش أيمن داخلي', labelEn: 'Inner right padding', unit: 'cm', min: 0, max: 5, step: 0.05 },
      { key: 'drugFontSize', labelAr: 'حجم خط اسم الدواء', labelEn: 'Drug name font size', unit: 'px', min: 8, max: 24, step: 1 },
    ],
  },
  {
    groupAr: 'الخطوط',
    groupEn: 'Font Sizes',
    fields: [
      { key: 'nameFontSize', labelAr: 'خط الاسم', labelEn: 'Name font', unit: 'px', min: 8, max: 20, step: 0.5 },
      { key: 'ageFontSize', labelAr: 'خط السن', labelEn: 'Age font', unit: 'px', min: 8, max: 20, step: 0.5 },
      { key: 'dateFontSize', labelAr: 'خط التاريخ', labelEn: 'Date font', unit: 'px', min: 8, max: 20, step: 0.5 },
      { key: 'codeFontSize', labelAr: 'خط الكود', labelEn: 'Code font', unit: 'px', min: 8, max: 20, step: 0.5 },
      { key: 'diagFontSize', labelAr: 'خط التشخيص', labelEn: 'Diagnosis font', unit: 'px', min: 8, max: 20, step: 0.5 },
    ],
  },
];

interface PrescriptionLayoutPanelProps {
  layout: RxLayout;
  isUsingTemp: boolean;
  onFieldChange: (key: keyof RxLayout, value: number) => void;
  onSavePersistent: () => void;
  onStartOneTime: () => void;
  onCancelOneTime: () => void;
  onPromoteToPersistent: () => void;
  onResetDefaults: () => void;
  onPrintNow?: () => void;
}

export function PrescriptionLayoutPanel({
  layout,
  isUsingTemp,
  onFieldChange,
  onSavePersistent,
  onStartOneTime,
  onCancelOneTime,
  onPromoteToPersistent,
  onResetDefaults,
  onPrintNow,
}: PrescriptionLayoutPanelProps) {
  const { tr } = useAppLocale();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ '0': true });
  const [editModeTab, setEditModeTab] = useState<'drag' | 'inputs'>('drag');

  const toggleGroup = (idx: number) =>
    setOpenGroups((prev) => ({ ...prev, [idx]: !prev[idx] }));

  return (
    <div className="flex flex-col h-full" dir="rtl">
      {/* رأس البانيل */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 space-y-2">
        <div>
          <h4 className="text-sm font-black text-[#074C3A]">
            {tr('إعدادات الطباعة', 'Print Layout Settings')}
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5 font-bold">
            {isUsingTemp
              ? tr('وضع التعديل المؤقت — طباعة واحدة فقط', 'One-time mode — single print only')
              : tr('الإعدادات المحفوظة الدائمة', 'Saved persistent settings')}
          </p>
        </div>

        {/* تبديل بين وضع السحب المباشر ووضع الأرقام الدقيق */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70">
          <button
            type="button"
            onClick={() => setEditModeTab('drag')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
              editModeTab === 'drag'
                ? 'bg-white text-[#074C3A] shadow-xs'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            <Move className="w-3.5 h-3.5" />
            <span>{tr('سحب مباشر', 'Drag')}</span>
          </button>
          <button
            type="button"
            onClick={() => setEditModeTab('inputs')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
              editModeTab === 'inputs'
                ? 'bg-white text-[#074C3A] shadow-xs'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{tr('وضع دقيق', 'Precise')}</span>
          </button>
        </div>

        {editModeTab === 'drag' && (
          <div className="text-[11px] font-bold text-[#0B7B5E] bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-2 leading-relaxed">
            {tr(
              'اسحب الاسم أو السن أو التاريخ أو الكود أو التشخيص مباشرة على الورقة، وسيتم التقريب لأقرب 0.5 مم تلقائياً.',
              'Drag Name, Age, Date, Code, or Diagnosis directly on the preview. Snaps to 0.5mm automatically.'
            )}
          </div>
        )}
      </div>

      {/* أزرار الوضع */}
      <div className="px-3 py-2.5 border-b border-slate-100 flex flex-wrap gap-2">
        {!isUsingTemp ? (
          <>
            <button
              type="button"
              onClick={onStartOneTime}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold hover:bg-amber-100 transition-all cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{tr('تعديل مؤقت (طباعة واحدة)', 'One-time edit')}</span>
            </button>
            <button
              type="button"
              onClick={onResetDefaults}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold hover:bg-rose-100 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{tr('إعادة للافتراضي', 'Reset defaults')}</span>
            </button>
          </>
        ) : (
          <>
            {/* حفظ دائم + طباعة فورية */}
            <button
              type="button"
              onClick={() => { onPromoteToPersistent(); onPrintNow?.(); }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B7B5E] text-white text-[11px] font-bold hover:bg-[#09634C] transition-all cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{tr('حفظ دائم وطباعة', 'Save & Print')}</span>
            </button>
            {/* طباعة مؤقتة بدون حفظ */}
            {onPrintNow && (
              <button
                type="button"
                onClick={onPrintNow}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 text-white text-[11px] font-bold hover:bg-slate-900 transition-all cursor-pointer"
              >
                <span>🖨️</span>
                <span>{tr('طباعة مؤقتة', 'Print once')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancelOneTime}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold hover:bg-slate-200 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{tr('إلغاء', 'Cancel')}</span>
            </button>
          </>
        )}

        {/* حفظ + طباعة في وضع persistent */}
        {!isUsingTemp && (
          <button
            type="button"
            onClick={() => { onSavePersistent(); onPrintNow?.(); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E3F5EE] border border-[#D0E5DC] text-[#074C3A] text-[11px] font-bold hover:bg-[#D0E5DC] transition-all cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{tr('حفظ وطباعة', 'Save & Print')}</span>
          </button>
        )}
      </div>

      {/* مؤشر الوضع */}
      {isUsingTemp && (
        <div className="mx-3 mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
          ⚠️ {tr('أنت في وضع التعديل المؤقت — ستُطبع هذه الإعدادات مرة واحدة فقط ثم تعود للمحفوظة', 'One-time mode — these settings apply to one print only')}
        </div>
      )}

      {/* حقول التعديل */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
        {FIELD_GROUPS.map((group, gIdx) => {
          const isOpen = Boolean(openGroups[gIdx]);
          return (
            <div key={gIdx} className="rounded-xl border border-slate-200 overflow-hidden">
              {/* رأس المجموعة */}
              <button
                type="button"
                onClick={() => toggleGroup(gIdx)}
                className="w-full flex items-center justify-between px-3 py-2 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <span className="text-[11px] font-black text-slate-700">
                  {tr(group.groupAr, group.groupEn)}
                </span>
                {isOpen
                  ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                }
              </button>

              {/* حقول المجموعة */}
              {isOpen && (
                <div className="p-2 space-y-2 bg-white">
                  {group.fields.map((f) => {
                    const val = layout[f.key] as number;
                    const isChanged = val !== (DEFAULT_RX_LAYOUT[f.key] as number);
                    return (
                      <div key={f.key} className="flex items-center gap-2">
                        <label className={`flex-1 text-[11px] font-bold truncate ${isChanged ? 'text-[#0B7B5E]' : 'text-slate-600'}`}>
                          {tr(f.labelAr, f.labelEn)}
                          {isChanged && <span className="mr-1 text-[10px] text-[#0B7B5E]">●</span>}
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          {/* زر تقليل */}
                          <button
                            type="button"
                            onClick={() => onFieldChange(f.key, Math.max(f.min, parseFloat((val - f.step).toFixed(3))))}
                            className="w-5 h-5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-black flex items-center justify-center cursor-pointer"
                          >
                            −
                          </button>
                          {/* input */}
                          <input
                            type="number"
                            min={f.min}
                            max={f.max}
                            step={f.step}
                            value={val}
                            onChange={(e) => {
                              const n = parseFloat(e.target.value);
                              if (!isNaN(n)) onFieldChange(f.key, Math.min(f.max, Math.max(f.min, n)));
                            }}
                            className="w-16 h-6 text-center text-[11px] font-mono font-bold border border-slate-200 rounded-md focus:outline-none focus:border-[#0B7B5E] text-slate-800"
                          />
                          {/* زر زيادة */}
                          <button
                            type="button"
                            onClick={() => onFieldChange(f.key, Math.min(f.max, parseFloat((val + f.step).toFixed(3))))}
                            className="w-5 h-5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-black flex items-center justify-center cursor-pointer"
                          >
                            +
                          </button>
                          <span className="text-[10px] text-slate-400 w-5">{f.unit}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
