import os from 'os';
import mongoose from 'mongoose';
import { User, Patient, Visit } from '../models';
import { AppointmentsService } from './appointments.service';
import { VisitsService } from './visits.service';
import { QueueService } from './queue.service';
import { getTodayClinicDate } from '../utils/clinic-date';

describe('Reception Blood Pressure Sync & Body/Kidney Examination Persistence', () => {
  beforeAll(async () => {
    await mongoose.connect('mongodb://127.0.0.1:27017/clinic-dr-amr-bp-exam-test', {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      // @ts-ignore
      runtimeAdapters: { os },
    });
  }, 25000);

  afterAll(async () => {
    try {
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await mongoose.disconnect();
    }
  }, 25000);

  it('syncs reception BP to doctor examination, persists body diagram + Rt/Lt kidney summaries, and preserves them in previousVisits', async () => {
    const suffix = Date.now();
    const doctor = await User.create({
      name: `د. اختبار ضغط ${suffix}`,
      username: `test_doc_${suffix}`,
      passwordHash: 'test-hash-not-used-for-login',
      role: 'DOCTOR',
      isActive: true,
    });

    const patient = await Patient.create({
      fullName: `أحمد محمد علي ${suffix}`,
      searchName: `احمد محمد علي ${suffix}`,
      phone: `01099${String(suffix).slice(-6)}`,
      gender: 'MALE',
      age: 42,
      createdById: doctor.id,
    });

    const today = getTodayClinicDate();

    // 1. حجز جديد من الاستقبال مع قياس الضغط
    const appt1 = await AppointmentsService.createAppointment(
      {
        patientId: patient.id,
        doctorId: doctor.id,
        clinicDate: today,
        source: 'WALK_IN',
        type: 'EXAMINATION',
        totalAmount: 300,
        paidAmount: 300,
        bpSystolic: '145',
        bpDiastolic: '95',
      },
      { id: doctor.id },
    );

    expect(appt1.bpSystolic).toBe('145');
    expect(appt1.bpDiastolic).toBe('95');

    // 2. التحقق من ظهور الضغط في طابور اليوم للاستقبال
    const todayQueue = await QueueService.getTodayQueue(doctor.id, true);
    const queueRow = todayQueue.find((q) => q.id === appt1.id);
    expect(queueRow).toBeDefined();
    expect(queueRow?.bpSystolic).toBe('145');
    expect(queueRow?.bpDiastolic).toBe('95');

    // 3. فتح ورقة الكشف لدى الدكتور والتحقق من ترحيل ضغط الاستقبال تلقائياً للزيارة
    const loaded1 = await AppointmentsService.getAppointmentById(appt1.id);
    expect(loaded1.visit).toBeDefined();
    expect(loaded1.visit?.entExamination?.internalMed?.vitals?.bpSystolic).toBe('145');
    expect(loaded1.visit?.entExamination?.internalMed?.vitals?.bpDiastolic).toBe('95');

    // 4. تعديل ضغط الاستقبال قبل ما الدكتور يغيره -> لازم يسمّع في الزيارة المفتوحة تلقائياً
    await AppointmentsService.updateAppointment(
      appt1.id,
      { bpSystolic: '150', bpDiastolic: '98' },
      { id: doctor.id },
    );
    const afterUpdateVisit = await Visit.findById(loaded1.visit!.id);
    expect(afterUpdateVisit?.entExamination?.internalMed?.vitals?.bpSystolic).toBe('150');
    expect(afterUpdateVisit?.entExamination?.internalMed?.vitals?.bpDiastolic).toBe('98');

    // 5. حفظ الدكتور لتفاصيل الجسم (يمين/شمال + علامات الكلى + رسم) وملخص السونار للكلى اليمين والشمال
    const savedExam = {
      ...loaded1.visit!.entExamination,
      complaint: 'ألم بالجنب الأيمن وارتفاع بالضغط',
      investigations: {
        needList: [
          { id: 'n_1', name: 'S. Creatinine & Urea (BUN)', revealed: '' },
          { id: 'n_2', name: 'Urine ACR (Albumin/Creatinine Ratio)', revealed: '' },
        ],
        need: 'S. Creatinine & Urea (BUN)\nUrine ACR (Albumin/Creatinine Ratio)',
      },
      internalMed: {
        ...loaded1.visit!.entExamination.internalMed,
        vitals: {
          bpSystolic: '135',
          bpDiastolic: '85',
        },
        systemic: {
          head: 'No pallor or jaundice',
          chest: 'Clear equal bilateral air entry',
          abdomen: 'Soft, mild Rt flank tenderness',
          arms: 'Normal radial pulse, no edema',
          legs: 'Mild bilateral pitting edema +1',
          kidneysNotes: 'Rt renal angle tenderness',
          markedKidneys: { rt: true, lt: false },
          bodyDrawing: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          edemaGrade: '+1',
        },
        ultrasound: {
          rtKidney: {
            summary: 'Mild backpressure with 6mm stone',
          },
          ltKidney: {
            summary: 'Normal size and echogenicity, no stones',
          },
          summary: 'Rt renal stone with mild hydronephrosis',
        },
      },
    };

    const autosaved = await VisitsService.autosaveVisit(
      loaded1.visit!.id,
      {
        version: loaded1.visit!.version,
        complaint: savedExam.complaint,
        diagnosis: 'Essential HTN + Rt Renal Stone',
        entExamination: savedExam,
      },
      doctor.id,
    );
    expect(autosaved.entExamination?.internalMed?.systemic?.head).toBe('No pallor or jaundice');
    expect(autosaved.entExamination?.internalMed?.systemic?.arms).toBe('Normal radial pulse, no edema');
    expect(autosaved.entExamination?.internalMed?.systemic?.legs).toBe('Mild bilateral pitting edema +1');
    expect(autosaved.entExamination?.internalMed?.systemic?.markedKidneys).toEqual({ rt: true, lt: false });
    expect(autosaved.entExamination?.internalMed?.ultrasound?.rtKidney?.summary).toBe(
      'Mild backpressure with 6mm stone',
    );
    expect(autosaved.entExamination?.internalMed?.ultrasound?.ltKidney?.summary).toBe(
      'Normal size and echogenicity, no stones',
    );
    expect(autosaved.entExamination?.investigations?.needList).toHaveLength(2);
    expect(autosaved.entExamination?.investigations?.needList?.[0]?.name).toBe(
      'S. Creatinine & Urea (BUN)',
    );
    expect(autosaved.entExamination?.investigations?.need).toContain(
      'Urine ACR (Albumin/Creatinine Ratio)',
    );

    // 6. إذا عدّل الاستقبال الضغط لاحقاً بعد أن عدّل الدكتور القراءة يدوياً إلى 135 -> لا يتم طمس قراءة الدكتور
    await AppointmentsService.updateAppointment(
      appt1.id,
      { bpSystolic: '160', bpDiastolic: '100' },
      { id: doctor.id },
    );
    const visitWithDoctorBp = await Visit.findById(loaded1.visit!.id);
    expect(visitWithDoctorBp?.entExamination?.internalMed?.vitals?.bpSystolic).toBe('135');
    expect(visitWithDoctorBp?.entExamination?.internalMed?.vitals?.bpDiastolic).toBe('85');

    // 7. إنهاء الزيارة الأولى وحجز زيارة جديدة: التحقق من ظهور بيانات الجسم والكلى في previousVisits
    await AppointmentsService.transition(appt1.id, 'finish-exam', { id: doctor.id, role: 'DOCTOR' });
    await AppointmentsService.checkout(appt1.id, { method: 'CASH', amount: 0 }, { id: doctor.id });

    const appt2 = await AppointmentsService.createAppointment(
      {
        patientId: patient.id,
        doctorId: doctor.id,
        clinicDate: today,
        source: 'WALK_IN',
        type: 'FOLLOW_UP',
        totalAmount: 150,
        paidAmount: 150,
        bpSystolic: '128',
        bpDiastolic: '82',
      },
      { id: doctor.id },
    );

    const loaded2 = await AppointmentsService.getAppointmentById(appt2.id);
    expect(loaded2.visit?.entExamination?.internalMed?.vitals?.bpSystolic).toBe('128');
    expect(loaded2.visit?.entExamination?.internalMed?.vitals?.bpDiastolic).toBe('82');
    expect(loaded2.previousVisits?.length).toBeGreaterThanOrEqual(1);

    const prevVisit = loaded2.previousVisits[0];
    expect(prevVisit.systemic?.head).toBe('No pallor or jaundice');
    expect(prevVisit.systemic?.arms).toBe('Normal radial pulse, no edema');
    expect(prevVisit.systemic?.legs).toBe('Mild bilateral pitting edema +1');
    expect(prevVisit.systemic?.markedKidneys).toEqual({ rt: true, lt: false });
    expect(prevVisit.ultrasound?.rtKidney?.summary).toBe('Mild backpressure with 6mm stone');
    expect(prevVisit.ultrasound?.ltKidney?.summary).toBe('Normal size and echogenicity, no stones');

    // 8. حجز بدون ضغط ثم فتح صفحة الكشف، وبعدها يقيس الريسبشن الضغط لاحقاً -> يجب أن يسمّع فوراً في الزيارة
    await AppointmentsService.transition(appt2.id, 'finish-exam', { id: doctor.id, role: 'DOCTOR' });
    await AppointmentsService.checkout(appt2.id, { method: 'CASH', amount: 0 }, { id: doctor.id });

    const receptionUser = await User.create({
      name: `موظف استقبال ${suffix}`,
      username: `test_rec_${suffix}`,
      passwordHash: 'test-hash-not-used-for-login',
      role: 'RECEPTION',
      isActive: true,
    });

    const appt3 = await AppointmentsService.createAppointment(
      {
        patientId: patient.id,
        doctorId: doctor.id,
        clinicDate: today,
        source: 'WALK_IN',
        type: 'EXAMINATION',
        totalAmount: 300,
        paidAmount: 300,
      },
      { id: receptionUser.id },
    );

    const loaded3BeforeBp = await AppointmentsService.getAppointmentById(appt3.id);
    expect(loaded3BeforeBp.visit?.entExamination?.internalMed?.vitals?.bpSystolic || '').toBe('');

    await AppointmentsService.updateAppointment(
      appt3.id,
      { bpSystolic: '138', bpDiastolic: '88' },
      { id: receptionUser.id },
    );

    const loaded3AfterBp = await AppointmentsService.getAppointmentById(appt3.id);
    expect(loaded3AfterBp.bpSystolic).toBe('138');
    expect(loaded3AfterBp.bpDiastolic).toBe('88');
    expect(loaded3AfterBp.visit?.entExamination?.internalMed?.vitals?.bpSystolic).toBe('138');
    expect(loaded3AfterBp.visit?.entExamination?.internalMed?.vitals?.bpDiastolic).toBe('88');
  }, 25000);
});
