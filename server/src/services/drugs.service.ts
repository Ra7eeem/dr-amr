import { Appointment, ClinicNote, Drug, DrugForm, Patient, Prescription, Setting } from '../models';
import { ConflictError } from '../utils/errors';

const LEGACY_ENT_NOTES: string[] = [
  'الإكثار من شرب المياه (2-3 لتر يوميا)',
  'تجنب المأكولات الحارة- الدسمة- المياه الغازية- الحمضيات- القهوة- الزنجبيل- النعناع',
  'تجنب النوم بعد الطعام مباشرة (فاصل زمني 3 ساعات)',
  'متابعة التنفس أثناء النوم',
  'CBC, PT, PTT, INR, SGPT, Creat., Random bl sugar',
  'الراحة الصوتية التامة وتجنب التحدث بصوت مرتفع',
  'استنشاق بخار ماء دافئ وتجنب التيارات الهوائية المباشرة والأتربة',
  'عدم استخدام أعواد تنظيف الأذن أو إدخال الماء للأذن',
];

const DEFAULT_CLINIC_NOTES: string[] = [
  'الامتناع التام عن المسكنات (مثل الفولتارين والكتافلام والبروفين) والأدوية مجهولة المصدر حفاظاً على الكلى',
  'تقليل ملح الطعام والابتعاد عن المخللات والأطعمة المملحة واللحوم المصنعة (< 2 جم صوديوم يومياً)',
  'تجنب الأطعمة الغنية بالبوتاسيوم (الموز، البرتقال، الطماطم المركزة، البطاطس، المانجو، التمر) والمشروبات الغازية الداكنة',
  'الإكثار من شرب المياه النظيفة (2.5 - 3 لتر يومياً) — ما لم يوصِ الطبيب بتحديد السوائل',
  'تجنب صبغات الأشعة المقطعية أو القسطرة قبل استشارة طبيب الكلى',
  'قياس ضغط الدم وتسجيله يومياً في جدول منتظم (صباحاً ومساءً) وإحضاره في المتابعة',
  'متابعة قياس السكر (صائم وبعد الأكل بساعتين) وتسجيل القراءات بانتظام',
  'مطلوب تحاليل وظائف كلى وأملاح: S. Creatinine, Urea, eGFR, Na, K, Ca, PO4, Uric Acid',
  'مطلوب تحليل بول كامل ونسبة الزلال بالبول: Urine Analysis + Urine ACR',
  'مطلوب تحاليل باطنة شاملة: CBC, Ferritin, TSAT, HbA1c, FBS/PPBS, Lipid Profile',
  'مطلوب تحاليل الكبد والغدد: ALT, AST, Serum Albumin, Bilirubin, PTH, Vitamin D',
  'مطلوب سونار على البطن والحوض والكليتين مع قياس البول المتبقي (Abdominopelvic & Renal US + PVR)',
  'تجنب المأكولات الدسمة والمقليات والدهون المشبعة، والالتزام بطعام صحي قليل الدهون',
  'عدم قياس الضغط أو سحب عينات دم أو تركيب كانيولا بالذراع الذي به الوصلة الوعائية للغسيل (AVF)',
];

