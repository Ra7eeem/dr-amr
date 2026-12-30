'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, Tag, X } from 'lucide-react';

interface ExamJumpSidebarProps {
  activeTab: 'exam' | 'prescription';
  onJumpToSection: (sectionId: string, focusSelector?: string) => void;
  onGoToPrescription: () => void;
  fontScale?: number;
  onFontScaleChange?: (scale: number) => void;
  textColor?: string;
  onTextColorChange?: (color: string) => void;
  labelColor?: string;
  onLabelColorChange?: (color: string) => void;
  sonarNewCount?: number;
  sonarWatching?: boolean;
}

const TEXT_COLOR_PRESETS: Array<{ label: string; value: string; swatch: string }> = [
  { label: 'الافتراضي (أسود)', value: '', swatch: '#0F172A' },
  { label: 'أزرق حبر طبي', value: '#1D4ED8', swatch: '#1D4ED8' },
  { label: 'كحلي داكن', value: '#1E3A8A', swatch: '#1E3A8A' },
  { label: 'أخضر زمردي', value: '#047857', swatch: '#047857' },
  { label: 'عنابي طبي', value: '#9F1239', swatch: '#9F1239' },
  { label: 'أحمر داكن', value: '#B91C1C', swatch: '#B91C1C' },
  { label: 'بنفسجي ملكي', value: '#6D28D9', swatch: '#6D28D9' },
  { label: 'بني داكن', value: '#92400E', swatch: '#92400E' },
];

const LABEL_COLOR_PRESETS: Array<{ label: string; value: string; swatch: string }> = [
  { label: 'ألوان النظام الافتراضية', value: '', swatch: '#0B7B5E' },
  { label: 'أخضر ميدورا', value: '#074C3A', swatch: '#074C3A' },
  { label: 'كحلي ملكي', value: '#1E3A8A', swatch: '#1E3A8A' },
  { label: 'عنابي داكن', value: '#881337', swatch: '#881337' },
  { label: 'بنفسجي داكن', value: '#5B21B6', swatch: '#5B21B6' },
  { label: 'تركواز داكن', value: '#0E7490', swatch: '#0E7490' },
  { label: 'برتقالي داكن', value: '#9A3412', swatch: '#9A3412' },
  { label: 'أسود خالص', value: '#000000', swatch: '#000000' },
];

const JUMP_SECTIONS: Array<{
  id: string;
  letter: string;
  sectionId: string;
  focusSelector: string;
  title: string;
  tooltip: string;
  colorClass: string;
}> = [
  {
    id: 'vitals',
    letter: 'V',
    sectionId: 'section-vitals',
    focusSelector: 'input',
    title: 'العلامات الحيوية Vitals (Ctrl+V أو Alt+V)',
    tooltip: 'Vitals & BMI (Ctrl+V)',
    colorClass: 'bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-800 border-rose-200',
  },
  {
    id: 'history',
    letter: 'H',
    sectionId: 'section-history',
    focusSelector: 'textarea',
    title: 'الشكوى والتاريخ المرضي History (Ctrl+H أو Alt+H)',
    tooltip: 'Complaint & History (Ctrl+H)',
    colorClass: 'bg-sky-50 hover:bg-sky-600 hover:text-white text-sky-800 border-sky-200',
  },
  {
    id: 'labs',
    letter: 'L',
    sectionId: 'section-labs',
    focusSelector: 'input',
    title: 'التحاليل و eGFR Labs (Ctrl+L أو Alt+L)',
    tooltip: 'Renal Labs & eGFR (Ctrl+L)',
    colorClass: 'bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-800 border-indigo-200',
  },
  {
    id: 'examination',
    letter: 'E',
    sectionId: 'section-examination',
    focusSelector: 'textarea, input',
    title: 'الفحص الإكلينيكي وخريطة الجسم Exam (Ctrl+E أو Alt+E)',
    tooltip: 'Clinical Exam & Body Map (Ctrl+E)',
    colorClass: 'bg-emerald-50 hover:bg-[#0B7B5E] hover:text-white text-[#0B7B5E] border-emerald-200',
  },
  {
    id: 'sonar',
    letter: 'S',
    sectionId: 'section-sonar',
    focusSelector: 'textarea, input',
    title: 'جهاز السونار المباشر وتقرير الأشعة Sonar (Ctrl+S)',
    tooltip: 'Live Sonar & US Report (Ctrl+S)',
    colorClass: 'bg-cyan-50 hover:bg-cyan-600 hover:text-white text-cyan-800 border-cyan-300',
  },
  {
    id: 'diagnosis',
    letter: 'D',
    sectionId: 'section-diagnosis',
    focusSelector: 'textarea, input',
    title: 'التشخيص وخطة العلاج Diagnosis (Ctrl+D أو Alt+D)',
    tooltip: 'Diagnosis & Plan (Ctrl+D)',
    colorClass: 'bg-purple-50 hover:bg-purple-600 hover:text-white text-purple-800 border-purple-200',
  },
  {
    id: 'visits',
    letter: 'F',
    sectionId: 'section-visits',
    focusSelector: 'textarea, input',
    title: 'سجل الزيارات Follow-up Visits (Ctrl+F أو Alt+F)',
    tooltip: 'Visits History (Ctrl+F)',
    colorClass: 'bg-amber-50 hover:bg-amber-600 hover:text-white text-amber-800 border-amber-200',
  },
];

