import { getCachedSession } from '@/auth';
import { AdminDashboardView } from '@/features/dashboard';

export default async function AdminPage() {
  const session = await getCachedSession();
  if (session?.user?.role?.toUpperCase() !== 'ADMIN') {
    return null;
  }
  return <AdminDashboardView />;
}
