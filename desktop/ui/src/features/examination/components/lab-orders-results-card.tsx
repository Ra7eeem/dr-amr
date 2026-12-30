'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FileImage,
  FileText,
  FlaskConical,
  History,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { getClinicTodayDate } from '@/shared/utils/clinic-date';
import type {
  EntInvestigations,
  InvestigationItem,
  RadiologyAttachment,
} from '../types/ent-examination.types';
import {
  CLINICAL_LAB_GROUPS,
  QUICK_REQUESTED_LAB_PANELS,
  QUICK_REQUESTED_LAB_SHORTCUTS,
  TOP_QUICK_LAB_IDS,
  addRequestedLabPanel,
  getNonEmptyRequestedLabs,
  loadCustomLabTests,
  normalizeLabName,
  removeCustomLabTest,
  saveCustomLabTest,
  syncInvestigationsNeedList,
  toggleRequestedLab,
} from '../utils/requested-labs';

export interface PendingLabOrderRow {
  item: InvestigationItem;
  visitNumber: number;
  visitDate: string;
}

export interface LabResultHistoryRow {
  id: string;
  date: string;
  badgeText: string;
  item: InvestigationItem;
}

interface LabOrdersResultsCardProps {
  investigations?: EntInvestigations;
  pendingPreviousLabOrders: PendingLabOrderRow[];
  historyLabResults: LabResultHistoryRow[];
  defaultDate?: string;
  patientName?: string;
  onChangeInvestigations: (
    updater: (prev: EntInvestigations | undefined) => EntInvestigations
  ) => void;
  isPrintOnly?: boolean;
}

interface LabComboboxOption {
  value: string;
  groupLabel?: string;
  isCustom?: boolean;
}

function hasLabResultContent(item?: InvestigationItem | null): boolean {
  if (!item) return false;
  return Boolean(
    String(item.revealed || '').trim() ||
      (Array.isArray(item.attachments) && item.attachments.length > 0)
  );
}

function rankLabOptions(options: LabComboboxOption[], query: string): LabComboboxOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return options;

  const starts: LabComboboxOption[] = [];
  const wordStarts: LabComboboxOption[] = [];
  const contains: LabComboboxOption[] = [];

  for (const opt of options) {
    const v = opt.value.toLowerCase();
    if (v.startsWith(q)) {
      starts.push(opt);
    } else if (v.split(/[\s\-()/+,]+/).some((part) => part.startsWith(q))) {
      wordStarts.push(opt);
    } else if (v.includes(q)) {
      contains.push(opt);
    }
  }
  return [...starts, ...wordStarts, ...contains];
}

