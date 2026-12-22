import React from 'react';
import { BookingForm } from '@/features/appointments';
import { getServerLocaleInfo } from '@/i18n/server-locale';

export async function generateMetadata() {
  const { tr } = await getServerLocaleInfo();
  return {
    title: tr('حجز موعد جديد — الطبيب', 'Book New Appointment — Doctor'),
    description: tr(
      'تسجيل وحجز موعد جديد للمريض في العيادة',
      'Register and book a new patient appointment at the clinic'
    ),
  };
}

export default async function DoctorNewAppointmentPage() {
  const { dir } = await getServerLocaleInfo();

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto" dir={dir}>
      <BookingForm />
    </div>
  );
}
