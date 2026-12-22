'use client';

import { useState, useCallback, useEffect } from 'react';

/** مفاتيح localStorage */
const STORAGE_KEY_PERSISTENT = 'clinic_rx_layout_v1';

/** الإعدادات الافتراضية — كل القيم بـ cm */
export interface RxLayout {
  /** سطر الاسم والبيانات */
  nameTop: number;        // top لسطر الاسم والتاريخ
  nameRight: number;      // right للاسم
  nameMaxWidth: number;   // maxWidth للاسم
  ageLeft: number;        // left للسن
  codeLeft: number;       // left للكود
  dateYearLeft: number;   // left لسنة التاريخ
  dateMonthLeft: number;  // left لشهر التاريخ
  dateDayLeft: number;    // left ليوم التاريخ

  /** التشخيص */
  diagTop: number;        // top للتشخيص
  diagLeft: number;       // left للتشخيص

  /** الأدوية */
  drugPaddingLeft: number;  // paddingLeft للكونتينر (3.5cm = هامش الورقة)
  drugPaddingRight: number; // paddingRight الداخلي
  drugFontSize: number;     // حجم خط اسم الدواء (px)

  /** الخطوط */
  nameFontSize: number;     // حجم خط الاسم
  ageFontSize: number;      // حجم خط السن
  dateFontSize: number;     // حجم خط التاريخ
  codeFontSize: number;     // حجم خط الكود
  diagFontSize: number;     // حجم خط التشخيص
}

export const DEFAULT_RX_LAYOUT: RxLayout = {
  nameTop: 5.65,
  nameRight: 0.9,
  nameMaxWidth: 4.45,
  ageLeft: 8.45,
  codeLeft: 2.1,
  dateYearLeft: 6.49,
  dateMonthLeft: 6.86,
  dateDayLeft: 7.42,
  diagTop: 6.98,
  diagLeft: 5.6,
  drugPaddingLeft: 3.5,
  drugPaddingRight: 1.2,
  drugFontSize: 16,
  nameFontSize: 12.5,
  ageFontSize: 11.5,
  dateFontSize: 13.5,
  codeFontSize: 12,
  diagFontSize: 13,
};

function loadFromStorage(key: string): RxLayout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // merge مع الافتراضي عشان لو في حقول جديدة تُضاف لاحقاً
    return { ...DEFAULT_RX_LAYOUT, ...parsed };
  } catch {
    return null;
  }
}

function saveToStorage(key: string, layout: RxLayout) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(layout));
    window.dispatchEvent(new CustomEvent<RxLayout>('clinic:rx-layout-updated', { detail: layout }));
  } catch {}
}

/**
 * Hook يدير إعدادات طباعة الروشتة.
 *
 * يوفر:
 * - `layout` — الإعدادات الحالية المُستخدمة للعرض والطباعة
 * - `persistentLayout` — الإعدادات المحفوظة دائماً
 * - `tempLayout` — تعديل مؤقت لطباعة واحدة فقط
 * - `isUsingTemp` — هل نحن في وضع التعديل المؤقت
 * - `setField` — تعديل حقل (يؤثر على temp أو persistent حسب الوضع)
 * - `savePersistent` — حفظ دائم
 * - `startOneTime` — بدء تعديل مؤقت (نسخة من persistent)
 * - `cancelOneTime` — إلغاء التعديل المؤقت والرجوع للمحفوظ
 * - `resetToDefaults` — إعادة كل شيء للافتراضي
 */
export function usePrescriptionLayout() {
  const [persistentLayout, setPersistentLayout] = useState<RxLayout>(() => {
    return loadFromStorage(STORAGE_KEY_PERSISTENT) ?? { ...DEFAULT_RX_LAYOUT };
  });

  const [tempLayout, setTempLayout] = useState<RxLayout | null>(null);
  const isUsingTemp = tempLayout !== null;

  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<RxLayout>).detail;
      if (detail) {
        setPersistentLayout({ ...DEFAULT_RX_LAYOUT, ...detail });
      }
    };
    window.addEventListener('clinic:rx-layout-updated', onSync);
    return () => window.removeEventListener('clinic:rx-layout-updated', onSync);
  }, []);

  // layout المُستخدم فعلياً للعرض
  const layout = isUsingTemp ? tempLayout! : persistentLayout;

  // تعديل حقل واحد
  const setField = useCallback(
    (key: keyof RxLayout, value: number) => {
      if (isUsingTemp) {
        setTempLayout((prev) => prev ? { ...prev, [key]: value } : prev);
      } else {
        setPersistentLayout((prev) => ({ ...prev, [key]: value }));
      }
    },
    [isUsingTemp]
  );

  // حفظ دائم (يحفظ ما هو في persistent الآن)
  const savePersistent = useCallback((layoutToSave?: RxLayout) => {
    const toSave = layoutToSave ?? persistentLayout;
    setPersistentLayout(toSave);
    saveToStorage(STORAGE_KEY_PERSISTENT, toSave);
  }, [persistentLayout]);

  // بدء وضع التعديل المؤقت — ينسخ persistent كنقطة بداية
  const startOneTime = useCallback(() => {
    setTempLayout({ ...persistentLayout });
  }, [persistentLayout]);

  // إلغاء التعديل المؤقت
  const cancelOneTime = useCallback(() => {
    setTempLayout(null);
  }, []);

  // حفظ المؤقت كـ persistent
  const promoteOneTimeToPersistent = useCallback(() => {
    if (tempLayout) {
      savePersistent(tempLayout);
      setTempLayout(null);
    }
  }, [tempLayout, savePersistent]);

  // إعادة للافتراضي (persistent)
  const resetToDefaults = useCallback(() => {
    setPersistentLayout({ ...DEFAULT_RX_LAYOUT });
    saveToStorage(STORAGE_KEY_PERSISTENT, DEFAULT_RX_LAYOUT);
    setTempLayout(null);
  }, []);

  // تحديث persistent من طرف خارجي (لو تغير)
  const updatePersistentField = useCallback((key: keyof RxLayout, value: number) => {
    setPersistentLayout((prev) => {
      const updated = { ...prev, [key]: value };
      saveToStorage(STORAGE_KEY_PERSISTENT, updated);
      return updated;
    });
  }, []);

  return {
    layout,
    persistentLayout,
    tempLayout,
    isUsingTemp,
    setField,
    savePersistent,
    updatePersistentField,
    startOneTime,
    cancelOneTime,
    promoteOneTimeToPersistent,
    resetToDefaults,
  };
}
