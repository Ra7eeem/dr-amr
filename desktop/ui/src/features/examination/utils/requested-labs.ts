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
  category: 'renal' | 'internal' | 'imaging';
}

export interface RequestedLabPanel {
  id: string;
  label: string;
  labs: string[];
}

export const QUICK_REQUESTED_LAB_SHORTCUTS: RequestedLabShortcut[] = [
  {
    id: 'kft',
    label: 'Creatinine & Urea',
    value: 'S. Creatinine & Urea (BUN)',
    hintAr: 'وظائف كلى (كرياتينين وبولينا)',
    category: 'renal',
  },
  {
    id: 'electrolytes',
    label: 'Electrolytes (Na, K, Ca, PO4)',
    value: 'Serum Electrolytes (Na, K, Ca, PO4)',
    hintAr: 'أملاح ومعادن الدم',
    category: 'renal',
  },
  {
    id: 'uric-acid',
    label: 'Uric Acid',
    value: 'S. Uric Acid',
    hintAr: 'حمض البوليك (النقرس)',
    category: 'renal',
  },
  {
    id: 'urine-analysis',
    label: 'Urine Analysis',
    value: 'Urine Analysis',
    hintAr: 'تحليل بول كامل',
    category: 'renal',
  },
  {
    id: 'urine-acr',
    label: 'Urine ACR',
    value: 'Urine ACR (Albumin/Creatinine Ratio)',
    hintAr: 'نسبة الزلال في البول',
    category: 'renal',
  },
  {
    id: 'urine-cs',
    label: 'Urine C/S',
    value: 'Urine Culture & Sensitivity (C/S)',
    hintAr: 'مزرعة بول وحساسية',
    category: 'renal',
  },
  {
    id: 'urine-24h',
    label: '24h Urinary Protein',
    value: '24-Hour Urinary Protein & Creatinine Clearance',
    hintAr: 'زلال البول ٢٤ ساعة وتصفية الكرياتينين',
    category: 'renal',
  },
  {
    id: 'cbc',
    label: 'CBC',
    value: 'CBC',
    hintAr: 'صورة دم كاملة',
    category: 'internal',
  },
  {
    id: 'diabetes',
    label: 'HbA1c + FBS & PPBS',
    value: 'HbA1c, FBS & 2h PPBS',
    hintAr: 'السكر التراكمي والصائم والفاطر',
    category: 'internal',
  },
  {
    id: 'lipids',
    label: 'Lipid Profile',
    value: 'Lipid Profile (Cholesterol, TG, HDL, LDL)',
    hintAr: 'دهون الدم الكاملة',
    category: 'internal',
  },
  {
    id: 'lft',
    label: 'LFTs + S. Albumin',
    value: 'Liver Function Tests (ALT, AST, Bilirubin, S. Albumin)',
    hintAr: 'وظائف كبد وألبيومين',
    category: 'internal',
  },
  {
    id: 'iron',
    label: 'Ferritin + Iron + TSAT',
    value: 'Iron Profile (Serum Ferritin, S. Iron, TIBC & TSAT)',
    hintAr: 'مخزون الحديد والأنيميا',
    category: 'renal',
  },
  {
    id: 'ckd-mbd',
    label: 'iPTH + Vit D',
    value: 'iPTH & Vitamin D (25-OH)',
    hintAr: 'هرمون الجاردرقية وفيتامين د',
    category: 'renal',
  },
  {
    id: 'abg',
    label: 'ABG / HCO3',
    value: 'ABG / Venous HCO3',
    hintAr: 'غازات وحموضة الدم',
    category: 'renal',
  },
  {
    id: 'tsh',
    label: 'TSH & Free T4',
    value: 'TSH & Free T4',
    hintAr: 'وظائف الغدة الدرقية',
    category: 'internal',
  },
  {
    id: 'autoimmune',
    label: 'ANA, Anti-dsDNA, C3 & C4',
    value: 'ANA, Anti-dsDNA, C3 & C4',
    hintAr: 'تحاليل مناعية للكلى (الذئبة)',
    category: 'renal',
  },
  {
    id: 'viral',
    label: 'HBsAg, HCV Ab, HIV',
    value: 'Viral Markers (HBsAg, HCV Ab, HIV)',
    hintAr: 'دلالات الفيروسات الكبدية',
    category: 'internal',
  },
  {
    id: 'crp-esr',
    label: 'CRP & ESR',
    value: 'CRP & ESR',
    hintAr: 'دلالات الالتهاب وسرعة الترسيب',
    category: 'internal',
  },
  {
    id: 'renal-us',
    label: 'Renal & Pelvi-Abd US + PVR',
    value: 'Pelvi-Abdominal & Renal Ultrasound + PVR',
    hintAr: 'سونار بطن وحوض وكلى وبول متبقي',
    category: 'imaging',
  },
  {
    id: 'renal-doppler',
    label: 'Renal Duplex Doppler',
    value: 'Renal Artery Duplex Doppler Ultrasound',
    hintAr: 'دوبلكس شرايين الكلى',
    category: 'imaging',
  },
  {
    id: 'ecg-echo',
    label: 'ECG & Echo',
    value: 'ECG & Echocardiography',
    hintAr: 'رسم قلب وإيكو على القلب',
    category: 'imaging',
  },
];

export const QUICK_REQUESTED_LAB_PANELS: RequestedLabPanel[] = [
  {
    id: 'panel-renal-routine',
    label: 'باقة متابعة الكلى الأساسية',
    labs: [
      'CBC',
      'S. Creatinine & Urea (BUN)',
      'Serum Electrolytes (Na, K, Ca, PO4)',
      'S. Uric Acid',
      'Urine Analysis',
      'Urine ACR (Albumin/Creatinine Ratio)',
    ],
  },
  {
    id: 'panel-dm-htn',
    label: 'باقة السكري والضغط',
    labs: [
      'HbA1c, FBS & 2h PPBS',
      'S. Creatinine & Urea (BUN)',
      'Urine ACR (Albumin/Creatinine Ratio)',
      'Lipid Profile (Cholesterol, TG, HDL, LDL)',
    ],
  },
  {
    id: 'panel-ckd-anemia-bone',
    label: 'باقة أنيميا وعظام الكلى (CKD-MBD)',
    labs: [
      'CBC',
      'Iron Profile (Serum Ferritin, S. Iron, TIBC & TSAT)',
      'Serum Electrolytes (Na, K, Ca, PO4)',
      'iPTH & Vitamin D (25-OH)',
      'ABG / Venous HCO3',
    ],
  },
];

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
