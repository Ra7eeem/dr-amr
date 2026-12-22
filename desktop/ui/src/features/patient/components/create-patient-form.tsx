"use client"
import React, { useState, useEffect } from "react";
import { Controller, useForm, useFormContext } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { quickPatientSchema } from "../schema/patient.schema";
import { useTranslations } from "next-intl";
import { AlertCircle, Check, Loader2, Plus, Trash2 } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import { useAppLocale } from "@/shared/hooks/use-app-locale";
import { useCreatePatientMutation } from "../hooks/patient.hooks";
import { QuickPatientFormValues } from "../types/patient";
import { CHRONIC_DISEASES } from "@/features/appointments/constants/booking.constant";
import { BookingFormType } from "@/features/appointments";

const CHRONIC_DISEASE_EN: Record<string, string> = {
    diabetes: 'Diabetes',
    hypertension: 'Hypertension',
    heart: 'Heart Disease',
    allergy: 'Allergy',
    asthma: 'Asthma',
    kidney: 'Kidney Disease',
    thyroid: 'Thyroid',
    other: 'Other',
};

export function CreatePatientForm({ setIsQuickAddOpen }: { setIsQuickAddOpen: (val: boolean) => void }) {
    const t = useTranslations()
    const { isAr, tr } = useAppLocale();
    const {
        setValue: setValueBoking,
    } = useFormContext<BookingFormType>();

    const {
        control: quickControl,
        handleSubmit: handleQuickSubmit,
        setValue,
        reset: resetQuick,
        watch,
        formState: { errors: quickErrors, isSubmitting: isCreatingPatient },
    } = useForm<QuickPatientFormValues>({
        resolver: zodResolver(quickPatientSchema(t)),
        defaultValues: {
            fullName: '',
            phone: '',
            age: undefined,
            ageUnit: 'years',
            isChild: false,
            gender: 'MALE',
            maritalStatus: 'MARRIED',
            occupation: '',
            address: '',
            hasChronicDisease: false,
            chronicDiseases: [],
        },
        mode: 'all',
    });

    const hasChronicDisease = watch('hasChronicDisease');
    const selectedDiseases = watch('chronicDiseases') || [];
    const isChild = watch('isChild');
    const ageUnit = watch('ageUnit') ?? 'years';

    // الأمراض المزمنة المخصصة
    const [customChronicDiseases, setCustomChronicDiseases] = useState<string[]>([]);
    const [newCustomDiseaseText, setNewCustomDiseaseText] = useState('');

    useEffect(() => {
        try {
            const saved = localStorage.getItem('clinic_custom_chronic_diseases');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) setCustomChronicDiseases(parsed);
            }
        } catch {}
    }, []);

    const handleToggleDisease = (diseaseId: string) => {
        const next = selectedDiseases.includes(diseaseId)
            ? selectedDiseases.filter((id: string) => id !== diseaseId)
            : [...selectedDiseases, diseaseId];
        setValue('chronicDiseases', next, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
    };

    const handleAddCustomDisease = () => {
        const trimmed = newCustomDiseaseText.trim();
        if (!trimmed) {
            toast.info(tr('يرجى كتابة اسم المرض المزمن أولاً', 'Please enter the chronic condition name first'));
            return;
        }
        if (!selectedDiseases.includes(trimmed)) {
            setValue('chronicDiseases', [...selectedDiseases, trimmed], { shouldValidate: true, shouldDirty: true, shouldTouch: true });
        }
        if (!customChronicDiseases.includes(trimmed)) {
            const next = [...customChronicDiseases, trimmed];
            setCustomChronicDiseases(next);
            try {
                localStorage.setItem('clinic_custom_chronic_diseases', JSON.stringify(next));
            } catch {}
        }
        setNewCustomDiseaseText('');
        toast.success(tr(`تمت إضافة "${trimmed}" إلى الأمراض المزمنة`, `Added "${trimmed}" to chronic conditions`));
    };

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

    const { mutateAsync: createPatientMutation, isPending: isCreateMutation } = useCreatePatientMutation()

    const onQuickAddSubmit = async (values: QuickPatientFormValues) => {
        try {
            // إذا كانت الوحدة شهور، أرسل ageMonths منفصلاً وage = null
            const isMonths = values.ageUnit === 'months';
            const data = await createPatientMutation({
                fullName: values.fullName,
                phone: values.phone,
                age: isMonths ? undefined : values.age,
                ageMonths: isMonths ? values.age : undefined,
                gender: values.gender,
                maritalStatus: (isMonths || values.isChild) ? 'SINGLE' : (values.maritalStatus || 'MARRIED'),
                occupation: values.occupation?.trim() || undefined,
                address: values.address?.trim() || undefined,
                chronicConditions: values.hasChronicDisease ? values.chronicDiseases : [],
            });

            setValueBoking("patientId", data.id)
            setValueBoking("patientName", data.fullName)
            setValueBoking("patientAge", data.age ?? (isMonths ? `${values.age}م` : undefined))
            setValueBoking("patientGender", data.gender)
            setValueBoking("patientPhone", data.phone)
            setValueBoking("isChild", isMonths ? true : values.isChild)
            setValueBoking("hasChronicDisease", hasChronicDisease)
            setValueBoking("chronicDiseases", selectedDiseases)

            resetQuick();
            setIsQuickAddOpen(false);
            toast.success(tr('تم تسجيل واختيار المريض بنجاح!', 'Patient registered and selected successfully!'));
        } catch {
            toast.error(tr('تعذر تسجيل المريض، يرجى المحاولة مرة أخرى.', 'Failed to register patient, please try again.'));
        }
    };

    const submitQuickPatient = handleQuickSubmit(onQuickAddSubmit);

    return (
        <div>
            <div className="space-y-3">
                {/* 1. اسم المريض ثلاثياً على الأقل عبر Controller */}
                <Controller
                    name="fullName"
                    control={quickControl}
                    render={({ field }) => (
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                {tr('اسم المريض (ثلاثي على الأقل)', 'Patient Full Name (at least 3 parts)')} <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                placeholder={tr('مثال: أحمد محمد علي', 'e.g. Ahmed Mohamed Ali')}
                                className={cn(
                                    'w-full h-10 px-3.5 rounded-xl border bg-white text-xs placeholder:text-slate-400 focus:outline-none transition-all',
                                    quickErrors.fullName
                                        ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200'
                                        : 'border-slate-200 focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/15'
                                )}
                                {...field}
                            />
                            {quickErrors.fullName ? (
                                <p className="text-[11px] text-rose-500 mt-1 font-semibold flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3" />
                                    <span>{quickErrors.fullName.message}</span>
                                </p>
                            ) : (
                                <p className="text-[10px] text-slate-400 mt-1">
                                    {tr('يجب إدخال ثلاثة مقاطع للاسم على الأقل', 'Must enter at least 3 name parts')}
                                </p>
                            )}
                        </div>
                    )}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* 2. رقم الهاتف عبر Controller */}
                    <Controller
                        name="phone"
                        control={quickControl}
                        render={({ field }) => (
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    {tr('رقم الهاتف', 'Phone Number')} <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="tel"
                                    placeholder="01012345678"
                                    dir="ltr"
                                    className={cn(
                                        'w-full h-10 px-3.5 rounded-xl border bg-white text-xs placeholder:text-slate-400 focus:outline-none transition-all text-start',
                                        quickErrors.phone
                                            ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200'
                                            : 'border-slate-200 focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/15'
                                    )}
                                    {...field}
                                />
                                {quickErrors.phone && (
                                    <p className="text-[11px] text-rose-500 mt-1 font-semibold flex items-center gap-1">
                                        <AlertCircle className="w-3 h-3" />
                                        <span>{quickErrors.phone.message}</span>
                                    </p>
                                )}
                            </div>
                        )}
                    />

                    {/* 3. السن عبر Controller */}
                    <Controller
                        name="age"
                        control={quickControl}
                        render={({ field }) => (
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    {tr('السن', 'Age')} <span className="text-rose-500">*</span>
                                </label>
                                <div className="flex gap-2">
                                    {/* toggle سنوات / شهور */}
                                    <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-xl border border-slate-200 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setValue('ageUnit', 'years');
                                                field.onChange(undefined);
                                            }}
                                            className={cn(
                                                'px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer',
                                                ageUnit !== 'months'
                                                    ? 'bg-[#074C3A] text-white shadow-xs'
                                                    : 'text-slate-500 hover:text-slate-700'
                                            )}
                                        >
                                            {tr('سنوات', 'Years')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setValue('ageUnit', 'months');
                                                setValue('isChild', true);
                                                setValue('maritalStatus', 'SINGLE');
                                                field.onChange(undefined);
                                            }}
                                            className={cn(
                                                'px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer',
                                                ageUnit === 'months'
                                                    ? 'bg-[#074C3A] text-white shadow-xs'
                                                    : 'text-slate-500 hover:text-slate-700'
                                            )}
                                        >
                                            {tr('شهور', 'Months')}
                                        </button>
                                    </div>

                                    {/* حقل الإدخال */}
                                    <input
                                        type="number"
                                        min="1"
                                        max={ageUnit === 'months' ? 23 : 120}
                                        placeholder={
                                            ageUnit === 'months'
                                                ? tr('مثال: 8', 'e.g. 8')
                                                : tr('مثال: 32', 'e.g. 32')
                                        }
                                        className={cn(
                                            'flex-1 h-10 px-3.5 rounded-xl border bg-white text-xs placeholder:text-slate-400 focus:outline-none transition-all',
                                            quickErrors.age
                                                ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200'
                                                : 'border-slate-200 focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/15'
                                        )}
                                        value={field.value ?? ''}
                                        onChange={(e) => {
                                            const val = e.target.value === '' ? undefined : Number(e.target.value);
                                            field.onChange(val);
                                            if (ageUnit === 'months') {
                                                setValue('isChild', true);
                                                setValue('maritalStatus', 'SINGLE');
                                            } else if (typeof val === 'number') {
                                                if (val < 18) {
                                                    setValue('isChild', true);
                                                    setValue('maritalStatus', 'SINGLE');
                                                } else {
                                                    setValue('isChild', false);
                                                }
                                            }
                                        }}
                                        onBlur={field.onBlur}
                                        name={field.name}
                                        ref={field.ref}
                                    />
                                </div>
                                {quickErrors.age && (
                                    <p className="text-[11px] text-rose-500 mt-1 font-semibold flex items-center gap-1">
                                        <AlertCircle className="w-3 h-3" />
                                        <span>{quickErrors.age.message}</span>
                                    </p>
                                )}
                            </div>
                        )}
                    />
                </div>

                {/* خيار: هل المريض طفل أم لا؟ */}
                <div className="p-3 rounded-2xl bg-slate-100/70 border border-slate-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="text-xl">👶</span>
                        <div>
                            <span className="text-xs font-bold text-slate-800 block">
                                {tr('هل المريض طفل؟ (Pediatric)', 'Is patient a child? (Pediatric)')}
                            </span>
                            <span className="text-[10px] text-slate-500">
                                {tr('لتنبيه الطبيب في الكشف لتحديد جرعات الأطفال', 'Alerts the doctor during exam for pediatric dosing')}
                            </span>
                        </div>
                    </div>
                    <div className="inline-flex items-center p-0.5 bg-white rounded-xl border border-slate-200 shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setValue('isChild', true);
                                setValue('maritalStatus', 'SINGLE');
                            }}
                            className={cn(
                                'px-3.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1',
                                isChild ? 'bg-[#074C3A] text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                            )}
                        >
                            <span>{tr('نعم (طفل) 👶', 'Yes (Child) 👶')}</span>
                            {isChild && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => setValue('isChild', false)}
                            className={cn(
                                'px-3.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer',
                                !isChild ? 'bg-[#074C3A] text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                            )}
                        >
                            <span>{tr('بالغ', 'Adult')}</span>
                        </button>
                    </div>
                </div>

                {/* 4. النوع (ذكر / أنثى) عبر Controller */}
                <Controller
                    name="gender"
                    control={quickControl}
                    render={({ field }) => (
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                {tr('النوع', 'Gender')} <span className="text-rose-500">*</span>
                            </label>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => field.onChange('MALE')}
                                    className={cn(
                                        'h-10 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all cursor-pointer',
                                        field.value === 'MALE'
                                            ? 'bg-[#074C3A] text-white border-[#074C3A] shadow-xs'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    )}
                                >
                                    <span className="w-2 h-2 rounded-full bg-blue-400" />
                                    <span>{tr('ذكر', 'Male')}</span>
                                    {field.value === 'MALE' && <Check className="w-3.5 h-3.5" />}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => field.onChange('FEMALE')}
                                    className={cn(
                                        'h-10 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all cursor-pointer',
                                        field.value === 'FEMALE'
                                            ? 'bg-[#074C3A] text-white border-[#074C3A] shadow-xs'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    )}
                                >
                                    <span className="w-2 h-2 rounded-full bg-pink-400" />
                                    <span>{tr('أنثى', 'Female')}</span>
                                    {field.value === 'FEMALE' && <Check className="w-3.5 h-3.5" />}
                                </button>
                            </div>
                            {quickErrors.gender && (
                                <p className="text-[11px] text-rose-500 mt-1 font-semibold flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3" />
                                    <span>{quickErrors.gender.message}</span>
                                </p>
                            )}
                        </div>
                    )}
                />

                {/* 5. الحالة الاجتماعية عبر Controller (يتم إخفاؤها أو تعطيلها إذا كان المريض طفلاً) */}
                {!isChild && (
                    <Controller
                        name="maritalStatus"
                        control={quickControl}
                        render={({ field }) => (
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                    {tr('الحالة الاجتماعية', 'Marital Status')} <span className="text-rose-500">*</span>
                                </label>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {[
                                        { id: 'MARRIED', label: tr('متزوج', 'Married') },
                                        { id: 'SINGLE', label: tr('أعزب', 'Single') },
                                        { id: 'WIDOWED', label: tr('أرمل / أرملة', 'Widowed') },
                                        { id: 'DIVORCED', label: tr('مطلق / مطلقة', 'Divorced') },
                                    ].map((item) => {
                                        const isSelected = (field.value || 'MARRIED') === item.id;
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => field.onChange(item.id)}
                                                className={cn(
                                                    'h-9 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-all cursor-pointer select-none',
                                                    isSelected
                                                        ? 'bg-[#074C3A] text-white border-[#074C3A] shadow-xs'
                                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                                )}
                                            >
                                                {isSelected && <Check className="w-3 h-3" />}
                                                <span>{item.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    />
                )}

                {/* 6. الوظيفة والعنوان (اختياري) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <Controller
                        name="occupation"
                        control={quickControl}
                        render={({ field }) => (
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    {tr('الوظيفة', 'Occupation')}{' '}
                                    <span className="text-slate-400 font-normal">{tr('(اختياري)', '(Optional)')}</span>
                                </label>
                                <input
                                    type="text"
                                    placeholder={
                                        isChild
                                            ? tr('طالب، حضانة...', 'Student, Preschool...')
                                            : tr('مثال: مهندس، معلم...', 'e.g. Engineer, Teacher...')
                                    }
                                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs placeholder:text-slate-400 focus:outline-none focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/15 transition-all"
                                    {...field}
                                    value={field.value || ''}
                                />
                            </div>
                        )}
                    />

                    <Controller
                        name="address"
                        control={quickControl}
                        render={({ field }) => (
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    {tr('العنوان / المدينة', 'Address / City')}{' '}
                                    <span className="text-slate-400 font-normal">{tr('(اختياري)', '(Optional)')}</span>
                                </label>
                                <input
                                    type="text"
                                    placeholder={tr('مثال: الزقازيق، القومية', 'e.g. Zagazig, Al-Qawmia')}
                                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs placeholder:text-slate-400 focus:outline-none focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/15 transition-all"
                                    {...field}
                                    value={field.value || ''}
                                />
                            </div>
                        )}
                    />
                </div>

            </div>

            {/* قسم الأمراض المزمنة */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[#FFFDF0] border border-amber-300 space-y-4 mt-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="font-bold text-xs sm:text-sm text-slate-800">
                        {tr('هل يعاني المريض من مرض مزمن؟', 'Does the patient have a chronic condition?')}{' '}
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

                {hasChronicDisease && (
                    <div className="space-y-3 pt-2 border-t border-amber-200/60 animate-in fade-in-50">
                        <div className="flex flex-wrap gap-2">
                            {CHRONIC_DISEASES.map((disease) => {
                                const isSelected = selectedDiseases.includes(disease.id);
                                const displayLabel = isAr ? disease.label : (CHRONIC_DISEASE_EN[disease.id] || disease.label);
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
                                        <span>{displayLabel}</span>
                                    </button>
                                );
                            })}

                            {/* الأمراض المزمنة المخصصة */}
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
                                    'Enter an unlisted chronic condition (e.g. Penicillin allergy, Rheumatism)...'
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

                        {quickErrors.chronicDiseases && (
                            <p className="text-xs text-rose-500 font-semibold">{quickErrors.chronicDiseases.message}</p>
                        )}
                    </div>
                )}
            </div>

            <div className="flex items-center gap-2.5 pt-1 mt-4">
                <button
                    type="button"
                    onClick={() => void submitQuickPatient()}
                    disabled={isCreatingPatient || isCreateMutation}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-98 text-white font-bold text-xs transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 shadow-xs"
                >
                    {isCreatingPatient || isCreateMutation ? (
                        <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{tr('جاري حفظ المريض...', 'Saving patient...')}</span>
                        </>
                    ) : (
                        <>
                            <Check className="w-3.5 h-3.5" />
                            <span>{tr('حفظ واختيار المريض', 'Save & Select Patient')}</span>
                        </>
                    )}
                </button>

                <button
                    type="button"
                    onClick={() => {
                        setIsQuickAddOpen(false);
                    }}
                    className="py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-bold text-xs transition-all cursor-pointer"
                >
                    {tr('إلغاء', 'Cancel')}
                </button>
            </div>
        </div>
    );
}
