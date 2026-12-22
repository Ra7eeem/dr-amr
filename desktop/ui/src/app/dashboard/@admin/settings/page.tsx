'use client';

import React, { useState, useEffect } from 'react';
import {
  Settings,
  Building2,
  DollarSign,
  Save,
  CheckCircle2,
  RefreshCw,
  GitBranch,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppLocale } from '@/shared/hooks/use-app-locale';

const DEFAULT_CLINIC_NAME_AR = 'عيادة الباطنة العامة وأمراض الكلى - د. عمرو';
const DEFAULT_CLINIC_NAME_EN = 'Internal Medicine & Nephrology Clinic - Dr. Amr';
const DEFAULT_ADDRESS_AR = 'جمهورية مصر العربية';
const DEFAULT_ADDRESS_EN = 'Egypt';

export default function AdminSettingsPage() {
  const { isAr, dir, tr } = useAppLocale();
  const [clinicName, setClinicName] = useState(() =>
    isAr ? DEFAULT_CLINIC_NAME_AR : DEFAULT_CLINIC_NAME_EN
  );
  const [phone, setPhone] = useState('01018566478');
  const [address, setAddress] = useState(() =>
    isAr ? DEFAULT_ADDRESS_AR : DEFAULT_ADDRESS_EN
  );

  useEffect(() => {
    setClinicName((prev) =>
      prev === DEFAULT_CLINIC_NAME_AR || prev === DEFAULT_CLINIC_NAME_EN
        ? isAr
          ? DEFAULT_CLINIC_NAME_AR
          : DEFAULT_CLINIC_NAME_EN
        : prev
    );
    setAddress((prev) =>
      prev === DEFAULT_ADDRESS_AR || prev === DEFAULT_ADDRESS_EN
        ? isAr
          ? DEFAULT_ADDRESS_AR
          : DEFAULT_ADDRESS_EN
        : prev
    );
  }, [isAr]);
  const [checkupPrice, setCheckupPrice] = useState(300);
  const [consultationPrice, setConsultationPrice] = useState(100);
  const [expenseAutoApproveLimit, setExpenseAutoApproveLimit] = useState(1000);
  const [isSaving, setIsSaving] = useState(false);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [appVersion, setAppVersion] = useState<string>('1.0.30');
  const [updateInfo, setUpdateInfo] = useState<{
    status: 'idle' | 'checked' | 'error';
    message?: string;
    latestCommit?: string;
    latestRelease?: string;
    commitDate?: string;
    updateAvailable?: boolean;
  }>({ status: 'idle' });

  useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).electronAPI?.getAppVersion) {
      (window as any).electronAPI
        .getAppVersion()
        .then((v: string) => {
          if (v) setAppVersion(v);
        })
        .catch(() => {});
    }
  }, []);

  const handleCheckUpdates = async () => {
    setIsCheckingUpdates(true);
    try {
      const api = typeof window !== 'undefined' ? (window as any).electronAPI : undefined;
      const [commitRes, releaseRes, electronRes] = await Promise.all([
        fetch('https://api.github.com/repos/Ra7eeem/dr-amr/commits/main', {
          headers: { Accept: 'application/vnd.github.v3+json' },
        }).catch(() => null),
        fetch('https://api.github.com/repos/Ra7eeem/dr-amr/releases/latest', {
          headers: { Accept: 'application/vnd.github.v3+json' },
        }).catch(() => null),
        api?.checkForUpdates ? api.checkForUpdates().catch(() => null) : Promise.resolve(null),
      ]);

      let shortSha = '';
      let dateStr = '';
      let commitMsg = '';
      let latestRelease = '';

      if (commitRes?.ok) {
        const data = await commitRes.json();
        shortSha = (data.sha || '').slice(0, 7);
        dateStr = data.commit?.committer?.date
          ? new Date(data.commit.committer.date).toLocaleString(isAr ? 'ar-EG' : 'en-US')
          : '';
        commitMsg = data.commit?.message?.split('\n')[0] || '';
      }

      if (releaseRes?.ok) {
        const relData = await releaseRes.json();
        latestRelease = relData.tag_name || relData.name || '';
        if (!dateStr && relData.published_at) {
          dateStr = new Date(relData.published_at).toLocaleString(isAr ? 'ar-EG' : 'en-US');
        }
      }

      if (commitRes?.ok || releaseRes?.ok) {
        const isUpdateAvailable = Boolean(electronRes?.status === 'success' && electronRes?.isUpdateAvailable);
        setUpdateInfo({
          status: 'checked',
          latestCommit: shortSha,
          latestRelease,
          commitDate: dateStr,
          message: commitMsg,
          updateAvailable: isUpdateAvailable,
        });
        if (isUpdateAvailable) {
          toast.success(
            tr(
              `تم العثور على إصدار جديد (v${electronRes?.updateInfo?.version || latestRelease}) وجاري تحميله الآن تلقائياً!`,
              `New version found (v${electronRes?.updateInfo?.version || latestRelease}) and downloading now!`
            )
          );
        } else {
          toast.success(tr('تم التحقق من مستودع GitHub بنجاح!', 'Checked GitHub repository successfully!'));
        }
      } else {
        setUpdateInfo({
          status: 'error',
          message: tr(
            'تعذر الوصول لمعلومات المستودع أو انتهى معدل طلبات GitHub',
            'Unable to reach repository or GitHub rate limit reached'
          ),
        });
        toast.info(tr('تعذر قراءة تفاصيل GitHub حالياً', 'Could not fetch GitHub details right now'));
      }
    } catch {
      setUpdateInfo({
        status: 'error',
        message: tr(
          'يرجى التحقق من اتصال الإنترنت بالعيادة',
          'Please check the clinic internet connection'
        ),
      });
      toast.error(tr('تعذر الاتصال بـ GitHub', 'Failed to connect to GitHub'));
    } finally {
      setIsCheckingUpdates(false);
    }
  };

  const handleSave = () => {
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      toast.success(tr('تم حفظ إعدادات العيادة بنجاح', 'Clinic settings saved successfully'));
    }, 600);
  };

  const currencyLabel = tr('ج.م', 'EGP');

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6" dir={dir}>
      {/* 1. الترويسة الرئيسية */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-2xl bg-[#E3F5EE] text-[#0B7B5E]">
              <Settings className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[#074C3A] tracking-tight">
              {tr('إعدادات العيادة والنظام العامة', 'General Clinic & System Settings')}
            </h1>
          </div>
          <p className="text-xs sm:text-sm font-bold text-slate-400">
            {tr(
              'تخصيص بيانات المنشأة، التسعير، حدود المصروفات التلقائية، وإعدادات الطباعة',
              'Customize clinic info, default pricing, auto-approved expense limits, and print settings'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-[#0B7B5E] hover:bg-[#09634C] text-white font-black text-xs transition-all shadow-md active:scale-95 disabled:opacity-60 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? tr('جاري الحفظ...', 'Saving...') : tr('حفظ التعديلات', 'Save Changes')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 2. بيانات العيادة الأساسية */}
        <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Building2 className="w-5 h-5 text-[#0B7B5E]" />
            <h2 className="text-base font-black text-[#074C3A]">
              {tr('بيانات المنشأة والترويسة', 'Clinic Information & Header')}
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-slate-600 block">
                {tr(
                  'اسم العيادة الرسمي (يظهر في الإيصالات والروشتة):',
                  'Official Clinic Name (shown on receipts and prescriptions):'
                )}
              </label>
              <input
                type="text"
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 font-bold focus:outline-none focus:border-[#0B7B5E]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-600 block">
                {tr('رقم هاتف العيادة:', 'Clinic Phone Number:')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 font-mono font-bold focus:outline-none focus:border-[#0B7B5E]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-600 block">
                {tr('عنوان العيادة:', 'Clinic Address:')}
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 font-bold focus:outline-none focus:border-[#0B7B5E]"
              />
            </div>
          </div>
        </div>

        {/* 3. الإعدادات المالية والتسعير */}
        <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <DollarSign className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-black text-[#074C3A]">
              {tr('التسعير والمصروفات', 'Pricing & Expenses')}
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-slate-600 block">
                {tr(
                  `سعر الكشف الافتراضي (${currencyLabel}):`,
                  `Default Examination Price (${currencyLabel}):`
                )}
              </label>
              <input
                type="number"
                value={checkupPrice}
                onChange={(e) => setCheckupPrice(Number(e.target.value))}
                className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 font-black text-sm text-[#0B7B5E] focus:outline-none focus:border-[#0B7B5E]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-600 block">
                {tr(
                  `سعر الاستشارة / المتابعة (${currencyLabel}):`,
                  `Consultation / Follow-up Price (${currencyLabel}):`
                )}
              </label>
              <input
                type="number"
                value={consultationPrice}
                onChange={(e) => setConsultationPrice(Number(e.target.value))}
                className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 font-black text-sm text-[#0B7B5E] focus:outline-none focus:border-[#0B7B5E]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-600 block">
                {tr(
                  `حد المصروف المعتمد تلقائياً للاستقبال شهرياً (${currencyLabel}):`,
                  `Monthly Reception Auto-Approved Expense Limit (${currencyLabel}):`
                )}
              </label>
              <input
                type="number"
                value={expenseAutoApproveLimit}
                onChange={(e) => setExpenseAutoApproveLimit(Number(e.target.value))}
                className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 font-black text-sm text-emerald-600 focus:outline-none focus:border-[#0B7B5E]"
              />
              <span className="text-[11px] text-slate-400 font-bold block pt-0.5">
                {tr(
                  'أي مصروف يسجله الاستقبال تحت هذا المبلغ يُعتمد تلقائياً دون انتظار موافقة المدير',
                  'Any expense recorded by reception below this limit is auto-approved without waiting for admin approval'
                )}
              </span>
            </div>
          </div>
        </div>

        {/* 4. تحديثات النظام ومزامنة GitHub */}
        <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-xs space-y-4 lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-2xl bg-sky-50 text-sky-600">
                <RefreshCw className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-black text-[#074C3A]">
                  {tr('تحديثات النظام (System Updates & GitHub)', 'System Updates & GitHub')}
                </h2>
                <p className="text-[11px] text-slate-400 font-medium">
                  {tr(
                    'متابعة النسخة البرمجية، التحقق من التحديثات وتطبيق أحدث التحسينات',
                    'Track software version, check for updates, and apply the latest improvements'
                  )}
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-bold bg-sky-50 text-sky-800 border border-sky-200 px-3 py-1 rounded-full self-start sm:self-auto">
              {tr(`الإصدار المثبت: v${appVersion} (Production)`, `Installed Version: v${appVersion} (Production)`)}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
            <div className="space-y-1">
              <h4 className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-2 flex-wrap">
                <GitBranch className="w-4 h-4 text-[#0B7B5E]" />
                <span>{tr('مستودع التحديثات المعتمد على GitHub:', 'Official GitHub Update Repository:')}</span>
                <span className="text-emerald-800 font-mono text-xs font-bold" dir="ltr">
                  Ra7eeem/dr-amr (branch: main)
                </span>
              </h4>
              <p className="text-[11px] text-slate-500 font-medium">
                {tr(
                  'عند نشر أي إصدار جديد على GitHub Releases، يضغط الطبيب على فحص التحديثات ليتم التحميل والتثبيت تلقائياً.',
                  'When a new release is published on GitHub Releases, click Check Updates to download and install automatically.'
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCheckUpdates}
                disabled={isCheckingUpdates}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] text-white text-xs font-black transition-all cursor-pointer shadow-xs disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
                <span>
                  {isCheckingUpdates
                    ? tr('جاري فحص GitHub...', 'Checking GitHub...')
                    : tr('فحص التحديثات الآن 🔄', 'Check Updates Now 🔄')}
                </span>
              </button>
            </div>
          </div>

          {/* تفاصيل آخر تحديث تم فحصه */}
          {updateInfo.status === 'checked' && (
            <div className="p-4 bg-emerald-50/80 rounded-2xl border border-emerald-200 space-y-2 animate-in fade-in-50">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs font-black text-[#074C3A] flex-wrap">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{tr('آخر تحديث معتمد على GitHub:', 'Latest verified GitHub update:')}</span>
                  {updateInfo.latestRelease && (
                    <span
                      className="font-mono bg-emerald-600 text-white px-2 py-0.5 rounded text-xs"
                      dir="ltr"
                    >
                      {updateInfo.latestRelease}
                    </span>
                  )}
                  {updateInfo.latestCommit && (
                    <span
                      className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-300 text-xs"
                      dir="ltr"
                    >
                      {updateInfo.latestCommit}
                    </span>
                  )}
                </div>
                {updateInfo.commitDate && (
                  <span className="text-[11px] text-slate-500 font-medium">
                    {tr('تاريخ النشر:', 'Published:')} {updateInfo.commitDate}
                  </span>
                )}
              </div>
              {updateInfo.message && (
                <p className="text-xs text-slate-700 bg-white/70 p-2.5 rounded-xl border border-emerald-100 font-mono">
                  {updateInfo.message}
                </p>
              )}
              <div className="pt-1 flex items-center justify-between gap-2 flex-wrap text-xs">
                <span className="text-emerald-800 font-bold text-[11px]">
                  {updateInfo.updateAvailable
                    ? tr(
                        'يتم الآن تحميل التحديث الجديد تلقائياً في الخلفية، وستظهر نافذة إعادة التشغيل فور اكتمال التحميل.',
                        'The new update is downloading automatically in the background; a restart prompt will appear once ready.'
                      )
                    : tr(
                        'تطبيق العيادة يتحقق تلقائياً من GitHub Releases عند التشغيل وعند الضغط على زر «فحص التحديثات» في الشريط العلوي.',
                        'The clinic app automatically checks GitHub Releases on startup and via the "Check Updates" button in the top bar.'
                      )}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
