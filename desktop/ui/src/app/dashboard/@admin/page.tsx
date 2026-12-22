import { getServerSession } from 'next-auth';
import { authOptions } from '@/auth';
import { AdminDashboardView } from '@/features/dashboard';

export default async function AdminPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.role?.toUpperCase() !== 'ADMIN') {
    return null;
  }
  return <AdminDashboardView />;
}
