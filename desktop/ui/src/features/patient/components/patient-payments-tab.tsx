'use client';

import React from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Receipt,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  FileText,
  DollarSign,
  ArrowUpRight,
} from 'lucide-react';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { PatientDetails } from '../types/patient';

interface PatientPaymentsTabProps {
  details: PatientDetails;
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = d.getDate().toString().padStart(2, '0');
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return dateStr;
  }
}

export function PatientPaymentsTab({ details }: PatientPaymentsTabProps) {
  const { tr, isAr } = useAppLocale();

  const financial = details.financialSummary || {
    totalCharged: 0,
    totalPaid: 0,
    outstandingBalance: 0,
    paymentStatus: 'PAID',
  };

  const visits = details.previousAppointments || [];

  const totalCharged = Number(financial.totalCharged || 0);
  const totalPaid = Number(financial.totalPaid || 0);
  const remaining = Number(financial.outstandingBalance || 0);

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'FOLLOW_UP':
        return tr('إعادة', 'Follow-up');
      case 'OPERATION_FOLLOWUP':
        return tr('متابعة مزمنة/غسيل', 'Chronic / Dialysis');
      case 'ENDOSCOPY':
        return tr('سونار', 'Ultrasound');
      case 'SURGERY':
      case 'POST_OPERATIVE':
        return tr('إجراء طبي', 'Procedure');
      case 'CONSULTATION':
        return tr('استشارة', 'Consultation');
      default:
        return tr('كشف', 'Examination');
    }
  };

  return (
    <div className="space-y-5 p-4 sm:p-6 text-start select-none">
      {/* 1. كروت الملخص المالي الثلاثة (Financial KPI Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* إجمالي المستحق / الفواتير */}
        <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200/80 flex items-center justify-between shadow-2xs">
          <div>
            <span className="text-xs font-bold text-slate-500 block">
              {tr('إجمالي الرسوم المستحقة', 'Total Invoiced')}
            </span>
            <div className="text-xl sm:text-2xl font-black text-slate-800 mt-1 font-sans">
              {totalCharged.toLocaleString('en-US')}{' '}
              <span className="text-xs font-bold text-slate-400">{tr('ج.م', 'EGP')}</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-200/70 text-slate-600 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
        </div>

        {/* إجمالي المسدد */}
        <div className="bg-emerald-50/50 rounded-2xl p-4 border border-emerald-200/80 flex items-center justify-between shadow-2xs">
          <div>
            <span className="text-xs font-bold text-emerald-800 block">
              {tr('إجمالي المبالغ المسددة', 'Total Paid')}
            </span>
            <div className="text-xl sm:text-2xl font-black text-emerald-700 mt-1 font-sans">
              {totalPaid.toLocaleString('en-US')}{' '}
              <span className="text-xs font-bold text-emerald-600">{tr('ج.م', 'EGP')}</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* المتبقي على المريض */}
        <div
          className={`rounded-2xl p-4 border flex items-center justify-between shadow-2xs ${
            remaining > 0
              ? 'bg-amber-50/60 border-amber-300'
              : 'bg-slate-50/80 border-slate-200/80'
          }`}
        >
          <div>
            <span
              className={`text-xs font-bold block ${
                remaining > 0 ? 'text-amber-900' : 'text-slate-500'
              }`}
            >
              {tr('المبلغ المتبقي المطلوب', 'Outstanding Balance')}
            </span>
            <div
              className={`text-xl sm:text-2xl font-black mt-1 font-sans ${
                remaining > 0 ? 'text-amber-800' : 'text-[#074C3A]'
              }`}
            >
              {remaining.toLocaleString('en-US')}{' '}
              <span className="text-xs font-bold text-slate-400">{tr('ج.م', 'EGP')}</span>
            </div>
          </div>
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              remaining > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-200/70 text-slate-600'
            }`}
          >
            <CreditCard className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* شريط الموقف المالي العام */}
      <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs font-bold">
        <span className="text-slate-600 flex items-center gap-1.5">
          <DollarSign className="w-4 h-4 text-[#0B7B5E]" />
          <span>{tr('الحالة المالية العامة للمريض:', 'Overall Financial Status:')}</span>
        </span>
        {financial.paymentStatus === 'EXEMPT' ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{tr('معفى من الرسوم', 'Fee Exempt')}</span>
          </span>
        ) : remaining === 0 ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>{tr('خالص — تم سداد كافة المستحقات بالكامل', 'Settled — Paid in Full')}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-300">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            <span>
              {tr(
                `يوجد متبقي قدره ${remaining.toLocaleString('en-US')} ج.م على المريض`,
                `Outstanding balance of ${remaining.toLocaleString('en-US')} EGP`
              )}
            </span>
          </span>
        )}
      </div>

      {/* 2. جدول سجل المعاملات المالية والفواتير التفصيلية */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-black text-[#074C3A]">
            {tr('سجل الفواتير والدفعات لكل زيارة', 'Transaction & Billing History')}
          </h4>
          <span className="text-xs font-bold text-slate-400">
            {tr(`${visits.length} معاملة`, `${visits.length} transactions`)}
          </span>
        </div>

        {visits.length === 0 ? (
          <div className="p-8 text-center bg-slate-50/60 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400 space-y-1">
            <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-1" />
            <p className="font-bold">{tr('لا توجد سجلات دفع أو فواتير سابقة لهذا المريض', 'No payment records found')}</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/90 overflow-hidden bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500 font-bold">
                    <th className="py-3 px-4 text-start">{tr('التاريخ', 'Date')}</th>
                    <th className="py-3 px-4 text-start">{tr('الخدمة / الموعد', 'Service / Type')}</th>
                    <th className="py-3 px-4 text-start">{tr('الطبيب', 'Doctor')}</th>
                    <th className="py-3 px-4 text-center">{tr('المطلوب', 'Billed')}</th>
                    <th className="py-3 px-4 text-center">{tr('المدفوع', 'Paid')}</th>
                    <th className="py-3 px-4 text-center">{tr('المتبقي', 'Remaining')}</th>
                    <th className="py-3 px-4 text-center">{tr('حالة السداد', 'Status')}</th>
                    <th className="py-3 px-4 text-end">{tr('تفاصيل الزيارة', 'Visit Details')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {visits.map((v) => {
                    const isExempt = v.paymentStatus === 'EXEMPT';
                    const hasRemaining = !isExempt && v.remainingAmount > 0;
                    const isPaidFull = !isExempt && v.remainingAmount === 0 && v.totalAmount > 0;

                    return (
                      <tr key={v.id} className="hover:bg-slate-50/60 transition-colors">
                        {/* التاريخ */}
                        <td className="py-3.5 px-4 text-start font-mono font-bold text-slate-600 whitespace-nowrap">
                          {formatDate(v.clinicDate || v.createdAt)}
                        </td>

                        {/* نوع الخدمة */}
                        <td className="py-3.5 px-4 text-start whitespace-nowrap">
                          <span className="inline-block px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200/60">
                            {getTypeLabel(v.type)}
                          </span>
                        </td>

                        {/* الطبيب */}
                        <td className="py-3.5 px-4 text-start text-slate-700 font-bold whitespace-nowrap">
                          {v.doctorName || tr('طبيب العيادة', 'Clinic Doctor')}
                        </td>

                        {/* المطلوب */}
                        <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-800 whitespace-nowrap">
                          {isExempt ? (
                            <span className="text-purple-600 font-bold">{tr('معفى', 'Exempt')}</span>
                          ) : (
                            <span>{v.totalAmount} {tr('ج.م', 'EGP')}</span>
                          )}
                        </td>

                        {/* المدفوع */}
                        <td className="py-3.5 px-4 text-center font-mono font-bold text-emerald-700 whitespace-nowrap">
                          {isExempt ? '—' : `${v.paidAmount} ${tr('ج.م', 'EGP')}`}
                        </td>

                        {/* المتبقي */}
                        <td className="py-3.5 px-4 text-center font-mono font-bold whitespace-nowrap">
                          {isExempt ? (
                            '—'
                          ) : hasRemaining ? (
                            <span className="text-amber-800 font-black">
                              {v.remainingAmount} {tr('ج.م', 'EGP')}
                            </span>
                          ) : (
                            <span className="text-slate-400">0 {tr('ج.م', 'EGP')}</span>
                          )}
                        </td>

                        {/* حالة السداد */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {isExempt ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                              <ShieldCheck className="w-3 h-3" />
                              <span>{tr('معفى', 'Exempt')}</span>
                            </span>
                          ) : isPaidFull ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{tr('مدفوع بالكامل', 'Paid')}</span>
                            </span>
                          ) : hasRemaining ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              <span>{tr('سداد جزئي', 'Partial')}</span>
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
                              {tr('خالص', 'Settled')}
                            </span>
                          )}
                        </td>

                        {/* تفاصيل الكشف */}
                        <td className="py-3.5 px-4 text-end whitespace-nowrap">
                          <Link
                            href={`/dashboard/examination/${v.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-[#0B7B5E] text-slate-600 text-xs font-bold transition-all shadow-2xs"
                            title={tr('فتح استمارة الكشف والروشتة', 'Open examination & prescription')}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{tr('الكشف', 'Exam')}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
