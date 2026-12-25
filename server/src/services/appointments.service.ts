import { Appointment, Patient, User, Visit, DoctorStatus } from '../models';
import { v4 as uuidv4 } from 'uuid';
import { getTodayClinicDate } from '../utils/clinic-date';
import { parsePagination, buildPaginatedResult } from '../utils/pagination';
import { NotFoundError, ConflictError, BadRequestError, ValidationError } from '../utils/errors';
import { logAudit } from '../utils/audit';
import { validateThreePartName } from '../utils/arabic';
import { DoctorScheduleService } from './doctor-schedule.service';

const TRANSITIONS: Record<string, string[]> = {
  BOOKED: ['WAITING', 'IN_PROGRESS', 'PENDING_CHECKOUT', 'CANCELLED', 'NO_SHOW'],
  WAITING: ['IN_PROGRESS', 'PENDING_CHECKOUT', 'CANCELLED', 'WAITING'],
  IN_PROGRESS: ['PENDING_CHECKOUT', 'COMPLETED', 'WAITING'],
  PENDING_CHECKOUT: ['COMPLETED', 'IN_PROGRESS', 'WAITING', 'PENDING_CHECKOUT'],
  COMPLETED: ['PENDING_CHECKOUT', 'IN_PROGRESS'],
  CANCELLED: ['WAITING'],
  NO_SHOW: ['WAITING'],
};

const TYPE_MAP: Record<string, string> = {
  examination: 'EXAMINATION',
  revisit: 'FOLLOW_UP',
  surgery_followup: 'POST_OPERATIVE',
  endoscopy: 'ENDOSCOPY',
  surgery: 'SURGERY',
  surgical_procedure: 'SURGERY',
  lab_radiology: 'LAB_TESTS_IMAGING',
  tests_review: 'TEST_RESULTS_REVIEW',
  consultation: 'CONSULTATION',
  follow_up: 'FOLLOW_UP',
  post_operative: 'POST_OPERATIVE',
  lab_tests_imaging: 'LAB_TESTS_IMAGING',
  test_results_review: 'TEST_RESULTS_REVIEW',
};

function parseTimeString(timeStr?: string): string | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();
  // Standard 24h: "16:30" or "09:00"
  if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(trimmed)) {
    return trimmed;
  }
  // 12h formats: "04:30 م", "4:30 م", "10:15 ص", "04:30 PM", "10:15 AM"
  const match = trimmed.match(/^(\d{1,2}):(\d{2})\s*(ص|م|am|pm)?$/i);
  if (match) {
    let hour = parseInt(match[1], 10);
    const minute = match[2];
    const period = match[3]?.toLowerCase();
    if ((period === 'م' || period === 'pm') && hour < 12) {
      hour += 12;
    } else if ((period === 'ص' || period === 'am') && hour === 12) {
      hour = 0;
    }
    return `${hour.toString().padStart(2, '0')}:${minute}`;
  }
  return trimmed;
}

