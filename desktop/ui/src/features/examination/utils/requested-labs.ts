import type {
  EntInvestigations,
  InvestigationItem,
  PrescriptionMedicine,
} from '../types/ent-examination.types';

export interface RequestedLabShortcut {
  id: string;
  label: string;
  value: string;
  hintAr: string;
  category:
    | 'renal'
    | 'urine'
    | 'hematology'
    | 'metabolic'
    | 'liver_coag'
    | 'endocrine_immune'
    | 'internal'
    | 'imaging';
}

export interface RequestedLabPanel {
  id: string;
  label: string;
  labs: string[];
}

export const CLINICAL_LAB_GROUPS: Array<{
  id: 'renal' | 'urine' | 'hematology' | 'metabolic' | 'liver_coag' | 'endocrine_immune';
  labelEn: string;
}> = [
  { id: 'renal', labelEn: 'Renal Function & Electrolytes' },
  { id: 'urine', labelEn: 'Urine Studies' },
  { id: 'hematology', labelEn: 'Hematology & Iron Studies' },
  { id: 'metabolic', labelEn: 'Diabetes & Lipid Profile' },
  { id: 'liver_coag', labelEn: 'Liver Function & Coagulation' },
  { id: 'endocrine_immune', labelEn: 'Endocrine, Bone & Immunology' },
];

/**
 * Standard, medically verified clinical laboratory tests (English clinical nomenclature)
 */
