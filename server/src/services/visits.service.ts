import { Visit, Patient, Prescription, Drug, Appointment } from '../models';
import { NotFoundError, ConflictError, BadRequestError } from '../utils/errors';
import { logAudit } from '../utils/audit';
import { RealtimeService } from '../realtime/socket.server';
import { DrugsService } from './drugs.service';

export class VisitsService {
  static async getVisitById(id: string, actorId: string) {
    const visit = await Visit.findById(id);
    if (!visit) throw new NotFoundError('Visit not found');

    const [patient, prescriptions] = await Promise.all([
      Patient.findById(visit.patientId).select(
        'id fileNumber age fullName phone gender dateOfBirth allergies chronicConditions generalNotes',
      ),
      Prescription.find({ visitId: visit.id }).sort({ versionNumber: -1 }),
    ]);

    await logAudit({
      userId: actorId,
      action: 'READ',
      entityType: 'Visit',
      entityId: id,
    });

    return {
      ...visit.toJSON(),
      patient: patient ? patient.toJSON() : null,
      prescriptions: prescriptions.map((p) => p.toJSON()),
      attachments: [],
    };
  }

  static async autosaveVisit(id: string, dto: any, actorId: string, ip = '') {
    const { version, complaint, diagnosis, notes, instructions, followUpDate, entExamination } = dto;

    let visit = await Visit.findById(id);
    if (!visit) {
      visit = await Visit.findOne({ appointmentId: id });
    }
    if (!visit) {
      const appt = await Appointment.findById(id);
      if (appt) {
        visit = await Visit.create({
          appointmentId: appt.id,
          patientId: appt.patientId,
          doctorId: appt.doctorId || actorId,
          status: 'OPEN',
          version: 1,
        });
      }
    }
    if (!visit) throw new NotFoundError('Visit not found');

    if (visit.status === 'CLOSED') {
      visit.status = 'OPEN';
      visit.closedAt = undefined;
    }

    if (version !== undefined && version !== null && Number(version) !== visit.version) {
      console.warn(
        `[VisitsService] Visit version mismatch: server=${visit.version}, client=${version}. Syncing to server version.`,
      );
    }

    const before = visit.toJSON();

    if (complaint !== undefined) visit.complaint = complaint;
    if (diagnosis !== undefined) visit.diagnosis = diagnosis;
    if (notes !== undefined) visit.notes = notes;
    if (instructions !== undefined) visit.instructions = instructions;
    if (entExamination !== undefined) {
      visit.entExamination = entExamination;
      visit.markModified('entExamination');
    }
    if (followUpDate !== undefined) {
      visit.followUpDate = followUpDate ? new Date(followUpDate) : undefined;
    }
    visit.version = (visit.version || 0) + 1;

    // حفظ فوري ومباشر في MongoDB باستخدام $set لضمان حفظ Mixed types
    await Visit.updateOne(
      { _id: visit._id },
      {
        $set: {
          complaint: visit.complaint,
          diagnosis: visit.diagnosis,
          notes: visit.notes,
          instructions: visit.instructions,
          followUpDate: visit.followUpDate,
          entExamination: visit.entExamination,
          version: visit.version,
          status: visit.status,
          closedAt: visit.closedAt,
          updatedAt: new Date(),
        },
      }
    );

    // مزامنة فورية للأدوية في نموذج Prescription لضمان حفظ الروشتة في أي وقت
    if (entExamination?.prescriptionItems && Array.isArray(entExamination.prescriptionItems)) {
      const validItems = entExamination.prescriptionItems.filter(
        (it: any) => it && it.drugName && it.drugName.trim().length > 0
      );
      try {
        const { Prescription } = await import('../models');
        const existingRx = await Prescription.findOne({
          $or: [{ visitId: visit._id }, { appointmentId: visit.appointmentId }],
        });
        if (validItems.length > 0) {
          const mappedItems = validItems.map((it: any, sIdx: number) => ({
            drugName: it.drugName.trim(),
            form: it.form?.trim() || 'Tablet',
            concentration: it.concentration?.trim() || null,
            dose: it.dose?.trim() || 'حسب الإرشاد',
            frequency: it.frequency?.trim() || 'يومياً',
            duration: it.duration?.trim() || '',
            instructions: it.instructions?.trim() || null,
            sortOrder: sIdx,
          }));

          if (existingRx) {
            existingRx.items = mappedItems as any;
            existingRx.notes = entExamination.treatmentNotes || notes || '';
            if (visit.appointmentId && !(existingRx as any).appointmentId) {
              (existingRx as any).appointmentId = visit.appointmentId;
            }
            existingRx.markModified('items');
            await existingRx.save();
          } else {
            await Prescription.create({
              visitId: visit._id,
              appointmentId: visit.appointmentId,
              patientId: visit.patientId,
              doctorId: visit.doctorId || actorId,
              notes: entExamination.treatmentNotes || notes || '',
              items: mappedItems,
            });
          }
        } else if (existingRx) {
          await Prescription.deleteOne({ _id: existingRx._id });
        }
      } catch (rxErr) {
        console.error('[VisitsService] Failed to sync prescription in autosave:', rxErr);
      }
    }

    // مزامنة استمارة الكشف وكود المريض (fileNumber) مع الملف الدائم وبث التحديث لحظياً عند تغيير الكود
    if (entExamination !== undefined && entExamination !== null) {
      try {
        const patientDoc = await Patient.findById(visit.patientId);
        if (patientDoc) {
          const prevFileNo = patientDoc.fileNumber || '';
          const incomingFileNo =
            typeof entExamination.fileNo === 'string' ? entExamination.fileNo.trim() : '';
          const fileNoChanged = Boolean(incomingFileNo && incomingFileNo !== prevFileNo);
          const syncedFileNo = incomingFileNo || prevFileNo;

          if (fileNoChanged) {
            patientDoc.fileNumber = incomingFileNo;
          }
          // حفظ التاريخ المرضي المزمن والمستقر فقط في masterExamination دون نسخ قياسات أو سونار زيارة واحدة لزيارات مستقبلية
          const rawIm = entExamination.internalMed || {};
          const rawRh = rawIm.renalHistory || {};
          patientDoc.masterExamination = {
            fileNo: syncedFileNo || entExamination.fileNo || '',
            residence: entExamination.residence || '',
            maritalStatus: entExamination.maritalStatus || '',
            work: entExamination.work || '',
            habits: entExamination.habits || '',
            smokingIndex: entExamination.smokingIndex || '',
            medicalProblems: entExamination.medicalProblems || '',
            drugs: entExamination.drugs || '',
            previousOperationsNotRelated: entExamination.previousOperationsNotRelated || '',
            previousOperationsRelated: entExamination.previousOperationsRelated || '',
            familyHistory: entExamination.familyHistory || '',
            internalMed: {
              renalHistory: {
                dm: Boolean(rawRh.dm),
                dmDuration: rawRh.dmDuration || '',
                htn: Boolean(rawRh.htn),
                htnDuration: rawRh.htnDuration || '',
                ckd: Boolean(rawRh.ckd),
                ckdDuration: rawRh.ckdDuration || '',
                ihdOrHf: Boolean(rawRh.ihdOrHf),
                cldOrHepatitis: Boolean(rawRh.cldOrHepatitis),
                stonesOrUti: Boolean(rawRh.stonesOrUti),
                autoimmune: Boolean(rawRh.autoimmune),
                nephrotoxins: rawRh.nephrotoxins || '',
                allergies: rawRh.allergies || '',
                dialysisStatus: rawRh.dialysisStatus || 'none',
                dialysisSessionsPerWeek: rawRh.dialysisSessionsPerWeek || '',
                vascularAccess: rawRh.vascularAccess || '',
                transplantYear: rawRh.transplantYear || '',
                selectedSymptoms: [],
              },
            },
          };
          patientDoc.markModified('masterExamination');
          await patientDoc.save();

          if (fileNoChanged) {
            await Visit.updateMany(
              { patientId: visit.patientId, status: 'OPEN', _id: { $ne: visit._id } },
              { $set: { 'entExamination.fileNo': incomingFileNo } },
            );
            try {
              RealtimeService.emitPatientUpdated({
                patientId: patientDoc.id,
                fileNumber: patientDoc.fileNumber,
                fullName: patientDoc.fullName,
              });
            } catch {}
          }
        }
      } catch (pErr) {
        console.error('[VisitsService] Failed to sync masterExamination / fileNumber to Patient:', pErr);
      }
    }

    await logAudit({
      userId: actorId,
      action: 'UPDATE',
      entityType: 'Visit',
      entityId: id,
      before,
      after: visit.toJSON(),
      ip,
    });

    return {
      ...visit.toJSON(),
      version: visit.version,
    };
  }

