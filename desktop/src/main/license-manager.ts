import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execSync } from 'child_process';
import { app } from 'electron';

export interface LicensePayload {
  machineId: string;
  clientName: string;
  clinicName: string;
  tier: 'DOCTOR' | 'RECEPTION' | 'LIFETIME' | 'DEV';
  issuedAt: string;
  expiresAt?: string; // ISO date string, or undefined for lifetime
}

export interface LicenseValidationResult {
  valid: boolean;
  error?: string;
  info?: LicensePayload;
}

const MASTER_SECRET = 'NAFS_SECURE_HMAC_KEY_DRESLAM_SYSTEM_2026_PROD_SECRET';
const HWID_SALT = 'NAFS_CLINIC_SALT_2026_HARDWARE_FINGERPRINT';

export class LicenseManager {
  private static cachedMachineId: string | null = null;

  /**
   * استخراج بصمة عتاد الجهاز الثابتة (UUID + CPU + Motherboard Serial)
   * مع حفظها في ملف محلي لمنع تغيرها نهائياً تحت أي ظرف من ظروف ضغط المعالج
   */
  static getMachineId(): string {
    if (this.cachedMachineId) return this.cachedMachineId;

    // 1. فحص هل تم حفظ بصمة مسبقاً على هذا الجهاز
    try {
      const userData = app.getPath('userData');
      const cacheFile = path.join(userData, 'machine-id.txt');
      if (fs.existsSync(cacheFile)) {
        const saved = fs.readFileSync(cacheFile, 'utf8').trim();
        if (saved && saved.startsWith('NAFS-')) {
          this.cachedMachineId = saved;
          return this.cachedMachineId;
        }
      }
    } catch {}

    let uuid = '';
    let cpu = '';
    let board = '';

    // 2. استخراج مكونات البصمة بأمر PowerShell موحد وسريع واحد بدلاً من تشغيل PowerShell 3 مرات
    try {
      const cmd = 'powershell -NoProfile -Command "$u=(Get-CimInstance Win32_ComputerSystemProduct).UUID; $c=(Get-CimInstance Win32_Processor | Select-Object -First 1).ProcessorId; $b=(Get-CimInstance Win32_BaseBoard).SerialNumber; \\"$u;;;$c;;;$b\\""';
      const output = execSync(cmd, {
        encoding: 'utf8',
        timeout: 10000,
        windowsHide: true,
      }).trim();

      const parts = output.split(';;;');
      if (parts.length >= 3) {
        uuid = (parts[0] || '').trim();
        cpu = (parts[1] || '').trim();
        board = (parts[2] || '').trim();
      }
    } catch {}

    const combined = [uuid, cpu, board].filter(Boolean).join('|') || 'FALLBACK-DEFAULT-HWID';
    const hash = crypto.createHash('sha256').update(combined + '_' + HWID_SALT).digest('hex').toUpperCase();
    this.cachedMachineId = `NAFS-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}`;

    // حفظ البصمة محلياً لضمان عدم تغيرها مستقبلاً
    try {
      const userData = app.getPath('userData');
      const cacheFile = path.join(userData, 'machine-id.txt');
      fs.writeFileSync(cacheFile, this.cachedMachineId, 'utf8');
    } catch {}

    return this.cachedMachineId;
  }

  /**
   * المسار الذي يُحفظ فيه ملف الترخيص
   */
  static getLicenseFilePath(): string {
    const userData = app.getPath('userData');
    return path.join(userData, 'clinic-license.lic');
  }

  /**
   * التحقق من مفتاح الترخيص المدخل
   */
  static verifyLicenseKey(keyString: string): LicenseValidationResult {
    try {
      const sanitized = (keyString || '').replace(/\s+/g, '');
      if (!sanitized.includes('.')) {
        return { valid: false, error: 'صيغة كود الترخيص غير صحيحة' };
      }

      const [encodedPayload, signature] = sanitized.split('.');
      if (!encodedPayload || !signature) {
        return { valid: false, error: 'بيانات الترخيص ناقصة أو تالفة' };
      }

      // 1. التحقق من التوقيع الرقمي HMAC
      const expectedSig = crypto
        .createHmac('sha256', MASTER_SECRET)
        .update(encodedPayload)
        .digest('hex');

      if (signature !== expectedSig) {
        return { valid: false, error: 'مفتاح الترخيص غير صالح أو تم التلاعب به' };
      }

      // 2. قراءة بيانات الترخيص
      const rawJson = Buffer.from(encodedPayload, 'base64url').toString('utf8');
      const payload: LicensePayload = JSON.parse(rawJson);

      // 3. التحقق من مطابقة بصمة الجهاز
      const currentMachineId = this.getMachineId();
      if (payload.machineId !== currentMachineId && payload.machineId !== 'GLOBAL_DEV_BYPASS') {
        return {
          valid: false,
          error: `هذا الترخيص مخصص لجهاز آخر (${payload.machineId}) ولا يتوافق مع هذا الجهاز (${currentMachineId})`,
        };
      }

      // 4. التحقق من تاريخ الصلاحية إن وجد
      if (payload.expiresAt) {
        const expTime = new Date(payload.expiresAt).getTime();
        if (Date.now() > expTime) {
          return { valid: false, error: 'انتهت صلاحية هذا الترخيص' };
        }
      }

      return { valid: true, info: payload };
    } catch (err: any) {
      return { valid: false, error: 'تعذر التحقق من الترخيص: ' + (err?.message || err) };
    }
  }

