import {
  LayoutDashboard,
  Calendar,
  CalendarPlus,
  Users,
  CreditCard,
  Receipt,
  Lock,
  BarChart3,
  UserCog,
  History,
  Settings,
  Stethoscope,
  Clock,
  ListOrdered,
  Search,
  Coins,
  Pill,
  DollarSign,
} from 'lucide-react';
import { DashboardNavItem, UserRole } from './types';

export const ADMIN_NAV_ITEMS: DashboardNavItem[] = [
  { id: 'dashboard', title: 'لوحة التحكم', href: '/dashboard', icon: LayoutDashboard, isActive: true },
  { id: 'appointments', title: 'المواعيد', href: '/dashboard/all-appointments', icon: Calendar },
  { id: 'newBooking', title: 'حجز جديد', href: '/dashboard/admin-booking', icon: CalendarPlus },
  { id: 'patients', title: 'المرضى', href: '/dashboard/all-patients', icon: Users },
  { id: 'payments', title: 'المدفوعات', href: '/dashboard/payments-all', icon: CreditCard },
  { id: 'pricing', title: 'تسعير الخدمات', href: '/dashboard/pricing', icon: Coins },
  { id: 'expenses', title: 'المصروفات', href: '/dashboard/admin-expenses', icon: Receipt },
  { id: 'closing', title: 'الإغلاق اليومي', href: '/dashboard/admin-closing', icon: Lock },
  { id: 'reports', title: 'التقارير', href: '/dashboard/reports', icon: BarChart3 },
  { id: 'users', title: 'المستخدمون', href: '/dashboard/users', icon: UserCog },
  { id: 'audit', title: 'سجل العمليات', href: '/dashboard/audit', icon: History },
  { id: 'settings', title: 'الإعدادات', href: '/dashboard/settings', icon: Settings },
  { id: 'profile', title: 'الملف الشخصي والحساب', href: '/dashboard/profile', icon: UserCog },
];

export const DOCTOR_NAV_ITEMS: DashboardNavItem[] = [
  { id: 'todayCheckup', title: 'شاشة كشف اليوم', href: '/dashboard', icon: Stethoscope, isActive: true },
  { id: 'clinicalSearch', title: 'البحث الطبي الشامل', href: '/dashboard/clinical-search', icon: Search },
  { id: 'drugs', title: 'دليل الأدوية والوصفات', href: '/dashboard/drugs', icon: Pill },
  { id: 'doctorRevenue', title: 'الكشوفات والإيرادات', href: '/dashboard/doctor-revenue', icon: DollarSign },
  { id: 'calendar', title: 'التقويم والمواعيد', href: '/dashboard/calendar', icon: Calendar },
  { id: 'weeklyHours', title: 'أوقات العمل الأسبوعية', href: '/dashboard/schedule', icon: Clock },
  { id: 'patients', title: 'المرضى', href: '/dashboard/view-patients', icon: Users },
  { id: 'profile', title: 'الملف الشخصي والحساب', href: '/dashboard/profile', icon: UserCog },
  { id: 'newBooking', title: 'حجز جديد', href: '/dashboard/new-booking', icon: CalendarPlus },
];

export const RECEPTIONIST_NAV_ITEMS: DashboardNavItem[] = [
  { id: 'queue', title: 'قائمة الانتظار', href: '/dashboard', icon: ListOrdered, isActive: true },
  { id: 'calendar', title: 'التقويم والمواعيد', href: '/dashboard/appointments', icon: Calendar },
  { id: 'newBooking', title: 'حجز جديد', href: '/dashboard/appointments/new', icon: CalendarPlus },
  { id: 'patients', title: 'المرضى', href: '/dashboard/patients', icon: Users },
  { id: 'payments', title: 'المدفوعات', href: '/dashboard/payments', icon: CreditCard },
  { id: 'pricing', title: 'تسعير الخدمات', href: '/dashboard/pricing', icon: Coins },
  { id: 'expenses', title: 'المصروفات', href: '/dashboard/expenses', icon: Receipt },
  { id: 'closing', title: 'الإغلاق اليومي', href: '/dashboard/closing', icon: Lock },
  { id: 'profile', title: 'الملف الشخصي والحساب', href: '/dashboard/profile', icon: UserCog },
];

export const ROLE_CONFIG: Record<
  UserRole,
  {
    roleKey: 'roles.admin' | 'roles.doctor' | 'roles.receptionist';
    roleLabel: string;
    greetingKey: 'greetings.admin' | 'greetings.doctor' | 'greetings.receptionist';
    greeting: string;
    showDoctorStatus: boolean;
    navItems: DashboardNavItem[];
  }
> = {
  ADMIN: {
    roleKey: 'roles.admin',
    roleLabel: 'لوحة: مدير',
    greetingKey: 'greetings.admin',
    greeting: 'مرحباً بك، المدير',
    showDoctorStatus: false,
    navItems: ADMIN_NAV_ITEMS,
  },
  DOCTOR: {
    roleKey: 'roles.doctor',
    roleLabel: 'لوحة: طبيب',
    greetingKey: 'greetings.doctor',
    greeting: 'مرحباً د. عمرو',
    showDoctorStatus: true,
    navItems: DOCTOR_NAV_ITEMS,
  },
  RECEPTIONIST: {
    roleKey: 'roles.receptionist',
    roleLabel: 'لوحة: استقبال',
    greetingKey: 'greetings.receptionist',
    greeting: 'مرحباً بك، الاستقبال',
    showDoctorStatus: true,
    navItems: RECEPTIONIST_NAV_ITEMS,
  },
  RECEPTION: {
    roleKey: 'roles.receptionist',
    roleLabel: 'لوحة: استقبال',
    greetingKey: 'greetings.receptionist',
    greeting: 'مرحباً بك، الاستقبال',
    showDoctorStatus: true,
    navItems: RECEPTIONIST_NAV_ITEMS,
  },
};
