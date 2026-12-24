'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Clock, XCircle, CreditCard, LogIn, Stethoscope, Edit2, RotateCcw, HeartPulse } from 'lucide-react';
import {
  useAdmitAppointmentMutation,
  useFinishExamAppointmentMutation,
  usePostponeAppointmentMutation,
  useCancelAppointmentMutation,
} from '../hooks/appointments.hook';
import { CheckoutPaymentModal } from './checkout-payment-modal';
import { EditAppointmentModal, QuickBpModal } from './edit-appointment-modal';
import { RefundPaymentModal } from './refund-payment-modal';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { appConfirm } from '@/shared/components/confirm-dialog-provider';

interface TableAppointmentsRowActionsProps {
  appointmentId: string;
  patientName: string;
  status: 'WAITING' | 'IN_PROGRESS' | 'BOOKED' | 'PENDING_CHECKOUT' | 'COMPLETED';
  hasRemaining: boolean;
  remainingAmount: number;
  totalAmount: number;
  paidAmount: number;
  doctorId?: string;
  doctorName?: string;
  type?: string;
  notes?: string;
  bpSystolic?: string;
  bpDiastolic?: string;
}

export function TableAppointmentsRowActions({
  appointmentId,
  patientName,
  status,
  hasRemaining,
  remainingAmount,
  totalAmount,
  paidAmount,
  doctorId,
  doctorName,
  type,
  notes,
  bpSystolic,
  bpDiastolic,
}: TableAppointmentsRowActionsProps) {
  const t = useTranslations('Dashboard.receptionist.table');
  const { tr } = useAppLocale();
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isQuickBpOpen, setIsQuickBpOpen] = useState(false);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);

  const admitMutation = useAdmitAppointmentMutation();
  const finishExamMutation = useFinishExamAppointmentMutation();
  const postponeMutation = usePostponeAppointmentMutation();
  const cancelMutation = useCancelAppointmentMutation();

  const isAnyPending =
    admitMutation.isPending ||
    finishExamMutation.isPending ||
    postponeMutation.isPending ||
    cancelMutation.isPending;

  const handleAdmit = () => {
    admitMutation.mutate(appointmentId);
  };

  const handleFinishExam = () => {
    finishExamMutation.mutate(appointmentId);
  };

  const handlePostpone = () => {
    postponeMutation.mutate(appointmentId);
  };

  const handleCancel = async () => {
    const confirmed = await appConfirm(
      tr(
        `هل أنت متأكد من رغبتك في إلغاء حجز المريض ${patientName}؟`,
        `Are you sure you want to cancel the appointment for ${patientName}?`
      )
    );
    if (!confirmed) return;
    cancelMutation.mutate(appointmentId);
  };

  return (
    <>
      <div className="inline-flex items-center gap-1.5 justify-end">
        {/* الحالة 1: في صالة الانتظار أو محجوز -> زر إدخال للطبيب */}
        {(status === 'WAITING' || status === 'BOOKED') && (
          <button
            type="button"
            onClick={handleAdmit}
            disabled={isAnyPending}
            title={t('admit')}
            className="inline-flex items-center gap-1 h-7.5 px-2.5 rounded-lg bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 disabled:opacity-60 text-white font-bold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap"
          >
            <LogIn className={`w-3.5 h-3.5 ${admitMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{t('admit')}</span>
          </button>
        )}

        {/* الحالة 2: داخل الكشف مع الطبيب -> زر إنهاء الكشف من جانب الطبيب أو الاستقبال */}
        {status === 'IN_PROGRESS' && (
          <button
            type="button"
            onClick={handleFinishExam}
            disabled={isAnyPending}
            title={t('finishExam')}
            className="inline-flex items-center gap-1 h-7.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-60 text-white font-bold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap"
          >
            <Stethoscope className={`w-3.5 h-3.5 ${finishExamMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{t('finishExam')}</span>
          </button>
        )}

        {/* الحالة 3: خرج من الكشف أو لديه متبقي مالي -> زر تحصيل / إعفاء المتبقي وإنهاء الزيارة */}
        {(status === 'PENDING_CHECKOUT' || hasRemaining) && (
          <button
            type="button"
            onClick={() => setIsCheckoutModalOpen(true)}
            disabled={isAnyPending}
            title={
              hasRemaining
                ? tr('تسوية المتبقي (سداد كامل / جزء / إعفاء)', 'Settle balance (full / partial / exempt)')
                : t('checkout')
            }
            className={`inline-flex items-center gap-1.5 h-7.5 px-2.5 rounded-lg active:scale-95 disabled:opacity-60 text-white font-bold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap ${
              status === 'PENDING_CHECKOUT'
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-[#0B7B5E] hover:bg-[#09634C]'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>{hasRemaining ? tr('تسوية المتبقي', 'Settle Balance') : t('checkout')}</span>
          </button>
        )}

        {/* زر قياس الضغط السريع بالاستقبال (يرحّل تلقائياً لصفحة الكشف) */}
        <button
          type="button"
          onClick={() => setIsQuickBpOpen(true)}
          disabled={isAnyPending}
          title={tr(
            'قياس أو تعديل ضغط الدم للمريض (يرحّل تلقائياً لصفحة الكشف)',
            'Measure or edit patient BP (syncs directly to examination page)'
          )}
          className={`inline-flex items-center gap-1 h-7.5 px-2 rounded-lg border active:scale-95 disabled:opacity-60 font-bold text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
            bpSystolic || bpDiastolic
              ? 'border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800'
              : 'border-rose-200/90 bg-white hover:bg-rose-50 text-rose-600'
          }`}
        >
          <HeartPulse className="w-3.5 h-3.5 shrink-0" />
          <span dir="ltr" className={bpSystolic || bpDiastolic ? 'font-mono font-black' : ''}>
            {bpSystolic || bpDiastolic
              ? `${bpSystolic || '?'}/${bpDiastolic || '?'}`
              : tr('قياس الضغط', 'BP')}
          </span>
        </button>

        {/* رابط مباشر لفتح صفحة الكشف لقياس الضغط ومراجعة البيانات */}
        <Link
          href={`/dashboard/examination/${appointmentId}`}
          title={tr('فتح صفحة الكشف وقياس الضغط', 'Open Examination Page & BP')}
          className="w-7.5 h-7.5 flex items-center justify-center rounded-lg border border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/60 text-slate-400 hover:text-indigo-700 transition-colors"
        >
          <Stethoscope className="w-3.5 h-3.5" />
        </Link>

        {/* زر تعديل بيانات الحجز والطبيب */}
        <button
          type="button"
          onClick={() => setIsEditModalOpen(true)}
          disabled={isAnyPending}
          title={tr('تعديل بيانات الحجز والطبيب والرسوم', 'Edit booking, doctor, and fees')}
          className="w-7.5 h-7.5 flex items-center justify-center rounded-lg border border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-[#0B7B5E] active:scale-95 disabled:opacity-60 text-slate-400 transition-colors cursor-pointer"
        >
          <Edit2 className="w-3.5 h-3.5" />
        </button>

        {/* زر استرجاع فلوس للمريض (متاح دائماً طالما تم دفع مبلغ، حتى لو انتهى الكشف أو غادر المريض) */}
        {paidAmount > 0 && (
          <button
            type="button"
            onClick={() => setIsRefundModalOpen(true)}
            disabled={isAnyPending}
            title={tr(
              'استرجاع فلوس للمريض (كامل أو جزئي بتعليمات الطبيب)',
              'Issue refund to patient (full or partial per doctor instructions)'
            )}
            className={
              status === 'COMPLETED'
                ? 'inline-flex items-center gap-1.5 h-7.5 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs active:scale-95 disabled:opacity-60 transition-all cursor-pointer shadow-2xs whitespace-nowrap'
                : 'w-7.5 h-7.5 flex items-center justify-center rounded-lg border border-slate-200/90 hover:border-rose-300 hover:bg-rose-50 text-slate-400 hover:text-rose-600 active:scale-95 disabled:opacity-60 transition-colors cursor-pointer'
            }
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {status === 'COMPLETED' && <span>{tr('استرجاع فلوس', 'Refund')}</span>}
          </button>
        )}

        {/* زر تأجيل الدور (متاح في الانتظار فقط) */}
        {(status === 'WAITING' || status === 'BOOKED') && (
          <button
            type="button"
            onClick={handlePostpone}
            disabled={isAnyPending}
            title={t('postpone')}
            className="w-7.5 h-7.5 flex items-center justify-center rounded-lg border border-slate-200/90 hover:bg-slate-100 active:scale-95 disabled:opacity-60 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <Clock className={`w-3.5 h-3.5 ${postponeMutation.isPending ? 'animate-spin' : ''}`} />
          </button>
        )}

        {/* زر إلغاء */}
        {status !== 'PENDING_CHECKOUT' && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={isAnyPending}
            title={t('cancel')}
            className="w-7.5 h-7.5 flex items-center justify-center rounded-lg border border-slate-200/90 hover:border-red-200 hover:bg-red-50 active:scale-95 disabled:opacity-60 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
          >
            <XCircle className={`w-3.5 h-3.5 ${cancelMutation.isPending ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* نافذة تسوية الحساب والمغادرة النهائية */}
      <CheckoutPaymentModal
        isOpen={isCheckoutModalOpen}
        onClose={() => setIsCheckoutModalOpen(false)}
        appointmentId={appointmentId}
        patientName={patientName}
        remainingAmount={remainingAmount}
        totalAmount={totalAmount}
        paidAmount={paidAmount}
        onSuccess={() => {}}
      />

      {/* نافذة تعديل بيانات الحجز والطبيب */}
      <EditAppointmentModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        appointment={{
          id: appointmentId,
          patientName,
          doctorId: doctorId || '',
          doctorName,
          type: type || 'EXAMINATION',
          totalAmount,
          paidAmount,
          remainingAmount,
          notes,
          bpSystolic,
          bpDiastolic,
        }}
        onSuccess={() => {}}
      />

      {/* نافذة قياس الضغط السريع بالاستقبال */}
      <QuickBpModal
        isOpen={isQuickBpOpen}
        onClose={() => setIsQuickBpOpen(false)}
        appointmentId={appointmentId}
        patientName={patientName}
        initialSys={bpSystolic}
        initialDia={bpDiastolic}
      />

      {/* نافذة استرجاع المبلغ للمريض */}
      <RefundPaymentModal
        isOpen={isRefundModalOpen}
        onClose={() => setIsRefundModalOpen(false)}
        appointmentId={appointmentId}
        patientName={patientName}
        totalAmount={totalAmount}
        paidAmount={paidAmount}
        onSuccess={() => {}}
      />
    </>
  );
}
