import type { UrineCultureData } from '../types/ent-examination.types';

export interface UrineOrganismOption {
  value: string;
  shortLabel?: string;
  group: 'gram_negative' | 'gram_positive' | 'fungi' | 'standard_finding';
  hintAr: string;
  hintEn?: string;
}

export interface UrineColonyCountOption {
  value: string;
  hintAr: string;
  hintEn?: string;
}

export interface UrineAntibioticOption {
  value: string;
  group:
    | 'urinary_first_line'
    | 'penicillins'
    | 'cephalosporins'
    | 'fluoroquinolones'
    | 'aminoglycosides'
    | 'carbapenems_reserve'
    | 'gram_positive_other';
}

export const URINE_ORGANISM_GROUPS: Array<{
  id: UrineOrganismOption['group'];
  labelAr: string;
  labelEn: string;
}> = [
  {
    id: 'gram_negative',
    labelAr: 'العصيات سالبة الجرام (الأكثر شيوعاً)',
    labelEn: 'Gram-Negative Bacilli',
  },
  {
    id: 'gram_positive',
    labelAr: 'المكورات والعصيات موجبة الجرام',
    labelEn: 'Gram-Positive Cocci & Bacilli',
  },
  {
    id: 'fungi',
    labelAr: 'الفطريات والخمائر',
    labelEn: 'Fungi / Yeasts',
  },
  {
    id: 'standard_finding',
    labelAr: 'نتائج معملية قياسية أخرى',
    labelEn: 'Standard Lab Findings',
  },
];

/**
 * قائمة البكتيريا والكائنات الدقيقة الحقيقية المعتمدة طبياً في مزارع البول (CDC / ASM / CLSI)
 */
export const URINE_CULTURE_ORGANISMS: UrineOrganismOption[] = [
  // 1. Gram-Negative Bacilli (الأكثر شيوعاً في التهابات المسالك البولية)
  {
    value: 'Escherichia coli (E. coli)',
    shortLabel: 'E. coli',
    group: 'gram_negative',
    hintAr: 'الأكثر شيوعاً (~75–90% من عدوى المسالك البولية)',
  },
  {
    value: 'Klebsiella pneumoniae',
    shortLabel: 'K. pneumoniae',
    group: 'gram_negative',
    hintAr: 'شائعة خاصة لمرضى السكري والعدوى المعقدة',
  },
  {
    value: 'Klebsiella oxytoca',
    group: 'gram_negative',
    hintAr: 'عصية سالبة الجرام من عائلة Enterobacterales',
  },
  {
    value: 'Proteus mirabilis',
    shortLabel: 'P. mirabilis',
    group: 'gram_negative',
    hintAr: 'مرتبطة بالبول القلوي وحصوات الكلى (Struvite)',
  },
  {
    value: 'Proteus vulgaris',
    group: 'gram_negative',
    hintAr: 'بكتيريا منتجة لإنزيم اليورياز',
  },
  {
    value: 'Pseudomonas aeruginosa',
    shortLabel: 'P. aeruginosa',
    group: 'gram_negative',
    hintAr: 'مرتبطة بالقسطرة البولية والعدوى المعقدة والمستشفيات',
  },
  {
    value: 'Enterobacter cloacae',
    group: 'gram_negative',
    hintAr: 'عصية سالبة الجرام (Enterobacterales)',
  },
  {
    value: 'Klebsiella aerogenes (Enterobacter aerogenes)',
    group: 'gram_negative',
    hintAr: 'عصية سالبة الجرام (Enterobacterales)',
  },
  {
    value: 'Citrobacter freundii',
    group: 'gram_negative',
    hintAr: 'عصية سالبة الجرام (Enterobacterales)',
  },
  {
    value: 'Citrobacter koseri',
    group: 'gram_negative',
    hintAr: 'عصية سالبة الجرام (Enterobacterales)',
  },
  {
    value: 'Serratia marcescens',
    group: 'gram_negative',
    hintAr: 'شائعة مع القسطرة وعدوى المستشفيات',
  },
  {
    value: 'Morganella morganii',
    group: 'gram_negative',
    hintAr: 'منتجة لليورياز، قد تظهر مع القسطرة البولية',
  },
  {
    value: 'Providencia stuartii',
    group: 'gram_negative',
    hintAr: 'مرتبطة بالقسطرة البولية طويلة المدى',
  },
  {
    value: 'Acinetobacter baumannii',
    group: 'gram_negative',
    hintAr: 'عدوى المستشفيات وغالباً متعددة المقاومة للمضادات',
  },

  // 2. Gram-Positive Cocci & Bacilli
  {
    value: 'Staphylococcus saprophyticus',
    shortLabel: 'S. saprophyticus',
    group: 'gram_positive',
    hintAr: 'شائعة في التهاب المثانة الحاد لدى الشابات',
  },
  {
    value: 'Enterococcus faecalis',
    shortLabel: 'E. faecalis',
    group: 'gram_positive',
    hintAr: 'شائعة مع القسطرة والتدخلات البولية',
  },
  {
    value: 'Enterococcus faecium',
    group: 'gram_positive',
    hintAr: 'مكورة موجبة الجرام (قد تكون مقاومة للفانكوميسين VRE)',
  },
  {
    value: 'Streptococcus agalactiae (Group B Streptococcus / GBS)',
    shortLabel: 'GBS (S. agalactiae)',
    group: 'gram_positive',
    hintAr: 'مهمة إكلينيكياً خاصة لدى الحوامل وكبار السن',
  },
  {
    value: 'Staphylococcus aureus',
    shortLabel: 'S. aureus',
    group: 'gram_positive',
    hintAr: 'تستدعي استبعاد وجود قسطرة أو بؤرة عدوى بالدم',
  },
  {
    value: 'Staphylococcus epidermidis',
    group: 'gram_positive',
    hintAr: 'مكورة عنقودية سالبة الكواجيوليز (قد ترتبط بالقسطرة)',
  },
  {
    value: 'Aerococcus urinae',
    group: 'gram_positive',
    hintAr: 'مكورة موجبة الجرام تُلاحظ خاصة في كبار السن',
  },
  {
    value: 'Corynebacterium urealyticum',
    group: 'gram_positive',
    hintAr: 'منتجة لليورياز ومرتبطة بالتهاب المثانة القلوي المتكلس',
  },

  // 3. Fungi / Yeasts
  {
    value: 'Candida albicans',
    shortLabel: 'Candida albicans',
    group: 'fungi',
    hintAr: 'فطر/خميرة شائعة مع السكري أو القسطرة أو بعد المضادات الحيوية',
  },
  {
    value: 'Candida glabrata',
    group: 'fungi',
    hintAr: 'خميرة بولية (قد تكون أقل حساسية للفلوكونازول)',
  },
  {
    value: 'Candida tropicalis',
    group: 'fungi',
    hintAr: 'خميرة قد تُعزل في مزارع البول',
  },

  // 4. Standard Microbiology Lab Findings
  {
    value: 'Mixed urogenital flora (Possible contamination)',
    shortLabel: 'Mixed flora',
    group: 'standard_finding',
    hintAr: 'نمو مختلط (احتمال تلوث عينة — يُنصح بإعادة المزرعة)',
  },
];