const DEFAULT_DRUG_FORMS: Array<{ name: string; nameAr: string; defaultDose: string; isCustom: boolean }> = [
  { name: 'Tablet', nameAr: 'أقراص', defaultDose: 'قرص واحد', isCustom: false },
  { name: 'Capsule', nameAr: 'كبسولات', defaultDose: '1 كبسولة', isCustom: false },
  { name: 'Injection', nameAr: 'حقن', defaultDose: 'حقنة واحدة', isCustom: false },
  { name: 'Ampoule', nameAr: 'أمبول', defaultDose: 'حقنة واحدة', isCustom: false },
  { name: 'Vial', nameAr: 'فيال', defaultDose: 'حقنة واحدة', isCustom: false },
  { name: 'Pre-filled Syringe', nameAr: 'سرنجة معبأة جاهزة (SC/IV)', defaultDose: 'حقنة تحت الجلد', isCustom: false },
  { name: 'Sachet', nameAr: 'أكياس فوار', defaultDose: 'كيس واحد في نصف كوب ماء', isCustom: false },
  { name: 'Effervescent Tablet', nameAr: 'أقراص فوارة', defaultDose: 'قرص فوار في نصف كوب ماء', isCustom: false },
  { name: 'Granules', nameAr: 'حبيبات فوارة', defaultDose: 'كيس واحد في نصف كوب ماء', isCustom: false },
  { name: 'Powder', nameAr: 'مسحوق / بودرة', defaultDose: 'كيس واحد في نصف كوب ماء', isCustom: false },
  { name: 'Sublingual Tablet', nameAr: 'أقراص تحت اللسان', defaultDose: 'قرص تحت اللسان', isCustom: false },
  { name: 'ODT', nameAr: 'أقراص تذوب في الفم', defaultDose: 'قرص واحد يذوب بالفم', isCustom: false },
  { name: 'ODF', nameAr: 'شرائط تذوب في الفم', defaultDose: 'شريط واحد يذوب على اللسان', isCustom: false },
  { name: 'Chewable Tablet', nameAr: 'أقراص للمضغ', defaultDose: 'قرص للمضغ', isCustom: false },
  { name: 'Syrup', nameAr: 'شراب', defaultDose: '5 سم', isCustom: false },
  { name: 'Suspension', nameAr: 'معلق', defaultDose: '5 سم', isCustom: false },
  { name: 'Oral Solution', nameAr: 'محلول فموي', defaultDose: '5 سم', isCustom: false },
  { name: 'Oral Drops', nameAr: 'نقط بالفم', defaultDose: '5 نقط بالفم', isCustom: false },
  { name: 'IV Infusion', nameAr: 'محلول وريدي', defaultDose: 'زجاجة بالتنقيط الوريدي', isCustom: false },
  { name: 'Patch', nameAr: 'لصقات جلدية', defaultDose: 'لصقة واحدة موضعية تُغير يومياً', isCustom: false },
  { name: 'Inhaler', nameAr: 'بخاخ استنشاق', defaultDose: 'بختين استنشاق', isCustom: false },
  { name: 'Nebulizer Solution', nameAr: 'محلول جلسات استنشاق', defaultDose: 'أمبول واحد بجهاز الاستنشاق', isCustom: false },
  { name: 'Suppository', nameAr: 'لبوس', defaultDose: 'لبوسة واحدة', isCustom: false },
  { name: 'Cream', nameAr: 'كريم موضعي', defaultDose: 'دهان موضعي طبقة رقيقة صباحاً ومساءً', isCustom: false },
  { name: 'Ointment', nameAr: 'مرهم موضعي', defaultDose: 'دهان موضعي خفيف على المنطقة المصابة', isCustom: false },
  { name: 'Gel', nameAr: 'جل موضعي', defaultDose: 'دهان جل موضعي طبقة رقيقة على المكان المصاب', isCustom: false },
  { name: 'Lotion', nameAr: 'لوشن موضعي', defaultDose: 'دهان لوشن موضعي مع التدليك الخفيف', isCustom: false },
  { name: 'Eye Drops', nameAr: 'نقط عين', defaultDose: 'نقطة واحدة بالعين المصابة', isCustom: false },
  { name: 'Eye Ointment', nameAr: 'مرهم عين', defaultDose: 'دهان مرهم داخل جفن العين ليلاً', isCustom: false },
  { name: 'Mouthwash', nameAr: 'مضمضة وغسول فم', defaultDose: 'مضمضة 15 مل لمدة دقيقة ثم تبصق', isCustom: false },
  { name: 'Vaginal Suppository', nameAr: 'لبوس مهبلي', defaultDose: 'لبوسة مهبلية مساءً', isCustom: false },
  { name: 'Vaginal Cream', nameAr: 'كريم مهبلي', defaultDose: 'دهان موضعي مساءً', isCustom: false },
];

export class DrugsService {
  private static catalogSetupPromise: Promise<void> | null = null;
  private static lastUsageRecalcAt = 0;
  private static usageRecalcInFlight: Promise<void> | null = null;
  private static readonly USAGE_RECALC_MIN_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

