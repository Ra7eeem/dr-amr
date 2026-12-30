import { Suspense } from 'react';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/auth';
import { DoctorDashboardView, DoctorDashboardSkeleton } from '@/features/dashboard';
import { DoctorQueueErrorCard } from '@/features/dashboard/components/doctor-queue-error-card';
import {
  getTodayWaitingAppointmentsApi,
  getCalendarAppointmentsApi,
} from '@/features/appointments/apis/appointment.api';
import { getServerLocaleInfo } from '@/i18n/server-locale';

interface DoctorPageProps {
  searchParams?: Promise<{
    date?: string;
    view?: 'queue' | 'calendar';
  }>;
}

async function DoctorDashboardData({ searchParams }: DoctorPageProps) {
  const { dir, tr } = await getServerLocaleInfo();
  const resolvedParams = searchParams ? await searchParams : {};
  const selectedDate = resolvedParams?.date;

  try {
    const [queueRes, calendarData] = await Promise.all([
      getTodayWaitingAppointmentsApi(),
      getCalendarAppointmentsApi({ date: selectedDate, view: 'week' }).catch(() => null),
    ]);

    if (!queueRes || !queueRes.status) {
      return (
        <DoctorQueueErrorCard
          dir={dir}
          title={tr('تعذر جلب قائمة الانتظار', 'Failed to load waiting queue')}
          message={
            queueRes?.message ||
            tr(
              'جاري إعادة الاتصال بالخادم المحلي، يرجى الانتظار لحظة أو الضغط على إعادة المحاولة.',
              'Reconnecting to the local server, please wait a moment or click Retry.'
            )
          }
          retryLabel={tr('إعادة المحاولة الآن', 'Retry Now')}
          reloginLabel={tr('إعادة تسجيل الدخول', 'Sign In Again')}
          autoRetryHint={tr('جاري إعادة المحاولة تلقائياً...', 'Retrying automatically...')}
        />
      );
    }
    const initialQueue = Array.isArray(queueRes.payload) ? queueRes.payload : [];
    return (
      <DoctorDashboardView
        initialQueue={initialQueue}
        initialCalendarData={calendarData}
        initialView={resolvedParams?.view || 'calendar'}
        selectedDate={selectedDate}
      />
    );
  } catch (error: any) {
    if (error?.message?.includes('NEXT_REDIRECT') || error?.digest?.startsWith('NEXT_REDIRECT')) {
      throw error;
    }
    return (
      <DoctorQueueErrorCard
        dir={dir}
        title={tr('فشل تحميل قائمة الكشوفات', 'Failed to load examinations list')}
        message={
          error?.message ||
          tr(
            'حدث خطأ غير متوقع أثناء تحميل الصفحة.',
            'An unexpected error occurred while loading the page.'
          )
        }
        retryLabel={tr('إعادة المحاولة الآن', 'Retry Now')}
        reloginLabel={tr('إعادة تسجيل الدخول', 'Sign In Again')}
        autoRetryHint={tr('جاري إعادة المحاولة تلقائياً...', 'Retrying automatically...')}
      />
    );
  }
}

export default async function DoctorPage({ searchParams }: DoctorPageProps) {
  const session = await getServerSession(authOptions);
  if (session?.user?.role?.toUpperCase() !== 'DOCTOR') {
    return null;
  }

  return (
    <Suspense fallback={<DoctorDashboardSkeleton />}>
      <DoctorDashboardData searchParams={searchParams} />
    </Suspense>
  );
}