export const TOP_URINE_ORGANISM_VALUES: string[] = [
  'Escherichia coli (E. coli)',
  'Klebsiella pneumoniae',
  'Proteus mirabilis',
  'Pseudomonas aeruginosa',
  'Staphylococcus saprophyticus',
];

/**
 * القيم القياسية لكمية المستعمرات البكتيرية (Colony Count — CFU/mL) حسب CLSI
 */
export const URINE_COLONY_COUNT_OPTIONS: UrineColonyCountOption[] = [
  {
    value: '> 100,000 CFU/mL (> 10⁵)',
    hintAr: 'نمو كثيف ذو دلالة إكلينيكية مؤكدة',
  },
  {
    value: '50,000 - 100,000 CFU/mL',
    hintAr: 'نمو مرتفع',
  },
  {
    value: '10,000 - 50,000 CFU/mL (10⁴)',
    hintAr: 'نمو متوسط (يُقيّم حسب الأعراض)',
  },
  {
    value: '1,000 - 10,000 CFU/mL (10³ - 10⁴)',
    hintAr: 'نمو منخفض (معتبر مع الأعراض أو القسطرة)',
  },
  {
    value: '< 10,000 CFU/mL (< 10⁴)',
    hintAr: 'نمو قليل',
  },
  {
    value: '< 1,000 CFU/mL (< 10³)',
    hintAr: 'نمو ضئيل جداً',
  },
  {
    value: 'Heavy growth',
    hintAr: 'نمو كثيف (صيغة وصفية)',
  },
  {
    value: 'Moderate growth',
    hintAr: 'نمو متوسط (صيغة وصفية)',
  },
  {
    value: 'Scanty growth',
    hintAr: 'نمو قليل (صيغة وصفية)',
  },
];

