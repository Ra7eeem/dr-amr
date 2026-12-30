import { Payment, Expense, Visit, Appointment, Patient, User } from '../models';
import { getTodayClinicDate } from '../utils/clinic-date';

export class ReportsService {
  async getSummary(fromQuery?: string, toQuery?: string) {
    const today = getTodayClinicDate();
    const from = fromQuery || today.slice(0, 7) + '-01';
    const to = toQuery || today;

    // Find appointments in date range (excluding cancelled/no-show)
    const appointments = await Appointment.find({
      clinicDate: { $gte: from, $lte: to },
      status: { $nin: ['CANCELLED', 'NO_SHOW'] },
    }).select('_id');
    const apptIds = appointments.map((a) => a.id);

    const startOfFrom = new Date(`${from}T00:00:00.000Z`);
    const endOfTo = new Date(`${to}T23:59:59.999Z`);

    const [paymentsSum, expensesSum, visitCount] = await Promise.all([
      Payment.aggregate([
        {
          $match: {
            appointmentId: { $in: apptIds },
            status: 'RECORDED',
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$amount' },
          },
        },
      ]),
      Expense.aggregate([
        {
          $match: {
            status: 'APPROVED',
            spentAt: { $gte: startOfFrom, $lte: endOfTo },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$amount' },
          },
        },
      ]),
      Visit.countDocuments({
        appointmentId: { $in: apptIds },
      }),
    ]);

    const income = paymentsSum[0]?.total || 0;
    const expenses = expensesSum[0]?.total || 0;
    const net = income - expenses;
    const avgPerVisit = visitCount > 0 ? (income / visitCount).toFixed(2) : '0.00';

    return {
      from,
      to,
      income: String(income),
      expenses: String(expenses),
      net: String(net),
      visitCount,
      avgPerVisit,
    };
  }

  async getIncomeByDay(fromQuery?: string, toQuery?: string) {
    const today = getTodayClinicDate();
    const from = fromQuery || today.slice(0, 7) + '-01';
    const to = toQuery || today;

    const result = await Appointment.aggregate([
      {
        $match: {
          clinicDate: { $gte: from, $lte: to },
          status: { $nin: ['CANCELLED', 'NO_SHOW'] },
        },
      },
      {
        $lookup: {
          from: 'payments',
          let: { apptId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$appointmentId', '$$apptId'] },
                status: 'RECORDED',
              },
            },
            { $project: { amount: 1 } },
          ],
          as: 'payments',
        },
      },
      { $unwind: '$payments' },
      {
        $group: {
          _id: '$clinicDate',
          total: { $sum: '$payments.amount' },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return result.map((r) => ({
      day: r._id,
      total: String(r.total),
    }));
  }

  async getExpensesByCategory(fromQuery?: string, toQuery?: string) {
    const today = getTodayClinicDate();
    const from = fromQuery || today.slice(0, 7) + '-01';
    const to = toQuery || today;

    const startOfFrom = new Date(`${from}T00:00:00.000Z`);
    const endOfTo = new Date(`${to}T23:59:59.999Z`);

    const result = await Expense.aggregate([
      {
        $match: {
          status: 'APPROVED',
          spentAt: { $gte: startOfFrom, $lte: endOfTo },
        },
      },
      {
        $lookup: {
          from: 'expensecategories',
          localField: 'categoryId',
          foreignField: '_id',
          as: 'category',
        },
      },
      { $unwind: '$category' },
      {
        $group: {
          _id: '$category.name',
          total: { $sum: '$amount' },
        },
      },
      { $sort: { total: -1 } },
    ]);

    return result.map((r) => ({
      category: r._id,
      total: String(r.total),
    }));
  }

  async getPaymentsByMethod(fromQuery?: string, toQuery?: string) {
    const today = getTodayClinicDate();
    const from = fromQuery || today.slice(0, 7) + '-01';
    const to = toQuery || today;

    const result = await Appointment.aggregate([
      {
        $match: {
          clinicDate: { $gte: from, $lte: to },
          status: { $nin: ['CANCELLED', 'NO_SHOW'] },
        },
      },
      {
        $lookup: {
          from: 'payments',
          let: { apptId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$appointmentId', '$$apptId'] },
                status: 'RECORDED',
              },
            },
            { $project: { amount: 1, method: 1 } },
          ],
          as: 'payments',
        },
      },
      { $unwind: '$payments' },
      {
        $group: {
          _id: '$payments.method',
          total: { $sum: '$payments.amount' },
          count: { $sum: 1 },
        },
      },
    ]);

    return result.map((r) => ({
      method: r._id,
      total: String(r.total),
      count: String(r.count),
    }));
  }

