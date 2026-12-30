'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FileImage,
  FileText,
  Film,
  History,
  Loader2,
  Plus,
  ScanLine,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { getClinicTodayDate } from '@/shared/utils/clinic-date';
import {
  convertBrowserDicomFile,
  isDicomBrowserFile,
} from '../utils/dicom-browser-utils';
import type {
  RadiologyAttachment,
  RadiologyOrderItem,
  RadiologyResultItem,
} from '../types/ent-examination.types';
import {
  RADIOLOGY_STUDIES_CATALOG,
  RADIOLOGY_STUDY_GROUPS,
  TOP_RADIOLOGY_STUDY_VALUES,
  hasNonEmptyRadiologyOrder,
  hasNonEmptyRadiologyResult,
  loadCustomRadiologyStudies,
  removeCustomRadiologyStudy,
  saveCustomRadiologyStudy,
} from '../utils/radiology-catalog';

export interface PendingRadiologyOrderRow {
  order: RadiologyOrderItem;
  visitNumber: number;
  visitDate: string;
}

export interface RadiologyHistoryRow {
  id: string;
  date: string;
  badgeText: string;
  result: RadiologyResultItem;
}

interface RadiologyOrdersCardProps {
  orders: RadiologyOrderItem[];
  results: RadiologyResultItem[];
  pendingPreviousOrders: PendingRadiologyOrderRow[];
  historyResults: RadiologyHistoryRow[];
  defaultDate?: string;
  patientName?: string;
  onChangeOrders: (next: RadiologyOrderItem[]) => void;
  onChangeResults: (next: RadiologyResultItem[]) => void;
  isPrintOnly?: boolean;
}

interface StudyComboboxOption {
  value: string;
  groupLabel?: string;
  isCustom?: boolean;
}

function rankStudyOptions(options: StudyComboboxOption[], query: string): StudyComboboxOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return options;

  const starts: StudyComboboxOption[] = [];
  const wordStarts: StudyComboboxOption[] = [];
  const contains: StudyComboboxOption[] = [];

  for (const opt of options) {
    const v = opt.value.toLowerCase();
    if (v.startsWith(q)) {
      starts.push(opt);
    } else if (v.split(/[\s\-()/]+/).some((part) => part.startsWith(q))) {
      wordStarts.push(opt);
    } else if (v.includes(q)) {
      contains.push(opt);
    }
  }
  return [...starts, ...wordStarts, ...contains];
}