export const QUICK_REQUESTED_LAB_SHORTCUTS: RequestedLabShortcut[] = [
  // Renal Function & Electrolytes
  {
    id: 'kft',
    label: 'KFT (Creat / Urea)',
    value: 'Kidney Function Tests (Serum Creatinine, Blood Urea / BUN, eGFR)',
    hintAr: 'Kidney Function Tests',
    category: 'renal',
  },
  {
    id: 'creatinine',
    label: 'Serum Creatinine',
    value: 'Serum Creatinine',
    hintAr: 'Serum Creatinine',
    category: 'renal',
  },
  {
    id: 'electrolytes',
    label: 'Electrolytes (Na+, K+)',
    value: 'Serum Electrolytes (Na+, K+, Cl-)',
    hintAr: 'Serum Electrolytes',
    category: 'renal',
  },
  {
    id: 'ca-po4',
    label: 'Ca2+ & PO4',
    value: 'Serum Calcium (Total & Ionized) & Phosphorus (PO4)',
    hintAr: 'Calcium & Phosphorus',
    category: 'renal',
  },
  {
    id: 'magnesium',
    label: 'Serum Mg2+',
    value: 'Serum Magnesium (Mg2+)',
    hintAr: 'Serum Magnesium',
    category: 'renal',
  },
  {
    id: 'uric-acid',
    label: 'Serum Uric Acid',
    value: 'Serum Uric Acid',
    hintAr: 'Serum Uric Acid',
    category: 'renal',
  },
  {
    id: 'abg',
    label: 'ABG / Venous HCO3-',
    value: 'ABG / Venous Bicarbonate (HCO3-)',
    hintAr: 'Blood Gases & Bicarbonate',
    category: 'renal',
  },

  // Urine Studies
  {
    id: 'urine-analysis',
    label: 'Urine Analysis',
    value: 'Complete Urine Analysis',
    hintAr: 'Complete Urine Analysis',
    category: 'urine',
  },
  {
    id: 'urine-acr',
    label: 'Urine ACR',
    value: 'Urine Albumin-to-Creatinine Ratio (uACR)',
    hintAr: 'Urine ACR',
    category: 'urine',
  },
  {
    id: 'urine-cs',
    label: 'Urine C/S',
    value: 'Urine Culture & Sensitivity (C/S)',
    hintAr: 'Urine Culture & Sensitivity',
    category: 'urine',
  },
  {
    id: 'urine-24h',
    label: '24h Urinary Protein',
    value: '24-Hour Urinary Protein & Creatinine Clearance',
    hintAr: '24-Hour Urinary Protein',
    category: 'urine',
  },
  {
    id: 'urine-pcr',
    label: 'Urine PCR',
    value: 'Urine Protein-to-Creatinine Ratio (uPCR)',
    hintAr: 'Urine PCR',
    category: 'urine',
  },

  // Hematology & Iron Studies
  {
    id: 'cbc',
    label: 'CBC',
    value: 'Complete Blood Count (CBC)',
    hintAr: 'Complete Blood Count',
    category: 'hematology',
  },
  {
    id: 'iron',
    label: 'Iron Profile (Ferritin / TSAT)',
    value: 'Iron Studies (Serum Ferritin, Serum Iron, TIBC, TSAT)',
    hintAr: 'Iron Studies',
    category: 'hematology',
  },
  {
    id: 'retic',
    label: 'Reticulocyte Count',
    value: 'Reticulocyte Count',
    hintAr: 'Reticulocyte Count',
    category: 'hematology',
  },
  {
    id: 'vit-b12-folate',
    label: 'Vitamin B12 & Folate',
    value: 'Serum Vitamin B12 & Folic Acid',
    hintAr: 'Vitamin B12 & Folate',
    category: 'hematology',
  },

  // Diabetes & Lipid Profile
  {
    id: 'diabetes',
    label: 'HbA1c / FBS / 2h PPBS',
    value: 'HbA1c, Fasting Blood Sugar (FBS) & 2h PPBS',
    hintAr: 'Diabetes Profile',
    category: 'metabolic',
  },
  {
    id: 'lipids',
    label: 'Lipid Profile',
    value: 'Lipid Profile (Total Cholesterol, TG, HDL, LDL)',
    hintAr: 'Lipid Profile',
    category: 'metabolic',
  },

  // Liver Function & Coagulation
  {
    id: 'lft',
    label: 'LFTs & Albumin',
    value: 'Liver Function Tests (ALT, AST, ALP, Bilirubin, Serum Albumin)',
    hintAr: 'Liver Function Tests',
    category: 'liver_coag',
  },
  {
    id: 'coag',
    label: 'Coagulation (PT / PTT / INR)',
    value: 'Coagulation Profile (PT, PTT, INR)',
    hintAr: 'Coagulation Profile',
    category: 'liver_coag',
  },
  {
    id: 'viral',
    label: 'Viral Serology (HBV / HCV / HIV)',
    value: 'Viral Serology (HBsAg, Anti-HCV, HIV Ab)',
    hintAr: 'Viral Serology',
    category: 'liver_coag',
  },

  // Endocrine, Bone & Immunology
  {
    id: 'ckd-mbd',
    label: 'iPTH & 25-OH Vit D',
    value: 'Intact PTH (iPTH) & 25-OH Vitamin D',
    hintAr: 'CKD-MBD Markers',
    category: 'endocrine_immune',
  },
  {
    id: 'tsh',
    label: 'Thyroid (TSH / Free T4)',
    value: 'Thyroid Profile (TSH, Free T4)',
    hintAr: 'Thyroid Profile',
    category: 'endocrine_immune',
  },
  {
    id: 'crp-esr',
    label: 'CRP & ESR',
    value: 'Inflammatory Markers (CRP, ESR)',
    hintAr: 'CRP & ESR',
    category: 'endocrine_immune',
  },
  {
    id: 'autoimmune',
    label: 'ANA / Anti-dsDNA / C3 & C4',
    value: 'Autoimmune Panel (ANA, Anti-dsDNA, Complement C3 & C4)',
    hintAr: 'Autoimmune Panel',
    category: 'endocrine_immune',
  },
  {
    id: 'anca',
    label: 'p-ANCA / c-ANCA / Anti-GBM',
    value: 'Vasculitis Panel (c-ANCA, p-ANCA, Anti-GBM)',
    hintAr: 'Vasculitis Panel',
    category: 'endocrine_immune',
  },
  {
    id: 'spep',
    label: 'SPEP & Free Light Chains',
    value: 'Serum Protein Electrophoresis (SPEP) & Serum Free Light Chains',
    hintAr: 'Myeloma Screening',
    category: 'endocrine_immune',
  },
  {
    id: 'psa',
    label: 'Total & Free PSA',
    value: 'Prostate-Specific Antigen (Total & Free PSA)',
    hintAr: 'PSA',
    category: 'endocrine_immune',
  },
];

export const TOP_QUICK_LAB_IDS: string[] = [
  'cbc',
  'kft',
  'electrolytes',
  'urine-analysis',
  'urine-acr',
  'diabetes',
];

