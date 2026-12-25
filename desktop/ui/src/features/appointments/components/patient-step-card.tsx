'use client';

import React, { useState, useEffect } from 'react';
import { useFormContext, Controller, useWatch } from 'react-hook-form';
import { BookingFormType, PatientBasic } from '../types/booking';
import { CHRONIC_DISEASES, getChronicDiseaseLabel } from '../constants/booking.constant';
import { UserPlus, Check, AlertCircle, Plus, HeartPulse } from 'lucide-react';
import {
  calculateBpStatus,
  normalizeBpDigits,
  parseBpSlashInput,
} from '@/features/examination/utils/nephrology-calculators';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { SearchPatientInput } from './search-patient-input';
import { CreatePatientForm } from '@/features/patient/components/create-patient-form';
import { updatePatientAction } from '@/features/patient/apis/patient.action';
import { useAppLocale } from '@/shared/hooks/use-app-locale';

/**
 * القسم 1: المريض والتاريخ المرضي
 * - بحث فوري مع Debounce وربط حقيقي بـ API السيرفر
 * - إضافة مريض جديد سريع
 * - تحديد ما إذا كان المريض طفلاً (Pediatric)
 * - تحديد وكتابة الأمراض المزمنة المخصصة وتحديث ملخص الحجز لحظياً
 */