const StudyCombobox = React.memo(function StudyCombobox({
  id,
  value,
  onChange,
  onCommitCustom,
  onSubmitStudy,
  onDeleteCustom,
  options,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (val: string) => void;
  onCommitCustom: (val: string) => void;
  onSubmitStudy?: (val: string) => void;
  onDeleteCustom: (val: string) => void;
  options: StudyComboboxOption[];
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => rankStudyOptions(options, value), [options, value]);
  const trimmed = value.trim();
  const exactExists = useMemo(
    () => trimmed.length > 0 && options.some((o) => o.value.toLowerCase() === trimmed.toLowerCase()),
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
    if (onSubmitStudy) {
      onSubmitStudy(clean);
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
          className="w-full h-9 rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15"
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
              className="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 bg-cyan-50/80 hover:bg-cyan-100 text-cyan-950 font-black border-b border-cyan-100 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Plus className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                <span className="truncate">
                  Add study: <span className="font-mono">&ldquo;{trimmed}&rdquo;</span>
                </span>
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-700 text-white shrink-0">
                Save
              </span>
            </button>
          )}

          {filtered.length === 0 && !showAddNew && (
            <div className="px-3 py-2 text-xs text-slate-400 text-center">
              No matching studies — type a name to add and save it automatically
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
                  aria-selected={opt.value.toLowerCase() === trimmed.toLowerCase()}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => pick(opt.value, false)}
                  className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                    isHighlighted ? 'bg-cyan-50 text-cyan-950' : 'text-slate-800 hover:bg-slate-50'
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

export const RadiologyOrdersCard = React.memo(function RadiologyOrdersCard({
  orders,
  results,
  pendingPreviousOrders,
  historyResults,
  defaultDate,
  patientName,
  onChangeOrders,
  onChangeResults,
  isPrintOnly = false,
}: RadiologyOrdersCardProps) {
  const validOrders = useMemo(() => orders.filter(hasNonEmptyRadiologyOrder), [orders]);
  const validResults = useMemo(() => results.filter(hasNonEmptyRadiologyResult), [results]);
  const hasAnyContent =
    validOrders.length > 0 ||
    validResults.length > 0 ||
    pendingPreviousOrders.length > 0 ||
    historyResults.length > 0;

  const [isOpen, setIsOpen] = useState<boolean>(
    validOrders.length > 0 ||
      validResults.length > 0 ||
      pendingPreviousOrders.length > 0 ||
      historyResults.length > 0
  );
  const prevHasPendingRef = useRef<boolean>(pendingPreviousOrders.length > 0);
  useEffect(() => {
    if (!prevHasPendingRef.current && pendingPreviousOrders.length > 0) {
      setIsOpen(true);
    }
    prevHasPendingRef.current = pendingPreviousOrders.length > 0;
  }, [pendingPreviousOrders.length]);

  const [customStudies, setCustomStudies] = useState<string[]>([]);
  const [orderQuery, setOrderQuery] = useState<string>('');
  const [orderDate, setOrderDate] = useState<string>(defaultDate || getClinicTodayDate());
  const [showAddUnordered, setShowAddUnordered] = useState<boolean>(false);
  const [unorderedStudyQuery, setUnorderedStudyQuery] = useState<string>('');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [previewAttachment, setPreviewAttachment] = useState<RadiologyAttachment | null>(null);

  useEffect(() => {
    setCustomStudies(loadCustomRadiologyStudies());
  }, []);

  useEffect(() => {
    if (defaultDate) setOrderDate(defaultDate);
  }, [defaultDate]);

  // Persist any custom study names already present in orders/results automatically
  useEffect(() => {
    let latest = loadCustomRadiologyStudies();
    for (const o of orders) {
      if (o.studyName?.trim()) latest = saveCustomRadiologyStudy(o.studyName);
    }
    for (const r of results) {
      if (r.studyName?.trim()) latest = saveCustomRadiologyStudy(r.studyName);
    }
    setCustomStudies(latest);
  }, [orders, results]);

  const studyOptions = useMemo<StudyComboboxOption[]>(() => {
    const groupMap = new Map(RADIOLOGY_STUDY_GROUPS.map((g) => [g.id, g.labelEn]));
    return [
      ...customStudies.map((val) => ({
        value: val,
        groupLabel: 'Saved Custom',
        isCustom: true,
      })),
      ...RADIOLOGY_STUDIES_CATALOG.map((s) => ({
        value: s.value,
        groupLabel: groupMap.get(s.group),
      })),
    ];
  }, [customStudies]);

  const resultsByOrderId = useMemo(() => {
    const map = new Map<string, RadiologyResultItem>();
    for (const r of results) {
      if (r.orderId) map.set(r.orderId, r);
    }
    return map;
  }, [results]);

  const pendingOrderIdsSet = useMemo(
    () => new Set(pendingPreviousOrders.map((p) => p.order.id)),
    [pendingPreviousOrders]
  );

  // Results in current visit that are NOT tied to a pendingPreviousOrder (i.e. unordered studies added directly)
  const standaloneCurrentResults = useMemo(
    () => results.filter((r) => !r.orderId || !pendingOrderIdsSet.has(r.orderId)),
    [results, pendingOrderIdsSet]
  );

  const unansweredPendingCount = useMemo(
    () =>
      pendingPreviousOrders.filter((p) => !hasNonEmptyRadiologyResult(resultsByOrderId.get(p.order.id)))
        .length,
    [pendingPreviousOrders, resultsByOrderId]
  );

  const handleAddOrder = (rawName: string) => {
    const studyName = rawName.trim();
    if (!studyName || isPrintOnly) return;
    setCustomStudies(saveCustomRadiologyStudy(studyName));

    const already = orders.some(
      (o) => o.studyName.trim().toLowerCase() === studyName.toLowerCase()
    );
    if (already) {
      setOrderQuery('');
      return;
    }

    const nextOrder: RadiologyOrderItem = {
      id: `rad_ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      studyName,
      requestedDate: orderDate || defaultDate || getClinicTodayDate(),
      notes: '',
    };
    onChangeOrders([...orders, nextOrder]);
    setOrderQuery('');
  };

  const handleUpdateOrder = (id: string, partial: Partial<RadiologyOrderItem>) => {
    if (isPrintOnly) return;
    onChangeOrders(orders.map((o) => (o.id === id ? { ...o, ...partial } : o)));
  };

  const handleDeleteOrder = (id: string) => {
    if (isPrintOnly) return;
    onChangeOrders(orders.filter((o) => o.id !== id));
  };

  const upsertPendingOrderResult = (
    pending: PendingRadiologyOrderRow,
    updater: (prev: RadiologyResultItem) => RadiologyResultItem
  ) => {
    if (isPrintOnly) return;
    const existing = resultsByOrderId.get(pending.order.id);
    const base: RadiologyResultItem = existing || {
      id: `rad_res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderId: pending.order.id,
      studyName: pending.order.studyName,
      requestedDate: pending.order.requestedDate || pending.visitDate,
      requestedVisitNumber: pending.visitNumber,
      resultDate: defaultDate || getClinicTodayDate(),
      summary: '',
      attachments: [],
      isUnordered: false,
    };
    const updated = updater(base);
    if (existing) {
      onChangeResults(results.map((r) => (r.id === existing.id ? updated : r)));
    } else {
      onChangeResults([...results, updated]);
    }
  };

  const handleAddUnorderedResult = (rawName: string) => {
    const studyName = rawName.trim();
    if (!studyName || isPrintOnly) return;
    setCustomStudies(saveCustomRadiologyStudy(studyName));

    const newItem: RadiologyResultItem = {
      id: `rad_res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      studyName,
      resultDate: defaultDate || getClinicTodayDate(),
      summary: '',
      attachments: [],
      isUnordered: true,
    };
    onChangeResults([...results, newItem]);
    setUnorderedStudyQuery('');
    setShowAddUnordered(false);
  };

  const handleUpdateResult = (id: string, partial: Partial<RadiologyResultItem>) => {
    if (isPrintOnly) return;
    onChangeResults(results.map((r) => (r.id === id ? { ...r, ...partial } : r)));
  };

  const handleDeleteResult = (id: string) => {
    if (isPrintOnly) return;
    onChangeResults(results.filter((r) => r.id !== id));
  };

  const uploadRadiologyFiles = async (
    files: FileList | null,
    targetKey: string,
    onAttached: (uploaded: RadiologyAttachment[]) => void
  ) => {
    if (!files || files.length === 0 || isPrintOnly) return;
    setUploadingKey(targetKey);
    const uploaded: RadiologyAttachment[] = [];
    const visitDate = (defaultDate || getClinicTodayDate()).slice(0, 10);

    try {
      for (const rawFile of Array.from(files)) {
        let uploadBody: Blob = rawFile;
        let uploadName = rawFile.name;
        let uploadMime = rawFile.type || 'application/octet-stream';

        if (await isDicomBrowserFile(rawFile)) {
          toast.info(`جاري تحويل ملف DICOM (${rawFile.name}) تلقائياً...`, { duration: 2500 });
          const converted = await convertBrowserDicomFile(rawFile);
          uploadBody = converted.blob;
          uploadName = converted.fileName;
          uploadMime = converted.mimeType;
        }

        const res = await fetch('/api/attachments/upload-stream', {
          method: 'POST',
          headers: {
            'x-file-name': encodeURIComponent(uploadName),
            'x-file-category': 'radiology',
            'x-visit-date': visitDate,
            ...(patientName?.trim()
              ? { 'x-patient-name': encodeURIComponent(patientName.trim()) }
              : {}),
            'content-type': uploadMime,
          },
          body: uploadBody,
        });
        const data = await res.json();
        if (!res.ok || !data?.status || !data?.payload?.attachment) {
          throw new Error(data?.message || `Failed to upload ${rawFile.name}`);
        }
        const att = data.payload.attachment;
        uploaded.push({
          id: att.id || `rad_att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          fileName: att.fileName || uploadName,
          url: att.url,
          mimeType: att.mimeType || uploadMime,
          fileSize: att.fileSize || uploadBody.size,
          uploadedAt: new Date().toISOString(),
        });
      }
      if (uploaded.length > 0) {
        onAttached(uploaded);
        toast.success(
          uploaded.length === 1
            ? `Uploaded "${uploaded[0].fileName}" ✓`
            : `Uploaded ${uploaded.length} radiology files ✓`
        );
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload radiology file');
    } finally {
      setUploadingKey(null);
    }
  };

  const renderAttachmentsList = (
    attachments: RadiologyAttachment[] | undefined,
    onRemove?: (attId: string) => void
  ) => {
    if (!attachments || attachments.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-1.5 pt-1">
        {attachments.map((att) => {
          const isImg = String(att.mimeType || '').startsWith('image/');
          const isVid = String(att.mimeType || '').startsWith('video/');
          return (
            <div
              key={att.id}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[10.5px] font-bold text-slate-800"
            >
              {isImg ? (
                <FileImage className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
              ) : isVid ? (
                <Film className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => {
                  if (isImg || isVid) {
                    setPreviewAttachment(att);
                  } else {
                    window.open(att.url, '_blank', 'noopener,noreferrer');
                  }
                }}
                className="max-w-[180px] truncate hover:text-cyan-700 hover:underline cursor-pointer"
                title={att.fileName}
              >
                {att.fileName}
              </button>
              <a
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-400 hover:text-cyan-700"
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

  // Print Mode
  if (isPrintOnly) {
    if (validOrders.length === 0 && validResults.length === 0) return null;
    return (
      <div
        dir="ltr"
        data-pdf-keep="true"
        className="rounded-xl border border-cyan-200/90 p-2.5 space-y-1.5 text-xs bg-cyan-50/25 text-left"
      >
        <div className="font-black text-cyan-950 border-b border-cyan-200/80 pb-1">
          Radiology &amp; Imaging — Orders &amp; Results
        </div>
        {validResults.length > 0 && (
          <div className="space-y-1">
            <div className="font-black text-[11px] text-teal-900">Radiology Results:</div>
            {validResults.map((r) => (
              <div key={r.id} className="text-[11px]">
                <strong className="font-mono">{r.studyName}</strong>
                {r.resultDate ? ` (${r.resultDate})` : ''}:{' '}
                <span data-exam-value="true">{r.summary || 'Attached report'}</span>
              </div>
            ))}
          </div>
        )}
        {validOrders.length > 0 && (
          <div className="space-y-0.5 pt-1 border-t border-cyan-200/60">
            <div className="font-black text-[11px] text-cyan-900">Requested Radiology:</div>
            {validOrders.map((o, idx) => (
              <div key={o.id} className="text-[11px] font-mono" data-exam-value="true">
                {idx + 1}. {o.studyName} ({o.requestedDate})
                {o.notes ? ` — ${o.notes}` : ''}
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
      className="rounded-xl border border-cyan-200/90 bg-cyan-50/20 overflow-visible text-right print:hidden"
    >
      {/* Card Header */}
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          className="flex-1 min-w-0 flex items-center gap-2 flex-wrap text-right cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 font-black text-cyan-950 shrink-0">
            <ScanLine className="w-3.5 h-3.5 text-cyan-700" />
            <span>الأشعة والتصوير الطبي — الطلبات والنتائج (Radiology)</span>
          </span>

          {unansweredPendingCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300 text-[10.5px] font-black">
              <ClipboardList className="w-3 h-3" />
              <span>أشعة في انتظار النتيجة: {unansweredPendingCount}</span>
            </span>
          )}

          {validOrders.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-900 border border-cyan-300 text-[10px] font-black">
              مطلوبة اليوم: {validOrders.length}
            </span>
          )}

          {validResults.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-300 text-[10px] font-black">
              نتائج مسجلة: {validResults.length}
            </span>
          )}

          {historyResults.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-black">
              <History className="w-3 h-3" />
              <span>السجل السابق: {historyResults.length}</span>
            </span>
          )}

          {!hasAnyContent && (
            <span className="text-[10.5px] font-bold text-slate-400">
              (اطلب أشعة بتاريخ اليوم · وسجّل ملخصها أو ارفع صورها الزيارة الجاية)
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cyan-200 bg-white hover:bg-cyan-50 text-[11px] font-bold text-cyan-800 cursor-pointer shrink-0"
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
        <div className="p-3 border-t border-cyan-200/70 bg-white rounded-b-xl space-y-3 text-xs">
          {/* ============================================================ */}
          {/* A. Pending Ordered Studies from Previous Visits (Auto-Prompt) */}
          {/* ============================================================ */}
          {pendingPreviousOrders.length > 0 && (
            <div className="rounded-xl border-2 border-amber-300 bg-amber-50/50 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-black text-amber-950 text-xs">
                  <ClipboardList className="w-4 h-4 text-amber-700" />
                  <span>
                    أشعة كنت طالبها في الزيارة السابقة ({pendingPreviousOrders.length}) — اكتب الملخص أو ارفع الصورة هنا:
                  </span>
                </span>
              </div>

              <div className="space-y-2">
                {pendingPreviousOrders.map((pending) => {
                  const resItem = resultsByOrderId.get(pending.order.id);
                  const isFilled = hasNonEmptyRadiologyResult(resItem);
                  const uploadKey = `pending_${pending.order.id}`;

                  return (
                    <div
                      key={pending.order.id}
                      className={`rounded-xl border p-2.5 space-y-1.5 transition-colors ${
                        isFilled
                          ? 'bg-emerald-50/40 border-emerald-300'
                          : 'bg-white border-amber-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span dir="ltr" className="font-mono font-black text-slate-950 text-xs">
                            {pending.order.studyName}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">
                            مطلوبة في زيارة #{pending.visitNumber} ·{' '}
                            {pending.order.requestedDate || pending.visitDate}
                          </span>
                          {pending.order.notes?.trim() && (
                            <span className="text-[10px] font-bold text-slate-500">
                              ({pending.order.notes})
                            </span>
                          )}
                          {isFilled && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-black">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>تم التسجيل ✓</span>
                            </span>
                          )}
                        </div>

                        <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-[10.5px] font-black cursor-pointer shrink-0">
                          {uploadingKey === uploadKey ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          <span>رفع صورة / PDF</span>
                          <input
                            type="file"
                            multiple
                            accept="image/*,video/*,application/pdf,.dcm,.dsm,.dicom,.ima,application/dicom"
                            className="hidden"
                            disabled={uploadingKey === uploadKey}
                            onChange={(e) => {
                              const files = e.target.files;
                              uploadRadiologyFiles(files, uploadKey, (atts) => {
                                upsertPendingOrderResult(pending, (prev) => ({
                                  ...prev,
                                  attachments: [...(prev.attachments || []), ...atts],
                                }));
                              });
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>

                      <textarea
                        rows={2}
                        value={resItem?.summary || ''}
                        onChange={(e) =>
                          upsertPendingOrderResult(pending, (prev) => ({
                            ...prev,
                            summary: e.target.value,
                          }))
                        }
                        placeholder={`اكتب ملخص نتيجة أشعة ${pending.order.studyName} هنا...`}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15 resize-y"
                      />

                      {renderAttachmentsList(resItem?.attachments, (attId) => {
                        upsertPendingOrderResult(pending, (prev) => ({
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

          {/* ============================================================ */}
          {/* B. Additional / Unordered Radiology Results (Brought by Patient) */}
          {/* ============================================================ */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black text-slate-700">
                نتائج أشعة إضافية (جابها المريض بدون ما تكون مطلوبة قبل كده):
              </span>
              <button
                type="button"
                onClick={() => setShowAddUnordered((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
              >
                <Plus className="w-3 h-3 stroke-[2.5]" />
                <span>إضافة نتيجة أشعة أخرى</span>
              </button>
            </div>

            {showAddUnordered && (
              <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                <div className="md:col-span-9">
                  <StudyCombobox
                    id="radiology-unordered-result-input"
                    value={unorderedStudyQuery}
                    onChange={setUnorderedStudyQuery}
                    onCommitCustom={(val) => setCustomStudies(saveCustomRadiologyStudy(val))}
                    onSubmitStudy={handleAddUnorderedResult}
                    onDeleteCustom={(val) => setCustomStudies(removeCustomRadiologyStudy(val))}
                    options={studyOptions}
                    placeholder="اكتب اسم الأشعة للبحث أو إضافة أشعة جديدة..."
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!unorderedStudyQuery.trim()}
                    onClick={() => handleAddUnorderedResult(unorderedStudyQuery)}
                    className="flex-1 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-black cursor-pointer disabled:cursor-not-allowed"
                  >
                    + إضافة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddUnordered(false);
                      setUnorderedStudyQuery('');
                    }}
                    className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}

            {standaloneCurrentResults.length > 0 && (
              <div className="space-y-2">
                {standaloneCurrentResults.map((resItem) => {
                  const uploadKey = `res_${resItem.id}`;
                  return (
                    <div
                      key={resItem.id}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/25 p-2.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
                          <input
                            type="text"
                            dir="ltr"
                            value={resItem.studyName}
                            onChange={(e) =>
                              handleUpdateResult(resItem.id, { studyName: e.target.value })
                            }
                            onBlur={(e) => {
                              if (e.target.value.trim()) {
                                setCustomStudies(saveCustomRadiologyStudy(e.target.value));
                              }
                            }}
                            aria-label="اسم الأشعة"
                            className="font-mono font-black text-xs text-slate-950 bg-transparent border-b border-transparent focus:border-emerald-500 focus:outline-none min-w-[180px]"
                          />
                          <input
                            type="date"
                            dir="ltr"
                            value={resItem.resultDate || ''}
                            onChange={(e) =>
                              handleUpdateResult(resItem.id, { resultDate: e.target.value })
                            }
                            aria-label="تاريخ النتيجة"
                            className="text-[11px] font-mono font-bold text-slate-600 bg-white border border-slate-200 rounded-lg px-2 py-0.5 focus:outline-none focus:border-emerald-500"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-[10.5px] font-black cursor-pointer">
                            {uploadingKey === uploadKey ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>رفع صورة / PDF</span>
                            <input
                              type="file"
                              multiple
                              accept="image/*,video/*,application/pdf,.dcm,.dsm,.dicom,.ima,application/dicom"
                              className="hidden"
                              disabled={uploadingKey === uploadKey}
                              onChange={(e) => {
                                const files = e.target.files;
                                uploadRadiologyFiles(files, uploadKey, (atts) => {
                                  handleUpdateResult(resItem.id, {
                                    attachments: [...(resItem.attachments || []), ...atts],
                                  });
                                });
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleDeleteResult(resItem.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="حذف النتيجة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={resItem.summary || ''}
                        onChange={(e) =>
                          handleUpdateResult(resItem.id, { summary: e.target.value })
                        }
                        placeholder={`اكتب ملخص نتيجة أشعة ${resItem.studyName} هنا...`}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 resize-y"
                      />

                      {renderAttachmentsList(resItem.attachments, (attId) => {
                        handleUpdateResult(resItem.id, {
                          attachments: (resItem.attachments || []).filter((a) => a.id !== attId),
                        });
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ============================================================ */}
          {/* C. Request New Radiology Studies (Saved for Next Visit)      */}
          {/* ============================================================ */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-slate-800 text-xs">
                طلب أشعة جديدة للمريض (تظهرلك الزيارة الجاية لكتابة ملخصها):
              </span>
              <span className="text-[10px] font-bold text-slate-500">
                أي اسم أشعة جديد تكتبه بيتحفظ في القائمة للمرات الجاية
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <div className="md:col-span-3">
                <input
                  type="date"
                  dir="ltr"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  aria-label="تاريخ الطلب"
                  className="w-full h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-cyan-600"
                />
              </div>

              <div className="md:col-span-7">
                <StudyCombobox
                  id="radiology-order-input"
                  value={orderQuery}
                  onChange={setOrderQuery}
                  onCommitCustom={(val) => setCustomStudies(saveCustomRadiologyStudy(val))}
                  onSubmitStudy={handleAddOrder}
                  onDeleteCustom={(val) => setCustomStudies(removeCustomRadiologyStudy(val))}
                  options={studyOptions}
                  placeholder="اكتب اسم الأشعة للفلترة (مثل CT, Echo) أو أضف أشعة جديدة..."
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="button"
                  disabled={!orderQuery.trim()}
                  onClick={() => handleAddOrder(orderQuery)}
                  className="w-full h-9 px-3 rounded-xl bg-cyan-700 hover:bg-cyan-800 disabled:opacity-40 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>طلب أشعة</span>
                </button>
              </div>
            </div>

            {/* Compact single row of Top 5 Radiology quick chips */}
            <div dir="ltr" className="flex flex-wrap items-center gap-1">
              {TOP_RADIOLOGY_STUDY_VALUES.map((val) => {
                const meta = RADIOLOGY_STUDIES_CATALOG.find((s) => s.value === val);
                const existing = orders.find(
                  (o) => o.studyName.trim().toLowerCase() === val.toLowerCase()
                );
                const active = Boolean(existing);
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      if (existing) {
                        handleDeleteOrder(existing.id);
                      } else {
                        handleAddOrder(val);
                      }
                    }}
                    title={val}
                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-cyan-700 text-white border-cyan-800'
                        : 'bg-white hover:bg-cyan-50 text-slate-700 border-slate-200 hover:border-cyan-400'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {meta?.shortLabel || val}
                  </button>
                );
              })}
            </div>

            {/* Numbered Ordered Studies List */}
            {orders.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
                {orders.map((ord, idx) => (
                  <div
                    key={ord.id}
                    className="px-2.5 py-1.5 flex flex-wrap items-center gap-2 text-xs"
                  >
                    <span className="font-mono font-black text-cyan-800 w-5 text-center shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      dir="ltr"
                      value={ord.studyName}
                      onChange={(e) =>
                        handleUpdateOrder(ord.id, { studyName: e.target.value })
                      }
                      onBlur={(e) => {
                        if (e.target.value.trim()) {
                          setCustomStudies(saveCustomRadiologyStudy(e.target.value));
                        }
                      }}
                      aria-label="اسم الأشعة المطلوبة"
                      className="flex-1 min-w-[160px] font-mono font-black text-slate-900 bg-transparent focus:outline-none focus:bg-slate-50 rounded px-1 py-0.5"
                    />
                    <input
                      type="date"
                      dir="ltr"
                      value={ord.requestedDate || ''}
                      onChange={(e) =>
                        handleUpdateOrder(ord.id, { requestedDate: e.target.value })
                      }
                      aria-label="تاريخ الطلب"
                      className="text-[11px] font-mono font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5 focus:outline-none focus:border-cyan-500"
                    />
                    <input
                      type="text"
                      value={ord.notes || ''}
                      onChange={(e) =>
                        handleUpdateOrder(ord.id, { notes: e.target.value })
                      }
                      placeholder="ملاحظة (اختياري)..."
                      className="w-40 sm:w-48 text-[11px] font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(ord.id)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                      title="حذف الطلب"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ============================================================ */}
          {/* D. Previous Radiology Results History (Expandable, Unlocked) */}
          {/* ============================================================ */}
          {historyResults.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-700">
                  <History className="w-3.5 h-3.5 text-cyan-700" />
                  <span>سجل نتائج الأشعة السابقة ({historyResults.length})</span>
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  اضغط على أي أشعة لفتح الملخص والملفات
                </span>
              </div>

              <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-slate-50/40 overflow-hidden">
                {historyResults.map((row) => {
                  const r = row.result;
                  const expanded = Boolean(expandedHistoryIds[row.id]);
                  const attCount = Array.isArray(r.attachments) ? r.attachments.length : 0;

                  return (
                    <div key={row.id} className="bg-white text-[11px]">
                      <div className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/90 transition-colors">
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
                            className={`w-3.5 h-3.5 text-cyan-700 shrink-0 transition-transform duration-150 ${
                              expanded ? 'rotate-180' : 'rotate-90'
                            }`}
                          />
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700">
                            {row.badgeText}
                          </span>
                          <span dir="ltr" className="font-mono font-bold text-slate-600">
                            {r.resultDate || row.date || '—'}
                          </span>
                          <span dir="ltr" className="font-mono font-black text-slate-950">
                            {r.studyName}
                          </span>
                          {attCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-cyan-50 text-cyan-900 border border-cyan-200 text-[10px] font-black">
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
                          className="px-2 py-0.5 rounded-md border border-cyan-200 bg-cyan-50/60 hover:bg-cyan-100 text-cyan-800 text-[10px] font-black cursor-pointer shrink-0"
                        >
                          {expanded ? 'إخفاء التفاصيل' : 'فتح التفاصيل'}
                        </button>
                      </div>

                      {expanded && (
                        <div className="px-3 py-2.5 border-t border-slate-100 bg-slate-50/60 space-y-2">
                          <div className="flex flex-wrap gap-3 text-[10.5px] text-slate-600 font-bold">
                            <span>
                              تاريخ النتيجة:{' '}
                              <strong dir="ltr" className="font-mono text-slate-900">
                                {r.resultDate || row.date || '—'}
                              </strong>
                            </span>
                            {r.requestedDate && (
                              <span>
                                تاريخ الطلب:{' '}
                                <strong dir="ltr" className="font-mono text-slate-900">
                                  {r.requestedDate}
                                </strong>
                              </span>
                            )}
                          </div>

                          <div className="px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-900 whitespace-pre-wrap">
                            {r.summary?.trim() || 'لا يوجد ملخص مكتوب — راجع الملفات المرفقة.'}
                          </div>

                          {renderAttachmentsList(r.attachments)}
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

      {/* Image Preview Lightbox Modal */}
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
                  className="px-2.5 py-1 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-black"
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
              {String(previewAttachment.mimeType || '').startsWith('video/') ? (
                <video
                  src={previewAttachment.url}
                  controls
                  autoPlay
                  playsInline
                  className="max-w-full max-h-[75vh] object-contain rounded"
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewAttachment.url}
                  alt={previewAttachment.fileName}
                  className="max-w-full max-h-[75vh] object-contain rounded"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
