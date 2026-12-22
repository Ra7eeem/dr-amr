export interface ReceptionBookingNoteItem {
  id?: string;
  date?: string | null;
  clinicDate?: string | null;
  note?: string | null;
  content?: string | null;
  authorRole?: string | null;
}

/**
 * تجميع ملاحظات الحجز من الاستقبال لحقل NB قبل Complaint:
 * - إذا كانت ملاحظة واحدة فقط: تُكتب كما هي بدون تاريخ.
 * - إذا وُجدت أكثر من ملاحظة (خصوصاً في حجوزات بتواريخ مختلفة): تُجمع بجانب تاريخها مثل Treatment.
 */
export function formatReceptionNotesForNb(items: ReceptionBookingNoteItem[]): string {
  if (!Array.isArray(items) || items.length === 0) return '';

  const normalized: Array<{ date: string; note: string }> = [];
  const seenPairs = new Set<string>();

  for (const item of items) {
    if (item?.authorRole && item.authorRole !== 'RECEPTION') continue;
    const noteText = String(item?.note ?? item?.content ?? '').trim();
    if (!noteText) continue;

    const rawDate = String(item?.clinicDate ?? item?.date ?? '').trim();
    const dateKey = rawDate.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || rawDate.slice(0, 10) || '';
    const pairKey = `${dateKey}::${noteText}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    normalized.push({ date: dateKey, note: noteText });
  }

  if (normalized.length === 0) return '';

  // ملاحظة واحدة فقط: تُكتب هي كما هي بدون تاريخ
  if (normalized.length === 1) {
    return normalized[0].note;
  }

  // عدة ملاحظات: تُجمع كل ملاحظة بجانب تاريخها مثل قسم Treatment (الأحدث أولاً)
  const byDate = new Map<string, string[]>();
  for (const entry of normalized) {
    const d = entry.date || '—';
    const existing = byDate.get(d);
    if (existing) {
      if (!existing.includes(entry.note)) existing.push(entry.note);
    } else {
      byDate.set(d, [entry.note]);
    }
  }

  return Array.from(byDate.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, notes]) => `${date}: ${notes.join('  •  ')}`)
    .join('\n');
}