export class AppointmentsService {
  static async createAppointment(dto: any, actor: { id: string }, ip = '') {
    const patientId = dto.patientId;
    let doctorId = dto.doctorId;
    if (!doctorId) {
      const defaultDoctor = await User.findOne({
        $or: [
          { role: 'DOCTOR' },
          { role: 'ADMIN', name: { $regex: /(د\.|دكتور|doctor|dr\.|عمرو|amr)/i } },
        ],
        deletedAt: null,
        isActive: true,
      });
      if (defaultDoctor) {
        doctorId = defaultDoctor.id;
      }
    }

    let source = dto.source;
    if (!source && dto.attendanceType) {
      source = dto.attendanceType === 'direct' ? 'WALK_IN' : 'SCHEDULED';
    }
    if (!source) {
      source = (dto.startTime || dto.appointmentTime || dto.scheduledAt) ? 'SCHEDULED' : 'WALK_IN';
    }

    const rawType = String(dto.type || '').trim().toLowerCase();
    const type = TYPE_MAP[rawType] || (dto.type ? String(dto.type).toUpperCase() : 'EXAMINATION');

    const startTime = parseTimeString(dto.startTime || dto.appointmentTime) || dto.startTime;
    const { scheduledAt, endTime, notes } = dto;
    const today = getTodayClinicDate();
    const clinicDate = dto.clinicDate || today;

    if (clinicDate < today) {
      throw new ValidationError('Validation failed', [
        { path: 'clinicDate', message: 'لا يمكن حجز موعد في تاريخ ماضٍ' },
      ]);
    }

    if (!patientId || !doctorId || !source || !type) {
      const errors = [];
      if (!patientId) errors.push({ path: 'patientId', message: 'patientId is required' });
      if (!doctorId) errors.push({ path: 'doctorId', message: 'doctorId is required' });
      if (!source) errors.push({ path: 'source', message: 'source is required' });
      if (!type) errors.push({ path: 'type', message: 'type is required' });
      throw new ValidationError('Validation failed', errors);
    }

    const doctor = await User.findOne({ _id: doctorId, role: { $in: ['DOCTOR', 'ADMIN'] }, deletedAt: null, isActive: true });
    if (!doctor) throw new NotFoundError('Doctor not found');

    const patient = await Patient.findOne({ _id: patientId, deletedAt: null });
    if (!patient) throw new NotFoundError('Patient not found');

    const patientNameCheck = validateThreePartName(patient.fullName);
    if (!patientNameCheck.isValid) {
      throw new ValidationError('Validation failed', [
        { path: 'patientName', message: 'يجب إدخال اسم المريض ثلاثياً على الأقل (ثلاثة مقاطع)' },
      ]);
    }

    if (source === 'SCHEDULED') {
      if (!scheduledAt && !startTime) {
        throw new ConflictError('scheduledAt or startTime is required for SCHEDULED appointments', 'SCHEDULED_AT_REQUIRED');
      }

      // Check doctor availability for the requested day
      const slotsInfo = await DoctorScheduleService.getAvailableSlots(doctorId, clinicDate);
      if (!slotsInfo.isWorkingDay) {
        throw new BadRequestError(slotsInfo.message || 'الطبيب غير متاح في هذا التاريخ');
      }
    }

    const activeCount = await Appointment.countDocuments({
      patientId,
      doctorId,
      clinicDate,
      status: { $in: ['BOOKED', 'WAITING', 'IN_PROGRESS'] },
    });
    if (activeCount > 0) {
      throw new ConflictError('Patient already has an active appointment today with this doctor', 'DUPLICATE_ACTIVE_APPOINTMENT');
    }

    const lastAppt = await Appointment.findOne({ doctorId, clinicDate }).sort({ queueNumber: -1 });
    const queueNumber = (lastAppt?.queueNumber || 0) + 1;

    const lastOrder = await Appointment.findOne({ doctorId, clinicDate }).sort({ queueOrder: -1 });
    const queueOrder = (lastOrder?.queueOrder || 0) + 1;

    const initialStatus = (source === 'WALK_IN' || clinicDate === today) ? 'WAITING' : 'BOOKED';
    const now = new Date();

    // Financial calculations: If exempt, fee is 0, paid is 0, status is EXEMPT
    const isExempt = Boolean(dto.isExempt);
    const exemptionReason = isExempt ? (dto.exemptionReason || 'إعفاء بقرار الطبيب/الإدارة') : null;
    const originalFee = isExempt
      ? 0
      : Math.max(0, Number(dto.originalFee ?? dto.totalAmount ?? dto.fee ?? dto.examinationFee ?? 0));
    const discount = isExempt ? 0 : Math.max(0, Number(dto.discount ?? 0));
    let totalAmount = isExempt ? 0 : Math.max(0, originalFee - discount);
    let paidAmount = isExempt ? 0 : Math.max(0, Number(dto.paidAmount ?? 0));
    if (paidAmount > totalAmount && totalAmount > 0) {
      paidAmount = totalAmount;
    }
    const remainingAmount = isExempt ? 0 : Math.max(0, totalAmount - paidAmount);

    let paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID' | 'EXEMPT' = 'UNPAID';
    if (isExempt) {
      paymentStatus = 'EXEMPT';
    } else if (remainingAmount === 0 && totalAmount > 0) {
      paymentStatus = 'PAID';
    } else if (paidAmount > 0) {
      paymentStatus = 'PARTIAL';
    } else {
      paymentStatus = 'UNPAID';
    }

    let parsedScheduledAt: Date | null = null;
    if (scheduledAt) {
      parsedScheduledAt = new Date(scheduledAt);
    } else if (startTime && clinicDate) {
      parsedScheduledAt = new Date(`${clinicDate}T${startTime}:00.000Z`);
    }

    // Normalize attachments: accepts link strings (urls) or structured objects
    const rawAttachments = Array.isArray(dto.attachments) ? dto.attachments : [];
    const normalizedAttachments = rawAttachments
      .map((item: any) => {
        if (typeof item === 'string') {
          const url = item.trim();
          const urlParts = url.split('/');
          const rawName = urlParts[urlParts.length - 1]?.split('?')[0] || 'attachment.jpg';
          return {
            id: uuidv4(),
            fileName: rawName,
            fileSize: 0,
            mimeType: rawName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
            url,
            uploadedAt: new Date(),
          };
        }
        return {
          id: item.id || uuidv4(),
          fileName: item.fileName || item.name || 'attachment.jpg',
          fileSize: item.fileSize || item.size || 0,
          mimeType: item.mimeType || item.type || 'image/jpeg',
          url: item.url || item.fileUrl,
          uploadedAt: item.uploadedAt ? new Date(item.uploadedAt) : new Date(),
        };
      })
      .filter((att: any) => Boolean(att.url));

    const appointment = await Appointment.create({
      patientId,
      doctorId,
      clinicDate,
      source,
      type,
      status: initialStatus,
      scheduledAt: parsedScheduledAt,
      startTime: startTime || null,
      endTime: endTime || null,
      queueNumber,
      queueOrder,
      arrivedAt: (source === 'WALK_IN' || clinicDate === today) ? now : null,
      originalFee,
      discount,
      totalAmount,
      paidAmount,
      remainingAmount,
      paymentStatus,
      isExempt,
      exemptionReason,
      bpSystolic: dto.bpSystolic !== undefined && String(dto.bpSystolic).trim() ? String(dto.bpSystolic).trim() : null,
      bpDiastolic: dto.bpDiastolic !== undefined && String(dto.bpDiastolic).trim() ? String(dto.bpDiastolic).trim() : null,
      rbs: dto.rbs !== undefined && String(dto.rbs).trim() ? String(dto.rbs).trim() : null,
      notes: notes || null,
      attachments: normalizedAttachments,
      createdById: actor.id,
    });

    // Automatically create a payment entry if any deposit or full amount was paid upfront
    if (paidAmount > 0 && !isExempt) {
      const { Payment } = await import('../models');
      await Payment.create({
        appointmentId: appointment.id,
        patientId,
        amount: paidAmount,
        method: dto.paymentMethod || 'CASH',
        kind: type === 'CONSULTATION' ? 'EXAMINATION' : type,
        paymentType: paidAmount < totalAmount ? 'DEPOSIT' : 'FULL',
        notes: paidAmount < totalAmount
          ? `عربون حجز موعد - متبقي ${remainingAmount} ج.م`
          : 'سداد كامل لقيمة الحجز',
        receivedById: actor.id,
        status: 'RECORDED',
      });
    }

    await logAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Appointment',
      entityId: appointment.id,
      after: {
        status: initialStatus,
        clinicDate,
        queueNumber,
        totalAmount,
        paidAmount,
        remainingAmount,
        paymentStatus,
        isExempt,
      },
      ip,
    });

    return {
      ...appointment.toJSON(),
      patient: { fullName: patient.fullName, phone: patient.phone },
      doctor: { id: doctor.id, name: doctor.name },
    };
  }

  static async listAppointments(query: any) {
    const { date, from, to, status, doctorId, page: pageQuery, pageSize: pageSizeQuery } = query;
    const { skip, take, page, pageSize } = parsePagination({
      page: pageQuery,
      pageSize: pageSizeQuery,
    });

    const filter: any = {};
    if (from || to) {
      filter.clinicDate = {};
      if (from) filter.clinicDate.$gte = from;
      if (to) filter.clinicDate.$lte = to;
    } else if (date) {
      filter.clinicDate = date;
    }
    if (status) filter.status = status;
    if (doctorId) filter.doctorId = doctorId;

    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .sort({ clinicDate: -1, startTime: 1, queueOrder: 1 })
        .skip(skip)
        .limit(take),
      Appointment.countDocuments(filter),
    ]);

    const patientIds = Array.from(new Set(appointments.map((a) => String(a.patientId)).filter(Boolean)));
    const doctorIds = Array.from(new Set(appointments.map((a) => String(a.doctorId)).filter(Boolean)));
    const apptIds = appointments.map((a) => String(a.id));

    const [patientsList, doctorsList, visitsList] = appointments.length
      ? await Promise.all([
          Patient.find({ _id: { $in: patientIds } }).select('id fullName phone gender dateOfBirth'),
          User.find({ _id: { $in: doctorIds } }).select('id name'),
          Visit.find({ appointmentId: { $in: apptIds } }).select('id appointmentId status'),
        ])
      : [[], [], []];

    const patientMap = new Map(patientsList.map((p) => [String(p.id), p]));
    const doctorMap = new Map(doctorsList.map((d) => [String(d.id), d]));
    const visitMap = new Map(visitsList.map((v) => [String(v.appointmentId), v]));

    const populated = appointments.map((appt) => {
      const patient = patientMap.get(String(appt.patientId)) || null;
      const doctor = doctorMap.get(String(appt.doctorId)) || null;
      const visit = visitMap.get(String(appt.id)) || null;

      const remaining = Boolean(appt.isExempt) ? 0 : Math.max(0, appt.remainingAmount || 0);
      const isPaid =
        Boolean(appt.isExempt) ||
        appt.paymentStatus === 'PAID' ||
        (appt.totalAmount > 0 && remaining === 0);
      const hasRem = !appt.isExempt && remaining > 0;

      return {
        ...appt.toJSON(),
        isFullyPaid: isPaid,
        hasRemaining: hasRem,
        patient: patient ? patient.toJSON() : null,
        doctor: doctor ? doctor.toJSON() : null,
        visit: visit ? visit.toJSON() : null,
      };
    });

    return buildPaginatedResult(populated, total, page, pageSize);
  }

  static async getCalendarView(query: any, actor?: any) {
    const today = getTodayClinicDate();
    const date = query.date || today;
    const isDoctor = actor?.role === 'DOCTOR';
    let doctorId = query.doctorId;

    let allDoctors: Array<{ id: string; name: string }> = [];
    let currentDoctor: { id: string; name: string } | null = null;

    if (isDoctor) {
      // الطبيب يرى دائماً وأبداً مواعيده هو فقط
      doctorId = actor.id;
      const docUser = await User.findById(actor.id).select('id name');
      if (docUser) {
        currentDoctor = { id: docUser.id, name: docUser.name };
        allDoctors = [currentDoctor];
      }
    } else {
      // موظف الاستقبال أو المدير: جلب جميع الأطباء المتاحين في العيادة
      const doctorsFromDb = await User.find({
        $or: [
          { role: 'DOCTOR' },
          { role: 'ADMIN', name: { $regex: /(د\.|دكتور|doctor|dr\.|عمرو|amr)/i } },
        ],
        deletedAt: null,
        isActive: true,
      }).select('id name role');
      allDoctors = doctorsFromDb.map((d) => ({
        id: d.id,
        name: d.name.startsWith('د.') || d.name.startsWith('Dr.') ? d.name : `د. ${d.name}`,
      }));

      if (doctorId && doctorId !== 'ALL' && doctorId.trim() !== '') {
        currentDoctor = allDoctors.find((d) => d.id === doctorId) || null;
      } else {
        // إذا لم يُحدد طبيب معين: الاستقبال يرى كافة المواعيد للعيادة كاملة
        doctorId = '';
        currentDoctor = null;
      }
    }

    const doctorMap = new Map<string, string>();
    allDoctors.forEach((d) => doctorMap.set(d.id, d.name));

    // 1. حساب نطاقات اليوم والأسبوع والشهر وتنفيذ الاستعلامات بالتوازي مع تجميع المرضى والأطباء في استعلام واحد
    const targetD = new Date(date + 'T12:00:00Z');
    const dayOfWeek = targetD.getUTCDay();
    const diffToSaturday = dayOfWeek === 6 ? 0 : dayOfWeek + 1;
    const saturdayDate = new Date(targetD);
    saturdayDate.setUTCDate(targetD.getUTCDate() - diffToSaturday);

    const ARABIC_WEEK_DAYS = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
    const weekDays: Array<{
      date: string;
      dayName: string;
      dayNumber: number;
      isToday: boolean;
      isOffDay: boolean;
    }> = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date(saturdayDate);
      d.setUTCDate(saturdayDate.getUTCDate() + i);
      const isoStr = d.toISOString().split('T')[0];
      const isOffDay = i === 6; // الجمعة إجازة أسبوعية

      weekDays.push({
        date: isoStr,
        dayName: ARABIC_WEEK_DAYS[i],
        dayNumber: d.getUTCDate(),
        isToday: isoStr === today,
        isOffDay,
      });
    }

    const startDate = weekDays[0].date;
    const endDate = weekDays[6].date;

    const year = targetD.getUTCFullYear();
    const month = targetD.getUTCMonth(); // 0..11
    const ARABIC_MONTH_NAMES = [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
    ];
    const monthName = ARABIC_MONTH_NAMES[month];

    const firstDayOfMonth = new Date(Date.UTC(year, month, 1, 12, 0, 0));
    const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0, 12, 0, 0));

    const firstDayWeekIndex = firstDayOfMonth.getUTCDay();
    const diffToFirstSaturday = firstDayWeekIndex === 6 ? 0 : firstDayWeekIndex + 1;
    const monthGridStart = new Date(firstDayOfMonth);
    monthGridStart.setUTCDate(firstDayOfMonth.getUTCDate() - diffToFirstSaturday);

    const lastDayWeekIndex = lastDayOfMonth.getUTCDay();
    const diffToLastFriday = lastDayWeekIndex === 5 ? 0 : (5 - lastDayWeekIndex + 7) % 7;
    const monthGridEnd = new Date(lastDayOfMonth);
    monthGridEnd.setUTCDate(lastDayOfMonth.getUTCDate() + diffToLastFriday);

    const monthDays: Array<{
      date: string;
      dayNumber: number;
      dayName: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      isOffDay: boolean;
      appointmentsCount: number;
    }> = [];

    const cur = new Date(monthGridStart);
    while (cur <= monthGridEnd) {
      const isoStr = cur.toISOString().split('T')[0];
      const curDayOfWeek = cur.getUTCDay();
      const isOffDay = curDayOfWeek === 5;
      const isCurMonth = cur.getUTCMonth() === month;

      monthDays.push({
        date: isoStr,
        dayNumber: cur.getUTCDate(),
        dayName: ARABIC_WEEK_DAYS[curDayOfWeek === 6 ? 0 : curDayOfWeek + 1],
        isCurrentMonth: isCurMonth,
        isToday: isoStr === today,
        isOffDay,
        appointmentsCount: 0,
      });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }

    const monthStartDate = monthDays[0].date;
    const monthEndDate = monthDays[monthDays.length - 1].date;

    const dayFilter: any = { clinicDate: date, status: { $ne: 'CANCELLED' } };
    const weekFilter: any = { clinicDate: { $gte: startDate, $lte: endDate }, status: { $ne: 'CANCELLED' } };
    const monthFilter: any = { clinicDate: { $gte: monthStartDate, $lte: monthEndDate }, status: { $ne: 'CANCELLED' } };
    if (doctorId) {
      dayFilter.doctorId = doctorId;
      weekFilter.doctorId = doctorId;
      monthFilter.doctorId = doctorId;
    }

    const [dayAppointments, rawWeekAppts, rawMonthAppts] = await Promise.all([
      Appointment.find(dayFilter).sort({ startTime: 1, queueOrder: 1 }),
      Appointment.find(weekFilter).sort({ startTime: 1, clinicDate: 1 }),
      Appointment.find(monthFilter).sort({ clinicDate: 1, startTime: 1 }),
    ]);

    // استعلام مجمّع واحد لكل المرضى والأطباء المجهولين بدلاً من مئات استعلامات N+1
    const allAppts = [...dayAppointments, ...rawWeekAppts, ...rawMonthAppts];
    const uniquePatientIds = Array.from(new Set(allAppts.map((a) => String(a.patientId)).filter(Boolean)));
    const missingDoctorIds = Array.from(
      new Set(allAppts.map((a) => String(a.doctorId || '')).filter((id) => id && !doctorMap.has(id)))
    );

    const [patientsBatch, extraDoctorsBatch] = await Promise.all([
      uniquePatientIds.length
        ? Patient.find({ _id: { $in: uniquePatientIds } }).select('id fullName phone').lean()
        : Promise.resolve([]),
      missingDoctorIds.length
        ? User.find({ _id: { $in: missingDoctorIds } }).select('id name').lean()
        : Promise.resolve([]),
    ]);

    const patientMap = new Map<string, { fullName?: string; phone?: string }>();
    for (const p of patientsBatch as any[]) {
      patientMap.set(String(p._id || p.id), { fullName: p.fullName, phone: p.phone });
    }
    for (const d of extraDoctorsBatch as any[]) {
      if (d?.name) {
        const formatted = d.name.startsWith('د.') || d.name.startsWith('Dr.') ? d.name : `د. ${d.name}`;
        doctorMap.set(String(d._id || d.id), formatted);
      }
    }

    const resolveDocNameSync = (docId?: string) => {
      if (docId && doctorMap.has(docId)) {
        const n = doctorMap.get(docId)!;
        return n.startsWith('د.') || n.startsWith('Dr.') ? n : `د. ${n}`;
      }
      const fallback = allDoctors[0]?.name || 'د. عمرو';
      return fallback.startsWith('د.') || fallback.startsWith('Dr.') ? fallback : `د. ${fallback}`;
    };

    let totalPaid = 0;
    let totalRemaining = 0;
    let totalExempt = 0;

    for (const a of dayAppointments) {
      totalPaid += a.paidAmount || 0;
      if (a.isExempt) {
        totalExempt++;
      } else {
        totalRemaining += Math.max(0, a.remainingAmount || 0);
      }
    }

    const summary = {
      totalToday: dayAppointments.length,
      totalPaid,
      totalRemaining,
      totalExempt,
    };

    // 2. تجميع الفترات الزمنية لليوم (Day Slots for List View)
    const populatedDayAppts = dayAppointments.map((appt) => {
      const patient = patientMap.get(String(appt.patientId));
      const remaining = Boolean(appt.isExempt) ? 0 : Math.max(0, appt.remainingAmount || 0);
      const isPaid = Boolean(appt.isExempt) || appt.paymentStatus === 'PAID' || (appt.totalAmount > 0 && remaining === 0);
      const hasRem = !appt.isExempt && remaining > 0;
      const apptDoctorName = resolveDocNameSync(appt.doctorId);

      return {
        id: appt.id,
        queueNumber: appt.queueNumber,
        queueOrder: appt.queueOrder,
        patientId: appt.patientId,
        patientName: patient?.fullName || 'غير مسجل',
        patientPhone: patient?.phone || '',
        doctorId: appt.doctorId,
        doctorName: apptDoctorName,
        type: appt.type,
        status: appt.status,
        startTime: appt.startTime || '',
        endTime: appt.endTime || '',
        totalAmount: appt.totalAmount || 0,
        paidAmount: appt.paidAmount || 0,
        remainingAmount: remaining,
        isFullyPaid: isPaid,
        hasRemaining: hasRem,
        isExempt: Boolean(appt.isExempt),
        notes: appt.notes || '',
      };
    });

    const standardSlotTimes = [
      '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30',
      '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
      '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30',
      '21:00', '21:30', '22:00', '22:30', '23:00', '23:30',
    ];

    const allSlotTimeSet = new Set(standardSlotTimes);
    const apptsByStartTime = new Map<string, typeof populatedDayAppts>();

    populatedDayAppts.forEach((a) => {
      const slotTime = a.startTime && a.startTime.trim() ? a.startTime.trim() : '09:00';
      allSlotTimeSet.add(slotTime);
      const list = apptsByStartTime.get(slotTime) || [];
      list.push(a);
      apptsByStartTime.set(slotTime, list);
    });

    const sortedSlotTimes = Array.from(allSlotTimeSet).sort();

    const daySlots = sortedSlotTimes.map((time) => {
      const appts = apptsByStartTime.get(time);
      if (appts && appts.length > 0) {
        return {
          time,
          isBooked: true,
          isAvailable: false,
          appointment: appts[0],
          appointments: appts,
        };
      }
      return {
        time,
        isBooked: false,
        isAvailable: true,
        appointment: null,
        appointments: [],
      };
    });

    const weekAppointments = rawWeekAppts.map((a) => {
      const p = patientMap.get(String(a.patientId));
      return {
        id: a.id,
        clinicDate: a.clinicDate,
        startTime: a.startTime || '09:00',
        endTime: a.endTime || '',
        patientName: p?.fullName || 'مريض',
        doctorId: a.doctorId,
        doctorName: resolveDocNameSync(a.doctorId),
        type: a.type,
        status: a.status,
        queueNumber: a.queueNumber,
      };
    });

    const countByDate = new Map<string, number>();
    rawMonthAppts.forEach((a) => {
      countByDate.set(a.clinicDate, (countByDate.get(a.clinicDate) || 0) + 1);
    });
    monthDays.forEach((d) => {
      d.appointmentsCount = countByDate.get(d.date) || 0;
    });

    const monthAppointments = rawMonthAppts.map((a) => {
      const p = patientMap.get(String(a.patientId));
      return {
        id: a.id,
        clinicDate: a.clinicDate,
        startTime: a.startTime || '09:00',
        endTime: a.endTime || '',
        patientName: p?.fullName || 'مريض',
        doctorId: a.doctorId,
        doctorName: resolveDocNameSync(a.doctorId),
        type: a.type,
        status: a.status,
        queueNumber: a.queueNumber,
      };
    });

    return {
      date,
      doctorId: doctorId || '',
      isDoctorView: isDoctor,
      doctor: currentDoctor ? { id: currentDoctor.id, name: currentDoctor.name } : null,
      allDoctors: allDoctors.map((d) => ({ id: d.id, name: d.name })),
      summary,
      daySlots,
      weekRange: {
        startDate,
        endDate,
        days: weekDays,
      },
      weekAppointments,
      monthRange: {
        year,
        month: month + 1,
        monthName,
        startDate: monthStartDate,
        endDate: monthEndDate,
        days: monthDays,
      },
      monthAppointments,
    };
  }

  static async payRemaining(
    appointmentId: string,
    dto: {
      amount?: number;
      method?: 'CASH' | 'CARD' | 'WALLET';
      notes?: string;
      isExempt?: boolean;
      exemptionReason?: string;
    },
    actor: { id: string },
    ip = '',
  ) {
    const appt = await Appointment.findById(appointmentId);
    if (!appt) throw new NotFoundError('Appointment not found');

    if (dto.isExempt) {
      appt.isExempt = true;
      appt.exemptionReason = dto.exemptionReason || dto.notes || 'إعفاء من باقي المبلغ';
      appt.remainingAmount = 0;
      appt.paymentStatus = appt.paidAmount > 0 ? 'PAID' : 'EXEMPT';
      await appt.save();

      await logAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'Appointment',
        entityId: appt.id,
        after: { isExempt: true, remainingAmount: 0, exemptionReason: appt.exemptionReason },
        ip,
      });

      return appt.toJSON();
    }

    if (appt.isExempt) {
      throw new BadRequestError('هذا الموعد معفي من الرسوم');
    }

    if (appt.remainingAmount <= 0) {
      throw new BadRequestError('المبلغ مدفوع بالكامل مسبقاً');
    }

    const payAmount = Number(dto.amount !== undefined ? dto.amount : appt.remainingAmount);
    if (isNaN(payAmount) || payAmount <= 0) {
      throw new BadRequestError('المبلغ المدفوع يجب أن يكون أكبر من صفر');
    }
    if (payAmount > appt.remainingAmount) {
      throw new BadRequestError(
        `المبلغ المدفوع (${payAmount} ج.م) أكبر من المتبقي المستحق (${appt.remainingAmount} ج.م)`
      );
    }

    appt.paidAmount = appt.paidAmount + payAmount;
    appt.remainingAmount = Math.max(0, appt.totalAmount - appt.paidAmount);
    appt.paymentStatus = appt.remainingAmount === 0 ? 'PAID' : 'PARTIAL';
    await appt.save();

    const totalPaidForAppt = appt.paidAmount;
    const isFullyPaid = appt.remainingAmount === 0;

    const { Payment } = await import('../models');
    const existingPayment = await Payment.findOne({ appointmentId: appt.id, status: 'RECORDED' });
    let payment;
    if (existingPayment) {
      existingPayment.amount = totalPaidForAppt;
      existingPayment.paymentType = isFullyPaid ? 'FULL' : 'DEPOSIT';
      existingPayment.method = dto.method || existingPayment.method || 'CASH';
      existingPayment.notes =
        dto.notes ||
        (isFullyPaid
          ? 'سداد كامل لقيمة الكشف'
          : `سداد دفعة جزئية - باقي ${appt.remainingAmount} ج.م`);
      existingPayment.receivedById = actor.id;
      await existingPayment.save();
      await Payment.deleteMany({ appointmentId: appt.id, _id: { $ne: existingPayment._id } });
      payment = existingPayment;
    } else {
      payment = await Payment.create({
        appointmentId: appt.id,
        patientId: appt.patientId,
        amount: totalPaidForAppt,
        method: dto.method || 'CASH',
        kind: appt.type,
        paymentType: isFullyPaid ? 'FULL' : 'DEPOSIT',
        notes:
          dto.notes ||
          (isFullyPaid
            ? 'سداد كامل لقيمة الكشف'
            : `سداد دفعة جزئية - باقي ${appt.remainingAmount} ج.م`),
        receivedById: actor.id,
        status: 'RECORDED',
      });
    }

    await logAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Payment',
      entityId: payment.id,
      after: { amount: payAmount, remainingAmount: appt.remainingAmount, appointmentId: appt.id },
      ip,
    });

    return {
      appointment: appt.toJSON(),
      payment: payment.toJSON(),
    };
  }

  /**
   * استرجاع المبلغ للمريض (كلياً أو جزئياً) حتى لو انتهى الكشف أو غادر المريض
   */
  static async refundAppointment(appointmentId: string, dto: any, actor: { id: string }, ip = '') {
    const { amount, reason, method = 'CASH' } = dto;

    const appt = await Appointment.findById(appointmentId);
    if (!appt) throw new NotFoundError('الموعد غير موجود');

    const currentPaid = Number(appt.paidAmount || 0);
    if (currentPaid <= 0) {
      throw new BadRequestError('لا يوجد مبلغ مدفوع مسبقاً لاسترجاعه لهذا المريض');
    }

    const refundAmount = Number(amount !== undefined && amount !== null && amount !== '' ? amount : currentPaid);
    if (refundAmount <= 0) {
      throw new BadRequestError('مبلغ الاسترجاع يجب أن يكون أكبر من صفر');
    }
    if (refundAmount > currentPaid) {
      throw new BadRequestError(`مبلغ الاسترجاع (${refundAmount} ج.م) أكبر من إجمالي المدفوع (${currentPaid} ج.م)`);
    }

    // خصم مبلغ الاسترجاع من المدفوع، وتعديل إجمالي الكشف/الخصم لتجنب احتساب مديونية غير حقيقية على المريض
    const newPaidAmount = Math.max(0, currentPaid - refundAmount);
    appt.paidAmount = newPaidAmount;
    appt.discount = (appt.discount || 0) + refundAmount;
    appt.totalAmount = Math.max(0, appt.totalAmount - refundAmount);
    appt.remainingAmount = 0; // تسوية الموقف المالي للمريض بالكامل بدون أي متبقي

    if (newPaidAmount === 0) {
      appt.isExempt = true;
      appt.paymentStatus = 'EXEMPT';
    } else {
      appt.paymentStatus = 'PAID';
    }

    // إذا كان الموعد في حالة بانتظار تسوية الحساب (خرج من الكشف)، يتم اعتماده فوراً كمكتمل
    if (appt.status === 'PENDING_CHECKOUT') {
      appt.status = 'COMPLETED';
      appt.completedAt = new Date();
    }
    await appt.save();

    // تحديث سجلات الدفع في نموذج Payment
    const { Payment } = await import('../models');
    const existingPayment = await Payment.findOne({ appointmentId: appt.id, status: 'RECORDED' });

    if (existingPayment) {
      if (newPaidAmount === 0) {
        existingPayment.status = 'VOIDED';
        existingPayment.voidReason = reason || 'استرجاع كامل المبلغ للمريض بتعليمات الطبيب';
        existingPayment.notes = `تم استرجاع كامل المبلغ (${refundAmount} ج.م) للمريض - ${reason || 'بتعليمات الطبيب'}`;
        await existingPayment.save();
      } else {
        existingPayment.amount = newPaidAmount;
        existingPayment.paymentType = 'FULL';
        existingPayment.notes = `تم استرجاع جزئي (${refundAmount} ج.م) للمريض بتعليمات الطبيب - صافي الإيراد المسدد ${newPaidAmount} ج.م - ${reason || 'بتعليمات الطبيب'}`;
        await existingPayment.save();
      }
    }

    await logAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Appointment',
      entityId: appt.id,
      after: {
        refundAmount,
        refundReason: reason,
        newPaidAmount,
        paymentStatus: appt.paymentStatus,
        method,
      },
      ip,
    });

    return {
      appointment: appt.toJSON(),
      refundAmount,
      newPaidAmount,
    };
  }

  static async getAppointmentById(id: string) {
    const appt = await Appointment.findById(id);
    if (!appt) throw new NotFoundError('Appointment not found');

    const [patient, doctor, patientApptsWithNotes] = await Promise.all([
      Patient.findById(appt.patientId).select(
        'id fileNumber fullName phone gender dateOfBirth age address occupation maritalStatus generalNotes masterExamination',
      ),
      User.findById(appt.doctorId).select('id name'),
      Appointment.find({
        patientId: appt.patientId,
        status: { $nin: ['CANCELLED', 'NO_SHOW'] },
        notes: { $exists: true, $nin: ['', null] },
      })
        .select('id clinicDate notes createdAt')
        .sort({ clinicDate: -1, createdAt: -1 }),
    ]);

    const receptionNotes = patientApptsWithNotes
      .map((a) => ({
        id: a.id,
        date:
          a.clinicDate ||
          (a.createdAt ? new Date(a.createdAt).toISOString().slice(0, 10) : ''),
        note: String(a.notes || '').trim(),
      }))
      .filter((entry) => entry.note.length > 0);

    const extractBaselineExamination = (rawPrev: any) => {
      const src = (rawPrev && typeof rawPrev === 'object' ? rawPrev : {}) as Record<string, any>;
      const prevRh = src.internalMed?.renalHistory || {};
      return {
        fileNo: src.fileNo || (patient as any)?.fileNumber || '',
        residence: src.residence || '',
        maritalStatus: src.maritalStatus || '',
        work: src.work || '',
        habits: src.habits || '',
        smokingIndex: src.smokingIndex || '',
        medicalProblems: src.medicalProblems || '',
        drugs: src.drugs || '',
        previousOperationsNotRelated: src.previousOperationsNotRelated || '',
        previousOperationsRelated: src.previousOperationsRelated || '',
        familyHistory: src.familyHistory || '',
        internalMed: {
          vitals: {
            ...(appt.bpSystolic ? { bpSystolic: appt.bpSystolic } : {}),
            ...(appt.bpDiastolic ? { bpDiastolic: appt.bpDiastolic } : {}),
            ...(appt.rbs ? { rbs: appt.rbs } : {}),
          },
          renalHistory: {
            dm: Boolean(prevRh.dm),
            dmDuration: prevRh.dmDuration || '',
            htn: Boolean(prevRh.htn),
            htnDuration: prevRh.htnDuration || '',
            ckd: Boolean(prevRh.ckd),
            ckdDuration: prevRh.ckdDuration || '',
            ihdOrHf: Boolean(prevRh.ihdOrHf),
            cldOrHepatitis: Boolean(prevRh.cldOrHepatitis),
            stonesOrUti: Boolean(prevRh.stonesOrUti),
            autoimmune: Boolean(prevRh.autoimmune),
            nephrotoxins: prevRh.nephrotoxins || '',
            allergies: prevRh.allergies || '',
            dialysisStatus: prevRh.dialysisStatus || 'none',
            dialysisSessionsPerWeek: prevRh.dialysisSessionsPerWeek || '',
            vascularAccess: prevRh.vascularAccess || '',
            transplantYear: prevRh.transplantYear || '',
            selectedSymptoms: [],
          },
          systemic: {
            edemaGrade: 'None',
            jvp: 'Normal',
            ascites: 'None',
            renalAngleTenderness: 'None',
          },
          labs: {},
          ultrasound: {
            rtKidney: {},
            ltKidney: {},
            fattyLiverGrade: 'Normal',
            ascites: 'None',
          },
          radiologyOrders: [],
          radiologyResults: [],
          dietAndAdvice: Array.isArray(src.internalMed?.dietAndAdvice)
            ? src.internalMed.dietAndAdvice
            : [],
        },
          sonarMedia: [],
        prescriptionItems: [],
        additionalVisits: [],
        activeEntryDate: appt.clinicDate || '',
        activeEntryMode: 'current_visit',
        datedEntries: [],
      };
    };

    const previousVisitQuery = {
      patientId: appt.patientId,
      $or: [
        { 'entExamination.internalMed': { $exists: true } },
        { 'entExamination.ear': { $exists: true } },
        { 'entExamination.complaint': { $exists: true, $ne: '' } },
        { 'entExamination.diagnosis': { $exists: true, $ne: '' } },
      ],
    };

    let visit = await Visit.findOne({ appointmentId: appt.id });
    if (!visit) {
      // جلب التاريخ المزمن فقط من آخر زيارة أو ملف المريض الدائم (دون نسخ قياسات/شكوى/سونار/روشتة الزيارة السابقة)
      const previousVisitWithExam = await Visit.findOne(previousVisitQuery).sort({ createdAt: -1 });
      const rawInitialExam =
        previousVisitWithExam?.entExamination &&
        Object.keys(previousVisitWithExam.entExamination).length > 0
          ? previousVisitWithExam.entExamination
          : (patient as any)?.masterExamination || {};

      const initialExam = extractBaselineExamination(rawInitialExam);

      visit = await Visit.create({
        appointmentId: appt.id,
        patientId: appt.patientId,
        doctorId: appt.doctorId,
        entExamination: initialExam,
        complaint: '',
        diagnosis: '',
      });
    } else if (!visit.entExamination || Object.keys(visit.entExamination).length === 0) {
      const previousVisitWithExam = await Visit.findOne({
        ...previousVisitQuery,
        _id: { $ne: visit._id },
      }).sort({ createdAt: -1 });

      const rawInitialExam =
        previousVisitWithExam?.entExamination &&
        Object.keys(previousVisitWithExam.entExamination).length > 0
          ? previousVisitWithExam.entExamination
          : (patient as any)?.masterExamination || {};

      const initialExam = extractBaselineExamination(rawInitialExam);

      if (initialExam && Object.keys(initialExam).length > 0) {
        visit.entExamination = initialExam;
        await visit.save();
      }
    }

    const apptJson = appt.toJSON();
    const visitJson = visit ? visit.toJSON() : null;
    const liveFileNo = (patient as any)?.fileNumber;
    if (visitJson) {
      if (liveFileNo) {
        visitJson.entExamination = {
          ...(visitJson.entExamination || {}),
          fileNo: liveFileNo,
        };
      }
      // ضبط تاريخ الكشف ليكون مطابقاً لتاريخ الموعد الفعلي clinicDate، ومزامنة ضغط الاستقبال إن لم يُعدل
      if (visitJson.entExamination) {
        if (appt.clinicDate) {
          visitJson.entExamination.date = appt.clinicDate;
          if (!visitJson.entExamination.activeEntryDate) {
            visitJson.entExamination.activeEntryDate =
              visitJson.entExamination.internalMed?.labs?.labDate || appt.clinicDate;
          }
        }
        if (appt.bpSystolic || appt.bpDiastolic || appt.rbs) {
          const curIm = (visitJson.entExamination.internalMed || {}) as Record<string, any>;
          const curVitals = (curIm.vitals || {}) as Record<string, any>;
          if (!String(curVitals.bpSystolic || '').trim() && appt.bpSystolic) {
            curVitals.bpSystolic = appt.bpSystolic;
          }
          if (!String(curVitals.bpDiastolic || '').trim() && appt.bpDiastolic) {
            curVitals.bpDiastolic = appt.bpDiastolic;
          }
          if (!String(curVitals.rbs || '').trim() && appt.rbs) {
            curVitals.rbs = appt.rbs;
          }
          visitJson.entExamination.internalMed = {
            ...curIm,
            vitals: curVitals,
          };
        }
      }

      // جلب الروشتة المكتوبة في هذا اليوم تحديداً ودمجها إذا لزم الأمر
      try {
        const { Prescription } = await import('../models');
        const rxDoc = await Prescription.findOne({
          $or: [{ visitId: visit._id }, { appointmentId: appt.id }],
        }).sort({ createdAt: -1 });

        if (rxDoc && rxDoc.items && rxDoc.items.length > 0) {
          if (!visitJson.entExamination) visitJson.entExamination = {};
          if (
            !visitJson.entExamination.prescriptionItems ||
            visitJson.entExamination.prescriptionItems.length === 0
          ) {
            visitJson.entExamination.prescriptionItems = rxDoc.items.map((it: any) => ({
              id: it._id || it.id || String(Math.random()),
              drugName: it.drugName,
              form: it.form || 'Tablet',
              concentration: it.concentration || '',
              dose: it.dose || '',
              frequency: it.frequency || '',
              duration: it.duration || '',
              instructions: it.instructions || '',
            }));
          }
          if (!visitJson.entExamination.treatmentNotes && rxDoc.notes) {
            visitJson.entExamination.treatmentNotes = rxDoc.notes;
          }
        }
      } catch (rxLoadErr) {
        console.error('[getAppointmentById] Error syncing prescription:', rxLoadErr);
      }
    }

    // جلب سجل الزيارات السابقة الكامل للمريض لعرضه والمقارنة داخل شاشة الكشف
    let previousVisits: any[] = [];
    try {
      const { Prescription } = await import('../models');
      const [priorVisitDocs, priorAppts, priorRxDocs] = await Promise.all([
        Visit.find({
          patientId: appt.patientId,
          _id: { $ne: visit._id },
        })
          .sort({ createdAt: -1 })
          .limit(30),
        Appointment.find({
          patientId: appt.patientId,
          _id: { $ne: appt.id },
          status: { $nin: ['CANCELLED', 'NO_SHOW'] },
        }).select('id clinicDate type status createdAt'),
        Prescription.find({ patientId: appt.patientId }).sort({ versionNumber: -1, createdAt: -1 }),
      ]);

      const apptById = new Map<string, any>(
        priorAppts.map((a) => [a.id || a._id.toString(), a]),
      );
      const latestRxByVisit = new Map<string, any>();
      for (const rx of priorRxDocs) {
        const key = String(rx.visitId || rx.appointmentId || '');
        if (key && !latestRxByVisit.has(key)) {
          latestRxByVisit.set(key, rx);
        }
      }

      const rawMapped = priorVisitDocs.map((pv) => {
        const ent = (pv.entExamination || {}) as Record<string, any>;
        const linkedAppt = pv.appointmentId ? apptById.get(pv.appointmentId) : null;
        const rxDoc =
          latestRxByVisit.get(pv.id) ||
          (pv.appointmentId ? latestRxByVisit.get(pv.appointmentId) : null);

        const rxItems =
          Array.isArray(ent.prescriptionItems) && ent.prescriptionItems.length > 0
            ? ent.prescriptionItems
            : Array.isArray(rxDoc?.items)
            ? rxDoc.items.map((it: any) => ({
                id: it._id || it.id,
                drugName: it.drugName,
                form: it.form || 'Tablet',
                concentration: it.concentration || '',
                dose: it.dose || '',
                frequency: it.frequency || '',
                duration: it.duration || '',
                instructions: it.instructions || '',
              }))
            : [];

        const vitals = ent.internalMed?.vitals || {};
        const labs = ent.internalMed?.labs || {};
        const systemic = ent.internalMed?.systemic || {};
        const ultrasound = ent.internalMed?.ultrasound || {};
        const radiologyOrders = Array.isArray(ent.internalMed?.radiologyOrders)
          ? ent.internalMed.radiologyOrders
          : [];
        const radiologyResults = Array.isArray(ent.internalMed?.radiologyResults)
          ? ent.internalMed.radiologyResults
          : [];
        const investigations =
          ent.investigations && typeof ent.investigations === 'object'
            ? ent.investigations
            : {};
        const sonarMedia = Array.isArray(ent.sonarMedia) ? ent.sonarMedia : [];
        const datedEntries = Array.isArray(ent.datedEntries) ? ent.datedEntries : [];
        const additionalVisits = Array.isArray(ent.additionalVisits) ? ent.additionalVisits : [];

        const complaint = pv.complaint || ent.complaint || '';
        const diagnosis = pv.diagnosis || ent.diagnosis || '';
        const treatmentNotes = pv.notes || ent.treatmentNotes || rxDoc?.notes || '';
        const clinicDateStr =
          linkedAppt?.clinicDate ||
          ent.date ||
          (pv.createdAt ? new Date(pv.createdAt).toISOString().slice(0, 10) : '');
        const activeEntryDate =
          ent.activeEntryDate || labs.labDate || clinicDateStr;

        const isNonEmptyUrineCulture = (uc: any): boolean => {
          if (!uc || typeof uc !== 'object') return false;
          if (uc.result === 'negative' || uc.result === 'positive') return true;
          if (String(uc.organism || '').trim()) return true;
          if (String(uc.colonyCount || '').trim()) return true;
          if (String(uc.notes || '').trim()) return true;
          if (
            Array.isArray(uc.sensitivities) &&
            uc.sensitivities.some((s: any) => String(s?.antibiotic || '').trim().length > 0)
          ) {
            return true;
          }
          return false;
        };

        const hasUrineCultureData =
          isNonEmptyUrineCulture((labs as any)?.urineCulture) ||
          (Array.isArray((labs as any)?.urineCultures) &&
            (labs as any).urineCultures.some(isNonEmptyUrineCulture));

        const hasMeaningfulLabs =
          hasUrineCultureData ||
          Object.entries(labs).some(
            ([k, v]) =>
              k !== 'labDate' &&
              k !== 'urineCulture' &&
              k !== 'urineCultures' &&
              typeof v !== 'object' &&
              String(v || '').trim().length > 0,
          );

        const hasMeaningfulData =
          Boolean(complaint.trim()) ||
          Boolean(diagnosis.trim()) ||
          Boolean(treatmentNotes.trim()) ||
          Object.values(vitals).some((v) => String(v || '').trim().length > 0) ||
          hasMeaningfulLabs ||
          Boolean(
            systemic.clinicalExamSummary?.trim() ||
              systemic.head?.trim() ||
              systemic.cvs?.trim() ||
              systemic.chest?.trim() ||
              systemic.abdomen?.trim() ||
              systemic.arms?.trim() ||
              systemic.legs?.trim() ||
              systemic.kidneysNotes?.trim() ||
              systemic.bodyDrawing ||
              systemic.markedKidneys?.rt ||
              systemic.markedKidneys?.lt
          ) ||
          Boolean(
            ultrasound.summary?.trim() ||
              ultrasound.rtKidney?.summary?.trim() ||
              ultrasound.ltKidney?.summary?.trim()
          ) ||
          radiologyOrders.some((o: any) => String(o?.studyName || '').trim().length > 0) ||
          radiologyResults.some(
            (r: any) =>
              String(r?.summary || '').trim().length > 0 ||
              String(r?.studyName || '').trim().length > 0 ||
              (Array.isArray(r?.attachments) && r.attachments.length > 0),
          ) ||
          Boolean(
            String(investigations?.need || '').trim() ||
              String(investigations?.present || '').trim() ||
              (Array.isArray(investigations?.needList) &&
                investigations.needList.some((it: any) => String(it?.name || '').trim().length > 0)) ||
              (Array.isArray(investigations?.presentList) &&
                investigations.presentList.some(
                  (it: any) =>
                    String(it?.name || '').trim().length > 0 ||
                    String(it?.revealed || '').trim().length > 0,
                )),
          ) ||
          sonarMedia.length > 0 ||
          rxItems.length > 0 ||
          datedEntries.length > 0 ||
          additionalVisits.some((av: any) => String(av?.notes || '').trim().length > 0);

        return {
          id: pv.id,
          appointmentId: pv.appointmentId,
          clinicDate: clinicDateStr,
          activeEntryDate,
          appointmentType: linkedAppt?.type || 'EXAMINATION',
          status: linkedAppt?.status || pv.status,
          complaint,
          historyOfPresentIllness: ent.historyOfPresentIllness || '',
          diagnosis,
          treatmentNotes,
          followUpDate: ent.followUpDate || '',
          vitals,
          labs,
          systemic,
          ultrasound,
          radiologyOrders,
          radiologyResults,
          investigations,
          sonarMedia,
          prescriptionItems: rxItems,
          datedEntries,
          additionalVisits,
          hasMeaningfulData,
        };
      });

      const meaningful = rawMapped.filter((v) => v.hasMeaningfulData);
      previousVisits = meaningful.map((v, i) => ({
        ...v,
        visitNumber: meaningful.length - i,
      }));
    } catch (prevErr) {
      console.error('[getAppointmentById] Error building previousVisits:', prevErr);
    }

    return {
      ...apptJson,
      appointment: apptJson,
      patient: patient ? patient.toJSON() : null,
      doctor: doctor ? doctor.toJSON() : null,
      visit: visitJson,
      receptionNotes,
      previousVisits,
    };
  }

  static async transition(
    id: string,
    action: 'arrive' | 'start' | 'finish-exam' | 'checkout' | 'complete' | 'cancel' | 'no-show' | 'postpone',
    actor: { id: string; role?: string },
    ip = '',
  ) {
    const appt = await Appointment.findById(id);
    if (!appt) throw new NotFoundError('Appointment not found');

    // إذا كان الإجراء complete:
    // إذا كان الفاعل DOCTOR، أو الموعد كان IN_PROGRESS، أو المريض عليه متبقي لم يُسدد:
    // فإن إنهاء الكشف الطبي ينقل الموعد إلى PENDING_CHECKOUT (خرج من الكشف وبانتظار المحاسبة والاستقبال)
    // حتى يظل المريض في قائمة الانتظار أمام الاستقبال حتى يتم إنهاء الزيارة أو تحصيل المتبقي!
    let targetStatus: string;
    if (action === 'complete') {
      if (actor.role === 'DOCTOR' || appt.status === 'IN_PROGRESS' || (!appt.isExempt && appt.remainingAmount > 0)) {
        targetStatus = 'PENDING_CHECKOUT';
      } else {
        targetStatus = 'COMPLETED';
      }
    } else {
      const actionMap: Record<string, string> = {
        arrive: 'WAITING',
        start: 'IN_PROGRESS',
        'finish-exam': 'PENDING_CHECKOUT',
        checkout: 'COMPLETED',
        cancel: 'CANCELLED',
        'no-show': 'NO_SHOW',
        postpone: 'WAITING',
      };
      targetStatus = actionMap[action];
    }
    const currentStatus = appt.status;

    if (currentStatus === targetStatus && action !== 'postpone') {
      return appt.toJSON();
    }

    const allowed = TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(targetStatus)) {
      throw new ConflictError(
        `Cannot perform action '${action}' on appointment in status '${currentStatus}'`,
        'INVALID_TRANSITION',
      );
    }

    if (targetStatus === 'IN_PROGRESS') {
      const busyCount = await Appointment.countDocuments({
        doctorId: appt.doctorId,
        status: 'IN_PROGRESS',
        _id: { $ne: appt.id },
      });
      if (busyCount > 0) {
        throw new ConflictError('Doctor already has a patient in progress', 'DOCTOR_BUSY');
      }
    }

    const now = new Date();
    appt.status = targetStatus as any;

    if (action === 'arrive') appt.arrivedAt = now;
    if (action === 'start') appt.startedAt = now;
    if (action === 'finish-exam' && !appt.startedAt) appt.startedAt = now;
    if (action === 'complete' || action === 'checkout') appt.completedAt = now;
    if (action === 'cancel') {
      appt.cancelledAt = now;
      appt.totalAmount = 0;
      appt.paidAmount = 0;
      appt.remainingAmount = 0;
      appt.paymentStatus = 'UNPAID';
      const { Payment } = await import('../models');
      await Payment.deleteMany({ appointmentId: appt.id });
    }

    if (action === 'postpone') {
      const maxOrder = await Appointment.findOne({
        doctorId: appt.doctorId,
        clinicDate: appt.clinicDate,
        status: 'WAITING',
      }).sort({ queueOrder: -1 });
      appt.queueOrder = ((maxOrder?.queueOrder ?? appt.queueOrder) || 0) + 1;
      appt.postponedCount = (appt.postponedCount || 0) + 1;
    }

    await appt.save();

    if (action === 'start') {
      const existingVisit = await Visit.findOne({ appointmentId: appt.id });
      if (!existingVisit) {
        await Visit.create({
          appointmentId: appt.id,
          patientId: appt.patientId,
          doctorId: appt.doctorId,
        });
      }
      await DoctorStatus.findByIdAndUpdate(
        appt.doctorId,
        { _id: appt.doctorId, status: 'WITH_PATIENT' },
        { upsert: true, returnDocument: 'after' },
      );
    }

    if (action === 'finish-exam' || action === 'complete' || action === 'checkout') {
      await Visit.updateMany(
        { appointmentId: appt.id, status: 'OPEN' },
        { status: 'CLOSED', closedAt: now },
      );
      await AppointmentsService.syncDoctorAvailableOnVisitEnd(
        appt.doctorId,
        appt.id,
        action === 'checkout',
      );
    }

    await logAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Appointment',
      entityId: appt.id,
      before: { status: currentStatus },
      after: { status: targetStatus },
      ip,
    });

    return appt.toJSON();
  }

  private static async syncDoctorAvailableOnVisitEnd(
    doctorId: string,
    appointmentId: string,
    preserveBreak: boolean,
  ) {
    const otherInProgress = await Appointment.exists({
      doctorId,
      _id: { $ne: appointmentId },
      status: 'IN_PROGRESS',
    });
    if (otherInProgress) return;

    if (preserveBreak) {
      const currentStatus = await DoctorStatus.findById(doctorId);
      if (currentStatus?.status === 'BREAK') return;
    }

    await DoctorStatus.findByIdAndUpdate(
      doctorId,
      { _id: doctorId, status: 'AVAILABLE' },
      { upsert: true, returnDocument: 'after' },
    );
  }

  static async checkout(
    id: string,
    dto: {
      method?: 'CASH' | 'CARD' | 'WALLET';
      amount?: number;
      refundAmount?: number;
      notes?: string;
      settlementType?: 'FULL' | 'PARTIAL' | 'EXEMPT' | 'REFUND';
      isExempt?: boolean;
      exemptionReason?: string;
    } = {},
    actor: { id: string },
    ip = '',
  ) {
    const appt = await Appointment.findById(id);
    if (!appt) throw new NotFoundError('Appointment not found');

    const now = new Date();

    // 0. معالجة استرجاع جزء أو كامل الفلوس للمريض بتوجيه الطبيب عند تسوية الحساب والمغادرة
    if (dto.settlementType === 'REFUND' || (dto.refundAmount && dto.refundAmount > 0)) {
      const currentPaid = appt.paidAmount || 0;
      const refundAmt = Number(dto.refundAmount || dto.amount || 0);
      if (refundAmt > 0 && currentPaid > 0) {
        const actualRefund = Math.min(refundAmt, currentPaid);
        const newPaidAmount = Math.max(0, currentPaid - actualRefund);
        appt.paidAmount = newPaidAmount;
        appt.discount = (appt.discount || 0) + actualRefund;
        appt.totalAmount = Math.max(0, appt.totalAmount - actualRefund);
        appt.remainingAmount = 0;
        if (newPaidAmount === 0) {
          appt.isExempt = true;
          appt.paymentStatus = 'EXEMPT';
        } else {
          appt.paymentStatus = 'PAID';
        }

        const { Payment } = await import('../models');
        const existingPayment = await Payment.findOne({ appointmentId: appt.id, status: 'RECORDED' });
        if (existingPayment) {
          if (newPaidAmount === 0) {
            existingPayment.status = 'VOIDED';
            existingPayment.voidReason = dto.notes || 'استرجاع كامل المبلغ للمريض بتعليمات الطبيب';
            existingPayment.notes = `تم استرجاع كامل المبلغ (${actualRefund} ج.م) للمريض - ${dto.notes || 'بتعليمات الطبيب'}`;
            await existingPayment.save();
          } else {
            existingPayment.amount = newPaidAmount;
            existingPayment.paymentType = 'FULL';
            existingPayment.notes = `تم استرجاع جزئي (${actualRefund} ج.م) للمريض بتعليمات الطبيب - صافي المسدد ${newPaidAmount} ج.م`;
            await existingPayment.save();
          }
        }
      }
    } else if (dto.isExempt || dto.settlementType === 'EXEMPT') {
      appt.isExempt = true;
      appt.exemptionReason =
        dto.exemptionReason || dto.notes || 'إعفاء من باقي المبلغ عند مغادرة الاستقبال';
      appt.remainingAmount = 0;
      appt.paymentStatus = appt.paidAmount > 0 ? 'PAID' : 'EXEMPT';
    } else if (!appt.isExempt && appt.remainingAmount > 0) {
      // 2. معالجة سداد المتبقي (سواء بالكامل أو دفعة جزئية)
      const payAmount = Number(dto.amount !== undefined ? dto.amount : appt.remainingAmount);
      if (isNaN(payAmount) || payAmount < 0) {
        throw new BadRequestError('المبلغ المدفوع غير صالح');
      }
      if (payAmount > appt.remainingAmount) {
        throw new BadRequestError(
          `المبلغ المدفوع (${payAmount} ج.م) أكبر من المتبقي المستحق (${appt.remainingAmount} ج.م)`
        );
      }
      if (payAmount > 0) {
        appt.paidAmount += payAmount;
        appt.remainingAmount = Math.max(0, appt.totalAmount - appt.paidAmount);
        appt.paymentStatus = appt.remainingAmount === 0 ? 'PAID' : 'PARTIAL';

        const totalPaidForAppt = appt.paidAmount;
        const isFullyPaid = appt.remainingAmount === 0;

        const { Payment } = await import('../models');
        // تحديث إيصال الدفع ليمثل إجمالي المسدد للكشف كاملاً (بدلاً من الاقتصار على المتبقي أو التكرار)
        const existingPayment = await Payment.findOne({ appointmentId: appt.id, status: 'RECORDED' });
        if (existingPayment) {
          existingPayment.amount = totalPaidForAppt;
          existingPayment.paymentType = isFullyPaid ? 'FULL' : 'DEPOSIT';
          existingPayment.method = dto.method || existingPayment.method || 'CASH';
          existingPayment.notes =
            dto.notes ||
            (isFullyPaid
              ? 'سداد كامل لقيمة الكشف'
              : `سداد جزئي - متبقي ${appt.remainingAmount} ج.م`);
          existingPayment.receivedById = actor.id;
          await existingPayment.save();
          await Payment.deleteMany({ appointmentId: appt.id, _id: { $ne: existingPayment._id } });
        } else {
          await Payment.create({
            appointmentId: appt.id,
            patientId: appt.patientId,
            amount: totalPaidForAppt,
            method: dto.method || 'CASH',
            kind: appt.type === 'CONSULTATION' ? 'EXAMINATION' : appt.type,
            paymentType: isFullyPaid ? 'FULL' : 'DEPOSIT',
            notes:
              dto.notes ||
              (isFullyPaid
                ? 'سداد كامل لقيمة الكشف'
                : `سداد جزئي - متبقي ${appt.remainingAmount} ج.م`),
            receivedById: actor.id,
            status: 'RECORDED',
          });
        }
      }
    }

    if (appt.status !== 'COMPLETED') {
      appt.status = 'COMPLETED';
      appt.completedAt = now;
      await Visit.updateMany(
        { appointmentId: appt.id, status: 'OPEN' },
        { status: 'CLOSED', closedAt: now },
      );

      await AppointmentsService.syncDoctorAvailableOnVisitEnd(appt.doctorId, appt.id, true);
    }

    await appt.save();

    await logAudit({
      userId: actor.id,
      action: 'CHECKOUT',
      entityType: 'Appointment',
      entityId: appt.id,
      after: {
        status: 'COMPLETED',
        remainingAmount: appt.remainingAmount,
        paidAmount: appt.paidAmount,
      },
      ip,
    });

    return appt.toJSON();
  }

  static async deleteAppointment(id: string, actorId: string, ip = '') {
    const appt = await Appointment.findById(id);
    if (!appt) throw new NotFoundError('Appointment not found');

    const before = appt.toJSON();
    const { Payment, Visit } = await import('../models');

    // حذف إيصالات الدفع والزيارات المرتبطة بالحجز فوراً حتى لا تُحسب في المدفوعات والخزينة
    await Payment.deleteMany({ appointmentId: appt.id });
    await Visit.deleteMany({ appointmentId: appt.id });
    await Appointment.deleteOne({ _id: appt.id });

    await logAudit({
      userId: actorId,
      action: 'DELETE',
      entityType: 'Appointment',
      entityId: appt.id,
      before,
      ip,
    });

    return { id: appt.id, success: true, message: 'تم حذف الحجز وإلغاء مدفوعاته بنجاح' };
  }

  static async updateAppointment(id: string, dto: any, actor: { id: string }, ip = '') {
    const appt = await Appointment.findById(id);
    if (!appt) throw new NotFoundError('Appointment not found');

    const before = appt.toJSON();

    // إمكانية تغيير الطبيب المعالج للحجز من قِبل الاستقبال وتحديث المدفوعات والزيارة المفتوحة
    if (dto.doctorId !== undefined && dto.doctorId && dto.doctorId !== appt.doctorId) {
      const doctor = await User.findOne({ _id: dto.doctorId, role: { $in: ['DOCTOR', 'ADMIN'] }, deletedAt: null });
      if (doctor) {
        appt.doctorId = dto.doctorId;
        const { Payment, Visit } = await import('../models');
        await Payment.updateMany({ appointmentId: appt.id }, { doctorId: dto.doctorId });
        await Visit.updateMany({ appointmentId: appt.id, status: 'OPEN' }, { doctorId: dto.doctorId });
      }
    }

    if (dto.type !== undefined) appt.type = dto.type;
    if (dto.clinicDate !== undefined) appt.clinicDate = dto.clinicDate;
    if (dto.startTime !== undefined) appt.startTime = dto.startTime;
    if (dto.endTime !== undefined) appt.endTime = dto.endTime;
    if (dto.notes !== undefined) appt.notes = dto.notes;
    if (dto.bpSystolic !== undefined) {
      const cleanSys = String(dto.bpSystolic || '').trim();
      appt.bpSystolic = cleanSys || undefined;
    }
    if (dto.bpDiastolic !== undefined) {
      const cleanDia = String(dto.bpDiastolic || '').trim();
      appt.bpDiastolic = cleanDia || undefined;
    }
    if (dto.rbs !== undefined) {
      const cleanRbs = String(dto.rbs || '').trim();
      appt.rbs = cleanRbs || undefined;
    }
    if (dto.bpSystolic !== undefined || dto.bpDiastolic !== undefined || dto.rbs !== undefined) {
      const openVisit = await Visit.findOne({ appointmentId: appt.id, status: 'OPEN' });
      if (openVisit) {
        const ent = (openVisit.entExamination || {}) as Record<string, any>;
        const im = (ent.internalMed || {}) as Record<string, any>;
        const vitals = { ...(im.vitals || {}) } as Record<string, any>;
        let changed = false;

        if (dto.bpSystolic !== undefined) {
          const prevSys = String(before.bpSystolic || '').trim();
          const curSys = String(vitals.bpSystolic || '').trim();
          if (!curSys || curSys === prevSys) {
            vitals.bpSystolic = appt.bpSystolic || '';
            changed = true;
          }
        }
        if (dto.bpDiastolic !== undefined) {
          const prevDia = String(before.bpDiastolic || '').trim();
          const curDia = String(vitals.bpDiastolic || '').trim();
          if (!curDia || curDia === prevDia) {
            vitals.bpDiastolic = appt.bpDiastolic || '';
            changed = true;
          }
        }
        if (dto.rbs !== undefined) {
          const prevRbs = String(before.rbs || '').trim();
          const curRbs = String(vitals.rbs || '').trim();
          if (!curRbs || curRbs === prevRbs) {
            vitals.rbs = appt.rbs || '';
            changed = true;
          }
        }
        if (changed) {
          openVisit.entExamination = {
            ...ent,
            internalMed: { ...im, vitals },
          };
          openVisit.markModified('entExamination');
          await openVisit.save();
        }
      }
    }
    if (dto.attachments !== undefined) {
      appt.attachments = Array.isArray(dto.attachments) ? dto.attachments : [];
    }

    if (dto.isExempt !== undefined) {
      appt.isExempt = Boolean(dto.isExempt);
      if (appt.isExempt) {
        appt.exemptionReason = dto.exemptionReason || appt.exemptionReason;
        appt.totalAmount = 0;
        appt.paidAmount = 0;
        appt.remainingAmount = 0;
        appt.paymentStatus = 'EXEMPT';
        const { Payment } = await import('../models');
        await Payment.updateMany(
          { appointmentId: appt.id, status: 'RECORDED' },
          { status: 'VOIDED', voidReason: appt.exemptionReason || 'تم إعفاء الحجز من الرسوم' }
        );
      }
    }

    if (
      dto.isExempt === undefined &&
      appt.isExempt &&
      dto.totalAmount !== undefined &&
      Number(dto.totalAmount) > 0
    ) {
      appt.isExempt = false;
      appt.exemptionReason = null as any;
    }

    if (!appt.isExempt && dto.totalAmount !== undefined) {
      appt.totalAmount = Math.max(0, Number(dto.totalAmount));
      appt.originalFee = appt.totalAmount + Math.max(0, Number(appt.discount || 0));
      if (dto.paidAmount !== undefined) {
        appt.paidAmount = Math.min(appt.totalAmount, Math.max(0, Number(dto.paidAmount)));
      } else {
        appt.paidAmount = Math.min(appt.totalAmount, Math.max(0, Number(appt.paidAmount || 0)));
      }
      appt.remainingAmount = Math.max(0, appt.totalAmount - appt.paidAmount);
      appt.paymentStatus =
        appt.remainingAmount === 0 && appt.totalAmount > 0
          ? 'PAID'
          : appt.paidAmount > 0
            ? 'PARTIAL'
            : 'UNPAID';

      if (dto.paidAmount !== undefined) {
        const { Payment } = await import('../models');
        const recordedPayments = await Payment.find({
          appointmentId: appt.id,
          status: 'RECORDED',
        }).sort({ createdAt: -1 });

        if (appt.paidAmount === 0) {
          if (recordedPayments.length > 0) {
            await Payment.updateMany(
              { appointmentId: appt.id, status: 'RECORDED' },
              { status: 'VOIDED', voidReason: 'تعديل الرسوم المدفوعة إلى صفر' }
            );
          }
        } else if (recordedPayments.length > 0) {
          const [primaryPay, ...extraPays] = recordedPayments;
          primaryPay.amount = appt.paidAmount;
          primaryPay.paymentType = appt.remainingAmount === 0 ? 'FULL' : 'DEPOSIT';
          await primaryPay.save();
          if (extraPays.length > 0) {
            await Payment.updateMany(
              { _id: { $in: extraPays.map((p) => p._id) } },
              { status: 'VOIDED', voidReason: 'دمج المدفوعات بعد تعديل الحجز' }
            );
          }
        } else {
          await Payment.create({
            appointmentId: appt.id,
            patientId: appt.patientId,
            amount: appt.paidAmount,
            method: 'CASH',
            kind: appt.type === 'CONSULTATION' ? 'EXAMINATION' : appt.type,
            paymentType: appt.remainingAmount === 0 ? 'FULL' : 'DEPOSIT',
            notes:
              appt.remainingAmount === 0
                ? 'سداد كامل بعد تعديل الحجز'
                : `عربون حجز معدل - متبقي ${appt.remainingAmount} ج.م`,
            receivedById: actor.id,
            status: 'RECORDED',
          });
        }
      }
    }

    await appt.save();

    await logAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Appointment',
      entityId: appt.id,
      before,
      after: appt.toJSON(),
      ip,
    });

    return appt.toJSON();
  }
}