export const QUICK_REQUESTED_LAB_PANELS: RequestedLabPanel[] = [
  {
    id: 'panel-renal-routine',
    label: 'Basic Renal Panel',
    labs: [
      'Complete Blood Count (CBC)',
      'Kidney Function Tests (Serum Creatinine, Blood Urea / BUN, eGFR)',
      'Serum Electrolytes (Na+, K+, Cl-)',
      'Serum Uric Acid',
      'Complete Urine Analysis',
      'Urine Albumin-to-Creatinine Ratio (uACR)',
    ],
  },
  {
    id: 'panel-dm-htn',
    label: 'DM & HTN Panel',
    labs: [
      'HbA1c, Fasting Blood Sugar (FBS) & 2h PPBS',
      'Kidney Function Tests (Serum Creatinine, Blood Urea / BUN, eGFR)',
      'Urine Albumin-to-Creatinine Ratio (uACR)',
      'Lipid Profile (Total Cholesterol, TG, HDL, LDL)',
    ],
  },
  {
    id: 'panel-ckd-anemia-bone',
    label: 'CKD-MBD & Anemia Panel',
    labs: [
      'Complete Blood Count (CBC)',
      'Iron Studies (Serum Ferritin, Serum Iron, TIBC, TSAT)',
      'Serum Calcium (Total & Ionized) & Phosphorus (PO4)',
      'Intact PTH (iPTH) & 25-OH Vitamin D',
      'ABG / Venous Bicarbonate (HCO3-)',
    ],
  },
];

const CUSTOM_LAB_TESTS_KEY = 'clinic_custom_lab_tests_v1';
const BUILTIN_LAB_TEST_VALUES = QUICK_REQUESTED_LAB_SHORTCUTS.map((s) => s.value);

