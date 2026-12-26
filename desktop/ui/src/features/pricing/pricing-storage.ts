export interface ServicePriceItem {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  price: number;
  durationMinutes: number;
  dotColor: string;
}

export const DEFAULT_SERVICE_PRICES: ServicePriceItem[] = [
  {
    id: 'EXAMINATION',
    name: 'كشف جديد',
    nameEn: 'New Examination',
    description: 'كشف باطنة عامة وأمراض الكلى وفحص شامل مع قياس العلامات الحيوية',
    price: 300,
    durationMinutes: 15,
    dotColor: 'bg-[#0B7B5E]',
  },
  {
    id: 'FOLLOW_UP',
    name: 'إعادة كشف',
    nameEn: 'Follow Up',
    description: 'إعادة كشف ومتابعة تطور الحالة والتحاليل وضغط الدم والسكر',
    price: 50,
    durationMinutes: 10,
    dotColor: 'bg-emerald-500',
  },
  {
    id: 'OPERATION_FOLLOWUP',
    name: 'متابعة حالة مزمنة / غسيل',
    nameEn: 'Chronic / Dialysis Follow Up',
    description: 'متابعة دورية لمرضى القصور الكلوي أو الغسيل الكلوي أو زراعة الكلى',
    price: 0,
    durationMinutes: 15,
    dotColor: 'bg-amber-500',
  },
  {
    id: 'ENDOSCOPY',
    name: 'فحص بالسونار',
    nameEn: 'Ultrasound / Sonar Exam',
    description: 'فحص بالموجات فوق الصوتية (السونار) على البطن والحوض والكليتين وتوثيق الحالة',
    price: 200,
    durationMinutes: 20,
    dotColor: 'bg-teal-500',
  },
  {
    id: 'SURGERY',
    name: 'إجراء طبي / رسم قلب',
    nameEn: 'In-Clinic Procedure / ECG',
    description: 'إجراءات طبية بالعيادة مثل رسم القلب أو متابعة الوصلة الوعائية أو الفحص التخصصي',
    price: 500,
    durationMinutes: 30,
    dotColor: 'bg-purple-600',
  },
  {
    id: 'CONSULTATION',
    name: 'استشارة ومراجعة تحاليل',
    nameEn: 'Consultation & Labs Review',
    description: 'استشارة ومراجعة نتائج تحاليل وظائف الكلى والأملاح والأشعة والتقارير الطبية',
    price: 150,
    durationMinutes: 10,
    dotColor: 'bg-indigo-500',
  },
];

const PRICING_STORAGE_KEY = 'nafs_dr_amr_service_pricing_v1';
const PRICING_BROADCAST_CHANNEL = 'clinic-pricing-sync';

function normalizePricingItems(list: any[]): ServicePriceItem[] {
  return DEFAULT_SERVICE_PRICES.map((def) => {
    const found = list.find((p: any) => p && p.id === def.id);
    return found
      ? {
          ...def,
          ...found,
          price: Math.max(0, Number(found.price ?? def.price)),
          durationMinutes: Math.max(5, Number(found.durationMinutes ?? def.durationMinutes)),
        }
      : def;
  });
}

export function getStoredPricing(): ServicePriceItem[] {
  if (typeof window === 'undefined') return DEFAULT_SERVICE_PRICES;
  try {
    const raw = localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return DEFAULT_SERVICE_PRICES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return normalizePricingItems(parsed);
    }
  } catch (e) {
    console.error('Error loading pricing from localStorage:', e);
  }
  return DEFAULT_SERVICE_PRICES;
}

export function saveStoredPricing(items: ServicePriceItem[], broadcast = true): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const normalized = normalizePricingItems(items);
    const serialized = JSON.stringify(normalized);
    const prevRaw = localStorage.getItem(PRICING_STORAGE_KEY);
    const hasChanged = prevRaw !== serialized;
    if (hasChanged) {
      localStorage.setItem(PRICING_STORAGE_KEY, serialized);
      window.dispatchEvent(new CustomEvent('pricing-updated', { detail: normalized }));
    }
    if (broadcast && hasChanged && typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(PRICING_BROADCAST_CHANNEL);
        ch.postMessage({ items: normalized, ts: Date.now() });
        ch.close();
      } catch {}
    }
    return true;
  } catch (e) {
    console.error('Error saving pricing to localStorage:', e);
    return false;
  }
}

export async function syncPricingFromServer(): Promise<ServicePriceItem[]> {
  if (typeof window === 'undefined') return DEFAULT_SERVICE_PRICES;
  try {
    const res = await fetch('/api/pricing', { cache: 'no-store' });
    if (!res.ok) return getStoredPricing();
    const json = await res.json();
    const payload = Array.isArray(json?.payload)
      ? json.payload
      : Array.isArray(json)
      ? json
      : null;
    if (payload && payload.length > 0) {
      const normalized = normalizePricingItems(payload);
      saveStoredPricing(normalized, false);
      return normalized;
    }
  } catch {}
  return getStoredPricing();
}

export async function savePricingToServer(items: ServicePriceItem[]): Promise<boolean> {
  const normalized = normalizePricingItems(items);
  const localOk = saveStoredPricing(normalized, true);
  try {
    const res = await fetch('/api/pricing', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: normalized }),
    });
    if (res.ok) {
      const json = await res.json();
      const serverItems = Array.isArray(json?.payload) ? normalizePricingItems(json.payload) : normalized;
      saveStoredPricing(serverItems, true);
      return true;
    }
  } catch (e) {
    console.error('Error saving pricing to server:', e);
  }
  return localOk;
}

export function subscribePricingUpdates(onUpdate: (items: ServicePriceItem[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleDomEvent = (e: Event) => {
    const detail = (e as CustomEvent)?.detail;
    onUpdate(Array.isArray(detail) ? normalizePricingItems(detail) : getStoredPricing());
  };

  window.addEventListener('pricing-updated', handleDomEvent);

  let ch: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(PRICING_BROADCAST_CHANNEL);
      ch.onmessage = (ev) => {
        const items = ev?.data?.items;
        if (Array.isArray(items)) {
          saveStoredPricing(items, false);
        }
      };
    }
  } catch {}

  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === PRICING_STORAGE_KEY) {
      onUpdate(getStoredPricing());
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener('pricing-updated', handleDomEvent);
    window.removeEventListener('storage', handleStorage);
    if (ch) {
      try {
        ch.close();
      } catch {}
    }
  };
}

export function getPriceForType(typeId: string, fallback = 300): number {
  const list = getStoredPricing();
  const match = list.find((it) => it.id === typeId);
  return match !== undefined ? match.price : fallback;
}
