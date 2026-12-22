import { Setting } from '../models';

const DEFAULT_SETTINGS: Record<string, string> = {
  clinicName: 'عيادة د. عمرو للباطنة والكلى',
  doctorDisplayName: 'د. عمرو',
  specialty: 'الباطنة العامة وأمراض الكلى',
  address: '',
  phone: '',
  workingHoursText: 'السبت - الخميس: ٩ صباحاً - ٩ مساءً',
  defaultConsultationFee: '250',
  currencyCode: 'EGP',
  receptionMonthlyExpenseLimit: '1000',
};

export interface ClinicServicePriceItem {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  price: number;
  durationMinutes: number;
  dotColor: string;
}

const DEFAULT_SERVICE_PRICING: ClinicServicePriceItem[] = [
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

const SERVICE_PRICING_SETTING_KEY = 'clinic_service_pricing_v1';

export class SettingsService {
  async getAll(): Promise<Record<string, string>> {
    const docs = await Setting.find();
    const settings: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const doc of docs) {
      settings[doc._id] = doc.value;
    }
    return settings;
  }

  async update(body: Record<string, any>): Promise<Record<string, string>> {
    const updates = Object.entries(body).filter(([, v]) => v !== undefined && v !== null);

    await Promise.all(
      updates.map(([key, value]) =>
        Setting.findByIdAndUpdate(
          key,
          { _id: key, value: String(value) },
          { upsert: true, returnDocument: 'after' },
        ),
      ),
    );

    return this.getAll();
  }

  async getServicePricing(): Promise<ClinicServicePriceItem[]> {
    const doc = await Setting.findById(SERVICE_PRICING_SETTING_KEY);
    if (!doc?.value) return DEFAULT_SERVICE_PRICING;
    try {
      const parsed = JSON.parse(doc.value);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return DEFAULT_SERVICE_PRICING.map((def) => {
          const found = parsed.find((p: any) => p && p.id === def.id);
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
    } catch {}
    return DEFAULT_SERVICE_PRICING;
  }

  async updateServicePricing(items: any[]): Promise<ClinicServicePriceItem[]> {
    const list = Array.isArray(items) ? items : [];
    const normalized = DEFAULT_SERVICE_PRICING.map((def) => {
      const found = list.find((p: any) => p && p.id === def.id);
      return found
        ? {
            ...def,
            price: Math.max(0, Number(found.price ?? def.price)),
            durationMinutes: Math.max(5, Number(found.durationMinutes ?? def.durationMinutes)),
          }
        : def;
    });

    await Setting.findByIdAndUpdate(
      SERVICE_PRICING_SETTING_KEY,
      { _id: SERVICE_PRICING_SETTING_KEY, value: JSON.stringify(normalized) },
      { upsert: true, returnDocument: 'after' },
    );

    return normalized;
  }
}

export const settingsService = new SettingsService();