  static async closeVisit(id: string, actorId: string, ip = '') {
    let visit = await Visit.findById(id);
    if (!visit) {
      visit = await Visit.findOne({ appointmentId: id });
    }
    if (!visit) throw new NotFoundError('Visit not found');

    if (visit.status === 'CLOSED') {
      return visit.toJSON();
    }

    visit.status = 'CLOSED';
    visit.closedAt = new Date();
    await visit.save();

    await logAudit({
      userId: actorId,
      action: 'CLOSE',
      entityType: 'Visit',
      entityId: id,
      ip,
    });

    return visit.toJSON();
  }

  static async reopenVisit(id: string, actorId: string, ip = '') {
    const visit = await Visit.findById(id);
    if (!visit) throw new NotFoundError('Visit not found');

    if (visit.status === 'OPEN') {
      return visit.toJSON();
    }

    visit.status = 'OPEN';
    visit.closedAt = undefined;
    await visit.save();

    await logAudit({
      userId: actorId,
      action: 'REOPEN',
      entityType: 'Visit',
      entityId: id,
      ip,
    });

    return visit.toJSON();
  }

  static async addPrescription(visitId: string, dto: any, actorId: string, ip = '') {
    const { items, notes } = dto;

    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new BadRequestError('Prescription items are required');
    }

    let visit = await Visit.findById(visitId);
    if (!visit) {
      visit = await Visit.findOne({ appointmentId: visitId });
    }
    if (!visit) throw new NotFoundError('Visit not found');

    const validItems = items.filter((item: any) => item && item.drugName && item.drugName.trim());
    if (validItems.length === 0) {
      throw new BadRequestError('Prescription items are required');
    }

    const latest = await Prescription.findOne({ visitId: visit.id }).sort({ versionNumber: -1 });

    const formattedItems = validItems.map((item: any, idx: number) => ({
      drugName: item.drugName.trim(),
      form: item.form?.trim() || null,
      concentration: item.concentration?.trim() || null,
      dose: item.dose?.trim() || 'حسب الإرشاد',
      frequency: item.frequency?.trim() || 'يومياً',
      duration: item.duration?.trim() || '',
      instructions: item.instructions?.trim() || null,
      sortOrder: item.sortOrder ?? idx,
    }));

    const normalizeRxSnapshot = (rxNotes: any, rxItems: any[]) =>
      JSON.stringify({
        notes: (rxNotes || '').toString().trim(),
        items: (rxItems || []).map((it: any) => ({
          drugName: (it.drugName || '').toString().trim(),
          form: (it.form || '').toString().trim(),
          concentration: (it.concentration || '').toString().trim(),
          dose: (it.dose || '').toString().trim(),
          frequency: (it.frequency || '').toString().trim(),
          duration: (it.duration || '').toString().trim(),
          instructions: (it.instructions || '').toString().trim(),
        })),
      });