const LabCombobox = React.memo(function LabCombobox({
  id,
  value,
  onChange,
  onCommitCustom,
  onSubmitLab,
  onDeleteCustom,
  options,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (val: string) => void;
  onCommitCustom: (val: string) => void;
  onSubmitLab?: (val: string) => void;
  onDeleteCustom: (val: string) => void;
  options: LabComboboxOption[];
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => rankLabOptions(options, value), [options, value]);
  const trimmed = value.trim();
  const exactExists = useMemo(
    () =>
      trimmed.length > 0 &&
      options.some((o) => normalizeLabName(o.value) === normalizeLabName(trimmed)),
    [options, trimmed]
  );
  const showAddNew = trimmed.length > 0 && !exactExists;

  useEffect(() => {
    setHighlightIdx(0);
  }, [value, open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const pick = (val: string, isNew = false) => {
    const clean = val.trim();
    if (!clean) return;
    if (isNew) onCommitCustom(clean);
    if (onSubmitLab) {
      onSubmitLab(clean);
    } else {
      onChange(clean);
    }
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5" />
        <input
          id={id}
          type="text"
          dir="ltr"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              const max = filtered.length + (showAddNew ? 1 : 0) - 1;
              setHighlightIdx((i) => Math.min(Math.max(max, 0), i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setHighlightIdx((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (open && filtered[highlightIdx]) {
                pick(filtered[highlightIdx].value, false);
              } else if (trimmed) {
                pick(trimmed, !exactExists);
              }
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          className="w-full h-9 rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/15"
        />
        {value ? (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('');
              setOpen(true);
            }}
            className="absolute right-2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
            title="Clear"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2" />
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute z-40 mt-1 w-full max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1 text-left"
        >
          {showAddNew && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(trimmed, true)}
              className="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-950 font-black border-b border-indigo-100 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Plus className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                <span className="truncate">
                  إضافة تحليل جديد: <span className="font-mono">&ldquo;{trimmed}&rdquo;</span>
                </span>
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-700 text-white shrink-0">
                حفظ دائم
              </span>
            </button>
          )}

          {filtered.length === 0 && !showAddNew && (
            <div className="px-3 py-2 text-xs text-slate-400 text-center">
              لا توجد تحاليل مطابقة — اكتب اسم التحليل لإضافته وحفظه تلقائياً
            </div>
          )}

          {filtered.map((opt, idx) => {
            const isHighlighted = idx === highlightIdx;
            const prevGroup = idx > 0 ? filtered[idx - 1].groupLabel : undefined;
            const showGroupHeader = !trimmed && opt.groupLabel && opt.groupLabel !== prevGroup;

            return (
              <React.Fragment key={`${opt.isCustom ? 'c_' : 'b_'}${opt.value}`}>
                {showGroupHeader && (
                  <div className="px-2.5 pt-1.5 pb-0.5 text-[10px] font-black text-slate-400 uppercase tracking-wide bg-slate-50/70 border-y border-slate-100 first:border-t-0">
                    {opt.groupLabel}
                  </div>
                )}
                <div
                  role="option"
                  aria-selected={normalizeLabName(opt.value) === normalizeLabName(trimmed)}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => pick(opt.value, false)}
                  className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                    isHighlighted
                      ? 'bg-indigo-50 text-indigo-950'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span className="font-mono font-bold truncate">{opt.value}</span>
                    {opt.isCustom && (
                      <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9.5px] font-black shrink-0">
                        Saved
                      </span>
                    )}
                  </div>
                  {opt.isCustom && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustom(opt.value);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                      title="Remove from saved options"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
});

export const LabOrdersResultsCard = React.memo(function LabOrdersResultsCard({
  investigations,
  pendingPreviousLabOrders,
  historyLabResults,
  defaultDate,
  patientName,
  onChangeInvestigations,
  isPrintOnly = false,
}: LabOrdersResultsCardProps) {
  const needList = useMemo(() => getNonEmptyRequestedLabs(investigations), [investigations]);
  const presentList = useMemo<InvestigationItem[]>(() => {
    const raw = investigations?.presentList;
    if (!Array.isArray(raw)) return [];
    return raw.filter((it) => String(it?.name || '').trim() || hasLabResultContent(it));
  }, [investigations?.presentList]);

  const hasAnyContent =
    needList.length > 0 ||
    presentList.length > 0 ||
    pendingPreviousLabOrders.length > 0 ||
    historyLabResults.length > 0;

  const [isOpen, setIsOpen] = useState<boolean>(
    pendingPreviousLabOrders.length > 0 || needList.length > 0 || presentList.length > 0
  );
  const prevPendingCountRef = useRef<number>(pendingPreviousLabOrders.length);
  useEffect(() => {
    if (prevPendingCountRef.current === 0 && pendingPreviousLabOrders.length > 0) {
      setIsOpen(true);
    }
    prevPendingCountRef.current = pendingPreviousLabOrders.length;
  }, [pendingPreviousLabOrders.length]);

  const [customLabs, setCustomLabs] = useState<string[]>([]);
  const [needQuery, setNeedQuery] = useState<string>('');
  const [showAddPresent, setShowAddPresent] = useState<boolean>(false);
  const [presentQuery, setPresentQuery] = useState<string>('');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [previewAttachment, setPreviewAttachment] = useState<RadiologyAttachment | null>(null);

  useEffect(() => {
    setCustomLabs(loadCustomLabTests());
  }, []);

  const labOptions = useMemo<LabComboboxOption[]>(() => {
    const groupMap = new Map(CLINICAL_LAB_GROUPS.map((g) => [g.id, g.labelEn]));
    return [
      ...customLabs.map((val) => ({
        value: val,
        groupLabel: 'Saved Custom',
        isCustom: true,
      })),
      ...QUICK_REQUESTED_LAB_SHORTCUTS.map((s) => ({
        value: s.value,
        groupLabel: groupMap.get(s.category as any) || 'General Labs',
      })),
    ];
  }, [customLabs]);

  const selectedNeedKeys = useMemo(
    () => new Set(needList.map((i) => normalizeLabName(i.name))),
    [needList]
  );

  const presentByOrderId = useMemo(() => {
    const map = new Map<string, InvestigationItem>();
    for (const p of presentList) {
      if (p.orderId) map.set(p.orderId, p);
    }
    return map;
  }, [presentList]);

  const presentByNormalizedName = useMemo(() => {
    const map = new Map<string, InvestigationItem>();
    for (const p of presentList) {
      if (p.name?.trim()) map.set(normalizeLabName(p.name), p);
    }
    return map;
  }, [presentList]);

  const findMatchingPresentForPending = (pending: PendingLabOrderRow): InvestigationItem | undefined => {
    if (pending.item.id && presentByOrderId.has(pending.item.id)) {
      return presentByOrderId.get(pending.item.id);
    }
    return presentByNormalizedName.get(normalizeLabName(pending.item.name));
  };

  const pendingMatchedPresentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of pendingPreviousLabOrders) {
      const m = findMatchingPresentForPending(p);
      if (m?.id) ids.add(m.id);
    }
    return ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPreviousLabOrders, presentByOrderId, presentByNormalizedName]);

  const standalonePresentResults = useMemo(
    () => presentList.filter((p) => !pendingMatchedPresentIds.has(p.id)),
    [presentList, pendingMatchedPresentIds]
  );

  const unansweredPendingCount = useMemo(
    () =>
      pendingPreviousLabOrders.filter(
        (p) => !hasLabResultContent(findMatchingPresentForPending(p))
      ).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingPreviousLabOrders, presentByOrderId, presentByNormalizedName]
  );

  const updatePresentList = (updater: (cur: InvestigationItem[]) => InvestigationItem[]) => {
    onChangeInvestigations((prev) => {
      const existing = Array.isArray(prev?.presentList) ? prev!.presentList : [];
      return {
        ...(prev || {}),
        presentList: updater(existing),
      };
    });
  };

  const handleAddRequestedLab = (rawName: string) => {
    const clean = rawName.trim();
    if (!clean || isPrintOnly) return;
    setCustomLabs(saveCustomLabTest(clean));
    onChangeInvestigations((prev) => {
      const existing = getNonEmptyRequestedLabs(prev);
      if (existing.some((it) => normalizeLabName(it.name) === normalizeLabName(clean))) {
        return prev || {};
      }
      return syncInvestigationsNeedList(prev, [
        ...existing,
        {
          id: `lab_ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: clean,
          revealed: '',
          date: defaultDate || getClinicTodayDate(),
        },
      ]);
    });
    setNeedQuery('');
  };

  const handleUpdateNeedItem = (
    id: string,
    partial: Partial<Pick<InvestigationItem, 'name' | 'revealed'>>
  ) => {
    onChangeInvestigations((prev) => {
      const existing = getNonEmptyRequestedLabs(prev);
      return syncInvestigationsNeedList(
        prev,
        existing.map((it) => (it.id === id ? { ...it, ...partial } : it))
      );
    });
  };

  const handleDeleteNeedItem = (id: string) => {
    onChangeInvestigations((prev) => {
      const existing = getNonEmptyRequestedLabs(prev);
      return syncInvestigationsNeedList(
        prev,
        existing.filter((it) => it.id !== id)
      );
    });
  };

  const upsertPendingLabResult = (
    pending: PendingLabOrderRow,
    updater: (prev: InvestigationItem) => InvestigationItem
  ) => {
    if (isPrintOnly) return;
    const matched = findMatchingPresentForPending(pending);
    updatePresentList((cur) => {
      const base: InvestigationItem = matched || {
        id: `lab_res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        orderId: pending.item.id,
        name: pending.item.name,
        revealed: '',
        date: defaultDate || getClinicTodayDate(),
        requestedDate: pending.item.date || pending.visitDate,
        requestedVisitNumber: pending.visitNumber,
        attachments: [],
      };
      const updated = updater(base);
      if (matched) {
        return cur.map((it) => (it.id === matched.id ? updated : it));
      }
      return [...cur, updated];
    });
  };

  const handleAddStandalonePresent = (rawName: string) => {
    const clean = rawName.trim();
    if (!clean || isPrintOnly) return;
    setCustomLabs(saveCustomLabTest(clean));
    updatePresentList((cur) => [
      ...cur,
      {
        id: `lab_res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: clean,
        revealed: '',
        date: defaultDate || getClinicTodayDate(),
        attachments: [],
      },
    ]);
    setPresentQuery('');
    setShowAddPresent(false);
  };

  const uploadLabFiles = async (
    files: FileList | null,
    targetKey: string,
    onAttached: (uploaded: RadiologyAttachment[]) => void
  ) => {
    if (!files || files.length === 0 || isPrintOnly) return;
    setUploadingKey(targetKey);
    const uploaded: RadiologyAttachment[] = [];
    const visitDate = (defaultDate || getClinicTodayDate()).slice(0, 10);

    try {
      for (const file of Array.from(files)) {
        const res = await fetch('/api/attachments/upload-stream', {
          method: 'POST',
          headers: {
            'x-file-name': encodeURIComponent(file.name),
            'x-file-category': 'labs',
            'x-visit-date': visitDate,
            ...(patientName?.trim()
              ? { 'x-patient-name': encodeURIComponent(patientName.trim()) }
              : {}),
            'content-type': file.type || 'application/octet-stream',
          },
          body: file,
        });
        const data = await res.json();
        if (!res.ok || !data?.status || !data?.payload?.attachment) {
          throw new Error(data?.message || `Failed to upload ${file.name}`);
        }
        const att = data.payload.attachment;
        uploaded.push({
          id: att.id || `lab_att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          fileName: att.fileName || file.name,
          url: att.url,
          mimeType: att.mimeType || file.type || 'application/octet-stream',
          fileSize: att.fileSize || file.size,
          uploadedAt: new Date().toISOString(),
        });
      }
      if (uploaded.length > 0) {
        onAttached(uploaded);
        toast.success(`Uploaded ${uploaded.length} lab report file(s) ✓`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload lab report');
    } finally {
      setUploadingKey(null);
    }
  };

  const renderAttachments = (
    attachments: RadiologyAttachment[] | undefined,
    onRemove?: (attId: string) => void
  ) => {
    if (!attachments || attachments.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-1.5 pt-1">
        {attachments.map((att) => {
          const isImg = String(att.mimeType || '').startsWith('image/');
          return (
            <div
              key={att.id}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-[10.5px] font-bold text-slate-800"
            >
              {isImg ? (
                <FileImage className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => {
                  if (isImg) {
                    setPreviewAttachment(att);
                  } else {
                    window.open(att.url, '_blank', 'noopener,noreferrer');
                  }
                }}
                className="max-w-[170px] truncate hover:text-indigo-700 hover:underline cursor-pointer"
                title={att.fileName}
              >
                {att.fileName}
              </button>
              <a
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-400 hover:text-indigo-700"
                title="Open in new tab"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
              {onRemove && !isPrintOnly && (
                <button
                  type="button"
                  onClick={() => onRemove(att.id)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Remove attachment"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const topQuickLabShortcuts = useMemo(
    () =>
      TOP_QUICK_LAB_IDS.map((id) =>
        QUICK_REQUESTED_LAB_SHORTCUTS.find((s) => s.id === id)
      ).filter(Boolean) as typeof QUICK_REQUESTED_LAB_SHORTCUTS,
    []
  );

  // Print Mode
  if (isPrintOnly) {
    const filledPresent = presentList.filter(hasLabResultContent);
    if (needList.length === 0 && filledPresent.length === 0) return null;
    return (
      <div
        dir="ltr"
        data-pdf-keep="true"
        className="rounded-xl border border-indigo-200/90 p-2.5 space-y-1.5 text-xs bg-indigo-50/25 text-left"
      >
        <div className="font-black text-indigo-950 border-b border-indigo-200/80 pb-1">
          Lab Orders &amp; Results (Present &amp; Requested)
        </div>
        {filledPresent.length > 0 && (
          <div className="space-y-0.5">
            <div className="font-black text-[11px] text-emerald-900">Lab Results (Present):</div>
            {filledPresent.map((item) => (
              <div key={item.id} className="text-[11px] font-mono">
                <strong>{item.name}:</strong>{' '}
                <span data-exam-value="true">{item.revealed || 'Attached report'}</span>
              </div>
            ))}
          </div>
        )}
        {needList.length > 0 && (
          <div className="space-y-0.5 pt-1 border-t border-indigo-200/60">
            <div className="font-black text-[11px] text-indigo-900">Requested Labs (Need):</div>
            {needList.map((item, idx) => (
              <div key={item.id} className="text-[11px] font-mono" data-exam-value="true">
                {idx + 1}. {item.name}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="rounded-xl border border-indigo-200/90 bg-indigo-50/20 overflow-visible text-right print:hidden"
    >
      {/* Header Bar */}
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          className="flex-1 min-w-0 flex items-center gap-2 flex-wrap text-right cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 font-black text-indigo-950 shrink-0">
            <FlaskConical className="w-3.5 h-3.5 text-indigo-700" />
            <span>التحاليل المطلوبة وكتابة النتائج</span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-indigo-100/80 text-indigo-900 border border-indigo-200 text-[10px] font-bold shrink-0">
            تُطبع في ظهر الروشتة وتظهر الزيارة الجاية
          </span>

          {unansweredPendingCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300 text-[10.5px] font-black">
              <ClipboardList className="w-3 h-3" />
              <span>تحاليل في انتظار النتيجة: {unansweredPendingCount}</span>
            </span>
          )}

          {presentList.filter(hasLabResultContent).length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-300 text-[10px] font-black">
              نتائج مسجلة: {presentList.filter(hasLabResultContent).length}
            </span>
          )}

          {needList.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-300 text-[10px] font-black">
              مطلوبة اليوم: {needList.length}
            </span>
          )}

          {historyLabResults.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-black">
              <History className="w-3 h-3" />
              <span>السجل السابق: {historyLabResults.length}</span>
            </span>
          )}

          {!hasAnyContent && (
            <span className="text-[10.5px] font-bold text-slate-400">
              (اطلب تحاليل للزيارة الجاية · واكتب نتائج التحاليل المطلوبة هنا)
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-[11px] font-bold text-indigo-800 cursor-pointer shrink-0"
        >
          <span>{isOpen ? 'إغلاق' : 'فتح'}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {isOpen && (
        <div className="p-3 border-t border-indigo-200/70 bg-white rounded-b-xl space-y-3 text-xs">
          {/* ============================================================== */}
          {/* A. Previously Requested Labs — Auto-Prompted to Enter Results  */}
          {/* ============================================================== */}
          {pendingPreviousLabOrders.length > 0 && (
            <div className="rounded-xl border-2 border-amber-300 bg-amber-50/50 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-black text-amber-950 text-xs">
                  <ClipboardList className="w-4 h-4 text-amber-700" />
                  <span>
                    تحاليل كنت طالبها في الزيارة السابقة ({pendingPreviousLabOrders.length}) — اكتب النتيجة هنا:
                  </span>
                </span>
                <span className="text-[10.5px] font-bold text-amber-800">
                  اكتب نتيجة كل تحليل في الخانة اللي تحته أو ارفع صورة/PDF التقرير
                </span>
              </div>

              <div className="space-y-1.5">
                {pendingPreviousLabOrders.map((pending) => {
                  const matched = findMatchingPresentForPending(pending);
                  const isFilled = hasLabResultContent(matched);
                  const uploadKey = `pending_lab_${pending.item.id}`;

                  return (
                    <div
                      key={`${pending.visitNumber}_${pending.item.id}`}
                      className={`rounded-xl border p-2 space-y-1.5 transition-colors ${
                        isFilled
                          ? 'bg-emerald-50/40 border-emerald-300'
                          : 'bg-white border-amber-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span dir="ltr" className="font-mono font-black text-slate-950 text-xs">
                            {pending.item.name}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">
                            مطلوب في زيارة #{pending.visitNumber} ·{' '}
                            {pending.item.date || pending.visitDate}
                          </span>
                          {isFilled && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-black">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>تم تسجيل النتيجة ✓</span>
                            </span>
                          )}
                        </div>

                        <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black cursor-pointer shrink-0">
                          {uploadingKey === uploadKey ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          <span>رفع صورة / PDF</span>
                          <input
                            type="file"
                            multiple
                            accept="image/*,application/pdf"
                            className="hidden"
                            disabled={uploadingKey === uploadKey}
                            onChange={(e) => {
                              uploadLabFiles(e.target.files, uploadKey, (atts) => {
                                upsertPendingLabResult(pending, (prev) => ({
                                  ...prev,
                                  attachments: [...(prev.attachments || []), ...atts],
                                }));
                              });
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>

                      <input
                        type="text"
                        dir="auto"
                        value={matched?.revealed || ''}
                        onChange={(e) =>
                          upsertPendingLabResult(pending, (prev) => ({
                            ...prev,
                            revealed: e.target.value,
                          }))
                        }
                        placeholder={`اكتب نتيجة تحليل ${pending.item.name} هنا...`}
                        className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
                      />

                      {renderAttachments(matched?.attachments, (attId) => {
                        upsertPendingLabResult(pending, (prev) => ({
                          ...prev,
                          attachments: (prev.attachments || []).filter((a) => a.id !== attId),
                        }));
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* B. Additional Present Lab Results (Brought by Patient)         */}
          {/* ============================================================== */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black text-slate-700">
                نتائج تحاليل إضافية (جابها المريض بدون ما تكون مطلوبة قبل كده):
              </span>
              <button
                type="button"
                onClick={() => setShowAddPresent((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
              >
                <Plus className="w-3 h-3 stroke-[2.5]" />
                <span>إضافة نتيجة تحليل</span>
              </button>
            </div>

            {showAddPresent && (
              <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                <div className="md:col-span-9">
                  <LabCombobox
                    id="lab-present-add-input"
                    value={presentQuery}
                    onChange={setPresentQuery}
                    onCommitCustom={(val) => setCustomLabs(saveCustomLabTest(val))}
                    onSubmitLab={handleAddStandalonePresent}
                    onDeleteCustom={(val) => setCustomLabs(removeCustomLabTest(val))}
                    options={labOptions}
                    placeholder="اكتب اسم التحليل للبحث أو إضافة تحليل جديد (مثل CBC, Ferritin, TSH)..."
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!presentQuery.trim()}
                    onClick={() => handleAddStandalonePresent(presentQuery)}
                    className="flex-1 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-black cursor-pointer disabled:cursor-not-allowed"
                  >
                    + إضافة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddPresent(false);
                      setPresentQuery('');
                    }}
                    className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}

            {standalonePresentResults.length > 0 && (
              <div className="space-y-1.5">
                {standalonePresentResults.map((item) => {
                  const uploadKey = `present_lab_${item.id}`;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/25 p-2 space-y-1.5"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          dir="ltr"
                          value={item.name}
                          onChange={(e) =>
                            updatePresentList((cur) =>
                              cur.map((it) =>
                                it.id === item.id ? { ...it, name: e.target.value } : it
                              )
                            )
                          }
                          onBlur={(e) => {
                            if (e.target.value.trim()) {
                              setCustomLabs(saveCustomLabTest(e.target.value));
                            }
                          }}
                          placeholder="اسم التحليل..."
                          className="md:col-span-5 h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono font-black text-slate-900 focus:outline-none focus:border-emerald-600"
                        />
                        <input
                          type="text"
                          dir="auto"
                          value={item.revealed || ''}
                          onChange={(e) =>
                            updatePresentList((cur) =>
                              cur.map((it) =>
                                it.id === item.id ? { ...it, revealed: e.target.value } : it
                              )
                            )
                          }
                          placeholder="اكتب نتيجة التحليل هنا..."
                          className="md:col-span-5 h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
                        />
                        <div className="md:col-span-2 flex items-center justify-end gap-1">
                          <label
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black cursor-pointer"
                            title="رفع صورة أو PDF"
                          >
                            {uploadingKey === uploadKey ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>ملف</span>
                            <input
                              type="file"
                              multiple
                              accept="image/*,application/pdf"
                              className="hidden"
                              disabled={uploadingKey === uploadKey}
                              onChange={(e) => {
                                uploadLabFiles(e.target.files, uploadKey, (atts) => {
                                  updatePresentList((cur) =>
                                    cur.map((it) =>
                                      it.id === item.id
                                        ? {
                                            ...it,
                                            attachments: [...(it.attachments || []), ...atts],
                                          }
                                        : it
                                    )
                                  );
                                });
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              updatePresentList((cur) => cur.filter((it) => it.id !== item.id))
                            }
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="حذف النتيجة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {renderAttachments(item.attachments, (attId) => {
                        updatePresentList((cur) =>
                          cur.map((it) =>
                            it.id === item.id
                              ? {
                                  ...it,
                                  attachments: (it.attachments || []).filter(
                                    (a) => a.id !== attId
                                  ),
                                }
                              : it
                          )
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ============================================================== */}
          {/* C. Request New Labs (Need — Printed on Rx Back & Tracked)      */}
          {/* ============================================================== */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-indigo-950 text-xs">
                طلب تحاليل جديدة للمريض (تُطبع في ظهر الروشتة وتظهرلك الزيارة الجاية لكتابة نتيجتها):
              </span>
              <div className="flex flex-wrap gap-1">
                {QUICK_REQUESTED_LAB_PANELS.map((panel) => (
                  <button
                    key={panel.id}
                    type="button"
                    onClick={() =>
                      onChangeInvestigations((prev) => addRequestedLabPanel(prev, panel.labs))
                    }
                    title={panel.labs.join(' + ')}
                    className="px-2 py-0.5 rounded-lg bg-[#074C3A] hover:bg-[#0B7B5E] text-white text-[10px] font-black transition-colors cursor-pointer"
                  >
                    + {panel.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <div className="md:col-span-10">
                <LabCombobox
                  id="lab-need-order-input"
                  value={needQuery}
                  onChange={setNeedQuery}
                  onCommitCustom={(val) => setCustomLabs(saveCustomLabTest(val))}
                  onSubmitLab={handleAddRequestedLab}
                  onDeleteCustom={(val) => setCustomLabs(removeCustomLabTest(val))}
                  options={labOptions}
                  placeholder="اكتب اسم التحليل للبحث (مثل CBC, KFT, iPTH) أو أضف تحليلاً جديداً..."
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  disabled={!needQuery.trim()}
                  onClick={() => handleAddRequestedLab(needQuery)}
                  className="w-full h-9 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>طلب تحليل</span>
                </button>
              </div>
            </div>

            {/* Compact single row of Top 6 quick lab chips */}
            <div dir="ltr" className="flex flex-wrap items-center gap-1">
              {topQuickLabShortcuts.map((sc) => {
                const isSelected = selectedNeedKeys.has(normalizeLabName(sc.value));
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() =>
                      onChangeInvestigations((prev) => toggleRequestedLab(prev, sc.value))
                    }
                    title={sc.value}
                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-700'
                        : 'bg-white hover:bg-indigo-50 text-slate-700 border-slate-200 hover:border-indigo-400'
                    }`}
                  >
                    {isSelected ? '✓ ' : '+ '}
                    {sc.label}
                  </button>
                );
              })}
            </div>

            {/* Numbered list of requested labs (with optional same-day result field) */}
            {needList.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
                {needList.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="px-2.5 py-1.5 flex flex-wrap items-center gap-2"
                  >
                    <span className="font-mono font-black text-indigo-800 w-5 text-center shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      dir="ltr"
                      value={item.name}
                      onChange={(e) => handleUpdateNeedItem(item.id, { name: e.target.value })}
                      onBlur={(e) => {
                        if (e.target.value.trim()) {
                          setCustomLabs(saveCustomLabTest(e.target.value));
                        }
                      }}
                      aria-label="اسم التحليل المطلوب"
                      className="flex-1 min-w-[170px] font-mono font-bold text-xs text-slate-900 bg-transparent focus:outline-none focus:bg-slate-50 rounded px-1 py-0.5"
                    />
                    <input
                      type="text"
                      dir="auto"
                      value={item.revealed || ''}
                      onChange={(e) =>
                        handleUpdateNeedItem(item.id, { revealed: e.target.value })
                      }
                      placeholder="النتيجة لو اتعملت النهاردة (اختياري)..."
                      aria-label="نتيجة التحليل المطلوب"
                      className="w-48 sm:w-56 h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-mono font-bold text-emerald-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteNeedItem(item.id)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                      title="حذف التحليل المطلوب"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ============================================================== */}
          {/* D. Previous Lab Results History (Expandable, Unlocked)         */}
          {/* ============================================================== */}
          {historyLabResults.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-700">
                  <History className="w-3.5 h-3.5 text-indigo-700" />
                  <span>سجل نتائج التحاليل السابقة ({historyLabResults.length})</span>
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  اضغط على أي تحليل لفتح التفاصيل والملفات
                </span>
              </div>

              <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-slate-50/40 overflow-hidden">
                {historyLabResults.map((row) => {
                  const expanded = Boolean(expandedHistoryIds[row.id]);
                  const attCount = Array.isArray(row.item.attachments)
                    ? row.item.attachments.length
                    : 0;
                  return (
                    <div key={row.id} className="bg-white text-[11px]">
                      <div className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/90">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryIds((prev) => ({
                              ...prev,
                              [row.id]: !prev[row.id],
                            }))
                          }
                          aria-expanded={expanded}
                          className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap text-right cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-indigo-700 shrink-0 transition-transform duration-150 ${
                              expanded ? 'rotate-180' : 'rotate-90'
                            }`}
                          />
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700">
                            {row.badgeText}
                          </span>
                          <span dir="ltr" className="font-mono font-bold text-slate-600">
                            {row.item.date || row.date || '—'}
                          </span>
                          <span dir="ltr" className="font-mono font-black text-slate-950">
                            {row.item.name}
                          </span>
                          {row.item.revealed && (
                            <span dir="auto" className="font-mono font-bold text-emerald-800 truncate max-w-[260px]">
                              ← النتيجة: {row.item.revealed}
                            </span>
                          )}
                          {attCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-200 text-[10px] font-black">
                              {attCount} ملف
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryIds((prev) => ({
                              ...prev,
                              [row.id]: !prev[row.id],
                            }))
                          }
                          className="px-2 py-0.5 rounded-md border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100 text-indigo-800 text-[10px] font-black cursor-pointer shrink-0"
                        >
                          {expanded ? 'إخفاء التفاصيل' : 'فتح التفاصيل'}
                        </button>
                      </div>

                      {expanded && (
                        <div className="px-3 py-2 border-t border-slate-100 bg-slate-50/60 space-y-1.5">
                          <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono font-bold text-slate-900 whitespace-pre-wrap">
                            {row.item.revealed?.trim() || 'لا توجد نتيجة مكتوبة — راجع الملفات المرفقة.'}
                          </div>
                          {renderAttachments(row.item.attachments)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Image Preview Modal */}
      {previewAttachment && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewAttachment(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="font-mono font-black text-xs text-slate-900 truncate">
                {previewAttachment.fileName}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewAttachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-black"
                >
                  Open Full Size
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 bg-slate-950 flex-1 overflow-auto flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewAttachment.url}
                alt={previewAttachment.fileName}
                className="max-w-full max-h-[75vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
