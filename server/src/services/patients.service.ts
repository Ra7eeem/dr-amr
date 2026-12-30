import { Patient, Visit, Prescription, Appointment, User } from '../models';
import { RealtimeService } from '../realtime/socket.server';
import { normalizeArabic, validateThreePartName } from '../utils/arabic';
import { parsePagination, buildPaginatedResult } from '../utils/pagination';
import { NotFoundError, ForbiddenError, BadRequestError, ValidationError } from '../utils/errors';
import { logAudit } from '../utils/audit';

const MEDICAL_FIELDS = ['allergies', 'generalNotes'] as const;

function filterForReception(patient: any) {
  const json = patient.toJSON ? patient.toJSON() : { ...patient };
  delete json.allergies;
  delete json.generalNotes;
  delete json.searchName;
  return json;
}

export class PatientsService {
  static async createPatient(dto: any, actor: { id: string; role: string }, ip = '') {
    const {
      fullName,
      phone,
      gender,
      maritalStatus,
      dateOfBirth,
      age,
      ageMonths,
      address,
      occupation,
      allergies,
      chronicConditions,
      generalNotes,
      fileNumber: customFileNo,
    } = dto;

    const errors = [];
    if (!fullName) errors.push({ path: 'fullName', message: 'fullName is required' });
    if (!phone) errors.push({ path: 'phone', message: 'phone is required' });
    if (!gender) errors.push({ path: 'gender', message: 'gender is required' });
    if (errors.length > 0) {
      throw new ValidationError('Validation failed', errors);
    }

    const nameValidation = validateThreePartName(fullName);
    if (!nameValidation.isValid) {
      throw new ValidationError('Validation failed', [
        { path: 'fullName', message: 'يجب إدخال اسم المريض ثلاثياً على الأقل (ثلاثة مقاطع)' },
      ]);
    }

    if (actor.role === 'RECEPTION') {
      for (const field of MEDICAL_FIELDS) {
        if (dto[field] !== undefined) {
          throw new ForbiddenError(`Reception cannot set medical field: ${field}`);
        }
      }
    }

    let fileNumber = customFileNo ? String(customFileNo).trim().toUpperCase() : '';
    if (!fileNumber) {
      const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
      const genCode = () => {
        let code = '';
        for (let i = 0; i < 4; i++) {
          code += letters[Math.floor(Math.random() * letters.length)];
        }
        return code;
      };

      let candidate = genCode();
      let attempts = 0;
      while (attempts < 30 && (await Patient.exists({ fileNumber: candidate }))) {
        candidate = genCode();
        attempts++;
      }
      fileNumber = candidate;
    }

    let parsedAge: number | undefined = undefined;
    let parsedAgeMonths: number | undefined = undefined;

    if (ageMonths !== undefined && ageMonths !== null && ageMonths !== '') {
      // العمر بالشهور — يُحفظ في ageMonths ويُحسب age كـ 0
      parsedAgeMonths = Math.round(Number(ageMonths));
      parsedAge = 0;
    } else if (age !== undefined && age !== null && age !== '') {
      parsedAge = Number(age);
    } else if (dateOfBirth) {
      const dob = new Date(dateOfBirth);
      const now = new Date();
      let a = now.getFullYear() - dob.getFullYear();
      const m = now.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) a--;
      parsedAge = a >= 0 ? a : undefined;
    }

    let parsedChronic: string[] = [];
    if (Array.isArray(chronicConditions)) {
      parsedChronic = chronicConditions.map((c: any) => String(c).trim()).filter(Boolean);
    } else if (typeof chronicConditions === 'string' && chronicConditions.trim()) {
      parsedChronic = [chronicConditions.trim()];
    }

    const patient = await Patient.create({
      fileNumber,
      fullName,
      searchName: normalizeArabic(fullName),
      phone,
      gender,
      maritalStatus: maritalStatus || 'MARRIED',
      age: parsedAge,
      ageMonths: parsedAgeMonths,
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : (parsedAge !== undefined && parsedAge > 0 ? new Date(new Date().getFullYear() - parsedAge, 0, 1) : null),
      address: address || null,
      occupation: occupation || null,
      allergies: allergies || [],
      chronicConditions: parsedChronic,
      generalNotes: generalNotes || null,
      createdById: actor.id,
    });

