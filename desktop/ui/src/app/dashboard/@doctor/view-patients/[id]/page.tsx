import React, { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getPatientDetailsApi } from '@/features/patient/apis/patient.api';
import { PatientProfileView } from '@/features/patient/components/patient-profile-view';
import { ErrorBoundary } from '@/shared/components/error-boundary';
import { TablePatientsError } from '@/features/patient/components/table-patients-error';
import { PatientProfileSkeleton } from '@/features/patient/components/patient-profile-skeleton';

interface PatientPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PatientPageProps) {
  try {
    const { id } = await params;
    const details = await getPatientDetailsApi(id);
    const pName = details?.patient?.fullName;
    if (pName) {
      return {
        title: `ملف المريض: ${pName} · ميدورا (Medora)`,
      };
    }
  } catch {}
  return {
    title: 'ملف المريض · ميدورا (Medora)',
  };
}

async function PatientProfileContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let details;
  try {
    details = await getPatientDetailsApi(id);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('NEXT_REDIRECT') ||
        (error as any).digest?.startsWith('NEXT_REDIRECT'))
    ) {
      throw error;
    }
    return notFound();
  }

  return <PatientProfileView details={details} />;
}

export default function ReceptionistPatientDetailsPage({ params }: PatientPageProps) {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <ErrorBoundary errorComponent={TablePatientsError}>
        <Suspense fallback={<PatientProfileSkeleton />}>
          <PatientProfileContent params={params} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