export function loadCustomLabTests(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_LAB_TESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((x) => String(x || '').trim().replace(/\s+/g, ' '))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function saveCustomLabTest(rawName: string): string[] {
  const clean = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return loadCustomLabTests();
  const key = normalizeLabName(clean);
  if (BUILTIN_LAB_TEST_VALUES.some((v) => normalizeLabName(v) === key)) {
    return loadCustomLabTests();
  }
  const existing = loadCustomLabTests();
  if (existing.some((v) => normalizeLabName(v) === key)) {
    return existing;
  }
  const next = [clean, ...existing];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_LAB_TESTS_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function removeCustomLabTest(rawName: string): string[] {
  const key = normalizeLabName(rawName);
  const next = loadCustomLabTests().filter((v) => normalizeLabName(v) !== key);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_LAB_TESTS_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export const RX_FRONT_PAGE_LIMIT = 8;
export const RX_BACK_PAGE_LIMIT = 12;

export function normalizeLabName(value?: string): string {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function createLabRowId(): string {
  return `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function parseLegacyNeedLines(investigations?: EntInvestigations): InvestigationItem[] {
  const raw = investigations?.need;
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((name, idx) => ({
      id: `n_legacy_${idx + 1}`,
      name,
      revealed: idx === 0 ? investigations?.needRevealed || '' : '',
    }));
}

/**
 * Returns the editable list for `Need` inputs (`EntPaperSheet`), falling back
 * cleanly to legacy `investigations.need` text or a single blank row.
 */
export function getEditableRequestedLabs(
  investigations?: EntInvestigations
): InvestigationItem[] {
  if (Array.isArray(investigations?.needList) && investigations.needList.length > 0) {
    return investigations.needList;
  }
  const legacy = parseLegacyNeedLines(investigations);
  if (legacy.length > 0) {
    return legacy;
  }
  return [
    {
      id: 'n1',
      name: '',
      revealed: investigations?.needRevealed || '',
    },
  ];
}

/**
 * Returns trimmed non-empty requested lab items (used across Rx editor, badges,
 * back-page printing, and exam sheet print mode).
 */
export function getNonEmptyRequestedLabs(
  investigations?: EntInvestigations
): InvestigationItem[] {
  const source =
    Array.isArray(investigations?.needList) && investigations.needList.length > 0
      ? investigations.needList
      : parseLegacyNeedLines(investigations);

  return source
    .map((item, idx) => ({
      ...item,
      id: item?.id || `need_${idx + 1}`,
      name: String(item?.name || '').trim(),
      revealed: item?.revealed || '',
    }))
    .filter((item) => item.name.length > 0);
}

/**
 * Updates `investigations.needList` and keeps `investigations.need` in sync so
 * deleting all items cannot resurrect a stale legacy string fallback.
 */
export function syncInvestigationsNeedList(
  prevInvestigations: EntInvestigations | undefined,
  nextList: InvestigationItem[]
): EntInvestigations {
  const normalizedList = nextList.map((item, idx) => ({
    ...item,
    id: item.id || `n_${idx + 1}_${Date.now()}`,
    name: item.name || '',
    revealed: item.revealed || '',
  }));

  const joinedNames = normalizedList
    .map((item) => item.name.trim())
    .filter(Boolean)
    .join('\n');

  return {
    ...(prevInvestigations || {}),
    needList: normalizedList,
    need: joinedNames,
  };
}

export function addRequestedLab(
  prevInvestigations: EntInvestigations | undefined,
  labName: string
): EntInvestigations {
  const trimmed = labName.trim();
  if (!trimmed) return prevInvestigations || {};

  const currentNonEmpty = getNonEmptyRequestedLabs(prevInvestigations);
  const targetKey = normalizeLabName(trimmed);
  if (currentNonEmpty.some((item) => normalizeLabName(item.name) === targetKey)) {
    return prevInvestigations || {};
  }

  return syncInvestigationsNeedList(prevInvestigations, [
    ...currentNonEmpty,
    { id: createLabRowId(), name: trimmed, revealed: '' },
  ]);
}

export function toggleRequestedLab(
  prevInvestigations: EntInvestigations | undefined,
  labName: string
): EntInvestigations {
  const trimmed = labName.trim();
  if (!trimmed) return prevInvestigations || {};

  const currentNonEmpty = getNonEmptyRequestedLabs(prevInvestigations);
  const targetKey = normalizeLabName(trimmed);
  const exists = currentNonEmpty.some((item) => normalizeLabName(item.name) === targetKey);

  if (exists) {
    const filtered = currentNonEmpty.filter((item) => normalizeLabName(item.name) !== targetKey);
    return syncInvestigationsNeedList(prevInvestigations, filtered);
  }

  return syncInvestigationsNeedList(prevInvestigations, [
    ...currentNonEmpty,
    { id: createLabRowId(), name: trimmed, revealed: '' },
  ]);
}

export function addRequestedLabPanel(
  prevInvestigations: EntInvestigations | undefined,
  labNames: string[]
): EntInvestigations {
  const currentNonEmpty = getNonEmptyRequestedLabs(prevInvestigations);
  const seen = new Set(currentNonEmpty.map((item) => normalizeLabName(item.name)));
  const additions: InvestigationItem[] = [];

  for (const raw of labNames) {
    const trimmed = raw.trim();
    const key = normalizeLabName(trimmed);
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    additions.push({ id: createLabRowId(), name: trimmed, revealed: '' });
  }

  if (additions.length === 0) {
    return prevInvestigations || {};
  }

  return syncInvestigationsNeedList(prevInvestigations, [...currentNonEmpty, ...additions]);
}

/**
 * Splits prescription items across front/back pages.
 * Whenever requested labs exist, guarantees at least a back page (index >= 1)
 * so requested labs are always printed on the back under any overflow drugs.
 */
export function splitPrescriptionPages(
  items: PrescriptionMedicine[],
  treatmentNotes?: string,
  requestedLabs?: Array<{ name?: string }> | number
): PrescriptionMedicine[][] {
  const hasLabs =
    typeof requestedLabs === 'number'
      ? requestedLabs > 0
      : Array.isArray(requestedLabs) &&
        requestedLabs.some((item) => Boolean(item?.name?.trim()));

  const pages: PrescriptionMedicine[][] = [];

  if (!items || items.length === 0) {
    pages.push([]);
  } else {
    pages.push(items.slice(0, RX_FRONT_PAGE_LIMIT));
    for (let i = RX_FRONT_PAGE_LIMIT; i < items.length; i += RX_BACK_PAGE_LIMIT) {
      pages.push(items.slice(i, i + RX_BACK_PAGE_LIMIT));
    }
    if (
      items.length === RX_FRONT_PAGE_LIMIT &&
      Boolean(treatmentNotes?.trim()) &&
      !hasLabs
    ) {
      pages.push([]);
    }
  }

  if (hasLabs && pages.length === 1) {
    pages.push([]);
  }

  return pages;
}

export function shouldShowNotesOnRxPage(
  itemsLength: number,
  pageIndex: number,
  totalPages: number
): boolean {
  const targetIndex =
    itemsLength >= RX_FRONT_PAGE_LIMIT && totalPages > 1 ? totalPages - 1 : 0;
  return pageIndex === targetIndex;
}

export function shouldShowRequestedLabsOnRxPage(
  requestedLabsCount: number,
  pageIndex: number,
  totalPages: number
): boolean {
  return requestedLabsCount > 0 && totalPages > 1 && pageIndex === totalPages - 1;
}