  private static resolveExistingLicensePath(): string | null {
    const appData = (() => {
      try {
        return app.getPath('appData');
      } catch {
        return '';
      }
    })();
    const candidates = Array.from(
      new Set([
        this.getLicenseFilePath(),
        ...(appData
          ? [
              path.join(appData, 'ميدورا الدكتور عمرو', 'clinic-license.lic'),
              path.join(appData, 'Dr. Amr Clinic', 'clinic-license.lic'),
              path.join(appData, 'dr-amr-clinic-desktop', 'clinic-license.lic'),
              path.join(appData, 'Clinic Management System', 'clinic-license.lic'),
              path.join(appData, 'Nafs Clinic Management', 'clinic-license.lic'),
              path.join(appData, 'clinic-management-desktop', 'clinic-license.lic'),
            ]
          : []),
        path.resolve(__dirname, '../../resources/clinic-license.lic'),
      ])
    );
    for (const p of candidates) {
      try {
        if (fs.existsSync(p)) return p;
      } catch {}
    }
    return null;
  }

  /**
   * استرجاع النص الخام لكود الترخيص المثبت
   */
  static getRawLicenseKey(): string | null {
    try {
      const p = this.resolveExistingLicensePath();
      if (p) {
        const val = fs.readFileSync(p, 'utf8').trim();
        if (val) return val;
      }
    } catch {}
    return null;
  }

  /**
   * التحقق من الترخيص المحفوظ في النظام
   */
  static checkInstalledLicense(): LicenseValidationResult {
    // تجاوز الترخيص التلقائي أثناء التطوير والعمل على الكود البرمجي (عدم إزعاج المطور بطلب الترخيص مع كل Run)
    if (!app.isPackaged || process.env.NODE_ENV === 'development' || process.env.NAFS_DEV_UNLOCKED === 'true') {
      return {
        valid: true,
        info: {
          machineId: this.getMachineId(),
          clientName: 'دكتور العيادة (بيئة تطوير)',
          clinicName: 'عيادة د. عمرو التخصصية',
          tier: 'DEV',
          issuedAt: new Date().toISOString(),
        },
      };
    }

    try {
      const filePath = this.resolveExistingLicensePath();
      if (!filePath) {
        return { valid: false, error: 'البرنامج غير مرخص على هذا الجهاز. يرجى إدخال كود التفعيل.' };
      }

      const content = fs.readFileSync(filePath, 'utf8');
      return this.verifyLicenseKey(content);
    } catch (err: any) {
      return { valid: false, error: 'خطأ في قراءة ملف الترخيص: ' + err.message };
    }
  }

  /**
   * حفظ الترخيص في مسار البرنامج
   */
  static saveLicense(keyString: string): LicenseValidationResult {
    const validation = this.verifyLicenseKey(keyString);
    if (!validation.valid) {
      return validation;
    }

    try {
      const filePath = this.getLicenseFilePath();
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, keyString.replace(/\s+/g, ''), 'utf8');
      return { valid: true, info: validation.info };
    } catch (err: any) {
      return { valid: false, error: 'فشل حفظ ملف الترخيص: ' + err.message };
    }
  }

  /**
   * توليد مفتاح ترخيص جديد لجهاز معين (أداة المطور)
   */
  static generateLicenseKey(payload: LicensePayload): string {
    const jsonStr = JSON.stringify(payload);
    const encoded = Buffer.from(jsonStr, 'utf8').toString('base64url');
    const signature = crypto
      .createHmac('sha256', MASTER_SECRET)
      .update(encoded)
      .digest('hex');
    return `${encoded}.${signature}`;
  }
}

