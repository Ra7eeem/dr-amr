import type { RadiologyOrderItem, RadiologyResultItem } from '../types/ent-examination.types';

export interface RadiologyStudyOption {
  value: string;
  shortLabel?: string;
  group: 'ct' | 'ultrasound_doppler' | 'xray_contrast' | 'cardiac' | 'mri_nuclear';
}

export const RADIOLOGY_STUDY_GROUPS: Array<{
  id: RadiologyStudyOption['group'];
  labelEn: string;
}> = [
  { id: 'ct', labelEn: 'CT Scans' },
  { id: 'ultrasound_doppler', labelEn: 'Ultrasound & Doppler' },
  { id: 'xray_contrast', labelEn: 'X-Ray & Contrast Studies' },
  { id: 'cardiac', labelEn: 'Cardiac Imaging & Diagnostics' },
  { id: 'mri_nuclear', labelEn: 'MRI & Nuclear Medicine' },
];

/**
 * Clinically verified Radiology & Imaging studies catalog for Nephrology & Internal Medicine
 */
export const RADIOLOGY_STUDIES_CATALOG: RadiologyStudyOption[] = [
  // CT Scans
  { value: 'CT KUB (Non-Contrast)', shortLabel: 'CT KUB', group: 'ct' },
  { value: 'CT Abdomen & Pelvis (Non-Contrast)', group: 'ct' },
  { value: 'CT Abdomen & Pelvis (With Contrast)', group: 'ct' },
  { value: 'CT Urography (CTU)', group: 'ct' },
  { value: 'CT Chest (HRCT)', group: 'ct' },
  { value: 'CT Brain (Non-Contrast)', group: 'ct' },
  { value: 'CT Angiography (Renal Arteries)', group: 'ct' },

  // Ultrasound & Doppler
  { value: 'Pelvi-Abdominal & Renal US + PVR', shortLabel: 'Renal US + PVR', group: 'ultrasound_doppler' },
  { value: 'Renal Artery Duplex Doppler', shortLabel: 'Renal Doppler', group: 'ultrasound_doppler' },
  { value: 'AVF / Vascular Access Duplex Doppler', group: 'ultrasound_doppler' },
  { value: 'Lower Limb Venous Duplex Doppler', group: 'ultrasound_doppler' },
  { value: 'Lower Limb Arterial Duplex Doppler', group: 'ultrasound_doppler' },
  { value: 'Carotid Duplex Doppler', group: 'ultrasound_doppler' },
  { value: 'Thyroid & Neck Ultrasound', group: 'ultrasound_doppler' },
  { value: 'Scrotal / Testicular Doppler US', group: 'ultrasound_doppler' },

  // X-Ray & Contrast Studies
  { value: 'Chest X-Ray (CXR PA View)', shortLabel: 'CXR', group: 'xray_contrast' },
  { value: 'Plain KUB X-Ray', group: 'xray_contrast' },
  { value: 'IVU (Intravenous Urography)', group: 'xray_contrast' },
  { value: 'MCUG (Voiding Cystourethrography)', group: 'xray_contrast' },
  { value: 'Bone X-Ray / Skeletal Survey', group: 'xray_contrast' },

  // Cardiac
  { value: 'Echocardiography (Echo)', shortLabel: 'Echo', group: 'cardiac' },
  { value: '12-Lead ECG', group: 'cardiac' },
  { value: 'Stress ECG / Dobutamine Echo', group: 'cardiac' },
  { value: '24-Hour Holter / ABPM', group: 'cardiac' },

  // MRI & Nuclear Medicine
  { value: 'MRI Abdomen / MRU (MR Urography)', group: 'mri_nuclear' },
  { value: 'MRI Brain', group: 'mri_nuclear' },
  { value: 'MRI Spine (Lumbosacral)', group: 'mri_nuclear' },
  { value: 'DTPA Renogram (Split Renal Function)', group: 'mri_nuclear' },
  { value: 'DMSA Renal Scan', group: 'mri_nuclear' },
  { value: 'DEXA Scan (Bone Mineral Density)', group: 'mri_nuclear' },
  { value: 'Parathyroid Sestamibi Scan', group: 'mri_nuclear' },
];

export const TOP_RADIOLOGY_STUDY_VALUES: string[] = [
  'CT KUB (Non-Contrast)',
  'Pelvi-Abdominal & Renal US + PVR',
  'Renal Artery Duplex Doppler',
  'Chest X-Ray (CXR PA View)',
  'Echocardiography (Echo)',
];

const CUSTOM_RADIOLOGY_KEY = 'clinic_custom_radiology_studies_v1';
const BUILTIN_RADIOLOGY_VALUES = RADIOLOGY_STUDIES_CATALOG.map((s) => s.value);

function normalizeStudyName(raw: string): string {
  return String(raw || '').trim().replace(/\s+/g, ' ');
}

export function loadCustomRadiologyStudies(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_RADIOLOGY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((x) => normalizeStudyName(String(x))).filter(Boolean);
  } catch {
    return [];
  }
}

export function saveCustomRadiologyStudy(rawValue: string): string[] {
  const clean = normalizeStudyName(rawValue);
  if (!clean) return loadCustomRadiologyStudies();
  const lower = clean.toLowerCase();
  if (BUILTIN_RADIOLOGY_VALUES.some((v) => v.toLowerCase() === lower)) {
    return loadCustomRadiologyStudies();
  }
  const existing = loadCustomRadiologyStudies();
  if (existing.some((v) => v.toLowerCase() === lower)) {
    return existing;
  }
  const next = [clean, ...existing];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_RADIOLOGY_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function removeCustomRadiologyStudy(rawValue: string): string[] {
  const lower = normalizeStudyName(rawValue).toLowerCase();
  const next = loadCustomRadiologyStudies().filter((v) => v.toLowerCase() !== lower);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_RADIOLOGY_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function hasNonEmptyRadiologyResult(item?: RadiologyResultItem | null): boolean {
  if (!item) return false;
  return Boolean(
    String(item.summary || '').trim() ||
      (Array.isArray(item.attachments) && item.attachments.length > 0)
  );
}

export function hasNonEmptyRadiologyOrder(item?: RadiologyOrderItem | null): boolean {
  if (!item) return false;
  return Boolean(String(item.studyName || '').trim());
}