    // إذا لم يتغير محتوى الروشتة عن آخر نسخة محفوظة لنفس الزيارة (مثلاً عند الحفظ التلقائي)، نعيد نفس النسخة ولا نضخم العداد
    if (
      latest &&
      normalizeRxSnapshot(latest.notes, latest.items || []) ===
        normalizeRxSnapshot(notes, formattedItems)
    ) {
      return latest.toJSON();
    }

    const versionNumber = (latest?.versionNumber || 0) + 1;

    const prescription = await Prescription.create({
      visitId: visit.id,
      appointmentId: visit.appointmentId,
      patientId: visit.patientId,
      doctorId: visit.doctorId,
      versionNumber,
      supersedesId: latest?.id || null,
      notes: notes || null,
      items: formattedItems,
    });

    await DrugsService.ensureDrugCatalogSetup();

    await Promise.all(
      formattedItems.map((item: any) => {
        const drugName = item.drugName.trim();
        const drugForm = (item.form || '').trim() || 'Tablet';
        const escapedDrug = drugName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const escapedForm = drugForm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return Drug.findOneAndUpdate(
          {
            name: { $regex: `^${escapedDrug}$`, $options: 'i' },
            form: { $regex: `^${escapedForm}$`, $options: 'i' },
          },
          {
            $setOnInsert: { name: drugName, form: drugForm },
            ...(versionNumber === 1 ? { $inc: { usageCount: 1 } } : {}),
            $set: {
              isActive: true,
              form: drugForm,
              ...(item.concentration ? { concentration: item.concentration } : {}),
              ...(item.dose ? { dose: item.dose } : {}),
              ...(item.frequency ? { frequency: item.frequency } : {}),
              ...(item.duration ? { duration: item.duration } : {}),
              ...(item.instructions ? { instructions: item.instructions } : {}),
            },
          },
          { upsert: true, new: true },
        );
      }),
    );

    // مزامنة عداد مرات الصرف الفعلي في الخلفية بدون حجب واجهة الطبيب (مع حماية Throttle)
    setImmediate(() => {
      void DrugsService.recalculateAllUsageCounts(false).catch((e) =>
        console.warn('recalculateAllUsageCounts warning:', e),
      );
    });

    await logAudit({
      userId: actorId,
      action: 'CREATE',
      entityType: 'Prescription',
      entityId: prescription.id,
      after: { versionNumber, itemsCount: formattedItems.length },
      ip,
    });