export const URINE_ANTIBIOTIC_GROUPS: Array<{
  id: UrineAntibioticOption['group'];
  labelAr: string;
  labelEn: string;
}> = [
  {
    id: 'urinary_first_line',
    labelAr: 'الخط الأول للمسالك البولية',
    labelEn: 'Urinary First-Line Agents',
  },
  {
    id: 'penicillins',
    labelAr: 'البنسلينات ومثبطات بيتا لاكتاماز',
    labelEn: 'Penicillins & Combinations',
  },
  {
    id: 'cephalosporins',
    labelAr: 'السيفالوسبورينات',
    labelEn: 'Cephalosporins',
  },
  {
    id: 'fluoroquinolones',
    labelAr: 'الفلوروكينولونات',
    labelEn: 'Fluoroquinolones',
  },
  {
    id: 'aminoglycosides',
    labelAr: 'الأمينوجليكوزيدات',
    labelEn: 'Aminoglycosides',
  },
  {
    id: 'carbapenems_reserve',
    labelAr: 'الكاربابينيم والمضادات الاحتياطية',
    labelEn: 'Carbapenems & Reserve',
  },
  {
    id: 'gram_positive_other',
    labelAr: 'مضادات موجبات الجرام والتتراسيكلين',
    labelEn: 'Gram-Positive & Tetracyclines',
  },
];

/**
 * قائمة المضادات الحيوية الحقيقية لاختبار الحساسية في مزرعة البول (CLSI M100)
 */
export const URINE_CULTURE_ANTIBIOTICS: UrineAntibioticOption[] = [
  // Urinary First-Line
  { value: 'Nitrofurantoin', group: 'urinary_first_line' },
  { value: 'Fosfomycin', group: 'urinary_first_line' },
  { value: 'Trimethoprim-Sulfamethoxazole (TMP-SMX)', group: 'urinary_first_line' },

  // Penicillins & Beta-Lactamase Inhibitor Combinations
  { value: 'Amoxicillin-Clavulanate', group: 'penicillins' },
  { value: 'Ampicillin', group: 'penicillins' },
  { value: 'Ampicillin-Sulbactam', group: 'penicillins' },
  { value: 'Piperacillin-Tazobactam', group: 'penicillins' },

  // Cephalosporins
  { value: 'Cefazolin', group: 'cephalosporins' },
  { value: 'Cefalexin', group: 'cephalosporins' },
  { value: 'Cefuroxime', group: 'cephalosporins' },
  { value: 'Cefixime', group: 'cephalosporins' },
  { value: 'Cefdinir', group: 'cephalosporins' },
  { value: 'Ceftriaxone', group: 'cephalosporins' },
  { value: 'Cefotaxime', group: 'cephalosporins' },
  { value: 'Ceftazidime', group: 'cephalosporins' },
  { value: 'Cefepime', group: 'cephalosporins' },

  // Fluoroquinolones
  { value: 'Ciprofloxacin', group: 'fluoroquinolones' },
  { value: 'Levofloxacin', group: 'fluoroquinolones' },
  { value: 'Norfloxacin', group: 'fluoroquinolones' },
  { value: 'Ofloxacin', group: 'fluoroquinolones' },

  // Aminoglycosides
  { value: 'Amikacin', group: 'aminoglycosides' },
  { value: 'Gentamicin', group: 'aminoglycosides' },
  { value: 'Tobramycin', group: 'aminoglycosides' },

  // Carbapenems & Reserve
  { value: 'Meropenem', group: 'carbapenems_reserve' },
  { value: 'Imipenem', group: 'carbapenems_reserve' },
  { value: 'Ertapenem', group: 'carbapenems_reserve' },
  { value: 'Aztreonam', group: 'carbapenems_reserve' },
  { value: 'Colistin', group: 'carbapenems_reserve' },

  // Gram-Positive & Tetracyclines
  { value: 'Doxycycline', group: 'gram_positive_other' },
  { value: 'Vancomycin', group: 'gram_positive_other' },
  { value: 'Linezolid', group: 'gram_positive_other' },
  { value: 'Teicoplanin', group: 'gram_positive_other' },
  { value: 'Cefoxitin', group: 'gram_positive_other' },
];

export const TOP_URINE_ANTIBIOTIC_VALUES: string[] = [
  'Nitrofurantoin',
  'Fosfomycin',
  'Ciprofloxacin',
  'Ceftriaxone',
  'Amoxicillin-Clavulanate',
  'Amikacin',
];

const CUSTOM_ORGANISMS_KEY = 'clinic_urine_culture_custom_organisms_v1';
const CUSTOM_COLONIES_KEY = 'clinic_urine_culture_custom_colonies_v1';
const CUSTOM_ANTIBIOTICS_KEY = 'clinic_urine_culture_custom_antibiotics_v1';

function normalizeItem(raw: string): string {
  return String(raw || '').trim().replace(/\s+/g, ' ');
}

function readCustomList(storageKey: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((x) => normalizeItem(String(x))).filter(Boolean);
  } catch {
    return [];
  }
}