export function PatientStepCard() {
  const { isAr, tr } = useAppLocale();
  const {
    control,
    setValue,
    register,
    formState: { errors },
  } = useFormContext<BookingFormType>();

  // استخدام useWatch لضمان التفاعل اللحظي الفوري
  const selectedPatientId = useWatch({ control, name: 'patientId' });
  const selectedPatientName = useWatch({ control, name: 'patientName' });
  const selectedPatientPhone = useWatch({ control, name: 'patientPhone' });
  const selectedPatientGender = useWatch({ control, name: 'patientGender' });
  const selectedPatientAge = useWatch({ control, name: 'patientAge' });
  const isChild = useWatch({ control, name: 'isChild' });
  const hasChronicDisease = useWatch({ control, name: 'hasChronicDisease' });
  const selectedDiseases = useWatch({ control, name: 'chronicDiseases' }) || [];
  const bpSystolic = useWatch({ control, name: 'bpSystolic' }) || '';
  const bpDiastolic = useWatch({ control, name: 'bpDiastolic' }) || '';
  const bpStatus = calculateBpStatus(bpSystolic, bpDiastolic);

  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [inlineFullName, setInlineFullName] = useState('');
  const [isUpdatingName, setIsUpdatingName] = useState(false);

  const selectedNamePartsCount = (selectedPatientName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const needsThreePartName = Boolean(selectedPatientId && selectedNamePartsCount < 3);

  useEffect(() => {
    setInlineFullName(selectedPatientName || '');
  }, [selectedPatientId, selectedPatientName]);

  const handleSaveCompletedName = async () => {
    const trimmed = inlineFullName.trim().replace(/\s+/g, ' ');
    if (trimmed.split(' ').filter(Boolean).length < 3) {
      toast.error(
        tr(
          'يجب إدخال اسم المريض ثلاثياً على الأقل (ثلاثة مقاطع)',
          'Patient name must be at least 3 parts'
        )
      );
      return;
    }
    if (!selectedPatientId) return;
    setIsUpdatingName(true);
    try {
      const res = await updatePatientAction(selectedPatientId, { fullName: trimmed });
      if (res.status) {
        setValue('patientName', trimmed, {
          shouldValidate: true,
          shouldDirty: true,
          shouldTouch: true,
        });
        toast.success(
          tr('تم تحديث اسم المريض ثلاثياً بنجاح', 'Patient full name updated successfully')
        );
      } else {
        toast.error(res.message || tr('تعذر تحديث اسم المريض', 'Failed to update patient name'));
      }
    } catch {
      toast.error(tr('حدث خطأ أثناء تحديث اسم المريض', 'Error updating patient name'));
    } finally {
      setIsUpdatingName(false);
    }
  };

  // قائمة الأمراض المزمنة المخصصة التي كتبها موظف الاستقبال
  const [customChronicDiseases, setCustomChronicDiseases] = useState<string[]>([]);
  const [newCustomDiseaseText, setNewCustomDiseaseText] = useState('');

  // استرجاع الأمراض المزمنة المخصصة من LocalStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('clinic_custom_chronic_diseases');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCustomChronicDiseases(parsed);
      }
    } catch {}
  }, []);

  // 1. اختيار مريض من نتائج البحث وتحديث النموذج وملخص الحجز فوراً
  const handleSelectPatient = (patient: PatientBasic) => {
    setValue('patientId', patient.id, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    setValue('patientName', patient.fullName || patient.name || '', { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    setValue('patientPhone', patient.phone, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    if (patient.gender) {
      setValue('patientGender', patient.gender, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    }
    if (patient.age !== undefined && patient.age !== null) {
      setValue('patientAge', patient.age, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
      if (Number(patient.age) < 18) {
        setValue('isChild', true, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
      } else {
        setValue('isChild', false, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
      }
    }
    if (patient.chronicConditions && patient.chronicConditions.length > 0) {
      setValue('hasChronicDisease', true, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
      setValue('chronicDiseases', patient.chronicConditions, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    }
  };

  // 2. مسح المريض المختار لإعادة البحث
  const handleClearPatient = () => {
    setValue('patientId', '', { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    setValue('patientName', '', { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    setValue('patientPhone', '', { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    setValue('patientGender', '', { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    setValue('patientAge', undefined, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    setValue('isChild', false, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    setValue('bpSystolic', '', { shouldValidate: true, shouldDirty: true });
    setValue('bpDiastolic', '', { shouldValidate: true, shouldDirty: true });
  };

  // 3. تبديل اختيار مرض مزمن قياسي أو مخصص
  const handleToggleDisease = (diseaseId: string) => {
    const updated = selectedDiseases.includes(diseaseId)
      ? selectedDiseases.filter((id) => id !== diseaseId)
      : [...selectedDiseases, diseaseId];
    setValue('chronicDiseases', updated, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
  };

  // 4. كتابة وإضافة مرض مزمن غير موجود في القائمة
  const handleAddCustomDisease = () => {
    const trimmed = newCustomDiseaseText.trim();
    if (!trimmed) {
      toast.info(tr('يرجى كتابة اسم المرض المزمن أولاً', 'Please enter the chronic condition name first'));
      return;
    }
    // إضافته للأمراض المختارة
    if (!selectedDiseases.includes(trimmed)) {
      setValue('chronicDiseases', [...selectedDiseases, trimmed], { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    }
    // إضافته للقائمة المخصصة الدائمة
    if (!customChronicDiseases.includes(trimmed)) {
      const next = [...customChronicDiseases, trimmed];
      setCustomChronicDiseases(next);
      try {
        localStorage.setItem('clinic_custom_chronic_diseases', JSON.stringify(next));
      } catch {}
    }
    setNewCustomDiseaseText('');
    toast.success(
      tr(
        `تمت إضافة "${trimmed}" إلى الأمراض المزمنة للمريض`,
        `Added "${trimmed}" to patient's chronic conditions`
      )
    );
  };

  // 5. حذف مرض مخصص من القائمة
  const handleDeleteCustomDisease = (name: string) => {
    if (selectedDiseases.includes(name)) {
      setValue('chronicDiseases', selectedDiseases.filter((d) => d !== name), { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    }
    const next = customChronicDiseases.filter((d) => d !== name);
    setCustomChronicDiseases(next);
    try {
      localStorage.setItem('clinic_custom_chronic_diseases', JSON.stringify(next));
    } catch {}
    toast.success(tr(`تم حذف "${name}"`, `Removed "${name}"`));
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-xs border border-slate-100 space-y-6">
      {/* حقول مخفية مسجلة في النموذج لضمان التوافق التام مع react-hook-form */}
      <input type="hidden" {...register('patientId')} />
      <input type="hidden" {...register('patientName')} />
      <input type="hidden" {...register('patientPhone')} />
      <input type="hidden" {...register('patientGender')} />
      <input type="hidden" {...register('patientAge')} />
      <input type="hidden" {...register('isChild')} />

      {/* رأس القسم: الرقم 1 والعنوان */}
      <div className="flex items-start gap-3.5">
        <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#0B7B5E] text-white flex items-center justify-center font-black text-sm shrink-0">
          1
        </span>
        <div>
          <h3 className="text-base sm:text-lg font-black text-[#074C3A] tracking-tight">
            {tr('المريض والتاريخ المرضي', 'Patient & Medical History')}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {tr('ابحث عن مريض مسجل أو سجل مريضاً جديداً', 'Search for an existing patient or register a new one')}
          </p>
        </div>
      </div>

      {/* نموذج البحث أو إضافة مريض جديد عند عدم اختيار مريض */}
      {!selectedPatientId ? (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* شريط البحث المباشر مع Debounce ومؤشر التحميل */}
            <SearchPatientInput />
            {/* زر تسجيل مريض جديد */}
            <button
              type="button"
              onClick={() => {
                setIsQuickAddOpen((prev) => !prev);
                setQuickError(null);
              }}
              className="h-11 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4 text-[#0B7B5E]" />
              <span>{isQuickAddOpen ? tr('إلغاء', 'Cancel') : tr('+ مريض جديد', '+ New Patient')}</span>
            </button>
          </div>

          {/* نموذج الإضافة السريعة لمريض جديد */}
          {isQuickAddOpen && (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 animate-in fade-in-50">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-xs sm:text-sm text-[#074C3A] flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#0B7B5E]" />
                  <span>{tr('تسجيل مريض جديد فوري', 'Quick Patient Registration')}</span>
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddOpen(false);
                    setQuickError(null);
                  }}
                  className="text-xs text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  {tr('إلغاء', 'Cancel')}
                </button>
              </div>

              {/* تنبيه الخطأ إن وُجد */}
              {quickError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{quickError}</span>
                </div>
              )}

              <CreatePatientForm setIsQuickAddOpen={setIsQuickAddOpen} />
            </div>
          )}

          {errors.patientId && (
            <p className="text-xs text-rose-500 font-semibold flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{errors.patientId.message}</span>
            </p>
          )}
        </div>
      ) : (
        <>
          {/* بطاقة المريض المختار */}
          <div className="p-4 rounded-2xl bg-[#E3F5EE]/60 border border-[#D0E5DC]/70 flex items-center justify-between animate-in fade-in-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#074C3A] text-white flex items-center justify-center font-black text-sm shrink-0">
                {selectedPatientName ? selectedPatientName.charAt(0) : tr('م', 'P')}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-black text-sm text-[#074C3A]">{selectedPatientName}</p>
                  {isChild && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-black">
                      {tr('👶 طفل', '👶 Pediatric')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center flex-wrap gap-1">
                  {selectedPatientPhone ? (
                    <>
                      <span dir="ltr">{selectedPatientPhone}</span>
                      <span>·</span>
                    </>
                  ) : null}
                  {selectedPatientAge
                    ? String(selectedPatientAge).endsWith('م')
                      ? tr(`السن: ${String(selectedPatientAge).replace('م','')} شهر · `, `Age: ${String(selectedPatientAge).replace('م','')} mo · `)
                      : tr(`السن: ${selectedPatientAge} سنة · `, `Age: ${selectedPatientAge} yrs · `)
                    : ''}
                  {selectedPatientGender
                    ? selectedPatientGender === 'FEMALE' || selectedPatientGender === 'female'
                      ? tr('أنثى · ', 'Female · ')
                      : tr('ذكر · ', 'Male · ')
                    : ''}
                  {tr('سجل مريض معتمد', 'Verified Patient Record')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearPatient}
              className="text-xs font-bold text-[#0B7B5E] hover:underline cursor-pointer"
            >
              {tr('تغيير', 'Change')}
            </button>
          </div>

          {(needsThreePartName || errors.patientName) && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-2.5 animate-in fade-in-50">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {errors.patientName?.message ||
                    tr(
                      'يجب أن يكون اسم المريض ثلاثياً على الأقل لإتمام الحجز — يرجى إكمال الاسم:',
                      'Patient name must have at least 3 parts to book — please complete it:'
                    )}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={inlineFullName}
                  onChange={(e) => setInlineFullName(e.target.value)}
                  placeholder={tr('الاسم ثلاثي على الأقل (مثال: أحمد محمد علي)', 'At least 3 parts (e.g. Ahmed Mohamed Ali)')}
                  className="flex-1 h-10 px-3 rounded-xl border border-amber-300 bg-white text-xs font-bold text-[#074C3A] focus:outline-none focus:border-[#0B7B5E]"
                />
                <button
                  type="button"
                  disabled={isUpdatingName}
                  onClick={handleSaveCompletedName}
                  className="h-10 px-4 rounded-xl bg-[#0B7B5E] hover:bg-[#074C3A] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {isUpdatingName
                    ? tr('جاري الحفظ...', 'Saving...')
                    : tr('حفظ الاسم الثلاثي', 'Save 3-Part Name')}
                </button>
              </div>
            </div>
          )}

          {/* خيار: هل المريض طفل أم لا؟ (مباشر وسهل للاستقبال) */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">👶</span>
              <div>
                <span className="text-xs sm:text-sm font-bold text-slate-800 block">
                  {tr(
                    'تصنيف المريض: هل المريض طفل؟ (Pediatric)',
                    'Patient Category: Is the patient a child? (Pediatric)'
                  )}
                </span>
                <span className="text-[11px] text-slate-500">
                  {tr(
                    'لتنبيه الطبيب في شاشة الكشف لمراعاة جرعات الأطفال ورعايتهم الخاصة',
                    'Alerts the doctor during examination to adjust pediatric care and dosages'
                  )}
                </span>
              </div>
            </div>

            <div className="inline-flex items-center p-1 bg-white rounded-xl border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setValue('isChild', true, { shouldValidate: true, shouldDirty: true, shouldTouch: true })}
                className={cn(
                  'px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5',
                  isChild
                    ? 'bg-[#074C3A] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                )}
              >
                <span>{tr('نعم (طفل) 👶', 'Yes (Child) 👶')}</span>
                {isChild && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </button>
              <button
                type="button"
                onClick={() => setValue('isChild', false, { shouldValidate: true, shouldDirty: true, shouldTouch: true })}
                className={cn(
                  'px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
                  !isChild
                    ? 'bg-[#074C3A] text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                )}
              >
                <span>{tr('بالغ', 'Adult')}</span>
              </button>
            </div>
          </div>

          {/* قسم التاريخ المرضي والأمراض المزمنة */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#FFFDF0] border border-amber-300 space-y-4">
            {/* السؤال وزر التبديل (نعم / لا) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="font-bold text-xs sm:text-sm text-slate-800">
                {tr('هل يعاني المريض من مرض مزمن؟', 'Does the patient have any chronic conditions?')}{' '}
                <span className="text-amber-600">*</span>
              </span>

              <div className="inline-flex items-center p-1 bg-white rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setValue('hasChronicDisease', true, { shouldValidate: true, shouldDirty: true, shouldTouch: true })}
                  className={cn(
                    'px-5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
                    hasChronicDisease
                      ? 'bg-[#074C3A] text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  )}
                >
                  {tr('نعم', 'Yes')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setValue('hasChronicDisease', false, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
                    setValue('chronicDiseases', [], { shouldValidate: true, shouldDirty: true, shouldTouch: true });
                    setValue('chronicNotes', '', { shouldValidate: true, shouldDirty: true, shouldTouch: true });
                  }}
                  className={cn(
                    'px-5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
                    !hasChronicDisease
                      ? 'bg-[#074C3A] text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  )}
                >
                  {tr('لا', 'No')}
                </button>
              </div>
            </div>

            {/* قائمة شرائح الأمراض المزمنة عند اختيار "نعم" */}
            {hasChronicDisease && (
              <div className="space-y-3 pt-2 border-t border-amber-200/60 animate-in fade-in-50">
                <div className="flex flex-wrap gap-2">
                  {/* الأمراض المزمنة القياسية */}
                  {CHRONIC_DISEASES.map((disease) => {
                    const isSelected = selectedDiseases.includes(disease.id);
                    return (
                      <button
                        key={disease.id}
                        type="button"
                        onClick={() => handleToggleDisease(disease.id)}
                        className={cn(
                          'px-3.5 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs',
                          isSelected
                            ? 'bg-brand-yellow text-slate-950 font-black shadow-xs ring-1 ring-amber-400'
                            : 'bg-white text-slate-700 border border-slate-200 hover:border-amber-300'
                        )}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        <span>{getChronicDiseaseLabel(disease.id, isAr)}</span>
                      </button>
                    );
                  })}

                  {/* الأمراض المزمنة المخصصة المكتوبة */}
                  {customChronicDiseases.map((cust) => {
                    const isSelected = selectedDiseases.includes(cust);
                    return (
                      <div
                        key={cust}
                        className={cn(
                          'inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all shadow-2xs border',
                          isSelected
                            ? 'bg-brand-yellow text-slate-950 font-black border-amber-400'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleDisease(cust)}
                          className="flex items-center gap-1 cursor-pointer"
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          <span>{cust}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCustomDisease(cust);
                          }}
                          className="text-slate-400 hover:text-rose-600 text-xs px-0.5 cursor-pointer"
                          title={tr('حذف من القائمة', 'Remove from list')}
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* حقل كتابة وإضافة مرض مزمن غير موجود في الاختيارات */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newCustomDiseaseText}
                    onChange={(e) => setNewCustomDiseaseText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomDisease();
                      }
                    }}
                    placeholder={tr(
                      'اكتب مرضاً مزمناً غير موجود بالاختيارات (مثال: حساسية بنسلين، روماتيزم، سيولة)...',
                      'Enter a custom chronic condition (e.g., Penicillin allergy, Rheumatism)...'
                    )}
                    className="flex-1 h-9 px-3.5 rounded-xl border border-amber-300 bg-white text-xs font-bold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomDisease}
                    className="h-9 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer transition-all shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr('إضافة', 'Add')}</span>
                  </button>
                </div>

                {/* تفاصيل أو أدوية يتناولها المريض */}
                <div className="space-y-1">
                  <Controller
                    name="chronicNotes"
                    control={control}
                    render={({ field }) => (
                      <input
                        type="text"
                        placeholder={tr(
                          'تفاصيل إضافية أو أدوية منتظمة يتناولها المريض (اختياري)...',
                          'Additional details or regular medications (optional)...'
                        )}
                        className="w-full h-10 px-3.5 rounded-xl border border-amber-300 bg-white text-xs font-bold text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-amber-500 focus:ring-3 focus:ring-amber-200/30 transition-all shadow-2xs"
                        {...field}
                      />
                    )}
                  />
                </div>

                {errors.chronicDiseases && (
                  <p className="text-xs text-rose-500 font-semibold">{errors.chronicDiseases.message}</p>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* قياس ضغط الدم في صالة الاستقبال (ظاهر دائماً في صفحة الحجز ويسمّع تلقائياً في صفحة الكشف عند تأكيد الحجز) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-rose-50/50 border border-rose-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
              <HeartPulse className="w-4.5 h-4.5" />
            </div>
            <div>
              <span className="text-xs sm:text-sm font-black text-rose-950 block">
                {tr(
                  'قياس الضغط والسكر بالاستقبال (اختياري)',
                  'Reception Blood Pressure & Blood Sugar (Optional)'
                )}
              </span>
              <span className="text-[11px] text-rose-800/80 font-medium">
                {tr(
                  'عند تأكيد الحجز يُرحَّل الضغط والسكر تلقائياً ويظهران في صفحة الكشف لدى الدكتور عمرو',
                  "Upon booking confirmation, BP & RBS automatically populate in Dr. Amr's examination page"
                )}
              </span>
            </div>
          </div>

          {bpStatus && (
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${bpStatus.badgeClass}`}>
              {isAr ? bpStatus.labelAr : bpStatus.labelEn}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" dir="ltr">
          <Controller
            name="bpSystolic"
            control={control}
            render={({ field }) => (
              <label className="flex flex-col gap-1 bg-white rounded-xl border border-rose-200/80 px-3.5 py-2 focus-within:border-rose-500 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-slate-700" dir={isAr ? 'rtl' : 'ltr'}>
                    {tr('الضغط الانقباضي (Sys)', 'Systolic (Sys)')}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">mmHg</span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={field.value || ''}
                  onChange={(e) => {
                    const parsed = parseBpSlashInput(e.target.value);
                    field.onChange(parsed.systolic);
                    if (parsed.diastolic !== undefined) {
                      setValue('bpDiastolic', parsed.diastolic, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }
                  }}
                  placeholder="120 (أو 120/80)"
                  className="w-full bg-transparent text-sm font-mono font-black text-slate-900 placeholder:text-slate-300 focus:outline-none"
                />
              </label>
            )}
          />

          <Controller
            name="bpDiastolic"
            control={control}
            render={({ field }) => (
              <label className="flex flex-col gap-1 bg-white rounded-xl border border-rose-200/80 px-3.5 py-2 focus-within:border-rose-500 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-slate-700" dir={isAr ? 'rtl' : 'ltr'}>
                    {tr('الضغط الانبساطي (Dia)', 'Diastolic (Dia)')}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">mmHg</span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={field.value || ''}
                  onChange={(e) => field.onChange(normalizeBpDigits(e.target.value))}
                  placeholder="80"
                  className="w-full bg-transparent text-sm font-mono font-black text-slate-900 placeholder:text-slate-300 focus:outline-none"
                />
              </label>
            )}
          />

          <Controller
            name="rbs"
            control={control}
            render={({ field }) => (
              <label className="flex flex-col gap-1 bg-white rounded-xl border border-amber-200/90 px-3.5 py-2 focus-within:border-amber-500 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-slate-700" dir={isAr ? 'rtl' : 'ltr'}>
                    {tr('السكر العشوائي (RBS)', 'Blood Sugar (RBS)')}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">mg/dL</span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={field.value || ''}
                  onChange={(e) => field.onChange(normalizeBpDigits(e.target.value))}
                  placeholder="110"
                  className="w-full bg-transparent text-sm font-mono font-black text-slate-900 placeholder:text-slate-300 focus:outline-none"
                />
              </label>
            )}
          />
        </div>

        {(errors.bpSystolic || errors.bpDiastolic || errors.rbs) && (
          <p className="text-xs text-rose-600 font-bold flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {errors.bpSystolic?.message || errors.bpDiastolic?.message || errors.rbs?.message}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