    return prescription.toJSON();
  }

  /**
   * 🔍 البحث الطبي السريري الشامل عبر كافة استمارات الكشف والروشتات
   * يتيح للطبيب كتابة أي كلمة (مثال: x-ray, Augmentin, انحراف حاجز) والحصول على قائمة المرضى فوراً
   */
  static async clinicalSearch(query: string, _actorId: string, fromDate?: string, toDate?: string) {
    const term = (query || '').trim();
    const from = (fromDate || '').trim();
    const to = (toDate || '').trim();

    if (!term && !from && !to) {
      return [];
    }

    const normalizeClinical = (text?: string | null): string => {
      if (!text) return '';
      return text
        .toString()
        .trim()
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/(\d)\s+(mg|gm|g|ml|mcg|iu|%)\b/gi, '$1$2')
        .replace(/\s+/g, ' ');
    };

    const buildArabicRegex = (rawToken: string): RegExp => {
      const escapedToken = rawToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const flexiblePattern = escapedToken
        .replace(/[اأإآ]/g, '[اأإآ]')
        .replace(/[هة]/g, '[هة]')
        .replace(/[يى]/g, '[يى]')
        .replace(/(\d)(mg|gm|g|ml|mcg|iu|%)/gi, '$1\\s*$2');
      return new RegExp(flexiblePattern, 'i');
    };

    const rawTokens = term.split(/\s+/).filter(Boolean);
    const normTerm = normalizeClinical(term);
    const normTokens = normTerm.split(' ').filter(Boolean);
    const tokenRegexes = rawTokens.map(buildArabicRegex);

    // تطابق كامل: كل كلمات البحث موجودة في النص (لا فرق بين small/capital لأن كلاهما lowerCase)
    const matchesAllTokens = (value?: string | null): boolean => {
      if (!value || typeof value !== 'string') return false;
      if (normTokens.length === 0) return true;
      const normVal = normalizeClinical(value);
      return normTokens.every((t) => normVal.includes(t));
    };

    // تطابق جزئي لحقل واحد عند تعدد الكلمات عبر حقول مختلفة في نفس الزيارة
    const matchesAnyToken = (value?: string | null): boolean => {
      if (!value || typeof value !== 'string') return false;
      if (normTokens.length === 0) return true;
      const normVal = normalizeClinical(value);
      return normTokens.some((t) => normVal.includes(t));
    };

    const scoreFieldMatch = (value: string, categoryWeight: number): number => {
      if (normTokens.length === 0) return categoryWeight;
      const normVal = normalizeClinical(value);
      let score = categoryWeight;
      if (normVal === normTerm) score += 500;
      else if (normVal.startsWith(normTerm)) score += 250;
      else if (normVal.includes(normTerm)) score += 120;

      const words = normVal.split(/[\s\-_/(),.:;]+/).filter(Boolean);
      for (const tok of normTokens) {
        if (words.some((w) => w === tok)) score += 80;
        else if (words.some((w) => w.startsWith(tok))) score += 45;
        else if (normVal.includes(tok)) score += 15;
      }
      return score;
    };

    const dateQuery: Record<string, any> = {};
    if (from) {
      const d = new Date(`${from}T00:00:00.000Z`);
      if (!Number.isNaN(d.getTime())) {
        // هامش 12 ساعة فقط لفروق التوقيت، والفلترة الدقيقة تتم عبر isWithinRange
        d.setUTCHours(d.getUTCHours() - 12);
        dateQuery.$gte = d;
      }
    }
    if (to) {
      const d = new Date(`${to}T23:59:59.999Z`);
      if (!Number.isNaN(d.getTime())) {
        d.setUTCHours(d.getUTCHours() + 12);
        dateQuery.$lte = d;
      }
    }
    const createdAtFilter = Object.keys(dateQuery).length > 0 ? { createdAt: dateQuery } : {};

    const buildRxOr = (rxTokenRegex: RegExp) => [
      { 'items.drugName': rxTokenRegex },
      { 'items.instructions': rxTokenRegex },
      { 'items.dose': rxTokenRegex },
      { 'items.form': rxTokenRegex },
      { 'items.concentration': rxTokenRegex },
      { notes: rxTokenRegex },
    ];

    // 1. البحث في الروشتات والأدوية (نأخذ أحدث نسخة روشتة فقط لكل زيارة قبل الفلترة والحد حتى لا تستهلك نسخ الحفظ التلقائي الحد الأقصى)
    const rxSearchCriteria: Record<string, any> = {};
    if (tokenRegexes.length === 1) {
      rxSearchCriteria.$or = buildRxOr(tokenRegexes[0]);
    } else if (tokenRegexes.length > 1) {
      rxSearchCriteria.$and = tokenRegexes.map((tr) => ({ $or: buildRxOr(tr) }));
    }
    const rxPipeline: any[] = [];
    if (Object.keys(createdAtFilter).length > 0) {
      rxPipeline.push({ $match: createdAtFilter });
    }
    rxPipeline.push(
      { $sort: { versionNumber: -1, createdAt: -1 } },
      {
        $group: {
          _id: { $ifNull: ['$visitId', '$_id'] },
          doc: { $first: '$$ROOT' },
        },
      },
      { $replaceRoot: { newRoot: '$doc' } },
    );
    if (Object.keys(rxSearchCriteria).length > 0) {
      rxPipeline.push({ $match: rxSearchCriteria });
    }
    rxPipeline.push({ $sort: { createdAt: -1 } }, { $limit: 2000 });
    const matchingPrescriptions = await Prescription.aggregate(rxPipeline).option({
      allowDiskUse: true,
    });

    const buildVisitOr = (vTokenRegex: RegExp) => [
      { complaint: vTokenRegex },
      { diagnosis: vTokenRegex },
      { notes: vTokenRegex },
      { instructions: vTokenRegex },
      { 'entExamination.complaint': vTokenRegex },
      { 'entExamination.diagnosis': vTokenRegex },
      { 'entExamination.historyOfPresentIllness': vTokenRegex },
      { 'entExamination.medicalProblems': vTokenRegex },
      { 'entExamination.drugs': vTokenRegex },
      { 'entExamination.previousOperationsRelated': vTokenRegex },
      { 'entExamination.previousOperationsNotRelated': vTokenRegex },
      { 'entExamination.familyHistory': vTokenRegex },
      { 'entExamination.investigations': vTokenRegex },
      { 'entExamination.investigations.present': vTokenRegex },
      { 'entExamination.investigations.presentRevealed': vTokenRegex },
      { 'entExamination.investigations.need': vTokenRegex },
      { 'entExamination.investigations.needRevealed': vTokenRegex },
      { 'entExamination.investigations.presentList.name': vTokenRegex },
      { 'entExamination.investigations.presentList.revealed': vTokenRegex },
      { 'entExamination.investigations.needList.name': vTokenRegex },
      { 'entExamination.investigations.needList.revealed': vTokenRegex },
      { 'entExamination.investigations.present.name': vTokenRegex },
      { 'entExamination.investigations.present.revealed': vTokenRegex },
      { 'entExamination.investigations.need.name': vTokenRegex },
      { 'entExamination.investigations.need.revealed': vTokenRegex },
      { 'entExamination.prescriptionItems.drugName': vTokenRegex },
      { 'entExamination.prescriptionItems.concentration': vTokenRegex },
      { 'entExamination.prescriptionItems.dose': vTokenRegex },
      { 'entExamination.prescriptionItems.form': vTokenRegex },
      { 'entExamination.prescriptionItems.instructions': vTokenRegex },
      { 'entExamination.treatmentNotes': vTokenRegex },
      { 'entExamination.operationNeeded': vTokenRegex },
      { 'entExamination.operativeData': vTokenRegex },
      { 'entExamination.secondVisitNotes': vTokenRegex },
      { 'entExamination.thirdVisitNotes': vTokenRegex },
      { 'entExamination.additionalVisits.notes': vTokenRegex },
      { 'entExamination.additionalVisits.label': vTokenRegex },
      { 'entExamination.visits.notes': vTokenRegex },
      // حقول الباطنة والكلى والسونار (Internal Medicine & Nephrology)
      { 'entExamination.internalMed.vitals.bpSystolic': vTokenRegex },
      { 'entExamination.internalMed.vitals.bpDiastolic': vTokenRegex },
      { 'entExamination.internalMed.vitals.rbs': vTokenRegex },
      { 'entExamination.internalMed.renalHistory.selectedSymptoms': vTokenRegex },
      { 'entExamination.internalMed.renalHistory.nephrotoxins': vTokenRegex },
      { 'entExamination.internalMed.renalHistory.dialysisStatus': vTokenRegex },
      { 'entExamination.internalMed.renalHistory.vascularAccess': vTokenRegex },
      { 'entExamination.internalMed.renalHistory.transplantYear': vTokenRegex },
      { 'entExamination.internalMed.systemic.generalAppearance': vTokenRegex },
      { 'entExamination.internalMed.systemic.edemaGrade': vTokenRegex },
      { 'entExamination.internalMed.systemic.cvs': vTokenRegex },
      { 'entExamination.internalMed.systemic.chest': vTokenRegex },
      { 'entExamination.internalMed.systemic.abdomen': vTokenRegex },
      { 'entExamination.internalMed.systemic.liver': vTokenRegex },
      { 'entExamination.internalMed.systemic.spleen': vTokenRegex },
      { 'entExamination.internalMed.systemic.ascites': vTokenRegex },
      { 'entExamination.internalMed.systemic.renalAngleTenderness': vTokenRegex },
      { 'entExamination.internalMed.systemic.avfExam': vTokenRegex },
      { 'entExamination.internalMed.systemic.cnsAndFoot': vTokenRegex },
      { 'entExamination.internalMed.labs.creatinine': vTokenRegex },
      { 'entExamination.internalMed.labs.urea': vTokenRegex },
      { 'entExamination.internalMed.labs.creatinineClearance': vTokenRegex },
      { 'entExamination.internalMed.labs.na': vTokenRegex },
      { 'entExamination.internalMed.labs.k': vTokenRegex },
      { 'entExamination.internalMed.labs.ca': vTokenRegex },
      { 'entExamination.internalMed.labs.po4': vTokenRegex },
      { 'entExamination.internalMed.labs.uricAcid': vTokenRegex },
      { 'entExamination.internalMed.labs.ph': vTokenRegex },
      { 'entExamination.internalMed.labs.pco2': vTokenRegex },
      { 'entExamination.internalMed.labs.hco3': vTokenRegex },
      { 'entExamination.internalMed.labs.pth': vTokenRegex },
      { 'entExamination.internalMed.labs.vitD': vTokenRegex },
      { 'entExamination.internalMed.labs.hb': vTokenRegex },
      { 'entExamination.internalMed.labs.wbc': vTokenRegex },
      { 'entExamination.internalMed.labs.platelets': vTokenRegex },
      { 'entExamination.internalMed.labs.esr': vTokenRegex },
      { 'entExamination.internalMed.labs.ferritin': vTokenRegex },
      { 'entExamination.internalMed.labs.bloodSugar': vTokenRegex },
      { 'entExamination.internalMed.labs.fbs': vTokenRegex },
      { 'entExamination.internalMed.labs.ppbs': vTokenRegex },
      { 'entExamination.internalMed.labs.hba1c': vTokenRegex },
      { 'entExamination.internalMed.labs.alt': vTokenRegex },
      { 'entExamination.internalMed.labs.ast': vTokenRegex },
      { 'entExamination.internalMed.labs.totalProtein': vTokenRegex },
      { 'entExamination.internalMed.labs.albumin': vTokenRegex },
      { 'entExamination.internalMed.labs.bilirubin': vTokenRegex },
      { 'entExamination.internalMed.labs.cholesterol': vTokenRegex },
      { 'entExamination.internalMed.labs.ldl': vTokenRegex },
      { 'entExamination.internalMed.labs.tg': vTokenRegex },
      { 'entExamination.internalMed.labs.urineProtein': vTokenRegex },
      { 'entExamination.internalMed.labs.urinePus': vTokenRegex },
      { 'entExamination.internalMed.labs.urineRbc': vTokenRegex },
      { 'entExamination.internalMed.labs.acr': vTokenRegex },
      { 'entExamination.internalMed.labs.protein24h': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCulture.result': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCulture.organism': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCulture.colonyCount': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCulture.notes': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCulture.sensitivities.antibiotic': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCultures.result': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCultures.organism': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCultures.colonyCount': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCultures.notes': vTokenRegex },
      { 'entExamination.internalMed.labs.urineCultures.sensitivities.antibiotic': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.rtKidney.sizeCm': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.rtKidney.echogenicity': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.rtKidney.hydronephrosis': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.rtKidney.stonesOrCysts': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.ltKidney.sizeCm': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.ltKidney.echogenicity': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.ltKidney.hydronephrosis': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.ltKidney.stonesOrCysts': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.bladder': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.liver': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.fattyLiverGrade': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.gallbladder': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.spleen': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.prostate': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.ascites': vTokenRegex },
      { 'entExamination.internalMed.ultrasound.summary': vTokenRegex },
      { 'entExamination.internalMed.radiologyOrders.studyName': vTokenRegex },
      { 'entExamination.internalMed.radiologyOrders.notes': vTokenRegex },
      { 'entExamination.internalMed.radiologyResults.studyName': vTokenRegex },
      { 'entExamination.internalMed.radiologyResults.summary': vTokenRegex },
      { 'entExamination.investigations.needList.name': vTokenRegex },
      { 'entExamination.investigations.presentList.name': vTokenRegex },
      { 'entExamination.investigations.presentList.revealed': vTokenRegex },
      { 'entExamination.sonarMedia.label': vTokenRegex },
      { 'entExamination.sonarMedia.notes': vTokenRegex },
      { 'entExamination.sonarMedia.fileName': vTokenRegex },
      // حقول احتياطية لزيارات قديمة إن وجدت
      { 'entExamination.ear.weber': vTokenRegex },
      { 'entExamination.nose.deformity': vTokenRegex },
      { 'entExamination.oropharynx.tonsils': vTokenRegex },
      { 'entExamination.larynx.lymphNode': vTokenRegex },
      { 'entExamination.larynx.thyroid': vTokenRegex },
      { 'entExamination.larynx.others': vTokenRegex },
    ];

    // 2. البحث في استمارات وزيارات الكشف (الشكوى، التشخيص، الباطنة والكلى، السونار، الروشتة)
    const visitFilter: Record<string, any> = { ...createdAtFilter };
    if (tokenRegexes.length === 1) {
      visitFilter.$or = buildVisitOr(tokenRegexes[0]);
    } else if (tokenRegexes.length > 1) {
      visitFilter.$and = tokenRegexes.map((tr) => ({ $or: buildVisitOr(tr) }));
    }
    const matchingVisits = await Visit.find(visitFilter)
      .sort({ createdAt: -1 })
      .limit(2000);

    // 3. جمع كافة معرّفات المرضى والزيارات والمواعيد المكتشفين
    const patientIds = Array.from(
      new Set([
        ...matchingPrescriptions.map((p) => p.patientId),
        ...matchingVisits.map((v) => v.patientId),
      ]),
    );

    if (patientIds.length === 0) {
      return [];
    }

    const rxVisitIds = matchingPrescriptions.map((rx) => rx.visitId).filter(Boolean);
    const missingVisits = rxVisitIds.length
      ? await Visit.find({ _id: { $in: rxVisitIds } }).select('id appointmentId createdAt entExamination')
      : [];
    const visitMap = new Map<string, any>();
    for (const v of [...matchingVisits, ...missingVisits]) {
      visitMap.set(v.id || v._id.toString(), v);
    }

    // خريطة appointmentId → visitId لتوحيد المفتاح عبر المصدرين
    const apptIdToVisitId = new Map<string, string>();
    for (const v of [...matchingVisits, ...missingVisits]) {
      if (v.appointmentId) {
        apptIdToVisitId.set(v.appointmentId, v.id || v._id.toString());
      }
    }

    const appointmentIds = Array.from(
      new Set(
        [
          ...matchingVisits.map((v) => v.appointmentId),
          ...missingVisits.map((v) => v.appointmentId),
          ...matchingPrescriptions.map((rx) => rx.appointmentId),
        ].filter(Boolean),
      ),
    );
    const [patients, appointments] = await Promise.all([
      Patient.find({ _id: { $in: patientIds } }).select(
        'id fullName phone age gender fileNumber dateOfBirth allergies chronicConditions',
      ),
      appointmentIds.length > 0
        ? Appointment.find({ _id: { $in: appointmentIds } }).select('id clinicDate')
        : Promise.resolve([]),
    ]);

    const patientMap = new Map<string, any>(patients.map((p) => [p.id || p._id.toString(), p]));
    const apptDateMap = new Map<string, string>(
      appointments.map((a: any) => [a.id || a._id.toString(), a.clinicDate || '']),
    );

    const normalizeIsoDate = (raw?: string, fallback?: Date): string => {
      if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return raw.trim();
      if (fallback) return new Date(fallback).toISOString().slice(0, 10);
      return '';
    };

    const isWithinRange = (dateStr: string) => {
      if (!dateStr) return !from && !to;
      if (from && dateStr < from) return false;
      if (to && dateStr > to) return false;
      return true;
    };

    const resultsMap = new Map<string, any>();

    for (const v of matchingVisits) {
      const p = patientMap.get(v.patientId);
      if (!p) continue;

      const ent = (v.entExamination || {}) as Record<string, any>;
      const apptClinicDate = v.appointmentId ? apptDateMap.get(v.appointmentId) : '';
      const visitDate = normalizeIsoDate(apptClinicDate || ent.date, v.createdAt);

      if (!isWithinRange(visitDate)) continue;

      const CATEGORY_WEIGHTS: Record<string, number> = {
        DIAGNOSIS: 100,
        DRUG: 95,
        COMPLAINT: 80,
        INVESTIGATIONS: 75,
        OPERATION: 70,
        HISTORY: 60,
        TREATMENT: 50,
        NOTES: 40,
        INSTRUCTIONS: 35,
        DRUG_INSTRUCTIONS: 30,
        RX_NOTES: 25,
      };

      const visitMatches: Array<{ category: string; field: string; text: string; matchDate?: string; _score?: number }> = [];

      // نجمع كافة القيم المرشحة أولاً لتحديد إن كانت الزيارة تطابق جميع الكلمات عبر حقولها أم في حقل واحد
      const candidates: Array<{ category: string; field: string; text: string; matchDate?: string }> = [];
      const addCandidate = (
        category: string,
        field: string,
        value?: string,
        matchDate?: string,
      ) => {
        if (!value || typeof value !== 'string' || !value.trim()) return;
        candidates.push({ category, field, text: value.trim(), matchDate: matchDate || visitDate });
      };

      addCandidate('DIAGNOSIS', 'التشخيص الطبي', v.diagnosis || ent.diagnosis);
      addCandidate('COMPLAINT', 'الشكوى الرئيسية', v.complaint || ent.complaint);
      addCandidate('NOTES', 'ملاحظات الكشف', v.notes);
      addCandidate('INSTRUCTIONS', 'التعليمات', v.instructions);
      addCandidate('HISTORY', 'تاريخ المرض الحالي (History)', ent.historyOfPresentIllness);
      addCandidate('HISTORY', 'أمراض مزمنة / سابقة', ent.medicalProblems);
      addCandidate('HISTORY', 'أدوية يتناولها المريض', ent.drugs);
      addCandidate('HISTORY', 'عمليات / تدخلات سابقة ذات صلة', ent.previousOperationsRelated);
      addCandidate('HISTORY', 'عمليات سابقة أخرى', ent.previousOperationsNotRelated);
      addCandidate('HISTORY', 'التاريخ العائلي', ent.familyHistory);
      addCandidate('TREATMENT', 'تعليمات وإرشادات العلاج', ent.treatmentNotes);
      addCandidate('OPERATION', 'الإجراء / التحويل المطلوب', ent.operationNeeded);
      addCandidate('OPERATION', 'تفاصيل التدخل الجراحي', ent.operativeData);
      addCandidate('HISTORY', 'ملاحظات الزيارة الثانية', ent.secondVisitNotes);
      addCandidate('HISTORY', 'ملاحظات الزيارة الثالثة', ent.thirdVisitNotes);

      if (typeof ent.investigations === 'string') {
        addCandidate('INVESTIGATIONS', 'الفحوصات والأشعة (Investigations)', ent.investigations);
      } else if (ent.investigations && typeof ent.investigations === 'object') {
        if (ent.investigations.present || ent.investigations.presentRevealed) {
          addCandidate(
            'INVESTIGATIONS',
            'فحص حاضر (Present)',
            [ent.investigations.present, ent.investigations.presentRevealed].filter(Boolean).join(' — '),
          );
        }
        if (ent.investigations.need || ent.investigations.needRevealed) {
          addCandidate(
            'INVESTIGATIONS',
            'فحص مطلوب (Need)',
            [ent.investigations.need, ent.investigations.needRevealed].filter(Boolean).join(' — '),
          );
        }
        const presentLists = [
          ...(Array.isArray(ent.investigations.presentList) ? ent.investigations.presentList : []),
          ...(Array.isArray(ent.investigations.present) ? ent.investigations.present : []),
        ];
        for (const inv of presentLists) {
          const combined = [inv?.name, inv?.revealed].filter(Boolean).join(' — ');
          addCandidate('INVESTIGATIONS', 'فحص حاضر (Present)', combined);
        }
        const needLists = [
          ...(Array.isArray(ent.investigations.needList) ? ent.investigations.needList : []),
          ...(Array.isArray(ent.investigations.need) ? ent.investigations.need : []),
        ];
        for (const inv of needLists) {
          const combined = [inv?.name, inv?.revealed].filter(Boolean).join(' — ');
          addCandidate('INVESTIGATIONS', 'فحص مطلوب (Need)', combined);
        }
      }

      const collectSectionStrings = (obj: any, prefix: string, cat = 'HISTORY') => {
        if (!obj || typeof obj !== 'object') return;
        for (const [k, val] of Object.entries(obj)) {
          if (k === 'drawing' || k === 'drawingHistory' || k === 'id') continue;
          if (typeof val === 'string' && val.trim()) {
            addCandidate(cat, prefix, `${k}: ${val.trim()}`);
          } else if (Array.isArray(val)) {
            const joined = val.filter((x) => typeof x === 'string' && x.trim()).join(' • ');
            if (joined) addCandidate(cat, prefix, joined);
          } else if (val && typeof val === 'object') {
            collectSectionStrings(val, prefix, cat);
          }
        }
      };

      if (ent.internalMed && typeof ent.internalMed === 'object') {
        collectSectionStrings(ent.internalMed.vitals, 'العلامات الحيوية (Vitals)', 'HISTORY');
        collectSectionStrings(ent.internalMed.renalHistory, 'تاريخ الكلى والباطنة', 'HISTORY');
        collectSectionStrings(ent.internalMed.systemic, 'الفحص الإكلينيكي (Systemic Exam)', 'HISTORY');
        collectSectionStrings(ent.internalMed.labs, 'تحاليل الكلى والباطنة (Labs)', 'INVESTIGATIONS');
        collectSectionStrings(ent.internalMed.ultrasound, 'تقرير السونار (Ultrasound)', 'INVESTIGATIONS');
        collectSectionStrings(ent.internalMed.radiologyOrders, 'Radiology Orders', 'INVESTIGATIONS');
        collectSectionStrings(ent.internalMed.radiologyResults, 'Radiology Results', 'INVESTIGATIONS');
      }

      if (ent.investigations && typeof ent.investigations === 'object') {
        collectSectionStrings(ent.investigations.presentList, 'Lab Results', 'INVESTIGATIONS');
        collectSectionStrings(ent.investigations.needList, 'Requested Labs', 'INVESTIGATIONS');
      }

      if (Array.isArray(ent.sonarMedia)) {
        for (const sm of ent.sonarMedia) {
          const desc = [sm?.label, sm?.notes, sm?.fileName].filter(Boolean).join(' — ');
          if (desc) addCandidate('INVESTIGATIONS', 'مرفقات السونار (Sonar Media)', desc);
        }
      }

      const followUpList = [
        ...(Array.isArray(ent.additionalVisits) ? ent.additionalVisits : []),
        ...(Array.isArray(ent.visits) ? ent.visits : []),
      ];
      for (const fv of followUpList) {
        if (fv?.notes || fv?.label) {
          addCandidate(
            'HISTORY',
            fv.label ? `متابعة (${fv.label})` : 'زيارة متابعة',
            [fv.label, fv.notes].filter(Boolean).join(' — '),
            fv.date || visitDate,
          );
        }
      }

      if (Array.isArray(ent.prescriptionItems)) {
        for (const item of ent.prescriptionItems) {
          if (!item?.drugName) continue;
          const summary = `${item.drugName} ${item.concentration || ''} ${item.form || ''} - ${item.dose || ''} (${item.frequency || ''})`.trim();
          addCandidate('DRUG', 'اسم الدواء بالروشتة', summary);
          if (item.instructions) {
            addCandidate('DRUG_INSTRUCTIONS', 'إرشادات الدواء', `${item.drugName}: ${item.instructions}`);
          }
        }
      }

      const visitCombinedText = candidates.map((c) => c.text).join(' ');
      const visitHasAllTokens = matchesAllTokens(visitCombinedText);

      for (const cand of candidates) {
        const fullMatch = matchesAllTokens(cand.text);
        const partialMatch = visitHasAllTokens && matchesAnyToken(cand.text);
        if (fullMatch || partialMatch) {
          const weight = CATEGORY_WEIGHTS[cand.category] ?? 30;
          const bonus = fullMatch ? 120 : 0;
          visitMatches.push({
            category: cand.category,
            field: cand.field,
            text: cand.text,
            matchDate: cand.matchDate || visitDate,
            _score: scoreFieldMatch(cand.text, weight) + bonus,
          });
        }
      }

      if (visitMatches.length > 0) {
        // المفتاح دايماً visitId لضمان عدم التكرار مع الروشتات
        const canonicalVisitId = v.id || v._id.toString();
        const key = `${v.patientId}_${canonicalVisitId}`;
        const existing = resultsMap.get(key);
        if (existing) {
          existing.matches.push(...visitMatches);
        } else {
          resultsMap.set(key, {
            patientId: p.id || p._id,
            patientName: p.fullName,
            patientPhone: p.phone,
            patientAge: p.age,
            patientGender: p.gender,
            fileNumber: p.fileNumber || p.id?.slice(0, 8),
            appointmentId: v.appointmentId,
            visitId: canonicalVisitId,
            visitDate,
            createdAt: v.createdAt ? new Date(v.createdAt).toISOString() : '',
            matches: visitMatches,
          });
        }
      }
    }

    const seenRxKeys = new Set<string>();
    for (const rx of matchingPrescriptions) {
      const p = patientMap.get(rx.patientId);
      if (!p) continue;

      const linkedVisit = rx.visitId ? visitMap.get(rx.visitId) : null;
      const apptId = rx.appointmentId || linkedVisit?.appointmentId;
      // المفتاح الموحّد: visitId دايماً — نستخدم apptIdToVisitId للتحويل لو الـ visitId مش موجود مباشرة
      const canonicalVisitId = rx.visitId
        || (rx.appointmentId ? apptIdToVisitId.get(rx.appointmentId) : undefined)
        || rx.id
        || (rx._id ? rx._id.toString() : undefined);
      const rxVisitKey = canonicalVisitId;

      // نكتفي بأحدث نسخة من روشتة نفس الزيارة لتجنب تكرار الأدوية
      if (seenRxKeys.has(`${rx.patientId}_${rxVisitKey}`)) continue;
      seenRxKeys.add(`${rx.patientId}_${rxVisitKey}`);

      const apptClinicDate = apptId ? apptDateMap.get(apptId) : '';
      const rxDate = normalizeIsoDate(apptClinicDate, rx.createdAt || linkedVisit?.createdAt);

      if (!isWithinRange(rxDate)) continue;

      const rxMatches: Array<{ category: string; field: string; text: string; matchDate?: string; _score?: number }> = [];

      for (const item of rx.items || []) {
        const summary = `${item.drugName} ${item.concentration || ''} ${item.form || ''} - ${item.dose || ''} (${item.frequency || ''})`.trim();
        const drugPrimaryText = `${item.drugName || ''} ${item.concentration || ''} ${item.form || ''} ${item.dose || ''}`.trim();
        if (matchesAllTokens(drugPrimaryText)) {
          // نعطي وزناً أعلى إذا تطابق اسم الدواء نفسه مقارنة بالجرعة/الشكل فقط
          const nameWeight = matchesAllTokens(item.drugName) ? 95 : 55;
          rxMatches.push({
            category: 'DRUG',
            field: 'اسم الدواء بالروشتة',
            text: summary,
            matchDate: rxDate,
            _score: scoreFieldMatch(item.drugName || drugPrimaryText, nameWeight) + 120,
          });
        } else if (item.instructions && matchesAllTokens(item.instructions)) {
          rxMatches.push({
            category: 'DRUG_INSTRUCTIONS',
            field: 'إرشادات الدواء',
            text: `${item.drugName}: ${item.instructions}`,
            matchDate: rxDate,
            _score: scoreFieldMatch(item.instructions, 30) + 120,
          });
        }
      }

      if (rx.notes && matchesAllTokens(rx.notes)) {
        rxMatches.push({
          category: 'RX_NOTES',
          field: 'ملاحظات الروشتة',
          text: rx.notes,
          matchDate: rxDate,
          _score: scoreFieldMatch(rx.notes, 25) + 120,
        });
      }

      if (rxMatches.length > 0) {
        const key = `${rx.patientId}_${rxVisitKey}`;
        const existing = resultsMap.get(key);
        if (existing) {
          existing.matches = [...existing.matches, ...rxMatches];
        } else {
          resultsMap.set(key, {
            patientId: p.id || p._id,
            patientName: p.fullName,
            patientPhone: p.phone,
            patientAge: p.age,
            patientGender: p.gender,
            fileNumber: p.fileNumber || p.id?.slice(0, 8),
            appointmentId: apptId,
            visitId: rx.visitId || null,
            visitDate: rxDate,
            createdAt: rx.createdAt ? new Date(rx.createdAt).toISOString() : '',
            matches: rxMatches,
          });
        }
      }
    }

    // إزالة أي تطابقات مكررة داخل نفس البطاقة وترتيب النتائج حسب دقة التطابق ثم الأحدث تاريخاً
    return Array.from(resultsMap.values())
      .map((entry) => {
        const seenMatches = new Set<string>();
        const uniqueMatches = entry.matches
          .filter((m: any) => {
            const mKey = `${m.category}|${m.field}|${m.text}|${m.matchDate || ''}`;
            if (seenMatches.has(mKey)) return false;
            seenMatches.add(mKey);
            return true;
          })
          .sort((a: any, b: any) => (b._score || 0) - (a._score || 0));

        const maxScore = uniqueMatches.reduce(
          (max: number, m: any) => Math.max(max, m._score || 0),
          0,
        );
        const cleanMatches = uniqueMatches.map(({ _score, ...rest }: any) => rest);
        return { ...entry, matches: cleanMatches, _maxScore: maxScore };
      })
      .sort((a, b) => {
        if (b._maxScore !== a._maxScore) return b._maxScore - a._maxScore;
        return (b.visitDate || '').localeCompare(a.visitDate || '');
      })
      .map(({ _maxScore, ...rest }) => rest);
  }
}