  async getDoctorRevenue(fromQuery?: string, toQuery?: string, doctorId?: string) {
    const today = getTodayClinicDate();
    const from = fromQuery || today.slice(0, 7) + '-01';
    const to = toQuery || today;

    const filter: any = {
      clinicDate: { $gte: from, $lte: to },
      status: { $nin: ['CANCELLED', 'NO_SHOW'] },
    };
    if (doctorId && doctorId !== 'ALL' && doctorId !== 'undefined') {
      filter.doctorId = doctorId;
    }

    const appointments = await Appointment.find(filter)
      .sort({ clinicDate: -1, queueNumber: 1 })
      .lean();

    const apptIds = appointments.map((a: any) => a._id);

    const payments = await Payment.find({
      appointmentId: { $in: apptIds },
      status: 'RECORDED',
    }).lean();

    const paymentsByAppt: Record<string, number> = {};
    payments.forEach((p: any) => {
      const aId = String(p.appointmentId);
      paymentsByAppt[aId] = (paymentsByAppt[aId] || 0) + (Number(p.amount) || 0);
    });

    const patientIds = Array.from(new Set(appointments.map((a: any) => a.patientId).filter(Boolean)));
    const patients = await Patient.find({ _id: { $in: patientIds } })
      .select('fullName name searchName phone fileNumber age gender')
      .lean();
    const patientMap = new Map(patients.map((p: any) => [p._id.toString(), p]));

    // Fetch doctors to display doctor name
    const allDoctors = await User.find({ role: 'DOCTOR', isActive: true })
      .select('name username')
      .lean();
    const doctorMap = new Map(allDoctors.map((d: any) => [d._id.toString(), d.name || d.username]));

    let totalConsultations = appointments.length;
    let completedVisits = 0;
    let totalFees = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let freeCount = 0;
    let zeroFeeCount = 0;

    const typeBreakdown: Record<
      string,
      { count: number; totalFees: number; totalPaid: number; freeCount: number }
    > = {};

    const items = appointments.map((appt: any) => {
      const p = patientMap.get(String(appt.patientId));
      const isExempt = Boolean(appt.isExempt || appt.paymentStatus === 'EXEMPT');
      const paid = Math.max(paymentsByAppt[String(appt._id)] || 0, Number(appt.paidAmount) || 0);
      const netTotal =
        appt.totalAmount !== undefined && appt.totalAmount !== null
          ? Math.max(0, Number(appt.totalAmount))
          : Math.max(0, (Number(appt.originalFee) || 0) - (Number(appt.discount) || 0));
      const fee = isExempt && paid === 0 ? 0 : Math.max(netTotal, paid);
      const remaining = isExempt ? 0 : Math.max(0, fee - paid);

      totalFees += fee;
      totalPaid += paid;
      totalRemaining += remaining;
      if (isExempt) {
        freeCount++;
      } else if (fee === 0 && paid === 0) {
        zeroFeeCount++;
      }
      if (appt.status === 'COMPLETED' || appt.status === 'PENDING_CHECKOUT') completedVisits++;

      const typeKey = appt.type || 'EXAMINATION';
      if (!typeBreakdown[typeKey]) {
        typeBreakdown[typeKey] = { count: 0, totalFees: 0, totalPaid: 0, freeCount: 0 };
      }
      typeBreakdown[typeKey].count++;
      typeBreakdown[typeKey].totalFees += fee;
      typeBreakdown[typeKey].totalPaid += paid;
      if (isExempt) {
        typeBreakdown[typeKey].freeCount++;
      }

      const docName = doctorMap.get(String(appt.doctorId)) || 'طبيب العيادة';

      return {
        id: String(appt._id),
        appointmentId: String(appt._id),
        patientId: String(appt.patientId),
        patientName: p?.fullName || p?.name || p?.searchName || 'مريض غير محدد',
        patientPhone: p?.phone || '',
        fileNumber: p?.fileNumber || '',
        patientAge: p?.age,
        patientGender: p?.gender,
        doctorId: String(appt.doctorId || ''),
        doctorName: docName,
        clinicDate: appt.clinicDate,
        scheduledAt: appt.scheduledAt,
        startTime: appt.startTime,
        endTime: appt.endTime,
        type: appt.type,
        status: appt.status,
        queueNumber: appt.queueNumber,
        originalFee: appt.originalFee || fee,
        discount: appt.discount || 0,
        fee,
        paidAmount: paid,
        remainingAmount: remaining,
        paymentStatus: isExempt ? 'EXEMPT' : remaining === 0 && fee > 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID',
        isExempt,
      };
    });

    return {
      from,
      to,
      doctorId: doctorId || null,
      allDoctors: allDoctors.map((d: any) => ({
        id: d._id.toString(),
        name: d.name || d.username,
      })),
      summary: {
        totalConsultations,
        completedVisits,
        totalFees,
        totalPaid,
        totalRemaining,
        freeCount,
        zeroFeeCount,
        collectionRate: totalFees > 0 ? Math.round((totalPaid / totalFees) * 100) : 100,
      },
      typeBreakdown,
      consultations: items,
    };
  }
}

export const reportsService = new ReportsService();
