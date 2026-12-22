'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  User,
  KeyRound,
  ShieldCheck,
  Save,
  Eye,
  EyeOff,
  Stethoscope,
  Users,
  CheckCircle2,
  Lock,
  Sparkles,
  RefreshCw,
  FolderSearch,
  FolderOpen,
  Radio,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import {
  updateUserAction,
  resetUserPasswordAction,
} from '@/features/users/apis/users.action';

export function ProfileView() {
  const router = useRouter();
  const { isAr, dir, tr } = useAppLocale();
  const { data: session, update: updateSession } = useSession();

  const userId = session?.user?.id;
  const initialName = session?.user?.name || '';
  const initialUsername = (session?.user as any)?.username || '';
  const rawRole = session?.user?.role?.toUpperCase() || 'DOCTOR';

  // Personal Info form
  const [name, setName] = useState(initialName);
  const [username, setUsername] = useState(initialUsername);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Password form
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Sonar folder settings (Electron desktop)
  const [hasElectronSonar, setHasElectronSonar] = useState(false);
  const [sonarFolder, setSonarFolder] = useState<string | null>(null);
  const [sonarAutoAttach, setSonarAutoAttach] = useState(true);
  const [isUpdatingSonar, setIsUpdatingSonar] = useState(false);

  useEffect(() => {
    const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    if (!api?.sonarGetState) return;
    setHasElectronSonar(true);
    api.sonarGetState().then((st: any) => {
      if (st) {
        setSonarFolder(st.folder || null);
        setSonarAutoAttach(st.autoAttach !== false);
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (session?.user) {
      if (session.user.name && !name) {
        setName(session.user.name);
      }
      const uName = (session.user as any)?.username;
      if (uName && !username) {
        setUsername(uName);
      }
    }
  }, [session?.user, name, username]);

  const roleLabel = (() => {
    switch (rawRole) {
      case 'DOCTOR':
        return tr('طبيب معالج', 'Attending Doctor');
      case 'RECEPTION':
      case 'RECEPTIONIST':
        return tr('موظف / موظفة استقبال', 'Receptionist');
      case 'ADMIN':
        return tr('مدير النظام', 'System Administrator');
      default:
        return rawRole;
    }
  })();

  const RoleIcon = rawRole === 'DOCTOR' ? Stethoscope : rawRole === 'ADMIN' ? ShieldCheck : Users;

  // 1. تحديث الاسم واسم المستخدم
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      toast.error(tr('تعذر العثور على معرف المستخدم الحالي', 'Current user ID not found'));
      return;
    }

    if (!name.trim()) {
      toast.warning(tr('يرجى إدخال الاسم', 'Please enter your name'));
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await updateUserAction(userId, {
        name: name.trim(),
        username: username.trim() || undefined,
      });

      if (res.status) {
        const updatedName = name.trim();
        toast.success(tr('تم تحديث الاسم والبيانات بنجاح ✨', 'Profile updated successfully ✨'));

        // 1. تحديث الاسم فوراً في الذاكرة المحلية وبث حدث فوري لتحديث الهيدر فوراً
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('clinic:user-display-name', updatedName);
            window.dispatchEvent(
              new CustomEvent('clinic:user-profile-updated', {
                detail: { name: updatedName },
              })
            );
          } catch {}
        }

        // 2. تحديث جلسة NextAuth
        if (updateSession && session) {
          await updateSession({
            ...session,
            user: {
              ...session.user,
              name: updatedName,
              username: username.trim() || (session.user as any)?.username,
            },
          });
        }
        router.refresh();
      } else {
        toast.error(res.message || tr('فشل تحديث البيانات', 'Failed to update profile'));
      }
    } catch (err: any) {
      console.error('Update profile error:', err);
      toast.error(tr('حدث خطأ أثناء حفظ البيانات', 'An error occurred while saving profile'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  // 2. تغيير كلمة المرور
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      toast.error(tr('تعذر العثور على معرف المستخدم الحالي', 'Current user ID not found'));
      return;
    }

    if (!newPassword) {
      toast.warning(tr('يرجى إدخال كلمة المرور الجديدة', 'Please enter a new password'));
      return;
    }

    if (newPassword.length < 4) {
      toast.warning(
        tr(
          'يجب أن تتكون كلمة المرور من 4 أحرف أو أرقام على الأقل',
          'Password must be at least 4 characters long'
        )
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error(
        tr(
          'كلمة المرور وتأكيد كلمة المرور غير متطابقين',
          'New password and confirmation do not match'
        )
      );
      return;
    }

    setIsSavingPassword(true);
    try {
      const res = await resetUserPasswordAction(userId, newPassword);
      if (res.status) {
        toast.success(tr('تم تغيير كلمة المرور بنجاح 🔒', 'Password changed successfully 🔒'));
        setNewPassword('');
        setConfirmPassword('');
      } else {
        toast.error(res.message || tr('فشل تغيير كلمة المرور', 'Failed to change password'));
      }
    } catch (err: any) {
      console.error('Change password error:', err);
      toast.error(tr('حدث خطأ أثناء تغيير كلمة المرور', 'An error occurred while changing password'));
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6" dir={dir}>
      {/* عنوان الصفحة وبطاقة المستخدم */}
      <div className="bg-gradient-to-r from-[#074C3A] to-[#0B7B5E] text-white rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0 shadow-inner">
            <RoleIcon className="w-8 h-8 text-emerald-200" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight">{name || initialName || '...'}</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-400/20 border border-emerald-300/30 text-emerald-100">
                {roleLabel}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-emerald-100/80 font-medium mt-1">
              {tr(
                'إعدادات الحساب وتحديث الاسم وكلمة المرور الشخصية',
                'Account settings: update your name and change password'
              )}
            </p>
          </div>
        </div>

        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10 text-xs space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-4">
            <span className="text-emerald-200 font-bold">{tr('اسم المستخدم:', 'Username:')}</span>
            <span className="font-mono font-black text-white">{username || initialUsername || '-'}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-emerald-200 font-bold">{tr('الصلاحية:', 'Role:')}</span>
            <span className="font-bold text-white">{rawRole}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-emerald-200 font-bold">{tr('الحالة:', 'Status:')}</span>
            <span className="inline-flex items-center gap-1 text-emerald-300 font-black">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {tr('نشط', 'Active')}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* نموذج 1: تعديل الاسم والبيانات */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-7 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div>
            <div className="flex items-center gap-3 pb-5 border-b border-slate-100 mb-6">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0B7B5E] flex items-center justify-center font-bold">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">
                  {tr('تعديل الاسم والبيانات', 'Edit Name & Details')}
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  {tr(
                    'الاسم الظاهر في الترويسة والتقارير وعلى شاشات النظام',
                    'Display name shown in headers, reports, and screens'
                  )}
                </p>
              </div>
            </div>

            <form id="profile-form" onSubmit={handleUpdateProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  {tr('الاسم الكامل / الاسم الظاهر', 'Full / Display Name')} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder={tr('مثال: د. عمرو', 'e.g., Dr. Amr')}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/20 text-slate-800 text-sm font-bold transition-all outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  {tr('اسم المستخدم لتسجيل الدخول', 'Login Username')}
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={tr('اسم الدخول (اختياري)', 'Username (optional)')}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/20 text-slate-800 text-sm font-mono font-bold transition-all outline-hidden"
                />
                <p className="text-[11px] text-slate-500 mt-1 font-medium">
                  {tr(
                    'يُستخدم لتسجيل الدخول للبرنامج بدلاً من الاسم القديم',
                    'Used to log into the application instead of old username'
                  )}
                </p>
              </div>
            </form>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              form="profile-form"
              disabled={isSavingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] text-white text-xs font-black shadow-md transition-all cursor-pointer disabled:opacity-60"
            >
              {isSavingProfile ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{tr('جاري الحفظ...', 'Saving...')}</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{tr('حفظ التعديلات', 'Save Changes')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* نموذج 2: تغيير كلمة المرور */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-7 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div>
            <div className="flex items-center gap-3 pb-5 border-b border-slate-100 mb-6">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">
                  {tr('تغيير كلمة المرور', 'Change Password')}
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  {tr(
                    'تعيين كلمة سر جديدة لحسابك للدخول إلى البرنامج',
                    'Set a new password for logging into your account'
                  )}
                </p>
              </div>
            </div>

            <form id="password-form" onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  {tr('كلمة المرور الجديدة', 'New Password')} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    placeholder={tr('اكتب كلمة المرور الجديدة', 'Enter new password')}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/20 text-slate-800 text-sm font-medium transition-all outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 -translate-y-1/2 left-3 rtl:left-3 rtl:right-auto ltr:right-3 ltr:left-auto text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  {tr('تأكيد كلمة المرور الجديدة', 'Confirm New Password')} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    placeholder={tr('أعد كتابة كلمة المرور للتأكيد', 'Re-enter password to confirm')}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:border-[#0B7B5E] focus:ring-2 focus:ring-[#0B7B5E]/20 text-slate-800 text-sm font-medium transition-all outline-hidden"
                  />
                </div>
                {newPassword && confirmPassword && (
                  <p
                    className={`text-[11px] font-bold mt-1.5 flex items-center gap-1 ${
                      newPassword === confirmPassword ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {newPassword === confirmPassword ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{tr('كلمات المرور متطابقة', 'Passwords match')}</span>
                      </>
                    ) : (
                      <span>{tr('كلمات المرور غير متطابقة', 'Passwords do not match')}</span>
                    )}
                  </p>
                )}
              </div>
            </form>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              form="password-form"
              disabled={isSavingPassword || !newPassword || newPassword !== confirmPassword}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-md transition-all cursor-pointer disabled:opacity-60"
            >
              {isSavingPassword ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{tr('جاري التغيير...', 'Updating...')}</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>{tr('تحديث كلمة المرور', 'Update Password')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* إعدادات ربط مجلد جهاز السونار (Electron Desktop) */}
      {hasElectronSonar && (
        <div className="bg-white rounded-3xl border border-cyan-200 shadow-sm p-6 sm:p-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center shrink-0">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">
                  {tr('ربط مجلد جهاز السونار المباشر', 'Ultrasound (Sonar) Watch Folder')}
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  {tr(
                    'حدد المجلد الذي يحفظ فيه جهاز السونار الفيديوهات والصور، وسيجلبها النظام ويحفظها تلقائياً داخل ملف المريض المفتوح.',
                    'Choose the export folder used by your ultrasound machine to auto-import videos and images into the active patient visit.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={isUpdatingSonar}
                onClick={async () => {
                  const api = (window as any).electronAPI;
                  if (!api?.sonarSelectFolder) return;
                  setIsUpdatingSonar(true);
                  try {
                    const res = await api.sonarSelectFolder();
                    if (res?.state) {
                      setSonarFolder(res.state.folder || null);
                      if (!res.canceled && res.state.folder) {
                        toast.success('تم تحديد وربط مجلد السونار بنجاح ✓');
                      }
                    }
                  } finally {
                    setIsUpdatingSonar(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black shadow-sm cursor-pointer disabled:opacity-60"
              >
                <FolderSearch className="w-4 h-4" />
                <span>{sonarFolder ? tr('تغيير مجلد السونار', 'Change Sonar Folder') : tr('تحديد مجلد السونار', 'Select Sonar Folder')}</span>
              </button>

              {sonarFolder && (
                <button
                  type="button"
                  onClick={() => (window as any).electronAPI?.sonarOpenFolder?.()}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4 text-amber-600" />
                  <span>{tr('فتح المجلد', 'Open Folder')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs">
            <div className="min-w-0">
              <span className="font-bold text-slate-500 block">
                {tr('المسار المحدد حالياً:', 'Current Watch Folder:')}
              </span>
              <span dir="ltr" className="font-mono font-black text-slate-900 break-all">
                {sonarFolder || tr('لم يتم اختيار مجلد بعد', 'Not configured yet')}
              </span>
            </div>

            <button
              type="button"
              onClick={async () => {
                const next = !sonarAutoAttach;
                const st = await (window as any).electronAPI?.sonarSetAutoAttach?.(next);
                setSonarAutoAttach(st ? st.autoAttach !== false : next);
                toast.success(
                  next
                    ? 'تم تفعيل الإرفاق التلقائي لفيديوهات السونار ✓'
                    : 'تم إيقاف الإرفاق التلقائي'
                );
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border shrink-0 cursor-pointer ${
                sonarAutoAttach
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {sonarAutoAttach ? 'إرفاق تلقائي للمريض: مفعّل ✓' : 'إرفاق تلقائي للمريض: متوقف'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
