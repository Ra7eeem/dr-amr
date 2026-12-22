import React from 'react';
import { ExaminationPageView, ExaminationPageViewProps } from '@/features/examination/components/examination-page-view';
import { getAppointmentExaminationAction } from '@/features/examination/apis/examination.action';

export async function generateMetadata({ params }: ExaminationPageViewProps) {
  try {
    const { id } = await params;
    const res = await getAppointmentExaminationAction(id);
    const pName = res.status && res.payload ? res.payload.patient?.fullName : undefined;
    if (pName) {
      return {
        title: `كشف: ${pName} · ميدورا (Medora)`,
      };
    }
  } catch {}
  return {
    title: `كشف واستمارة فحص المريض · ميدورا (Medora)`,
  };
}

export default function Page(props: ExaminationPageViewProps) {
  return <ExaminationPageView {...props} />;
}
