import { emitClinicSyncEvent, normalizeSearchText } from '@/shared/utils/search.utils';

export interface SavedClinicNoteItem {
  id?: string;
  text: string;
  usageCount?: number;
}

export const DEFAULT_CLINIC_NOTES: string[] = [
  'الامتناع التام عن المسكنات (مثل الفولتارين والكتافلام والبروفين) والأدوية مجهولة المصدر حفاظاً على الكلى',
  'تقليل ملح الطعام والابتعاد عن المخللات والأطعمة المملحة واللحوم المصنعة (< 2 جم صوديوم يومياً)',
  'تجنب الأطعمة الغنية بالبوتاسيوم (الموز، البرتقال، الطماطم المركزة، البطاطس، المانجو، التمر) والمشروبات الغازية الداكنة',
  'الإكثار من شرب المياه النظيفة (2.5 - 3 لتر يومياً) — ما لم يوصِ الطبيب بتحديد السوائل',
  'تجنب صبغات الأشعة المقطعية أو القسطرة قبل استشارة طبيب الكلى',
  'قياس ضغط الدم وتسجيله يومياً في جدول منتظم (صباحاً ومساءً) وإحضاره في المتابعة',
  'متابعة قياس السكر (صائم وبعد الأكل بساعتين) وتسجيل القراءات بانتظام',
  'مطلوب تحاليل وظائف كلى وأملاح: S. Creatinine, Urea, eGFR, Na, K, Ca, PO4, Uric Acid',
  'مطلوب تحليل بول كامل ونسبة الزلال بالبول: Urine Analysis + Urine ACR',
  'مطلوب تحاليل باطنة شاملة: CBC, Ferritin, TSAT, HbA1c, FBS/PPBS, Lipid Profile',
  'مطلوب تحاليل الكبد والغدد: ALT, AST, Serum Albumin, Bilirubin, PTH, Vitamin D',
  'مطلوب سونار على البطن والحوض والكليتين مع قياس البول المتبقي (Abdominopelvic & Renal US + PVR)',
  'تجنب المأكولات الدسمة والمقليات والدهون المشبعة، والالتزام بطعام صحي قليل الدهون',
  'عدم قياس الضغط أو سحب عينات دم أو تركيب كانيولا بالذراع الذي به الوصلة الوعائية للغسيل (AVF)',
];

const LEGACY_ENT_NOTES_SET = new Set([
  'الاكثار من شرب المياه (2-3 لتر يوميا)',
  'تجنب الماكولات الحارة- الدسمة- المياه الغازية- الحمضيات- القهوة- الزنجبيل- النعناع',
  'تجنب النوم بعد الطعام مباشرة (فاصل زمني 3 ساعات)',
  'متابعة التنفس اثناء النوم',
  'CBC, PT, PTT, INR, SGPT, Creat., Random bl sugar',
  'الراحة الصوتية التامة وتجنب التحدث بصوت مرتفع',
  'استنشاق بخار ماء دافئ وتجنب التيارات الهوائية المباشرة والاتربة',
  'عدم استخدام اعواد تنظيف الاذن او ادخال الماء للاذن',
].map((x) => normalizeSearchText(x)));

const NOTES_CACHE_KEY = 'clinic_saved_notes_cache_v2';
const LEGACY_NOTES_CACHE_KEY = 'clinic_saved_notes_cache_v1';
const NOTES_DELETED_KEY = 'clinic_deleted_notes_cache_v2';
const NOTES_SEEDED_KEY = 'clinic_notes_local_seeded_v2';

export function normalizeClinicNoteText(text?: string | null): string {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ');
}

function readDeletedNorms(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(NOTES_DELETED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.map((x) => normalizeSearchText(String(x))).filter(Boolean));
    }
  } catch {}
  return new Set();
}

function writeDeletedNorms(norms: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NOTES_DELETED_KEY, JSON.stringify(Array.from(norms)));
  } catch {}
}

function writeNotesCache(notes: SavedClinicNoteItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NOTES_CACHE_KEY, JSON.stringify(notes));
  } catch {}
}

/**
 * Loads saved notes immediately from localStorage cache (seeding Internal Medicine & Nephrology defaults once,
 * and migrating any custom non-ENT notes from legacy v1 cache cleanly).
 */
