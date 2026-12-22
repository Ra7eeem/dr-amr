/**
 * أدوات مساعدة لتوحيد النصوص العربية والإنجليزية وترتيب نتائج البحث حسب الدقة.
 * لا يفرّق بين الأحرف الكبيرة والصغيرة (c === C)، ويوحّد الهمزات والتاء المربوطة،
 * كما يوحّد المسافات قبل وحدات التركيز (مثل 500mg و 500 mg).
 */

export function normalizeSearchText(text?: string | null): string {
  if (!text) return '';
  return text
    .toString()
    .trim()
    .toLowerCase()
    // إزالة التشكيل العربي
    .replace(/[\u064B-\u065F\u0670]/g, '')
    // توحيد الألف والهمزات
    .replace(/[أإآ]/g, 'ا')
    // توحيد التاء المربوطة والهاء
    .replace(/ة/g, 'ه')
    // توحيد الألف المقصورة والياء
    .replace(/ى/g, 'ي')
    // توحيد المسافات بين الأرقام ووحدات التركيز (500 mg === 500mg)
    .replace(/(\d)\s+(mg|gm|g|ml|mcg|iu|%)\b/gi, '$1$2')
    // توحيد المسافات
    .replace(/\s+/g, ' ');
}

export function tokenizeSearchQuery(query?: string | null): string[] {
  const norm = normalizeSearchText(query);
  if (!norm) return [];
  return norm.split(' ').filter(Boolean);
}

/**
 * حساب درجة تطابق دواء مع عبارة بحث.
 * يعيد -1 إذا لم تتطابق جميع كلمات البحث، أو رقم >= 0 يمثل قوة التطابق.
 */
export function scoreDrugMatch(
  drug: {
    name?: string;
    drugName?: string;
    form?: string;
    concentration?: string;
    dose?: string;
    instructions?: string;
    usageCount?: number;
  },
  rawQuery: string
): number {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) return 0;

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return 0;

  const name = normalizeSearchText(drug.drugName || drug.name || '');
  const concentration = normalizeSearchText(drug.concentration || '');
  const form = normalizeSearchText(drug.form || '');
  const dose = normalizeSearchText(drug.dose || '');
  const instructions = normalizeSearchText(drug.instructions || '');
  const combined = `${name} ${concentration} ${form} ${dose} ${instructions}`.trim();

  // يجب أن تتطابق كل كلمات البحث في بيانات الدواء
  for (const token of tokens) {
    if (!combined.includes(token)) {
      return -1;
    }
  }

  let score = 0;

  // 1. تطابق تام مع اسم الدواء
  if (name === normQuery) {
    score += 1000;
  } else if (name.startsWith(normQuery)) {
    // اسم الدواء يبدأ بعبارة البحث كاملة
    score += 600;
  } else if (name.includes(normQuery)) {
    score += 300;
  }

  // 2. تقييم كل كلمة على حدة
  const nameWords = name.split(/[\s\-_/().]+/).filter(Boolean);
  for (const token of tokens) {
    if (nameWords.some((w) => w === token)) {
      score += 250;
    } else if (nameWords.some((w) => w.startsWith(token))) {
      score += 180;
    } else if (name.includes(token)) {
      score += 90;
    } else if (concentration.includes(token)) {
      score += 50;
    } else if (form.includes(token)) {
      score += 35;
    } else if (dose.includes(token) || instructions.includes(token)) {
      score += 15;
    }
  }

  // ترجيح بسيط لعدد مرات الاستخدام عند تساوي قوة التطابق
  score += Math.min(drug.usageCount || 0, 50) * 0.1;

  return score;
}

export function filterAndRankDrugs<
  T extends {
    name?: string;
    drugName?: string;
    form?: string;
    concentration?: string;
    dose?: string;
    instructions?: string;
    usageCount?: number;
  }
>(drugs: T[], rawQuery: string): T[] {
  if (!rawQuery.trim()) return drugs;

  const scored: Array<{ item: T; score: number }> = [];
  for (const item of drugs) {
    const score = scoreDrugMatch(item, rawQuery);
    if (score >= 0) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const usageDiff = (b.item.usageCount || 0) - (a.item.usageCount || 0);
    if (usageDiff !== 0) return usageDiff;
    const nameA = (a.item.drugName || a.item.name || '').toLowerCase();
    const nameB = (b.item.drugName || b.item.name || '').toLowerCase();
    return nameA.localeCompare(nameB);
  });

  return scored.map((s) => s.item);
}