function writeCustomList(storageKey: string, items: string[]): string[] {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {}
  }
  return items;
}

function addCustomItem(storageKey: string, builtInValues: string[], rawValue: string): string[] {
  const clean = normalizeItem(rawValue);
  if (!clean) return readCustomList(storageKey);
  const lower = clean.toLowerCase();
  if (builtInValues.some((v) => v.toLowerCase() === lower)) {
    return readCustomList(storageKey);
  }
  const existing = readCustomList(storageKey);
  if (existing.some((v) => v.toLowerCase() === lower)) {
    return existing;
  }
  return writeCustomList(storageKey, [clean, ...existing]);
}

function deleteCustomItem(storageKey: string, rawValue: string): string[] {
  const lower = normalizeItem(rawValue).toLowerCase();
  const next = readCustomList(storageKey).filter((v) => v.toLowerCase() !== lower);
  return writeCustomList(storageKey, next);
}

const BUILTIN_ORGANISM_VALUES = URINE_CULTURE_ORGANISMS.map((o) => o.value);
const BUILTIN_COLONY_VALUES = URINE_COLONY_COUNT_OPTIONS.map((o) => o.value);
const BUILTIN_ANTIBIOTIC_VALUES = URINE_CULTURE_ANTIBIOTICS.map((a) => a.value);

export function loadCustomUrineOrganisms(): string[] {
  return readCustomList(CUSTOM_ORGANISMS_KEY);
}

export function saveCustomUrineOrganism(value: string): string[] {
  return addCustomItem(CUSTOM_ORGANISMS_KEY, BUILTIN_ORGANISM_VALUES, value);
}

export function removeCustomUrineOrganism(value: string): string[] {
  return deleteCustomItem(CUSTOM_ORGANISMS_KEY, value);
}

export function loadCustomUrineColonies(): string[] {
  return readCustomList(CUSTOM_COLONIES_KEY);
}

export function saveCustomUrineColony(value: string): string[] {
  return addCustomItem(CUSTOM_COLONIES_KEY, BUILTIN_COLONY_VALUES, value);
}

export function removeCustomUrineColony(value: string): string[] {
  return deleteCustomItem(CUSTOM_COLONIES_KEY, value);
}

export function loadCustomUrineAntibiotics(): string[] {
  return readCustomList(CUSTOM_ANTIBIOTICS_KEY);
}

export function saveCustomUrineAntibiotic(value: string): string[] {
  return addCustomItem(CUSTOM_ANTIBIOTICS_KEY, BUILTIN_ANTIBIOTIC_VALUES, value);
}

export function removeCustomUrineAntibiotic(value: string): string[] {
  return deleteCustomItem(CUSTOM_ANTIBIOTICS_KEY, value);
}

export function hasNonEmptyUrineCulture(uc?: UrineCultureData | null): boolean {
  if (!uc || typeof uc !== 'object') return false;
  if (uc.result === 'negative' || uc.result === 'positive') return true;
  if (String(uc.organism || '').trim()) return true;
  if (String(uc.colonyCount || '').trim()) return true;
  if (String(uc.notes || '').trim()) return true;
  if (
    Array.isArray(uc.sensitivities) &&
    uc.sensitivities.some((s) => String(s?.antibiotic || '').trim().length > 0)
  ) {
    return true;
  }
  return false;
}

export function formatUrineCultureSummary(uc?: UrineCultureData | null): string {
  if (!hasNonEmptyUrineCulture(uc) || !uc) return '';
  const dateTag = uc.testDate ? ` (${uc.testDate})` : '';
  if (uc.result === 'negative') {
    return `No Growth (Negative)${dateTag}`;
  }
  const parts: string[] = [];
  const head = uc.organism?.trim() || 'Growth (+ve)';
  parts.push(`${head}${uc.colonyCount?.trim() ? ` [${uc.colonyCount.trim()}]` : ''}${dateTag}`);

  const sens = Array.isArray(uc.sensitivities)
    ? uc.sensitivities.filter((s) => s.antibiotic?.trim())
    : [];
  const sList = sens.filter((s) => s.status === 'S').map((s) => s.antibiotic.trim());
  const iList = sens.filter((s) => s.status === 'I').map((s) => s.antibiotic.trim());
  const rList = sens.filter((s) => s.status === 'R').map((s) => s.antibiotic.trim());

  if (sList.length > 0) parts.push(`S: ${sList.join(', ')}`);
  if (iList.length > 0) parts.push(`I: ${iList.join(', ')}`);
  if (rList.length > 0) parts.push(`R: ${rList.join(', ')}`);
  if (uc.notes?.trim()) parts.push(uc.notes.trim());

  return parts.join(' · ');
}