export function loadCachedClinicNotesSync(): SavedClinicNoteItem[] {
  if (typeof window === 'undefined') {
    return DEFAULT_CLINIC_NOTES.map((text, idx) => ({
      id: `default-${idx}`,
      text,
      usageCount: DEFAULT_CLINIC_NOTES.length - idx,
    }));
  }

  const deleted = readDeletedNorms();

  try {
    const raw = localStorage.getItem(NOTES_CACHE_KEY);
    const seeded = localStorage.getItem(NOTES_SEEDED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned: SavedClinicNoteItem[] = parsed
          .filter((n) => n && typeof n.text === 'string' && n.text.trim().length > 0)
          .filter((n) => !deleted.has(normalizeSearchText(n.text)))
          .map((n) => ({
            id: n.id,
            text: n.text,
            usageCount: Number(n.usageCount || 0),
          }));
        if (cleaned.length > 0 || seeded) {
          return cleaned;
        }
      }
    }

    // Preserve any user-created custom notes from v1 cache while removing legacy ENT starter strings
    const customFromV1: SavedClinicNoteItem[] = [];
    try {
      const legacyRaw = localStorage.getItem(LEGACY_NOTES_CACHE_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (Array.isArray(legacyParsed)) {
          for (const item of legacyParsed) {
            const text = typeof item?.text === 'string' ? item.text.trim() : '';
            const norm = normalizeSearchText(text);
            if (text && !LEGACY_ENT_NOTES_SET.has(norm) && !deleted.has(norm)) {
              customFromV1.push({
                id: item.id,
                text,
                usageCount: Number(item.usageCount || 1),
              });
            }
          }
        }
      }
    } catch {}

    const defaults = DEFAULT_CLINIC_NOTES
      .filter((text) => !deleted.has(normalizeSearchText(text)))
      .map((text, idx) => ({
        id: `local-default-${idx}`,
        text,
        usageCount: DEFAULT_CLINIC_NOTES.length - idx,
      }));
    const existingNorms = new Set(customFromV1.map((n) => normalizeSearchText(n.text)));
    const combined = [
      ...customFromV1,
      ...defaults.filter((d) => !existingNorms.has(normalizeSearchText(d.text))),
    ];
    localStorage.setItem(NOTES_SEEDED_KEY, '1');
    writeNotesCache(combined);
    return combined;
  } catch {
    return DEFAULT_CLINIC_NOTES.map((text, idx) => ({
      id: `local-default-${idx}`,
      text,
      usageCount: DEFAULT_CLINIC_NOTES.length - idx,
    }));
  }
}

function upsertNoteIntoLocalCache(note: SavedClinicNoteItem): SavedClinicNoteItem[] {
  const cleanText = normalizeClinicNoteText(note.text);
  const norm = normalizeSearchText(cleanText);
  if (!norm) return loadCachedClinicNotesSync();

  const deleted = readDeletedNorms();
  if (deleted.has(norm)) {
    deleted.delete(norm);
    writeDeletedNorms(deleted);
  }

  const current = loadCachedClinicNotesSync();
  const idx = current.findIndex((item) => normalizeSearchText(item.text) === norm);
  let next: SavedClinicNoteItem[];
  if (idx >= 0) {
    next = current.map((item, i) =>
      i === idx
        ? {
            ...item,
            id: note.id && !String(note.id).startsWith('local-') ? note.id : item.id,
            text: cleanText,
            usageCount: Math.max(item.usageCount || 0, note.usageCount || 1),
          }
        : item
    );
  } else {
    next = [
      {
        id: note.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: cleanText,
        usageCount: note.usageCount || 1,
      },
      ...current,
    ];
  }
  writeNotesCache(next);
  return next;
}