/**
 * فلترة وترتيب عامة لأي قائمة عناصر عبر حقول نصية محددة (مثال: الأشكال الدوائية أو التحليلات).
 */
export function filterAndRankByFields<T>(
  items: T[],
  rawQuery: string,
  getFields: (item: T) => Array<string | undefined | null>
): T[] {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) return items;

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return items;

  const scored: Array<{ item: T; score: number }> = [];

  for (const item of items) {
    const fields = getFields(item).map((f) => normalizeSearchText(f));
    const primary = fields[0] || '';
    const combined = fields.filter(Boolean).join(' ');

    if (!tokens.every((tok) => combined.includes(tok))) {
      continue;
    }

    let score = 0;
    if (primary === normQuery) score += 1000;
    else if (primary.startsWith(normQuery)) score += 600;
    else if (primary.includes(normQuery)) score += 300;

    const primaryWords = primary.split(/[\s\-_/().]+/).filter(Boolean);
    for (const tok of tokens) {
      if (primaryWords.some((w) => w === tok)) score += 200;
      else if (primaryWords.some((w) => w.startsWith(tok))) score += 130;
      else if (primary.includes(tok)) score += 60;
      else score += 20;
    }

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}

/**
 * فلترة وترتيب الملاحظات والإرشادات المحفوظة حسب قوة التطابق وعدد مرات الاستخدام.
 */
export function filterAndRankClinicNotes<
  T extends { text: string; usageCount?: number }
>(notes: T[], rawQuery: string): T[] {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) return notes;

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return notes;

  const scored: Array<{ item: T; score: number }> = [];

  for (const item of notes) {
    const primary = normalizeSearchText(item.text);
    if (!tokens.every((tok) => primary.includes(tok))) {
      continue;
    }

    let score = 0;
    if (primary === normQuery) score += 1000;
    else if (primary.startsWith(normQuery)) score += 600;
    else if (primary.includes(normQuery)) score += 300;

    const words = primary.split(/[\s\-_/().،,]+/).filter(Boolean);
    for (const tok of tokens) {
      if (words.some((w) => w === tok)) score += 200;
      else if (words.some((w) => w.startsWith(tok))) score += 130;
      else score += 60;
    }

    score += Math.min(item.usageCount || 0, 50) * 0.1;
    scored.push({ item, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.item.usageCount || 0) - (a.item.usageCount || 0);
  });

  return scored.map((s) => s.item);
}

/**
 * مزامنة تحديثات الأدوية وأنواعها وإرشادات المرضى عبر جميع نوافذ Electron المفتوحة في نفس الوقت
 */
export function emitClinicSyncEvent(topic: 'drugs' | 'drug-forms' | 'notes') {
  if (typeof window === 'undefined') return;
  const eventName =
    topic === 'drugs'
      ? 'clinic:drugs-updated'
      : topic === 'drug-forms'
      ? 'clinic:drug-forms-updated'
      : 'clinic:notes-updated';
  window.dispatchEvent(new CustomEvent(eventName));
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('clinic-drugs-sync');
      ch.postMessage({ topic, ts: Date.now() });
      ch.close();
    }
  } catch {}
}

export function subscribeClinicSyncEvent(
  onDrugsUpdated: () => void,
  onFormsUpdated: () => void,
  onNotesUpdated?: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('clinic:drugs-updated', onDrugsUpdated);
  window.addEventListener('clinic:drug-forms-updated', onFormsUpdated);
  if (onNotesUpdated) {
    window.addEventListener('clinic:notes-updated', onNotesUpdated);
  }

  let ch: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel('clinic-drugs-sync');
      ch.onmessage = (ev) => {
        if (ev?.data?.topic === 'drugs') onDrugsUpdated();
        else if (ev?.data?.topic === 'drug-forms') onFormsUpdated();
        else if (ev?.data?.topic === 'notes' && onNotesUpdated) onNotesUpdated();
      };
    }
  } catch {}

  return () => {
    window.removeEventListener('clinic:drugs-updated', onDrugsUpdated);
    window.removeEventListener('clinic:drug-forms-updated', onFormsUpdated);
    if (onNotesUpdated) {
      window.removeEventListener('clinic:notes-updated', onNotesUpdated);
    }
    if (ch) {
      try {
        ch.close();
      } catch {}
    }
  };
}

