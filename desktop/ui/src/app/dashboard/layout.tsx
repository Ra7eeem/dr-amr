import React, { Suspense } from 'react';
import DashboardContent from '@/features/dashboard/components/dashboard-content';

interface DashboardLayoutProps {
  children?: React.ReactNode;
  admin?: React.ReactNode;
  doctor?: React.ReactNode;
  receptionist?: React.ReactNode;
}

/**
 * تخطيط لوحة التحكم الموحد - ثابت مع اختلاف المحتوى حسب دور المستخدم (Role-Based Dashboard)
 * معتمد على معمارية shadcn/ui الرسمية المتوافقة مع نمط AI-Productivity-Platform
 */
export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
  admin,
  doctor,
  receptionist,
}: DashboardLayoutProps) {
  return (
    <DashboardContent
      admin={admin}
      doctor={doctor}
      receptionist={receptionist}
    >
      {children}
    </DashboardContent>
  );
}