    await logAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Patient',
      entityId: patient.id,
      after: { fullName: patient.fullName, phone: patient.phone },
      ip,
    });

    return actor.role === 'RECEPTION' ? filterForReception(patient) : patient.toJSON();
  }

  static async searchPatients(
    q = '',
    actorRole = '',
    pageQuery?: string,
    pageSizeQuery?: string,
    filterType = 'all',
  ) {
    const showAll = String(pageSizeQuery || '').toLowerCase() === 'all';
    const { skip, take, page, pageSize } = parsePagination({
      page: showAll ? 1 : pageQuery,
      pageSize: showAll ? 100 : pageSizeQuery,
    });

    const filter: any = { deletedAt: null };

    // تطبيق تصنيف الفلترة
    if (filterType === 'chronic') {
      filter.chronicConditions = { $exists: true, $not: { $size: 0 } };
    } else if (filterType === 'male') {
      filter.gender = 'MALE';
    } else if (filterType === 'female') {
      filter.gender = 'FEMALE';
    } else if (filterType === 'month') {
      const now = new Date();
      const year = now.getFullYear();
      const month = (now.getMonth() + 1).toString().padStart(2, '0');
      const monthStart = `${year}-${month}-01`;
      const monthEnd = `${year}-${month}-31`;
      const monthAppts = await Appointment.find({
        clinicDate: { $gte: monthStart, $lte: monthEnd },
        status: { $ne: 'CANCELLED' },
      })
        .select('patientId')
        .lean();
      const patientIds = Array.from(new Set(monthAppts.map((a: any) => String(a.patientId))));
      filter._id = { $in: patientIds };
    }

    if (q.trim()) {
      const normalized = normalizeArabic(q);
      const safeQuery = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const safeNormalized = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      filter.$or = [
        { fileNumber: { $regex: safeQuery, $options: 'i' } },
        { searchName: { $regex: safeNormalized, $options: 'i' } },
        { fullName: { $regex: safeQuery, $options: 'i' } },
        { phone: { $regex: safeQuery, $options: 'i' } },
        { _id: { $regex: safeQuery, $options: 'i' } },
      ];
    }

    // استبعاد الحقول الثقيلة (masterExamination, attachments) في قوائم العرض لحماية الذاكرة والأداء مع مئات الآلاف من المرضى
    const listProjection = '-masterExamination -attachments';
    const MAX_SHOW_ALL_LIMIT = 2000;

    const [patients, total] = showAll
      ? await Promise.all([
          Patient.find(filter)
            .select(listProjection)
            .sort({ createdAt: -1 })
            .limit(MAX_SHOW_ALL_LIMIT),
          Patient.countDocuments(filter),
        ])
      : await Promise.all([
          Patient.find(filter)
            .select(listProjection)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(take),
          Patient.countDocuments(filter),
        ]);

    // حساب عدد الزيارات وتاريخ آخر زيارة لكل مريض في الصفحة الحالية
    const patientIds = patients.map((p) => p.id);
    const appointmentStats = await Appointment.aggregate([
      { $match: { patientId: { $in: patientIds }, status: { $ne: 'CANCELLED' } } },
      {
        $group: {
          _id: '$patientId',
          visitCount: { $sum: 1 },
          lastVisitDate: { $max: '$clinicDate' },
        },
      },
    ]);

    const statsMap = new Map<string, { visitCount: number; lastVisitDate: string | null }>();
    appointmentStats.forEach((s) => {
      statsMap.set(s._id, {
        visitCount: s.visitCount,
        lastVisitDate: s.lastVisitDate,
      });
    });

    const formatted = patients.map((p) => {
      const base = actorRole === 'RECEPTION' ? filterForReception(p) : p.toJSON();
      const stats = statsMap.get(p.id) || { visitCount: 0, lastVisitDate: null };
      return {
        ...base,
        visitCount: stats.visitCount,
        lastVisitDate: stats.lastVisitDate,
      };
    });

    return buildPaginatedResult(
      formatted,
      total,
      showAll ? 1 : page,
      showAll ? Math.max(1, total) : pageSize,
    );
  }

  static async getPatientById(id: string, actorRole = '') {
    const patient = await Patient.findOne({ _id: id, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');
    return actorRole === 'RECEPTION' ? filterForReception(patient) : patient.toJSON();
  }

  static async updatePatient(id: string, dto: any, actor: { id: string; role: string }, ip = '') {
    const patient = await Patient.findOne({ _id: id, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    if (actor.role === 'RECEPTION') {
      for (const field of MEDICAL_FIELDS) {
        if (dto[field] !== undefined) {
          throw new ForbiddenError(`Reception cannot update medical field: ${field}`);
        }
      }
    }

    const before = patient.toJSON();

    if (dto.fullName !== undefined) {
      const nameValidation = validateThreePartName(dto.fullName);
      if (!nameValidation.isValid) {
        throw new ValidationError('Validation failed', [
          { path: 'fullName', message: 'يجب إدخال اسم المريض ثلاثياً على الأقل (ثلاثة مقاطع)' },
        ]);
      }
      patient.fullName = nameValidation.normalized;
      patient.searchName = normalizeArabic(nameValidation.normalized);
    }
    if (dto.phone !== undefined) patient.phone = dto.phone;
    if (dto.gender !== undefined) patient.gender = dto.gender;
    if (dto.maritalStatus !== undefined) patient.maritalStatus = dto.maritalStatus;
    const previousFileNumber = patient.fileNumber || '';
    if (dto.fileNumber !== undefined) {
      const trimmedFileNo = dto.fileNumber !== null ? String(dto.fileNumber).trim() : '';
      patient.fileNumber = trimmedFileNo || undefined;
    }
    const nextFileNumber = patient.fileNumber || '';
    const fileNumberChanged = dto.fileNumber !== undefined && nextFileNumber !== previousFileNumber;
    if (fileNumberChanged && nextFileNumber) {
      patient.masterExamination = {
        ...(patient.masterExamination || {}),
        fileNo: nextFileNumber,
      };
      patient.markModified('masterExamination');
    }
    if (dto.age !== undefined) {
      patient.age = dto.age !== null && dto.age !== '' ? Number(dto.age) : undefined;
    }
    if (dto.dateOfBirth !== undefined) {
      patient.dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : null;
    }
    if (dto.address !== undefined) patient.address = dto.address;
    if (dto.occupation !== undefined) (patient as any).occupation = dto.occupation;
    if (dto.chronicConditions !== undefined) {
      if (Array.isArray(dto.chronicConditions)) {
        patient.chronicConditions = dto.chronicConditions.map((c: any) => String(c).trim()).filter(Boolean);
      } else if (typeof dto.chronicConditions === 'string' && dto.chronicConditions.trim()) {
        patient.chronicConditions = [dto.chronicConditions.trim()];
      }
    }
    if (actor.role !== 'RECEPTION') {
      if (dto.allergies !== undefined) patient.allergies = dto.allergies;
      if (dto.generalNotes !== undefined) patient.generalNotes = dto.generalNotes;
    }

    await patient.save();

    if (fileNumberChanged && nextFileNumber) {
      try {
        await Visit.updateMany(
          { patientId: patient.id, status: 'OPEN' },
          { $set: { 'entExamination.fileNo': nextFileNumber } },
        );
      } catch {}
    }

    try {
      RealtimeService.emitPatientUpdated({
        patientId: patient.id,
        fileNumber: patient.fileNumber,
        fullName: patient.fullName,
      });
    } catch {}

    await logAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Patient',
      entityId: patient.id,
      before,
      after: patient.toJSON(),
      ip,
    });

    return actor.role === 'RECEPTION' ? filterForReception(patient) : patient.toJSON();
  }

  static async getPatientHistory(patientId: string, pageQuery?: string, pageSizeQuery?: string) {
    const showAll = String(pageSizeQuery || '').toLowerCase() === 'all';
    const { skip, take, page, pageSize } = parsePagination({
      page: showAll ? 1 : pageQuery,
      pageSize: showAll ? 100 : pageSizeQuery,
    });

    const patient = await Patient.findOne({ _id: patientId, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    const [visits, total] = await Promise.all([
      Visit.find({ patientId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(take),
      Visit.countDocuments({ patientId }),
    ]);

    const visitItems = await Promise.all(
      visits.map(async (v) => {
        const [prescriptions, appointment] = await Promise.all([
          Prescription.find({ visitId: v.id }).sort({ versionNumber: -1 }),
          Appointment.findById(v.appointmentId).select('clinicDate type'),
        ]);

        return {
          id: v.id,
          appointmentId: v.appointmentId,
          patientId: v.patientId,
          complaint: v.complaint || null,
          diagnosis: v.diagnosis || null,
          notes: v.notes || null,
          instructions: v.instructions || null,
          followUpDate: v.followUpDate ? v.followUpDate.toISOString() : null,
          status: v.status,
          createdAt: v.createdAt.toISOString(),
          updatedAt: v.updatedAt.toISOString(),
          prescriptions: prescriptions.map((p) => p.toJSON()),
          attachments: [],
          appointment: appointment
            ? { clinicDate: appointment.clinicDate, type: appointment.type }
            : undefined,
        };
      }),
    );

    return buildPaginatedResult(visitItems, total, page, pageSize);
  }

  static async getPatientSummary(patientId: string) {
    const patient = await Patient.findOne({ _id: patientId, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    const [visitCount, lastVisit, lastPrescription] = await Promise.all([
      Visit.countDocuments({ patientId }),
      Visit.findOne({ patientId }).sort({ createdAt: -1 }),
      Prescription.findOne({ patientId }).sort({ createdAt: -1 }),
    ]);

    let age: number | null = (patient as any).age ?? null;
    if (age === null && patient.dateOfBirth) {
      const now = new Date();
      const dob = new Date(patient.dateOfBirth);
      age = now.getFullYear() - dob.getFullYear();
      const m = now.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
    }

    return {
      id: patient.id,
      fullName: patient.fullName,
      age,
      gender: patient.gender,
      allergies: patient.allergies || [],
      chronicConditions: patient.chronicConditions || [],
      visitCount,
      lastVisitDate: lastVisit?.createdAt ? lastVisit.createdAt.toISOString() : null,
      lastDiagnosis: lastVisit?.diagnosis || null,
      lastPrescriptionItems: (lastPrescription?.items || []).map((item: any) => ({
        drugName: item.drugName,
        dose: item.dose,
        frequency: item.frequency,
        duration: item.duration,
      })),
    };
  }

  static async getPatientBookingSummary(patientId: string) {
    const patient = await Patient.findOne({ _id: patientId, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    let age: number | null = (patient as any).age ?? null;
    if (age === null && patient.dateOfBirth) {
      const now = new Date();
      const dob = new Date(patient.dateOfBirth);
      age = now.getFullYear() - dob.getFullYear();
      const m = now.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
    }

    // 1. Fetch recent appointments
    const appointments = await Appointment.find({ patientId, status: { $ne: 'CANCELLED' } })
      .sort({ clinicDate: -1, createdAt: -1 })
      .limit(10);

    const populatedAppointments = await Promise.all(
      appointments.map(async (appt) => {
        const [doc, visit] = await Promise.all([
          User.findById(appt.doctorId).select('name'),
          Visit.findOne({ appointmentId: appt.id }),
        ]);
        return {
          id: appt.id,
          visitId: visit ? visit.id : null,
          hasExamination: Boolean(visit?.entExamination && Object.keys(visit.entExamination).length > 0),
          diagnosis: visit?.diagnosis || null,
          clinicDate: appt.clinicDate,
          type: appt.type === 'CONSULTATION' ? 'EXAMINATION' : appt.type,
          status: appt.status,
          startTime: appt.startTime || null,
          totalAmount: appt.totalAmount || 0,
          paidAmount: appt.paidAmount || 0,
          remainingAmount: appt.remainingAmount || 0,
          paymentStatus: appt.paymentStatus,
          doctorName: doc ? doc.name : null,
          createdAt: appt.createdAt ? appt.createdAt.toISOString() : null,
        };
      }),
    );

    // 2. Fetch last visit / examination
    const lastVisit = await Visit.findOne({ patientId }).sort({ createdAt: -1 });
    let lastVisitDetails: any = null;
    if (lastVisit) {
      const [lastAppt, doc] = await Promise.all([
        Appointment.findById(lastVisit.appointmentId),
        User.findById(lastVisit.doctorId).select('name'),
      ]);
      lastVisitDetails = {
        date: lastVisit.createdAt.toISOString(),
        appointmentType:
          lastAppt?.type === 'CONSULTATION' ? 'EXAMINATION' : lastAppt?.type || 'EXAMINATION',
        doctorName: doc?.name || null,
        diagnosis: lastVisit.diagnosis || null,
        notes: lastVisit.notes || null,
        status: lastVisit.status,
      };
    } else if (populatedAppointments.length > 0) {
      const mostRecent = populatedAppointments[0];
      lastVisitDetails = {
        date: mostRecent.createdAt,
        appointmentType: mostRecent.type,
        doctorName: mostRecent.doctorName,
        diagnosis: null,
        notes: null,
        status: mostRecent.status,
      };
    }

    // 3. Financial calculations across all active patient appointments
    const allAppts = await Appointment.find({ patientId, status: { $nin: ['CANCELLED', 'NO_SHOW'] } });
    let totalCharged = 0;
    let totalPaid = 0;
    let outstandingBalance = 0;
    for (const appt of allAppts) {
      const paid = Math.max(0, Number(appt.paidAmount || 0));
      const rem = appt.isExempt ? 0 : Math.max(0, Number(appt.remainingAmount || 0));
      totalCharged += appt.isExempt ? paid : Math.max(0, Number(appt.totalAmount || 0));
      totalPaid += paid;
      outstandingBalance += rem;
    }

    let overallPaymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID' = 'PAID';
    if (outstandingBalance > 0 && totalPaid > 0) {
      overallPaymentStatus = 'PARTIAL';
    } else if (outstandingBalance > 0 && totalPaid === 0) {
      overallPaymentStatus = 'UNPAID';
    }

    const { Payment } = await import('../models');
    const recentPayments = await Payment.find({ patientId, status: 'RECORDED' })
      .sort({ createdAt: -1 })
      .limit(5);

    // 4. تجميع المرفقات (صور السونار والأشعة ومرفقات الملف والحجوزات) والملاحظات من الكشوفات والزيارات
    const visits = await Visit.find({ patientId }).sort({ createdAt: -1 });
    const attachmentMap = new Map<string, any>();
    const pushAttachment = (att: any, source: string) => {
      if (!att || !att.url) return;
      const key = String(att.url);
      if (attachmentMap.has(key)) return;
      attachmentMap.set(key, {
        id: String(att.id || att._id || key),
        fileName: att.fileName || 'ملف طبي',
        originalFileName: att.originalFileName || undefined,
        fileSize: Number(att.fileSize || 0),
        mimeType: att.mimeType || (att.kind === 'video' ? 'video/webm' : 'image/jpeg'),
        url: String(att.url),
        category: att.category || source,
        source,
        notes: att.notes || att.label || undefined,
        uploadedAt: att.uploadedAt
          ? new Date(att.uploadedAt).toISOString()
          : att.capturedAt
          ? new Date(att.capturedAt).toISOString()
          : new Date().toISOString(),
      });
    };

    for (const att of ((patient as any).attachments || [])) {
      pushAttachment(att, 'patient');
    }
    for (const v of visits) {
      const sonarList = (v as any).entExamination?.sonarMedia;
      if (Array.isArray(sonarList)) {
        for (const sm of sonarList) {
          pushAttachment(
            {
              ...sm,
              uploadedAt: sm.capturedAt || v.createdAt,
            },
            'sonar',
          );
        }
      }
      const radResults = (v as any).entExamination?.internalMed?.radiologyResults;
      if (Array.isArray(radResults)) {
        for (const rr of radResults) {
          if (Array.isArray(rr?.attachments)) {
            for (const ra of rr.attachments) {
              pushAttachment(ra, 'radiology');
            }
          }
        }
      }
    }
    for (const a of allAppts) {
      for (const att of (a.attachments || [])) {
        pushAttachment(att, 'appointment');
      }
    }

    const attachments = Array.from(attachmentMap.values()).sort(
      (a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime(),
    );

    const notes: Array<{
      id: string;
      content: string;
      date: string;
      clinicDate?: string;
      authorRole: string;
      authorName: string;
    }> = [];

    for (const v of visits) {
      if (v.notes) {
        notes.push({
          id: v.id,
          content: v.notes,
          date: v.createdAt.toISOString(),
          authorRole: 'DOCTOR',
          authorName: 'د. عمرو',
        });
      }
    }

    for (const appt of allAppts) {
      if (appt.notes) {
        notes.push({
          id: appt.id,
          content: appt.notes,
          date: appt.createdAt ? appt.createdAt.toISOString() : appt.clinicDate,
          clinicDate: appt.clinicDate || (appt.createdAt ? appt.createdAt.toISOString().slice(0, 10) : ''),
          authorRole: 'RECEPTION',
          authorName: 'الاستقبال',
        });
      }
    }

    notes.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // 4. Fetch all patient prescriptions for doctor history (latest version per visit only)
    let prescriptions: any[] = [];
    try {
      const allRxDocs = await Prescription.find({ patientId }).sort({ versionNumber: -1, createdAt: -1 });
      // Keep only the highest versionNumber per visitId to avoid showing duplicates
      const latestByVisit = new Map<string, typeof allRxDocs[0]>();
      for (const rx of allRxDocs) {
        const key = rx.visitId || (rx as any)._id;
        if (key && !latestByVisit.has(key)) {
          latestByVisit.set(key, rx);
        }
      }
      const rawPrescriptions = [...latestByVisit.values()].sort((a, b) => {
        const tA = a.createdAt ? new Date(a.createdAt as any).getTime() : 0;
        const tB = b.createdAt ? new Date(b.createdAt as any).getTime() : 0;
        return tB - tA;
      });

      prescriptions = await Promise.all(
        rawPrescriptions.map(async (rx: any) => {
          try {
            const [doc, visit] = await Promise.all([
              rx.doctorId ? User.findById(rx.doctorId).select('name') : null,
              rx.visitId ? Visit.findById(rx.visitId).select('appointmentId diagnosis createdAt') : null,
            ]);

            let visitDate = rx.createdAt ? new Date(rx.createdAt).toISOString().slice(0, 10) : '';
            const diagnosis = visit?.diagnosis || '';
            let appointmentId = visit?.appointmentId || rx.visitId || rx.appointmentId || null;

            if (visit?.appointmentId) {
              try {
                const appt = await Appointment.findById(visit.appointmentId).select('clinicDate');
                if (appt?.clinicDate) visitDate = appt.clinicDate;
              } catch {}
            }

            return {
              id: rx.id || rx._id,
              visitId: rx.visitId || null,
              appointmentId,
              visitDate,
              diagnosis,
              patientId: rx.patientId,
              doctorId: rx.doctorId || null,
              doctorName: doc ? (doc as any).name : null,
              notes: rx.notes || '',
              items: Array.isArray(rx.items) ? rx.items : [],
              createdAt: rx.createdAt ? new Date(rx.createdAt).toISOString() : null,
            };
          } catch (rxErr) {
            console.error('[PatientsService] Error mapping prescription:', rxErr);
            return null;
          }
        })
      );
      // Filter out any failed mappings or empty draft prescriptions
      prescriptions = prescriptions.filter(
        (rx) => Boolean(rx) && Array.isArray(rx.items) && rx.items.length > 0
      );
    } catch (rxFetchErr) {
      console.error('[PatientsService] Error fetching prescriptions:', rxFetchErr);
      prescriptions = [];
    }

    return {
      patient: {
        id: patient.id,
        fileNumber: patient.fileNumber || null,
        fullName: patient.fullName,
        phone: patient.phone,
        gender: patient.gender,
        maritalStatus: (patient as any).maritalStatus || 'MARRIED',
        age,
        ageMonths: (patient as any).ageMonths || null,
        dateOfBirth: patient.dateOfBirth ? patient.dateOfBirth.toISOString() : null,
        address: patient.address || null,
        occupation: (patient as any).occupation || null,
        chronicConditions: patient.chronicConditions || [],
        createdAt: patient.createdAt ? patient.createdAt.toISOString() : null,
      },
      lastVisit: lastVisitDetails,
      financialSummary: {
        totalCharged,
        totalPaid,
        outstandingBalance,
        paymentStatus: overallPaymentStatus,
        recentPayments: recentPayments.map((p) => p.toJSON()),
      },
      previousAppointments: populatedAppointments,
      prescriptions,
      attachments,
      notes,
      visitCount: allAppts.length,
    };
  }

  static async deletePatient(id: string, actor: { id: string; role: string }, ip = '') {
    const patient = await Patient.findOne({ _id: id, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    patient.deletedAt = new Date();
    await patient.save();

    try {
      RealtimeService.emitPatientUpdated({
        patientId: patient.id,
        fileNumber: patient.fileNumber,
        fullName: patient.fullName,
      });
    } catch {}

    await logAudit({
      userId: actor.id,
      action: 'DELETE',
      entityType: 'Patient',
      entityId: patient.id,
      before: { fullName: patient.fullName, phone: patient.phone },
      ip,
    });

    return { success: true, message: 'تم حذف ملف المريض بنجاح' };
  }

  static async archivePatient(id: string, actor: { id: string; role: string }, ip = '') {
    const patient = await Patient.findOne({ _id: id, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    patient.isArchived = true;
    patient.archivedAt = new Date();
    await patient.save();

    try {
      RealtimeService.emitPatientUpdated({
        patientId: patient.id,
        fileNumber: patient.fileNumber,
        fullName: patient.fullName,
      });
    } catch {}

    await logAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Patient',
      entityId: patient.id,
      after: { isArchived: true, archivedAt: patient.archivedAt },
      ip,
    });

    return { success: true, message: 'تم أرشفة ملف المريض بنجاح' };
  }

  static async addAttachments(
    patientId: string,
    rawAttachments: Array<{
      id?: string;
      fileName: string;
      originalFileName?: string;
      fileSize?: number;
      mimeType: string;
      url: string;
      category?: string;
      notes?: string;
    }>,
    actor: { id: string; role: string },
    ip = '',
  ) {
    const patient = await Patient.findOne({ _id: patientId, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    if (!Array.isArray(rawAttachments) || rawAttachments.length === 0) {
      throw new BadRequestError('No attachments provided');
    }

    const existing = Array.isArray((patient as any).attachments) ? (patient as any).attachments : [];
    const existingUrls = new Set(existing.map((a: any) => String(a.url || '')));
    const added: any[] = [];

    for (const item of rawAttachments) {
      if (!item?.url || !item?.fileName) continue;
      if (existingUrls.has(String(item.url))) continue;
      const entry = {
        id: item.id || `pat_att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        fileName: String(item.fileName).trim(),
        originalFileName: item.originalFileName ? String(item.originalFileName).trim() : undefined,
        fileSize: Number(item.fileSize || 0),
        mimeType: String(item.mimeType || 'image/jpeg'),
        url: String(item.url),
        category: item.category ? String(item.category) : 'sonar',
        notes: item.notes ? String(item.notes).trim() : undefined,
        uploadedAt: new Date(),
      };
      existing.unshift(entry);
      existingUrls.add(entry.url);
      added.push(entry);
    }

    (patient as any).attachments = existing;
    patient.markModified('attachments');
    await patient.save();

    try {
      RealtimeService.emitPatientUpdated({
        patientId: patient.id,
        fileNumber: patient.fileNumber,
        fullName: patient.fullName,
      });
    } catch {}

    await logAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Patient',
      entityId: patient.id,
      after: { addedAttachmentsCount: added.length },
      ip,
    });

    return { attachments: added };
  }

  static async removeAttachment(
    patientId: string,
    attachmentId: string,
    actor: { id: string; role: string },
    ip = '',
  ) {
    const patient = await Patient.findOne({ _id: patientId, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    const existing = Array.isArray((patient as any).attachments) ? (patient as any).attachments : [];
    const next = existing.filter(
      (a: any) => String(a.id || a._id || '') !== String(attachmentId),
    );
    (patient as any).attachments = next;
    patient.markModified('attachments');
    await patient.save();

    try {
      RealtimeService.emitPatientUpdated({
        patientId: patient.id,
        fileNumber: patient.fileNumber,
        fullName: patient.fullName,
      });
    } catch {}

    await logAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Patient',
      entityId: patient.id,
      after: { removedAttachmentId: attachmentId },
      ip,
    });

    return { success: true };
  }
}