/**
 * شريط التنقل السريع (JUMP) الموحد بين شاشة الكشف (باطنة وكلى + سونار) والروشتة الطبية
 */
export function ExamJumpSidebar({
  activeTab,
  onJumpToSection,
  onGoToPrescription,
  fontScale = 100,
  onFontScaleChange,
  textColor = '',
  onTextColorChange,
  labelColor = '',
  onLabelColorChange,
  sonarNewCount = 0,
  sonarWatching = false,
}: ExamJumpSidebarProps) {
  const [colorPopoverMode, setColorPopoverMode] = useState<'text' | 'label' | null>(null);
  const colorPanelRef = useRef<HTMLDivElement | null>(null);
  const onJumpRef = useRef(onJumpToSection);
  const onGoToRxRef = useRef(onGoToPrescription);
  onJumpRef.current = onJumpToSection;
  onGoToRxRef.current = onGoToPrescription;

  // اختصارات الكيبورد السريعة للانتقال بين الأقسام: Ctrl + حرف القسم (أو Alt + الحرف) — تدعم الكيبورد العربي والإنجليزي
  useEffect(() => {
    const handleJumpKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey) return;
      if (document.querySelector('[role="dialog"]')) return;

      const target = e.target as HTMLElement | null;
      const targetTag = target?.tagName?.toUpperCase() || '';
      const isInputFocused =
        targetTag === 'INPUT' ||
        targetTag === 'TEXTAREA' ||
        targetTag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      const code = e.code || '';
      const keyUpper = (e.key || '').toUpperCase();
      const physicalLetter = code.startsWith('Key') && code.length === 4 ? code.slice(3) : keyUpper;

      const isCtrlJump = (e.ctrlKey || e.metaKey) && !e.altKey;
      const isAltJump = e.altKey && !e.ctrlKey && !e.metaKey;
      const isBareJump = !isInputFocused && !e.ctrlKey && !e.altKey && !e.metaKey;

      if (!isCtrlJump && !isAltJump && !isBareJump) return;

      if ((isCtrlJump || isAltJump) && physicalLetter === 'R') {
        e.preventDefault();
        e.stopPropagation();
        onGoToRxRef.current();
        return;
      }

      // في هذا البرنامج Alt+S محجوزة للحفظ السريع؛ بينما Ctrl+S أو S وحدها تنقل لقسم السونار
      if (isAltJump && physicalLetter === 'S') return;

      const matched = JUMP_SECTIONS.find((sec) => sec.letter === physicalLetter);
      if (!matched) return;

      e.preventDefault();
      e.stopPropagation();
      onJumpRef.current(matched.sectionId, matched.focusSelector);
    };

    window.addEventListener('keydown', handleJumpKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleJumpKeyDown, { capture: true });
  }, []);

  useEffect(() => {
    if (!colorPopoverMode) return;
    const onPointerDown = (e: MouseEvent) => {
      if (colorPanelRef.current && !colorPanelRef.current.contains(e.target as Node)) {
        setColorPopoverMode(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setColorPopoverMode(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [colorPopoverMode]);

  const showColorControls = Boolean(onTextColorChange || onLabelColorChange);

  return (
    <aside
      dir="ltr"
      aria-label="اختصارات الانتقال السريع"
      className="sticky top-[62px] md:top-20 z-30 print:hidden shrink-0 w-full md:w-10 flex flex-row md:flex-col flex-wrap items-center justify-center gap-1 p-1 md:py-1.5 bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl shadow-md transition-all"
    >
      <div className="text-[8px] font-black text-slate-400 uppercase tracking-wider px-1 md:pb-1 md:border-b border-slate-200 text-center select-none font-sans leading-tight">
        <div>JUMP</div>
        <div className="text-[7px] text-[#0B7B5E] font-mono">Ctrl+</div>
      </div>

      {JUMP_SECTIONS.map((sec) => {
        const isSonar = sec.id === 'sonar';
        return (
          <button
            key={sec.id}
            type="button"
            onClick={() => onJumpToSection(sec.sectionId, sec.focusSelector)}
            title={sec.title}
            className={`group relative w-7 h-7 rounded-lg border flex items-center justify-center font-black text-xs font-sans transition-all cursor-pointer active:scale-95 ${
              isSonar && sonarNewCount > 0
                ? 'bg-cyan-600 text-white border-cyan-500 ring-2 ring-cyan-300 animate-pulse'
                : sec.colorClass
            }`}
          >
            <span>{sec.letter}</span>
            {isSonar && sonarNewCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center border border-white">
                {sonarNewCount}
              </span>
            )}
            {isSonar && sonarNewCount === 0 && sonarWatching && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-white" />
            )}
            <span className="hidden md:block absolute left-full ml-2 px-2 py-1 bg-slate-900 text-white text-[10px] font-bold rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity shadow-lg z-50 font-sans">
              {sec.tooltip}
            </span>
          </button>
        );
      })}

      {/* Rx -> الانتقال الفوري للروشتة */}
      <button
        type="button"
        onClick={onGoToPrescription}
        title="الروشتة الطبية (Ctrl+R أو Alt+R)"
        className={`group relative w-7 h-7 rounded-lg border flex items-center justify-center font-black text-[10px] font-sans transition-all cursor-pointer shadow-xs active:scale-95 md:mt-0.5 ${
          activeTab === 'prescription'
            ? 'bg-[#074C3A] text-white border-emerald-300 ring-2 ring-emerald-500/40'
            : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-400'
        }`}
      >
        <span>Rx</span>
        <span className="hidden md:block absolute left-full ml-2 px-2 py-1 bg-slate-900 text-white text-[10px] font-bold rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity shadow-lg z-50 font-sans">
          الروشتة الطبية (Ctrl+R)
        </span>
      </button>

      {/* أداة تخصيص لون كتابة الطبيب ولون العناوين (فوق تكبير الخط مباشرة) */}
      {showColorControls && (
        <div
          ref={colorPanelRef}
          className="relative flex flex-row md:flex-col items-center gap-1 md:pt-1 md:border-t border-slate-200 md:mt-0.5 pl-1 md:pl-0 border-l md:border-l-0 select-none font-sans"
        >
          {onTextColorChange && (
            <button
              type="button"
              onClick={() => setColorPopoverMode((cur) => (cur === 'text' ? null : 'text'))}
              title="لون كتابة الطبيب داخل ورقة الكشف"
              aria-label="تغيير لون خط الكتابة"
              aria-expanded={colorPopoverMode === 'text'}
              className={`group relative w-7 h-7 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 ${
                colorPopoverMode === 'text'
                  ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-300'
                  : textColor
                  ? 'bg-blue-50/70 border-blue-300 hover:border-blue-500'
                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span
                className="text-[11px] font-black leading-none"
                style={{ color: textColor || '#0F172A' }}
              >
                A
              </span>
              <span
                className="w-4 h-1.5 rounded-full border border-black/15"
                style={{ backgroundColor: textColor || '#0F172A' }}
              />
              <span className="hidden md:block absolute left-full ml-2 px-2 py-1 bg-slate-900 text-white text-[10px] font-bold rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity shadow-lg z-50">
                لون الكتابة (كلام الطبيب)
              </span>
            </button>
          )}

          {onLabelColorChange && (
            <button
              type="button"
              onClick={() => setColorPopoverMode((cur) => (cur === 'label' ? null : 'label'))}
              title="لون العناوين والليبلز في ورقة الكشف"
              aria-label="تغيير لون العناوين والليبلز"
              aria-expanded={colorPopoverMode === 'label'}
              className={`group relative w-7 h-7 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 ${
                colorPopoverMode === 'label'
                  ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-300'
                  : labelColor
                  ? 'bg-emerald-50/70 border-emerald-300 hover:border-emerald-500'
                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Tag
                className="w-3 h-3 stroke-[2.5]"
                style={{ color: labelColor || '#0B7B5E' }}
              />
              <span
                className="w-4 h-1.5 rounded-full border border-black/15"
                style={{ backgroundColor: labelColor || '#0B7B5E' }}
              />
              <span className="hidden md:block absolute left-full ml-2 px-2 py-1 bg-slate-900 text-white text-[10px] font-bold rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity shadow-lg z-50">
                لون العناوين والليبلز
              </span>
            </button>
          )}

          {colorPopoverMode && (
            <div
              dir="rtl"
              className="absolute top-full mt-2 left-0 md:top-0 md:mt-0 md:left-full md:ml-2 z-50 w-64 rounded-2xl bg-white border border-slate-200 shadow-2xl p-3 space-y-3 text-right"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-black text-slate-900">
                  تخصيص ألوان ورقة الكشف
                </span>
                <button
                  type="button"
                  onClick={() => setColorPopoverMode(null)}
                  className="w-6 h-6 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                  title="إغلاق"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 1. لون كتابة الطبيب (المدخلات) */}
              {onTextColorChange && (
                <div
                  className={`space-y-1.5 p-2 rounded-xl border transition-colors ${
                    colorPopoverMode === 'text'
                      ? 'bg-blue-50/60 border-blue-200'
                      : 'bg-slate-50/60 border-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-slate-800">
                      1. لون كتابة الطبيب (المدخلات)
                    </span>
                    <label
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 hover:text-blue-900 cursor-pointer"
                      title="اختيار أي لون مخصص"
                    >
                      <span>لون آخر</span>
                      <input
                        type="color"
                        value={textColor || '#1D4ED8'}
                        onChange={(e) => onTextColorChange(e.target.value)}
                        className="w-5 h-5 rounded border border-slate-300 cursor-pointer p-0 bg-transparent"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {TEXT_COLOR_PRESETS.map((preset) => {
                      const active = textColor === preset.value;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => onTextColorChange(preset.value)}
                          title={preset.label}
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-transform cursor-pointer hover:scale-110 ${
                            active ? 'ring-2 ring-offset-1 ring-blue-500 border-white' : 'border-black/15'
                          }`}
                          style={{ backgroundColor: preset.swatch }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. لون العناوين / الليبلز */}
              {onLabelColorChange && (
                <div
                  className={`space-y-1.5 p-2 rounded-xl border transition-colors ${
                    colorPopoverMode === 'label'
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-slate-50/60 border-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-slate-800">
                      2. لون العناوين والليبلز
                    </span>
                    <label
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                      title="اختيار أي لون مخصص للعناوين"
                    >
                      <span>لون آخر</span>
                      <input
                        type="color"
                        value={labelColor || '#074C3A'}
                        onChange={(e) => onLabelColorChange(e.target.value)}
                        className="w-5 h-5 rounded border border-slate-300 cursor-pointer p-0 bg-transparent"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {LABEL_COLOR_PRESETS.map((preset) => {
                      const active = labelColor === preset.value;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => onLabelColorChange(preset.value)}
                          title={preset.label}
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-transform cursor-pointer hover:scale-110 ${
                            active ? 'ring-2 ring-offset-1 ring-emerald-500 border-white' : 'border-black/15'
                          }`}
                          style={{ backgroundColor: preset.swatch }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* معاينة مباشرة */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2 text-[11px] space-y-0.5">
                <div className="font-black" style={{ color: labelColor || '#074C3A' }}>
                  التشخيص / Diagnosis:
                </div>
                <div className="font-bold" style={{ color: textColor || '#0F172A' }}>
                  نموذج لكتابة الطبيب في الورقة وملف PDF
                </div>
              </div>

              {(textColor || labelColor) && (
                <button
                  type="button"
                  onClick={() => {
                    onTextColorChange?.('');
                    onLabelColorChange?.('');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>إعادة الألوان الافتراضية</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* أزرار تكبير وتصغير حجم الخط */}
      {onFontScaleChange && (
        <div className="flex flex-row md:flex-col items-center gap-1 md:pt-1 md:border-t border-slate-200 md:mt-0.5 pl-1 md:pl-0 border-l md:border-l-0 select-none font-sans">
          <button
            type="button"
            onClick={() => onFontScaleChange(Math.min(140, fontScale + 10))}
            title="تكبير خط الاستمارة (A+)"
            className="w-7 h-6 rounded-md bg-amber-50 hover:bg-amber-500 hover:text-white text-amber-900 border border-amber-200 flex items-center justify-center font-black text-[10px] transition-all cursor-pointer active:scale-95"
          >
            A+
          </button>
          <button
            type="button"
            onClick={() => onFontScaleChange(100)}
            title="إعادة ضبط حجم الخط 100%"
            className="text-[9px] font-black font-mono text-slate-600 hover:text-amber-800 transition-colors cursor-pointer px-0.5"
          >
            {fontScale}%
          </button>
          <button
            type="button"
            onClick={() => onFontScaleChange(Math.max(80, fontScale - 10))}
            title="تصغير خط الاستمارة (A-)"
            className="w-7 h-6 rounded-md bg-amber-50 hover:bg-amber-500 hover:text-white text-amber-900 border border-amber-200 flex items-center justify-center font-black text-[10px] transition-all cursor-pointer active:scale-95"
          >
            A-
          </button>
        </div>
      )}
    </aside>
  );
}
