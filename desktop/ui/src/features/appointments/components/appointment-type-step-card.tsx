'use client';

import React, { useState, useEffect } from 'react';
import { useFormContext, Controller, useWatch } from 'react-hook-form';
import { BookingFormType } from '../types/booking';
import { APPOINTMENT_TYPES, getAppointmentTypeLabel } from '../constants/booking.constant';
import {
  getStoredPricing,
  syncPricingFromServer,
  subscribePricingUpdates,
  ServicePriceItem,
} from '@/features/pricing/pricing-storage';
import {
  Check,
  AlertCircle,
  Stethoscope,
  RotateCcw,
  Activity,
  Waves,
  HeartPulse,
  MessageSquare,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppLocale } from '@/shared/hooks/use-app-locale';

/**
 * أيقونات دلالية طبية لكل نوع حجز لتسهيل التعرف الفوري
 */
const TYPE_ICONS: Record<string, React.ElementType> = {
  EXAMINATION: Stethoscope,
  FOLLOW_UP: RotateCcw,
  OPERATION_FOLLOWUP: HeartPulse,
  ENDOSCOPY: Waves,
  SURGERY: Activity,
  CONSULTATION: MessageSquare,
};

/**
 * ثيمات لونية متناسقة وهادئة لكل نوع حجز
 */
const TYPE_THEMES: Record<string, { bg: string; text: string; activeBg: string }> = {
  EXAMINATION: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    activeBg: 'bg-[#0B7B5E] text-white',
  },
  FOLLOW_UP: {
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    activeBg: 'bg-teal-600 text-white',
  },
  OPERATION_FOLLOWUP: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    activeBg: 'bg-amber-600 text-white',
  },
  ENDOSCOPY: {
    bg: 'bg-cyan-50',
    text: 'text-cyan-700',
    activeBg: 'bg-cyan-600 text-white',
  },
  SURGERY: {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    activeBg: 'bg-purple-600 text-white',
  },
  CONSULTATION: {
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    activeBg: 'bg-blue-600 text-white',
  },
};

/**
 * القسم 2: نوع الموعد
 * - كروت تفاعلية أنيقة لاختيار نوع الحجز (كشف، إعادة، متابعة مزمنة/غسيل، سونار، إجراء طبي، استشارة)
 * - تحديث سعر الكشف تلقائياً في النموذج وملخص الحجز
 */
export function AppointmentTypeStepCard() {
  const { isAr, tr } = useAppLocale();
  const {
    control,
    setValue,
    formState: { errors },
  } = useFormContext<BookingFormType>();

  const selectedType = useWatch({ control, name: 'appointmentType' });
  const isExempt = useWatch({ control, name: 'isExempt' });

  const [typesList, setTypesList] = useState(APPOINTMENT_TYPES);

  useEffect(() => {
    const applyPricing = (stored: ServicePriceItem[]) => {
      setTypesList((prev) =>
        prev.map((opt) => {
          const match = stored.find((s) => s.id === opt.id);
          return match ? { ...opt, defaultFee: match.price } : opt;
        })
      );
    };
    applyPricing(getStoredPricing());
    let active = true;
    syncPricingFromServer().then((serverItems) => {
      if (active) applyPricing(serverItems);
    });
    const unsubscribe = subscribePricingUpdates(applyPricing);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleSelectType = (typeId: BookingFormType['appointmentType'], defaultFee: number) => {
    setValue('appointmentType', typeId, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });

    // تحديث سعر الكشف تلقائياً بحسب نوع الحجز إذا لم يكن معفى
    if (!isExempt) {
      setValue('examinationFee', defaultFee, {
        shouldValidate: true,
        shouldDirty: true,
        shouldTouch: true,
      });
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-xs border border-slate-100 space-y-4 animate-in fade-in-50">
      {/* رأس القسم: الرقم 2 والعنوان */}
      <div className="flex items-start gap-3.5">
        <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#0B7B5E] text-white flex items-center justify-center font-black text-sm shrink-0">
          2
        </span>
        <div>
          <h3 className="text-base sm:text-lg font-black text-[#074C3A] tracking-tight">
            {tr('نوع الموعد', 'Appointment Type')}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {tr('اختر نوع الحجز لتحديد مدة ورسوم الكشف تلقائياً', 'Select booking type to auto-set duration and fees')}
          </p>
        </div>
      </div>

      {/* شبكة خيارات أنواع المواعيد بتصميم كروت طبية راقية ومريحة */}
      <Controller
        name="appointmentType"
        control={control}
        render={({ field }) => (
          <div className="space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
              {typesList.map((type) => {
                const isSelected = field.value === type.id;
                const Icon = TYPE_ICONS[type.id] || Stethoscope;
                const theme = TYPE_THEMES[type.id] || {
                  bg: 'bg-emerald-50',
                  text: 'text-emerald-700',
                  activeBg: 'bg-[#0B7B5E] text-white',
                };

                return (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => handleSelectType(type.id, type.defaultFee)}
                    className={cn(
                      'p-3 sm:p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between text-start select-none relative group min-h-[96px]',
                      isSelected
                        ? 'border-[#0B7B5E] bg-emerald-50/50 shadow-xs ring-2 ring-emerald-600/10'
                        : 'border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60 shadow-2xs'
                    )}
                  >
                    {/* الجزء العلوي: الأيقونة وشارة التحديد */}
                    <div className="flex items-center justify-between w-full">
                      <div
                        className={cn(
                          'w-7.5 h-7.5 rounded-xl flex items-center justify-center transition-all',
                          isSelected
                            ? theme.activeBg
                            : cn(theme.bg, theme.text, 'group-hover:scale-105')
                        )}
                      >
                        <Icon className="w-3.5 h-3.5 stroke-[2.2]" />
                      </div>

                      {isSelected ? (
                        <span className="w-4.5 h-4.5 rounded-full bg-[#0B7B5E] text-white flex items-center justify-center shadow-xs">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full border border-slate-300 group-hover:border-slate-400" />
                      )}
                    </div>

                    {/* الجزء الأوسط والسفلي: المسمى وسعر الخدمة */}
                    <div className="space-y-1 mt-2.5">
                      <div className="font-black text-xs sm:text-sm text-slate-800 leading-tight">
                        {getAppointmentTypeLabel(type.id, isAr)}
                      </div>

                      <div className="flex items-baseline gap-1">
                        {type.defaultFee > 0 ? (
                          <>
                            <span
                              className={cn(
                                'text-xs font-black font-mono',
                                isSelected ? 'text-[#074C3A]' : 'text-slate-700'
                              )}
                            >
                              {type.defaultFee}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              {tr('ج.م', 'EGP')}
                            </span>
                          </>
                        ) : (
                          <span className="inline-block px-1.5 py-0.2 rounded-md bg-emerald-100/70 text-emerald-800 text-[10px] font-bold">
                            {tr('مجاني', 'Free')}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {errors.appointmentType && (
              <p className="text-xs text-rose-500 font-semibold flex items-center gap-1 pt-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.appointmentType.message}</span>
              </p>
            )}
          </div>
        )}
      />
    </div>
  );
}

