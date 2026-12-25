import {
  InternalMedNephrologyExam,
  InternalMedVitals,
  NephrologyLabsData,
  SystemicExamData,
  UltrasoundReportData,
} from '../types/ent-examination.types';

export interface EgfrResult {
  egfr: number;
  stage: 'G1' | 'G2' | 'G3a' | 'G3b' | 'G4' | 'G5';
  labelEn: string;
  labelAr: string;
  badgeClass: string;
}

export interface BmiResult {
  bmi: number;
  labelAr: string;
  labelEn: string;
  badgeClass: string;
}

export interface BpStatusResult {
  map: number;
  labelAr: string;
  labelEn: string;
  badgeClass: string;
}

export interface ClinicalRedFlag {
  id: string;
  severity: 'critical' | 'warning';
  textAr: string;
  textEn: string;
}

function toAsciiDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

export function normalizeBpDigits(raw?: string | number | null): string {
  if (raw === undefined || raw === null) return '';
  return toAsciiDigits(String(raw)).replace(/[^\d]/g, '').slice(0, 3);
}

export function parseBpSlashInput(raw: string): { systolic: string; diastolic?: string } {
  const ascii = toAsciiDigits(String(raw || ''));
  if (ascii.includes('/') || ascii.includes('\\')) {
    const [sysPart, diaPart] = ascii.split(/[/\\]/);
    return {
      systolic: (sysPart || '').replace(/[^\d]/g, '').slice(0, 3),
      diastolic: diaPart !== undefined ? diaPart.replace(/[^\d]/g, '').slice(0, 3) : undefined,
    };
  }
  return {
    systolic: ascii.replace(/[^\d]/g, '').slice(0, 3),
  };
}

export function validateBpPair(
  sysVal?: string | null,
  diaVal?: string | null,
  isAr = true
): string | null {
  const sys = String(sysVal || '').trim();
  const dia = String(diaVal || '').trim();
  if (sys) {
    const n = Number(sys);
    if (!/^\d{2,3}$/.test(sys) || n < 40 || n > 300) {
      return isAr
        ? 'أدخل قيمة صحيحة للضغط الانقباضي (40 - 300)'
        : 'Enter a valid systolic pressure (40 - 300)';
    }
  }
  if (dia) {
    const n = Number(dia);
    if (!/^\d{2,3}$/.test(dia) || n < 20 || n > 200) {
      return isAr
        ? 'أدخل قيمة صحيحة للضغط الانبساطي (20 - 200)'
        : 'Enter a valid diastolic pressure (20 - 200)';
    }
  }
  return null;
}