  private static normalizeDrugForm(form?: string | null): string {
    return (form || '').trim() || 'Tablet';
  }

  private static makeDrugKey(name?: string | null, form?: string | null): string {
    return `${(name || '').toLowerCase().trim()}::${this.normalizeDrugForm(form).toLowerCase()}`;
  }

  private static buildExactInsensitiveRegex(value: string): RegExp {
    const escaped = value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escaped}$`, 'i');
  }

  /**
   * تهيئة فهارس الأدوية لمرة واحدة:
   * 1. إزالة فهرس name_1 الفريد القديم للسماح بنفس الاسم بأشكال دوائية مختلفة (مثل Tablet و Nasal Spray).
   * 2. دمج أي سجلات قديمة متطابقة في (الاسم + الشكل الدوائي) وتوحيد الشكل الفارغ إلى Tablet.
   */
  static async ensureDrugCatalogSetup(): Promise<void> {
    if (!this.catalogSetupPromise) {
      this.catalogSetupPromise = (async () => {
        try {
          const indexes = await Drug.collection.indexes();
          if (indexes.some((idx) => idx.name === 'name_1')) {
            await Drug.collection.dropIndex('name_1');
          }
        } catch {
          // تجاهل إذا كان الجدول أو الفهرس غير موجود بعد
        }

        // توحيد الشكل الدوائي الفارغ ومعالجة التكرارات القديمة المتطابقة تماماً في الاسم والشكل
        const allDrugs = await Drug.find().sort({ updatedAt: -1, createdAt: 1 });
        const keptByKey = new Map<string, any>();
        const deleteIds: string[] = [];
        const updates: any[] = [];

        for (const d of allDrugs) {
          const normalizedForm = this.normalizeDrugForm(d.form);
          const key = this.makeDrugKey(d.name, normalizedForm);
          const existing = keptByKey.get(key);

          if (!existing) {
            keptByKey.set(key, d);
            if ((d.form || '').trim() !== normalizedForm) {
              updates.push({
                updateOne: {
                  filter: { _id: d._id },
                  update: { $set: { form: normalizedForm } },
                },
              });
            }
          } else {
            // الاحتفاظ بالأكثر اكتمالاً في البيانات (التركيز/الجرعة/الاسم بحروف واضحة) وحذف النسخة المكررة المتطابقة
            const mergeSet: Record<string, any> = {};
            if (!existing.concentration && d.concentration) mergeSet.concentration = d.concentration;
            if (!existing.dose && d.dose) mergeSet.dose = d.dose;
            if (!existing.frequency && d.frequency) mergeSet.frequency = d.frequency;
            if (!existing.duration && d.duration) mergeSet.duration = d.duration;
            if (!existing.instructions && d.instructions) mergeSet.instructions = d.instructions;
            if (Object.keys(mergeSet).length > 0) {
              Object.assign(existing, mergeSet);
              updates.push({
                updateOne: {
                  filter: { _id: existing._id },
                  update: { $set: mergeSet },
                },
              });
            }
            deleteIds.push(String(d._id));
          }
        }

        if (updates.length > 0) {
          await Drug.bulkWrite(updates);
        }
        if (deleteIds.length > 0) {
          await Drug.deleteMany({ _id: { $in: deleteIds } });
        }
      })().catch((err) => {
        this.catalogSetupPromise = null;
        throw err;
      });
    }
    return this.catalogSetupPromise;
  }

  /**
   * تجميع مرات الصرف الحقيقية لكل دواء بحسب (الاسم + الشكل الدوائي)
   * مع استبعاد المرضى المحذوفين، المواعيد الملغاة، ونسخ الحفظ التلقائي المكررة لنفس الزيارة.
   */
  private static async aggregateRealDispensedCounts(dateRange?: {
    from?: Date | null;
    to?: Date | null;
  }) {
    const [deletedPatients, invalidAppointments] = await Promise.all([
      Patient.find({ deletedAt: { $ne: null } }).select('_id').lean(),
      Appointment.find({
        $or: [{ status: 'CANCELLED' }, { deletedAt: { $ne: null } }],
      })
        .select('_id')
        .lean(),
    ]);

    const deletedPatientIds = deletedPatients.map((p: any) => String(p._id));
    const invalidApptIds = invalidAppointments.map((a: any) => String(a._id));

    const match: any = {};
    if (deletedPatientIds.length > 0) {
      match.patientId = { $nin: deletedPatientIds };
    }
    if (invalidApptIds.length > 0) {
      match.appointmentId = { $nin: invalidApptIds };
    }

    const pipeline: any[] = [];
    if (Object.keys(match).length > 0) {
      pipeline.push({ $match: match });
    }
    if (dateRange?.from || dateRange?.to) {
      const exprAnd: any[] = [];
      if (dateRange.from) {
        exprAnd.push({ $gte: [{ $toDate: '$createdAt' }, dateRange.from] });
      }
      if (dateRange.to) {
        exprAnd.push({ $lte: [{ $toDate: '$createdAt' }, dateRange.to] });
      }
      if (exprAnd.length > 0) {
        pipeline.push({ $match: { $expr: { $and: exprAnd } } });
      }
    }

    const [result] = await Prescription.aggregate([
      ...pipeline,
      { $sort: { versionNumber: -1, createdAt: -1 } },
      {
        $group: {
          _id: { $ifNull: ['$visitId', '$_id'] },
          items: { $first: '$items' },
          createdAt: { $first: '$createdAt' },
        },
      },
      { $unwind: '$items' },
      {
        $project: {
          visitKey: '$_id',
          createdAt: '$createdAt',
          name: { $trim: { input: { $ifNull: ['$items.drugName', ''] } } },
          drugKey: { $toLower: { $trim: { input: { $ifNull: ['$items.drugName', ''] } } } },
          form: {
            $let: {
              vars: { f: { $trim: { input: { $ifNull: ['$items.form', ''] } } } },
              in: { $cond: [{ $eq: ['$$f', ''] }, 'Tablet', '$$f'] },
            },
          },
          concentration: { $trim: { input: { $ifNull: ['$items.concentration', ''] } } },
        },
      },
      { $match: { drugKey: { $ne: '' } } },
      {
        $addFields: {
          formKey: { $toLower: '$form' },
        },
      },
      {
        $group: {
          _id: { visitKey: '$visitKey', drugKey: '$drugKey', formKey: '$formKey' },
          name: { $first: '$name' },
          form: { $first: '$form' },
          concentration: { $first: '$concentration' },
          createdAt: { $first: '$createdAt' },
        },
      },
      {
        $facet: {
          byDrugForm: [
            {
              $group: {
                _id: { drugKey: '$_id.drugKey', formKey: '$_id.formKey' },
                name: { $first: '$name' },
                form: { $first: '$form' },
                concentration: { $first: '$concentration' },
                count: { $sum: 1 },
                lastPrescribed: { $max: '$createdAt' },
              },
            },
            { $sort: { count: -1, name: 1 } },
          ],
          distinctVisits: [
            { $group: { _id: '$_id.visitKey' } },
            { $count: 'total' },
          ],
        },
      },
    ]).option({ allowDiskUse: true });

    return {
      byDrugForm: result?.byDrugForm || [],
      totalDistinctPrescriptions: result?.distinctVisits?.[0]?.total || 0,
    };
  }

  /**
   * إعادة حساب عدد مرات الصرف الحقيقي لكل دواء بناءً على أحدث نسخة روشتة لكل زيارة فقط
   * وحسب (اسم الدواء + الشكل الدوائي) دون تضخم من الحفظ التلقائي أو خلط الأشكال الدوائية.
   * مزود بآلية حماية (Throttle + Dedup) لمنع إبطاء قاعدة البيانات عند تراكم مئات الآلاف من الروشتات.
   */
  static async recalculateAllUsageCounts(force = false): Promise<void> {
    if (
      !force &&
      this.lastUsageRecalcAt > 0 &&
      Date.now() - this.lastUsageRecalcAt < this.USAGE_RECALC_MIN_INTERVAL_MS
    ) {
      return;
    }

    if (this.usageRecalcInFlight) {
      return this.usageRecalcInFlight;
    }

    this.usageRecalcInFlight = (async () => {
      await this.ensureDrugCatalogSetup();
      const { byDrugForm } = await this.aggregateRealDispensedCounts();

      const realCountMap = new Map<string, number>();
      for (const row of byDrugForm) {
        if (row?._id?.drugKey) {
          const key = `${String(row._id.drugKey).toLowerCase().trim()}::${String(row._id.formKey || 'tablet').toLowerCase().trim()}`;
          realCountMap.set(key, row.count || 0);
        }
      }

      const allDrugs = await Drug.find().select('_id name form usageCount').lean();
      const ops: any[] = [];
      for (const d of allDrugs) {
        const key = this.makeDrugKey(d.name, d.form);
        const targetCount = realCountMap.get(key) ?? 0;
        if ((d.usageCount || 0) !== targetCount) {
          ops.push({
            updateOne: {
              filter: { _id: d._id },
              update: { $set: { usageCount: targetCount } },
            },
          });
        }
      }

      if (ops.length > 0) {
        await Drug.bulkWrite(ops);
      }

      this.lastUsageRecalcAt = Date.now();
    })().finally(() => {
      this.usageRecalcInFlight = null;
    });

    return this.usageRecalcInFlight;
  }

  static async searchDrugs(query = '', limit = 5000) {
    await this.ensureDrugCatalogSetup();
    const filter: any = { isActive: true };

    if (query.trim()) {
      const tokens = query.trim().split(/\s+/).filter(Boolean);
      const buildTokenOr = (tok: string) => {
        const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const flexible = escaped
          .replace(/[اأإآ]/g, '[اأإآ]')
          .replace(/[هة]/g, '[هة]')
          .replace(/[يى]/g, '[يى]')
          .replace(/(\d)(mg|gm|g|ml|mcg|iu|%)/gi, '$1\\s*$2');
        const rx = new RegExp(flexible, 'i');
        return [
          { name: rx },
          { concentration: rx },
          { form: rx },
          { dose: rx },
          { instructions: rx },
        ];
      };
      if (tokens.length === 1) {
        filter.$or = buildTokenOr(tokens[0]);
      } else if (tokens.length > 1) {
        filter.$and = tokens.map((tok) => ({ $or: buildTokenOr(tok) }));
      }
    }

    const drugs = await Drug.find(filter)
      .sort({ usageCount: -1, name: 1 })
      .limit(limit);

    return drugs.map((d) => ({
      id: d.id,
      name: d.name,
      form: d.form || 'Tablet',
      concentration: d.concentration || '',
      dose: d.dose || '',
      frequency: d.frequency || '',
      duration: d.duration || '',
      instructions: d.instructions || '',
      usageCount: d.usageCount || 0,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));
  }

  static async deleteDrug(id: string) {
    await Drug.findByIdAndDelete(id);
    return { success: true };
  }

  static async saveDrug(dto: {
    name: string;
    form?: string;
    concentration?: string;
    dose?: string;
    frequency?: string;
    duration?: string;
    instructions?: string;
    incrementUsage?: boolean;
  }) {
    await this.ensureDrugCatalogSetup();
    const name = dto.name.trim();
    if (!name) return null;

    const form = this.normalizeDrugForm(dto.form);
    const updateOps: any = {
      $setOnInsert: { name, usageCount: 0 },
      $set: {
        isActive: true,
        form,
        concentration: dto.concentration || '',
        dose: dto.dose || '',
        frequency: dto.frequency || '',
        duration: dto.duration || '',
        instructions: dto.instructions || '',
      },
    };

    const drug = await Drug.findOneAndUpdate(
      {
        name: this.buildExactInsensitiveRegex(name),
        form: this.buildExactInsensitiveRegex(form),
      },
      updateOps,
      { upsert: true, new: true }
    );

    void this.recalculateAllUsageCounts(false).catch(() => {});
    return drug.toJSON();
  }

  static async updateDrug(
    id: string,
    dto: {
      name?: string;
      form?: string;
      concentration?: string;
      dose?: string;
      frequency?: string;
      duration?: string;
      instructions?: string;
    }
  ) {
    await this.ensureDrugCatalogSetup();
    const existing = await Drug.findById(id);
    if (!existing) return null;

    const nextName = dto.name !== undefined ? dto.name.trim() : existing.name;
    const nextForm = dto.form !== undefined ? this.normalizeDrugForm(dto.form) : this.normalizeDrugForm(existing.form);

    const duplicate = await Drug.findOne({
      _id: { $ne: id },
      name: this.buildExactInsensitiveRegex(nextName),
      form: this.buildExactInsensitiveRegex(nextForm),
    }).lean();

    if (duplicate) {
      throw new ConflictError('يوجد دواء مسجل مسبقاً بنفس الاسم والشكل الدوائي');
    }

    const updateData: any = {};
    if (dto.name !== undefined) updateData.name = nextName;
    if (dto.form !== undefined) updateData.form = nextForm;
    if (dto.concentration !== undefined) updateData.concentration = dto.concentration;
    if (dto.dose !== undefined) updateData.dose = dto.dose;
    if (dto.frequency !== undefined) updateData.frequency = dto.frequency;
    if (dto.duration !== undefined) updateData.duration = dto.duration;
    if (dto.instructions !== undefined) updateData.instructions = dto.instructions;

    const updated = await Drug.findByIdAndUpdate(id, { $set: updateData }, { new: true });
    if (!updated) return null;

    void this.recalculateAllUsageCounts(false).catch(() => {});
    return updated.toJSON();
  }

  static async getDrugAnalytics(query: {
    period?: 'month' | '6months' | '1year' | 'custom';
    startDate?: string;
    endDate?: string;
  }) {
    await this.ensureDrugCatalogSetup();
    const now = new Date();
    let from: Date | null = null;
    let to: Date = now;

    if (query.startDate && query.endDate) {
      from = new Date(query.startDate + 'T00:00:00.000Z');
      to = new Date(query.endDate + 'T23:59:59.999Z');
    } else if (query.period === '6months') {
      from = new Date();
      from.setMonth(from.getMonth() - 6);
    } else if (query.period === '1year') {
      from = new Date();
      from.setFullYear(from.getFullYear() - 1);
    } else {
      // Default: last 30 days / month
      from = new Date();
      from.setMonth(from.getMonth() - 1);
    }

    // تجميع الأدوية الأكثر وصفاً من أحدث نسخة روشتة لكل زيارة فعلية في هذه الفترة حسب (الاسم + الشكل الدوائي)
    const { byDrugForm, totalDistinctPrescriptions } = await this.aggregateRealDispensedCounts(
      from ? { from, to } : undefined
    );
    const items = byDrugForm.slice(0, 50).map((a: any) => ({
      name: a.name,
      form: a.form || 'Tablet',
      concentration: a.concentration || '',
      count: a.count || 0,
      lastPrescribed: a.lastPrescribed,
    }));

    const totalItemsPrescribed = byDrugForm.reduce(
      (sum: number, item: any) => sum + (item.count || 0),
      0
    );

    return {
      period: query.period || 'month',
      from: from?.toISOString(),
      to: to.toISOString(),
      totalPrescriptions: totalDistinctPrescriptions,
      totalItemsPrescribed,
      items,
    };
  }

  static async getForms() {
    const formsMigrated = await Setting.findById('dr_amr_nephrology_forms_v1');
    if (!formsMigrated) {
      // Remove ENT-only non-custom forms and add Internal Med/Nephrology forms cleanly
      await DrugForm.deleteMany({
        isCustom: false,
        name: {
          $in: [
            'Ear Drops',
            'Ear Spray',
            'Nasal Drops',
            'Nasal Spray',
            'Nasal Gel',
            'Nasal Wash',
            'Oral Spray',
            'Gargle',
            'Inhalation Solution',
            'Lozenges',
          ],
        },
      });
      for (const df of DEFAULT_DRUG_FORMS) {
        await DrugForm.updateOne(
          { name: df.name },
          {
            $setOnInsert: {
              name: df.name,
              nameAr: df.nameAr,
              defaultDose: df.defaultDose,
              isCustom: false,
            },
          },
          { upsert: true },
        );
      }
      await Setting.findByIdAndUpdate(
        'dr_amr_nephrology_forms_v1',
        { $set: { value: 'true' } },
        { upsert: true },
      );
    }

    const count = await DrugForm.countDocuments();
    if (count === 0) {
      try {
        await DrugForm.insertMany(DEFAULT_DRUG_FORMS, { ordered: false });
      } catch {
        // ignore duplicate seed errors
      }
    }
    // توحيد الصيغ الافتراضية القديمة لـ 10 سم أو ملعقة صغيرة للأنواع السائلة لتكون متغيرة بالسم
    await DrugForm.updateMany(
      { isCustom: false, defaultDose: { $in: ['10 سم بالفم', '5 سم (ملعقة صغيرة)'] } },
      { $set: { defaultDose: '5 سم' } }
    );
    const customForms = await DrugForm.find().sort({ isCustom: -1, createdAt: 1 });
    return customForms.map((f) => ({
      id: f.id,
      name: f.name,
      nameAr: f.nameAr,
      defaultDose: f.defaultDose || '',
      defaultInstructions: f.defaultInstructions || '',
      isCustom: Boolean(f.isCustom),
    }));
  }

  static async saveForm(dto: {
    name: string;
    nameAr: string;
    defaultDose?: string;
    defaultInstructions?: string;
  }) {
    const name = dto.name.trim();
    const nameAr = dto.nameAr.trim();

    const form = await DrugForm.findOneAndUpdate(
      { name },
      {
        $set: {
          name,
          nameAr,
          defaultDose: dto.defaultDose || '',
          defaultInstructions: dto.defaultInstructions || '',
          isCustom: true,
        },
      },
      { upsert: true, new: true }
    );

    return {
      id: form.id,
      name: form.name,
      nameAr: form.nameAr,
      defaultDose: form.defaultDose || '',
      defaultInstructions: form.defaultInstructions || '',
      isCustom: Boolean(form.isCustom),
    };
  }

  static async updateForm(
    id: string,
    dto: {
      name?: string;
      nameAr?: string;
      defaultDose?: string;
      defaultInstructions?: string;
    }
  ) {
    const existing = await DrugForm.findById(id);
    if (!existing) return null;

    const updateData: any = {};
    if (dto.name !== undefined) updateData.name = dto.name.trim();
    if (dto.nameAr !== undefined) updateData.nameAr = dto.nameAr.trim();
    if (dto.defaultDose !== undefined) updateData.defaultDose = dto.defaultDose.trim();
    if (dto.defaultInstructions !== undefined) updateData.defaultInstructions = dto.defaultInstructions.trim();

    const form = await DrugForm.findByIdAndUpdate(id, { $set: updateData }, { new: true });
    if (!form) return null;

    // إذا تم تعديل اسم الشكل الدوائي، نحدّث جميع الأدوية المرتبطة بالاسم القديم تلقائياً
    if (updateData.name && existing.name && updateData.name !== existing.name) {
      await Drug.updateMany(
        { form: existing.name },
        { $set: { form: updateData.name } }
      );
    }

    return {
      id: form.id,
      name: form.name,
      nameAr: form.nameAr,
      defaultDose: form.defaultDose || '',
      defaultInstructions: form.defaultInstructions || '',
      isCustom: Boolean(form.isCustom),
    };
  }

  static async deleteForm(id: string) {
    await DrugForm.findByIdAndDelete(id);
    return { success: true };
  }

  static async seedDefaultNotesIfNeeded() {
    const nephrologyMigrated = await Setting.findById('dr_amr_nephrology_notes_v1');
    if (!nephrologyMigrated) {
      // Remove legacy untouched ENT starter instructions and seed Internal Med & Nephrology instructions
      await ClinicNote.deleteMany({ text: { $in: LEGACY_ENT_NOTES } });
      for (let idx = 0; idx < DEFAULT_CLINIC_NOTES.length; idx++) {
        const text = DEFAULT_CLINIC_NOTES[idx];
        await ClinicNote.updateOne(
          { text },
          {
            $setOnInsert: {
              text,
              usageCount: DEFAULT_CLINIC_NOTES.length - idx,
              isActive: true,
            },
          },
          { upsert: true },
        );
      }
      await Setting.findByIdAndUpdate(
        'clinic_notes_seeded_v1',
        { $set: { value: 'true' } },
        { upsert: true },
      );
      await Setting.findByIdAndUpdate(
        'dr_amr_nephrology_notes_v1',
        { $set: { value: 'true' } },
        { upsert: true },
      );
      return;
    }

    const existingCount = await ClinicNote.countDocuments();
    if (existingCount > 0) return;

    const alreadySeeded = await Setting.findById('clinic_notes_seeded_v1');
    if (alreadySeeded) return;

    try {
      await ClinicNote.insertMany(
        DEFAULT_CLINIC_NOTES.map((text, idx) => ({
          text,
          usageCount: DEFAULT_CLINIC_NOTES.length - idx,
          isActive: true,
        })),
        { ordered: false }
      );
    } catch {
      // ignore duplicate seed errors
    }

    await Setting.findByIdAndUpdate(
      'clinic_notes_seeded_v1',
      { $set: { value: 'true' } },
      { upsert: true }
    );
  }

  static async searchNotes(query = '', limit = 500) {
    await DrugsService.seedDefaultNotesIfNeeded();

    const filter: any = { isActive: true };
    if (query.trim()) {
      const tokens = query.trim().split(/\s+/).filter(Boolean);
      const buildTokenRegex = (tok: string) => {
        const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const flexible = escaped
          .replace(/[اأإآ]/g, '[اأإآ]')
          .replace(/[هة]/g, '[هة]')
          .replace(/[يى]/g, '[يى]');
        return { text: new RegExp(flexible, 'i') };
      };
      if (tokens.length === 1) {
        Object.assign(filter, buildTokenRegex(tokens[0]));
      } else if (tokens.length > 1) {
        filter.$and = tokens.map((tok) => buildTokenRegex(tok));
      }
    }

    const notes = await ClinicNote.find(filter)
      .sort({ usageCount: -1, updatedAt: -1, text: 1 })
      .limit(limit);

    return notes.map((n) => ({
      id: n.id,
      text: n.text,
      usageCount: n.usageCount || 0,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    }));
  }

  static async saveNote(dto: { text: string; incrementUsage?: boolean }) {
    const cleaned = String(dto?.text || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (cleaned.length < 2) return null;

    const escaped = cleaned.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existing = await ClinicNote.findOne({
      text: { $regex: `^${escaped}$`, $options: 'i' },
    });

    if (existing) {
      existing.isActive = true;
      if (dto.incrementUsage) {
        existing.usageCount = (existing.usageCount || 0) + 1;
      }
      await existing.save();
      return {
        id: existing.id,
        text: existing.text,
        usageCount: existing.usageCount || 0,
        createdAt: existing.createdAt,
        updatedAt: existing.updatedAt,
      };
    }

    const created = await ClinicNote.create({
      text: cleaned,
      usageCount: 1,
      isActive: true,
    });

    return {
      id: created.id,
      text: created.text,
      usageCount: created.usageCount || 1,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  }

  static async updateNote(id: string, dto: { text?: string }) {
    const cleaned = String(dto?.text || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (cleaned.length < 2) return null;

    const updated = await ClinicNote.findByIdAndUpdate(
      id,
      { $set: { text: cleaned, isActive: true } },
      { new: true }
    );
    return updated
      ? {
          id: updated.id,
          text: updated.text,
          usageCount: updated.usageCount || 0,
          createdAt: updated.createdAt,
          updatedAt: updated.updatedAt,
        }
      : null;
  }

  static async deleteNote(id: string) {
    await ClinicNote.findByIdAndDelete(id);
    return { success: true };
  }
}