export async function fetchSavedClinicNotes(): Promise<SavedClinicNoteItem[]> {
  const localNotes = loadCachedClinicNotesSync();
  const deleted = readDeletedNorms();

  try {
    const res = await fetch('/api/drugs/notes?limit=500', { cache: 'no-store' });
    if (!res.ok) {
      return localNotes;
    }

    const data = await res.json();
    const rawList = Array.isArray(data?.payload)
      ? data.payload
      : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data)
      ? data
      : null;

    if (!rawList) {
      return localNotes;
    }

    const serverNotes: SavedClinicNoteItem[] = rawList
      .filter((n: any) => n && typeof n.text === 'string' && n.text.trim().length > 0)
      .filter((n: any) => !deleted.has(normalizeSearchText(n.text)))
      .map((n: any) => ({
        id: n.id || n._id,
        text: n.text,
        usageCount: Number(n.usageCount || 0),
      }));

    // مزامنة أي ملاحظات محلية مضافة مسبقاً أثناء العمل بدون إعادة تشغيل الخادم إلى قاعدة البيانات
    const serverNorms = new Set(serverNotes.map((n) => normalizeSearchText(n.text)));
    const merged: SavedClinicNoteItem[] = [...serverNotes];

    for (const local of localNotes) {
      const norm = normalizeSearchText(local.text);
      if (norm && !serverNorms.has(norm) && !String(local.id || '').startsWith('local-default-')) {
        merged.unshift(local);
        // رفع صامت في الخلفية لقاعدة البيانات
        fetch('/api/drugs/notes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: local.text }),
        }).catch(() => {});
      }
    }

    if (merged.length === 0 && localNotes.length > 0) {
      return localNotes;
    }

    writeNotesCache(merged);
    return merged;
  } catch {
    return localNotes;
  }
}

/**
 * Saves a single patient instruction permanently (both localStorage & backend DB when online).
 */
export async function saveClinicNoteIfUntracked(
  rawText: string,
  knownNotes?: SavedClinicNoteItem[]
): Promise<SavedClinicNoteItem | null> {
  const cleanText = normalizeClinicNoteText(rawText);
  if (cleanText.length < 2) return null;

  const normIncoming = normalizeSearchText(cleanText);
  if (
    knownNotes &&
    knownNotes.some((n) => normalizeSearchText(n.text) === normIncoming)
  ) {
    return null;
  }

  const localItem: SavedClinicNoteItem = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text: cleanText,
    usageCount: 1,
  };
  upsertNoteIntoLocalCache(localItem);

  try {
    const res = await fetch('/api/drugs/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText }),
    });
    if (res.ok) {
      const data = await res.json();
      const saved = data?.payload || data;
      if (saved?.text) {
        const dbItem: SavedClinicNoteItem = {
          id: saved.id || saved._id,
          text: saved.text,
          usageCount: saved.usageCount || 1,
        };
        upsertNoteIntoLocalCache(dbItem);
        emitClinicSyncEvent('notes');
        return dbItem;
      }
    }
  } catch {
    // fallback to local item below
  }

  emitClinicSyncEvent('notes');
  return localItem;
}

/**
 * Deletes a saved instruction permanently from local cache and backend DB.
 */
export async function deleteSavedClinicNote(
  noteId?: string,
  noteText?: string
): Promise<boolean> {
  const deleted = readDeletedNorms();
  if (noteText) {
    deleted.add(normalizeSearchText(noteText));
    writeDeletedNorms(deleted);
  }

  const current = loadCachedClinicNotesSync();
  const next = current.filter(
    (n) =>
      (noteId ? n.id !== noteId : true) &&
      (noteText ? normalizeSearchText(n.text) !== normalizeSearchText(noteText) : true)
  );
  writeNotesCache(next);

  if (noteId && !noteId.startsWith('local-') && !noteId.startsWith('default-')) {
    try {
      await fetch(`/api/drugs/notes/${encodeURIComponent(noteId)}`, {
        method: 'DELETE',
      });
    } catch {}
  }

  emitClinicSyncEvent('notes');
  return true;
}

/**
 * Splits multiline treatmentNotes and persists any newly written lines so they appear in future autocomplete.
 */
export async function syncUntrackedClinicNotes(
  rawTreatmentNotes?: string,
  knownNotes?: SavedClinicNoteItem[]
): Promise<SavedClinicNoteItem[]> {
  if (!rawTreatmentNotes) return [];

  const lines = Array.from(
    new Set(
      rawTreatmentNotes
        .split(/\r?\n/)
        .map((line) => normalizeClinicNoteText(line))
        .filter((line) => line.length >= 2)
    )
  );
  if (lines.length === 0) return [];

  const referenceList = knownNotes ?? loadCachedClinicNotesSync();
  const newlySaved: SavedClinicNoteItem[] = [];

  for (const line of lines) {
    const combinedKnown = [...referenceList, ...newlySaved];
    const saved = await saveClinicNoteIfUntracked(line, combinedKnown);
    if (saved) {
      newlySaved.push(saved);
    }
  }

  return newlySaved;
}