function toNum(val?: string | number | null): number | null {
  if (val === undefined || val === null) return null;
  const cleaned = toAsciiDigits(String(val)).trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * KDIGO CKD-EPI 2021 (Race-Free) eGFR formula (mL/min/1.73m²)
 */
export function calculateEgfrCkdEpi2021(
  creatinineMgDl?: string | number | null,
  ageYears?: string | number | null,
  gender?: string | null
): EgfrResult | null {
  const scr = toNum(creatinineMgDl);
  const age = toNum(ageYears);
  if (!scr || scr <= 0 || !age || age < 1 || age > 120) return null;

  const isFemale = String(gender || '').toUpperCase().startsWith('F');
  const kappa = isFemale ? 0.7 : 0.9;
  const alpha = isFemale ? -0.241 : -0.302;
  const femaleFactor = isFemale ? 1.012 : 1.0;

  const ratio = scr / kappa;
  const minPart = Math.pow(Math.min(ratio, 1), alpha);
  const maxPart = Math.pow(Math.max(ratio, 1), -1.2);
  const agePart = Math.pow(0.9938, age);

  const egfr = Math.round(142 * minPart * maxPart * agePart * femaleFactor * 10) / 10;

  if (egfr >= 90) {
    return {
      egfr,
      stage: 'G1',
      labelEn: 'Normal / High',
      labelAr: 'طبيعي (G1)',
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    };
  }
  if (egfr >= 60) {
    return {
      egfr,
      stage: 'G2',
      labelEn: 'Mildly Decreased',
      labelAr: 'قصور خفيف (G2)',
      badgeClass: 'bg-lime-100 text-lime-900 border-lime-300',
    };
  }
  if (egfr >= 45) {
    return {
      egfr,
      stage: 'G3a',
      labelEn: 'Mild-Moderate CKD',
      labelAr: 'قصور كلوي متوسط مبكر (G3a)',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  if (egfr >= 30) {
    return {
      egfr,
      stage: 'G3b',
      labelEn: 'Moderate-Severe CKD',
      labelAr: 'قصور كلوي متوسط متقدم (G3b)',
      badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
    };
  }
  if (egfr >= 15) {
    return {
      egfr,
      stage: 'G4',
      labelEn: 'Severely Decreased',
      labelAr: 'قصور كلوي شديد (G4)',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    };
  }
  return {
    egfr,
    stage: 'G5',
    labelEn: 'Kidney Failure (ESRD)',
    labelAr: 'فشل كلوي مرحلة خامسة (G5)',
    badgeClass: 'bg-red-600 text-white border-red-700',
  };
}

export function getAlbuminuriaStage(acrMgG?: string | number | null): {
  stage: 'A1' | 'A2' | 'A3';
  labelAr: string;
  badgeClass: string;
} | null {
  const acr = toNum(acrMgG);
  if (acr === null || acr < 0) return null;
  if (acr < 30) {
    return {
      stage: 'A1',
      labelAr: 'زلال طبيعي (A1 <30)',
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    };
  }
  if (acr <= 300) {
    return {
      stage: 'A2',
      labelAr: 'زلال متوسط / Microalbuminuria (A2)',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  return {
    stage: 'A3',
    labelAr: 'زلال شديد / Macroalbuminuria (A3 >300)',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  };
}

export function calculateBmi(
  weightKg?: string | number | null,
  heightCm?: string | number | null
): BmiResult | null {
  const w = toNum(weightKg);
  const h = toNum(heightCm);
  if (!w || !h || w <= 0 || h <= 40) return null;
  const hM = h / 100;
  const bmi = Math.round((w / (hM * hM)) * 10) / 10;

  if (bmi < 18.5) {
    return {
      bmi,
      labelAr: 'نحافة',
      labelEn: 'Underweight',
      badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    };
  }
  if (bmi < 25) {
    return {
      bmi,
      labelAr: 'وزن طبيعي',
      labelEn: 'Normal',
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    };
  }
  if (bmi < 30) {
    return {
      bmi,
      labelAr: 'زيادة وزن',
      labelEn: 'Overweight',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  return {
    bmi,
    labelAr: bmi >= 35 ? 'سمنة مفرطة' : 'سمنة',
    labelEn: bmi >= 35 ? 'Obese II+' : 'Obese I',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  };
}

export function calculateBpStatus(
  sysVal?: string | number | null,
  diaVal?: string | number | null
): BpStatusResult | null {
  const sys = toNum(sysVal);
  const dia = toNum(diaVal);
  if (!sys || !dia || sys <= 30 || dia <= 20) return null;

  const map = Math.round(dia + (sys - dia) / 3);

  if (sys >= 180 || dia >= 110) {
    return {
      map,
      labelAr: 'ارتفاع ضغط حاد!',
      labelEn: 'HTN Crisis',
      badgeClass: 'bg-red-600 text-white border-red-700',
    };
  }
  if (sys >= 140 || dia >= 90) {
    return {
      map,
      labelAr: 'ضغط مرتفع',
      labelEn: 'Hypertension',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    };
  }
  if (sys >= 130 || dia >= 80) {
    return {
      map,
      labelAr: 'مرتفع نسبياً',
      labelEn: 'Elevated / Stage 1',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  if (sys < 90 || dia < 60) {
    return {
      map,
      labelAr: 'هبوط ضغط',
      labelEn: 'Hypotension',
      badgeClass: 'bg-purple-100 text-purple-900 border-purple-300',
    };
  }
  return {
    map,
    labelAr: 'ضغط طبيعي',
    labelEn: 'Normal BP',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  };
}

export function calculateCorrectedCalcium(
  calcium?: string | number | null,
  albumin?: string | number | null
): number | null {
  const ca = toNum(calcium);
  const alb = toNum(albumin);
  if (!ca || !alb || ca <= 0 || alb <= 0) return null;
  return Math.round((ca + 0.8 * (4.0 - alb)) * 100) / 100;
}

export function calculateFluidOverload(
  weightKg?: string | number | null,
  dryWeightKg?: string | number | null
): number | null {
  const w = toNum(weightKg);
  const dw = toNum(dryWeightKg);
  if (!w || !dw) return null;
  return Math.round((w - dw) * 10) / 10;
}

export function getClinicalRedFlags(
  vitals: InternalMedVitals,
  labs: NephrologyLabsData,
  egfrResult: EgfrResult | null
): ClinicalRedFlag[] {
  const flags: ClinicalRedFlag[] = [];

  const k = toNum(labs.k);
  if (k !== null && k >= 5.5) {
    flags.push({
      id: 'hyperkalemia',
      severity: k >= 6.0 ? 'critical' : 'warning',
      textAr: `ارتفاع بوتاسيوم الدم (K+ = ${k}) — انتبه لتخطيط القلب وأدوية RAASi`,
      textEn: `Hyperkalemia (K+ = ${k})`,
    });
  } else if (k !== null && k < 3.5) {
    flags.push({
      id: 'hypokalemia',
      severity: 'warning',
      textAr: `نقص بوتاسيوم الدم (K+ = ${k})`,
      textEn: `Hypokalemia (K+ = ${k})`,
    });
  }

  const na = toNum(labs.na);
  if (na !== null && na < 130) {
    flags.push({
      id: 'hyponatremia',
      severity: na < 125 ? 'critical' : 'warning',
      textAr: `نقص صوديوم الدم (Na+ = ${na})`,
      textEn: `Hyponatremia (Na+ = ${na})`,
    });
  }

  const sys = toNum(vitals.bpSystolic);
  const dia = toNum(vitals.bpDiastolic);
  if ((sys !== null && sys >= 180) || (dia !== null && dia >= 110)) {
    flags.push({
      id: 'htn-crisis',
      severity: 'critical',
      textAr: `ضغط دم مرتفع بشدة (${sys || '?'}/${dia || '?'})`,
      textEn: `Severe HTN (${sys || '?'}/${dia || '?'})`,
    });
  }

  const hb = toNum(labs.hb);
  if (hb !== null && hb < 10) {
    flags.push({
      id: 'anemia',
      severity: hb < 8 ? 'critical' : 'warning',
      textAr: `أنيميا (Hb = ${hb} g/dL) — راجع مخزون الحديد و ESA`,
      textEn: `Anemia (Hb = ${hb})`,
    });
  }

  const rbs = toNum(vitals.rbs);
  if (rbs !== null && rbs < 70) {
    flags.push({
      id: 'hypoglycemia',
      severity: 'critical',
      textAr: `هبوط سكر الدم (RBS = ${rbs})`,
      textEn: `Hypoglycemia (RBS = ${rbs})`,
    });
  } else if (rbs !== null && rbs >= 300) {
    flags.push({
      id: 'hyperglycemia',
      severity: 'warning',
      textAr: `ارتفاع شديد في السكر العشوائي (RBS = ${rbs})`,
      textEn: `Severe Hyperglycemia (RBS = ${rbs})`,
    });
  }

  const hco3 = toNum(labs.hco3);
  if (hco3 !== null && hco3 < 20) {
    flags.push({
      id: 'acidosis',
      severity: hco3 < 15 ? 'critical' : 'warning',
      textAr: `حماض أيضي (HCO3 = ${hco3})`,
      textEn: `Metabolic Acidosis (HCO3 = ${hco3})`,
    });
  }

  if (egfrResult && egfrResult.egfr < 30) {
    flags.push({
      id: 'renal-dose',
      severity: egfrResult.egfr < 15 ? 'critical' : 'warning',
      textAr: `تنبيه: eGFR = ${egfrResult.egfr} (${egfrResult.stage}) — يلزم تعديل جرعات الأدوية وتجنب المسكنات والصبغة`,
      textEn: `eGFR ${egfrResult.egfr} (${egfrResult.stage}) — Adjust renal drug dosing`,
    });
  }

  const overload = calculateFluidOverload(vitals.weightKg, vitals.dryWeightKg);
  if (overload !== null && overload >= 2.0) {
    flags.push({
      id: 'fluid-overload',
      severity: overload >= 3.5 ? 'critical' : 'warning',
      textAr: `زيادة سوائل عن الوزن الجاف (+${overload} كجم)`,
      textEn: `Fluid Overload (+${overload} kg above dry weight)`,
    });
  }

  return flags;
}

export function createDefaultInternalMedExam(): InternalMedNephrologyExam {
  return {
    vitals: {},
    renalHistory: {
      selectedSymptoms: [],
      dialysisStatus: 'none',
    },
    systemic: {
      edemaGrade: 'None',
      jvp: 'Normal',
      ascites: 'None',
      renalAngleTenderness: 'None',
    },
    labs: {},
    ultrasound: {
      rtKidney: {},
      ltKidney: {},
      fattyLiverGrade: 'Normal',
      ascites: 'None',
    },
    radiologyOrders: [],
    radiologyResults: [],
    dietAndAdvice: [],
  };
}

export const NORMAL_SYSTEMIC_EXAM: SystemicExamData = {
  generalAppearance: 'Conscious, alert, oriented, not in distress, average build',
  head: 'Normocephalic, no pallor, no jaundice, no cyanosis, normal neck/JVP',
  arms: 'Normal power & tone, no clubbing, warm extremities, intact radial pulse',
  legs: 'No lower limb edema, intact peripheral pulses, no diabetic foot ulcers',
  kidneysNotes: 'Bilateral renal angles non-tender, kidneys not ballotable',
  pallor: false,
  jaundice: false,
  cyanosis: false,
  puffiness: false,
  edemaGrade: 'None',
  jvp: 'Normal',
  lymphNodes: 'No palpable lymphadenopathy',
  cvs: 'S1, S2 normal, no murmurs, no pericardial rub, intact peripheral pulses',
  chest: 'Equal bilateral air entry, vesicular breathing, no basal crepitations or wheezes',
  abdomen: 'Soft, lax, non-tender, no guarding or rigidity',
  liver: 'Not enlarged, normal span',
  spleen: 'Not palpable',
  ascites: 'None',
  renalAngleTenderness: 'None',
  avfExam: '',
  cnsAndFoot: 'Intact motor & sensory exam, no asterixis, intact pedal pulses, no foot ulcers',
};

export const NORMAL_ULTRASOUND_REPORT: UltrasoundReportData = {
  rtKidney: {
    sizeCm: '10.5 x 4.5',
    corticalThickness: 'Normal (14 mm)',
    echogenicity: 'Grade 0 (Normal)',
    cmd: 'Preserved',
    hydronephrosis: 'None',
    stonesOrCysts: 'No stones, masses, or cysts',
    summary: 'Normal size, shape & echogenicity, preserved CMD, no stones or hydronephrosis.',
  },
  ltKidney: {
    sizeCm: '10.8 x 4.6',
    corticalThickness: 'Normal (15 mm)',
    echogenicity: 'Grade 0 (Normal)',
    cmd: 'Preserved',
    hydronephrosis: 'None',
    stonesOrCysts: 'No stones, masses, or cysts',
    summary: 'Normal size, shape & echogenicity, preserved CMD, no stones or hydronephrosis.',
  },
  bladder: 'Normal wall thickness, clear lumen, no stones or masses',
  pvrMl: '< 20',
  prostate: 'Normal size & echotexture',
  liver: 'Average size, homogeneous echotexture, no focal lesions',
  fattyLiverGrade: 'Normal',
  gallbladder: 'Normal wall thickness, no calculi',
  spleen: 'Average size (10 cm), homogeneous',
  portalVein: 'Normal caliber (10 mm), patent',
  ascites: 'None',
  summary: 'Normal abdominopelvic and renal ultrasound study.',
};

export const QUICK_SYMPTOM_CHIPS: Array<{ id: string; ar: string; en: string; group: 'renal' | 'internal' }> = [
  { id: 'll-edema', ar: 'تورم بالقدمين', en: 'LL Edema', group: 'renal' },
  { id: 'periorbital-puffiness', ar: 'تورم حول العين', en: 'Periorbital Puffiness', group: 'renal' },
  { id: 'dysuria', ar: 'حرقان بالبول', en: 'Dysuria', group: 'renal' },
  { id: 'hematuria', ar: 'بول دموي', en: 'Hematuria', group: 'renal' },
  { id: 'foamy-urine', ar: 'رغاوي بالبول', en: 'Foamy Urine', group: 'renal' },
  { id: 'oliguria', ar: 'قلة كمية البول', en: 'Oliguria', group: 'renal' },
  { id: 'nocturia', ar: 'تبول ليلي متكرر', en: 'Nocturia', group: 'renal' },
  { id: 'loin-pain', ar: 'مغص كلوي / ألم بالجنب', en: 'Loin / Flank Pain', group: 'renal' },
  { id: 'dyspnea', ar: 'نهجان / ضيق نفس', en: 'Dyspnea', group: 'internal' },
  { id: 'orthopnea', ar: 'نهجان عند النوم', en: 'Orthopnea', group: 'internal' },
  { id: 'headache', ar: 'صداع / زغللة', en: 'Headache / Blurring', group: 'internal' },
  { id: 'chest-pain', ar: 'ألم بالصدر', en: 'Chest Pain', group: 'internal' },
  { id: 'palpitations', ar: 'خفقان بالقلب', en: 'Palpitations', group: 'internal' },
  { id: 'fatigue', ar: 'إجهاد عام / همدان', en: 'Fatigue / Malaise', group: 'internal' },
  { id: 'polyuria-polydipsia', ar: 'عطش وكثرة تبول', en: 'Polyuria / Polydipsia', group: 'internal' },
  { id: 'nausea-anorexia', ar: 'غثيان / فقدان شهية', en: 'Nausea / Uremic GI', group: 'internal' },
  { id: 'abd-pain', ar: 'ألم بالبطن / قولون', en: 'Abdominal Pain', group: 'internal' },
  { id: 'fever', ar: 'سخونية / حمى', en: 'Fever', group: 'internal' },
];

export const QUICK_DIAGNOSIS_TEMPLATES: string[] = [
  'Chronic Kidney Disease (CKD)',
  'Diabetic Kidney Disease (DKD)',
  'Essential Hypertension (HTN)',
  'Type 2 Diabetes Mellitus (T2DM)',
  'Acute Kidney Injury (AKI)',
  'Urinary Tract Infection (UTI)',
  'Nephrolithiasis / Renal Stones',
  'Nephrotic Syndrome',
  'Anemia of CKD',
  'Hyperuricemia / Gout',
  'Fatty Liver Disease (NAFLD)',
  'Hyperkalemia',
  'Dyslipidemia',
  'GERD / Gastritis',
];

export const QUICK_RENAL_DIET_ADVICE: Array<{ id: string; ar: string; en: string }> = [
  { id: 'low-salt', ar: 'تقليل الملح (< 2 جم يومياً)', en: 'Low Salt Diet (<2g/day)' },
  { id: 'low-potassium', ar: 'تقليل البوتاسيوم (موز/برتقال/طماطم/بطاطس)', en: 'Low Potassium Diet' },
  { id: 'low-protein', ar: 'تنظيم البروتين (0.6-0.8 جم/كجم)', en: 'Controlled Protein Diet' },
  { id: 'low-phosphate', ar: 'تقليل الفوسفور والمشروبات الغازية', en: 'Low Phosphate Diet' },
  { id: 'avoid-nsaids', ar: 'منع المسكنات (NSAIDs) والصبغات نهائياً', en: 'Strictly Avoid NSAIDs & Contrast' },
  { id: 'fluid-restriction', ar: 'تحديد السوائل يومياً', en: 'Fluid Restriction' },
  { id: 'good-hydration', ar: 'شرب مياه بكثرة (2.5 - 3 لتر يومياً)', en: 'Good Hydration (2.5-3L/day)' },
  { id: 'bp-sugar-chart', ar: 'متابعة جدول ضغط وسكر منزلي', en: 'Home BP & Blood Sugar Log' },
];
