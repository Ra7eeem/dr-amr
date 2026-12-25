'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  FlaskConical,
  History,
  Microscope,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { getClinicTodayDate } from '@/shared/utils/clinic-date';
import type {
  AntibioticSensitivityStatus,
  UrineCultureData,
  UrineCultureResult,
  UrineCultureSensitivityItem,
} from '../types/ent-examination.types';
import {
  TOP_URINE_ANTIBIOTIC_VALUES,
  TOP_URINE_ORGANISM_VALUES,
  URINE_ANTIBIOTIC_GROUPS,
  URINE_COLONY_COUNT_OPTIONS,
  URINE_CULTURE_ANTIBIOTICS,
  URINE_CULTURE_ORGANISMS,
  URINE_ORGANISM_GROUPS,
  hasNonEmptyUrineCulture,
  loadCustomUrineAntibiotics,
  loadCustomUrineColonies,
  loadCustomUrineOrganisms,
  removeCustomUrineAntibiotic,
  removeCustomUrineColony,
  removeCustomUrineOrganism,
  saveCustomUrineAntibiotic,
  saveCustomUrineColony,
  saveCustomUrineOrganism,
} from '../utils/urine-culture-catalog';

export interface UrineCultureHistoryRow {
  id: string;
  date: string;
  badgeText: string;
  culture: UrineCultureData;
  isDeletable: boolean;
  archivedId?: string;
}

interface UrineCultureCardProps {
  value?: UrineCultureData;
  archivedCultures?: UrineCultureData[];
  historyItems?: UrineCultureHistoryRow[];
  defaultDate?: string;
  onChange: (next: UrineCultureData | undefined) => void;
  onAddNewCulture?: () => void;
  onEditArchivedCulture?: (archivedId: string) => void;
  onDeleteArchivedCulture?: (archivedId: string) => void;
  isPrintOnly?: boolean;
}

interface ComboboxOption {
  value: string;
  groupLabel?: string;
  isCustom?: boolean;
}

function rankAndFilterOptions(options: ComboboxOption[], query: string): ComboboxOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return options;

  const starts: ComboboxOption[] = [];
  const wordStarts: ComboboxOption[] = [];
  const contains: ComboboxOption[] = [];

  for (const opt of options) {
    const valLower = opt.value.toLowerCase();
    if (valLower.startsWith(q)) {
      starts.push(opt);
    } else if (valLower.split(/[\s\-()/]+/).some((part) => part.startsWith(q))) {
      wordStarts.push(opt);
    } else if (valLower.includes(q)) {
      contains.push(opt);
    }
  }
  return [...starts, ...wordStarts, ...contains];
}

interface SearchableComboboxProps {
  id: string;
  value: string;
  onChange: (val: string) => void;
  onCommitCustom?: (val: string) => void;
  onSelectOption?: (val: string) => void;
  onDeleteCustom?: (val: string) => void;
  options: ComboboxOption[];
  placeholder: string;
  addNewLabel?: string;
  inputClassName?: string;
}

const SearchableCombobox = React.memo(function SearchableCombobox({
  id,
  value,
  onChange,
  onCommitCustom,
  onSelectOption,
  onDeleteCustom,
  options,
  placeholder,
  addNewLabel = 'Add & save',
  inputClassName = '',
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => rankAndFilterOptions(options, value), [options, value]);

  const trimmed = value.trim();
  const exactExists = useMemo(
    () =>
      trimmed.length > 0 &&
      options.some((o) => o.value.toLowerCase() === trimmed.toLowerCase()),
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

  const selectValue = (val: string, isNew = false) => {
    const clean = val.trim();
    if (!clean) return;
    if (isNew) {
      onCommitCustom?.(clean);
    }
    onChange(clean);
    onSelectOption?.(clean);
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
          onBlur={() => {
            if (trimmed && !exactExists) {
              onCommitCustom?.(trimmed);
            }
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
                selectValue(filtered[highlightIdx].value, false);
              } else if (trimmed) {
                selectValue(trimmed, !exactExists);
              }
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          className={`w-full h-9 rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/15 ${inputClassName}`}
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
              onClick={() => selectValue(trimmed, true)}
              className="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 bg-teal-50/80 hover:bg-teal-100 text-teal-900 font-black border-b border-teal-100 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Plus className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span className="truncate">
                  {addNewLabel}: <span className="font-mono">&ldquo;{trimmed}&rdquo;</span>
                </span>
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-700 text-white shrink-0">
                Save
              </span>
            </button>
          )}

          {filtered.length === 0 && !showAddNew && (
            <div className="px-3 py-2 text-xs text-slate-400 text-center">
              No matching options — type a name to save it automatically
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
                  onClick={() => selectValue(opt.value, false)}
                  className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                    isHighlighted ? 'bg-teal-50 text-teal-950' : 'text-slate-800 hover:bg-slate-50'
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

                  {opt.isCustom && onDeleteCustom && (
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

const TOP_COLONY_PRESETS: Array<{ value: string; label: string }> = [
  { value: '> 100,000 CFU/mL (> 10⁵)', label: '> 100,000' },
  { value: '50,000 - 100,000 CFU/mL', label: '50k - 100k' },
  { value: '10,000 - 50,000 CFU/mL (10⁴)', label: '10k - 50k' },
];

function PrintCultureBlock({ culture }: { culture: UrineCultureData }) {
  const sens = Array.isArray(culture.sensitivities)
    ? culture.sensitivities.filter((s) => s.antibiotic?.trim())
    : [];
  const sList = sens.filter((s) => s.status === 'S');
  const iList = sens.filter((s) => s.status === 'I');
  const rList = sens.filter((s) => s.status === 'R');

  return (
    <div className="space-y-1 text-[11px] border-t border-black/20 first:border-t-0 pt-1.5 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
        <span className="font-black">
          {culture.result === 'negative'
            ? 'NEGATIVE (No Growth)'
            : culture.result === 'positive'
            ? `POSITIVE — ${culture.organism || 'Growth'}`
            : culture.organism || 'Urine Culture'}
          {culture.colonyCount ? ` · ${culture.colonyCount}` : ''}
        </span>
        {culture.testDate && <span>Date: {culture.testDate}</span>}
      </div>

      {culture.result === 'negative' ? (
        <div className="text-[11px] font-bold">No bacterial growth isolated.</div>
      ) : (
        <div className="space-y-0.5">
          {sList.length > 0 && (
            <div>
              <strong>Sensitive (S):</strong>{' '}
              <span className="font-mono font-bold">
                {sList.map((i) => i.antibiotic).join(', ')}
              </span>
            </div>
          )}
          {iList.length > 0 && (
            <div>
              <strong>Intermediate (I):</strong>{' '}
              <span className="font-mono font-bold">
                {iList.map((i) => i.antibiotic).join(', ')}
              </span>
            </div>
          )}
          {rList.length > 0 && (
            <div>
              <strong>Resistant (R):</strong>{' '}
              <span className="font-mono font-bold">
                {rList.map((i) => i.antibiotic).join(', ')}
              </span>
            </div>
          )}
          {culture.notes?.trim() && (
            <div>
              <strong>Notes:</strong> {culture.notes}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const UrineCultureCard = React.memo(function UrineCultureCard({
  value,
  archivedCultures = [],
  historyItems = [],
  defaultDate,
  onChange,
  onAddNewCulture,
  onEditArchivedCulture,
  onDeleteArchivedCulture,
  isPrintOnly = false,
}: UrineCultureCardProps) {
  const hasData = hasNonEmptyUrineCulture(value);
  const hasHistory = historyItems.length > 0;
  const [isOpen, setIsOpen] = useState<boolean>(hasData || hasHistory);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const toggleHistoryRow = (rowId: string) => {
    setExpandedHistoryIds((prev) => ({ ...prev, [rowId]: !prev[rowId] }));
  };
  const prevHasDataRef = useRef<boolean>(hasData);
  useEffect(() => {
    if (!prevHasDataRef.current && hasData) {
      setIsOpen(true);
    }
    prevHasDataRef.current = hasData;
  }, [hasData]);

  const [customOrganisms, setCustomOrganisms] = useState<string[]>([]);
  const [customColonies, setCustomColonies] = useState<string[]>([]);
  const [customAntibiotics, setCustomAntibiotics] = useState<string[]>([]);
  const [antibioticQuery, setAntibioticQuery] = useState<string>('');

  useEffect(() => {
    setCustomOrganisms(loadCustomUrineOrganisms());
    setCustomColonies(loadCustomUrineColonies());
    setCustomAntibiotics(loadCustomUrineAntibiotics());
  }, []);

  const uc: UrineCultureData = value || {};
  const result: UrineCultureResult = uc.result || '';
  const sensitivities = useMemo(
    () => (Array.isArray(uc.sensitivities) ? uc.sensitivities : []),
    [uc.sensitivities]
  );

  const organismOptions = useMemo<ComboboxOption[]>(() => {
    const groupMap = new Map(URINE_ORGANISM_GROUPS.map((g) => [g.id, g.labelEn]));
    return [
      ...customOrganisms.map((val) => ({
        value: val,
        groupLabel: 'Saved Custom',
        isCustom: true,
      })),
      ...URINE_CULTURE_ORGANISMS.map((o) => ({
        value: o.value,
        groupLabel: groupMap.get(o.group),
      })),
    ];
  }, [customOrganisms]);

  const colonyOptions = useMemo<ComboboxOption[]>(() => {
    return [
      ...customColonies.map((val) => ({
        value: val,
        groupLabel: 'Saved Custom',
        isCustom: true,
      })),
      ...URINE_COLONY_COUNT_OPTIONS.map((o) => ({
        value: o.value,
        groupLabel: 'Standard Colony Count (CLSI)',
      })),
    ];
  }, [customColonies]);

  const antibioticOptions = useMemo<ComboboxOption[]>(() => {
    const groupMap = new Map(URINE_ANTIBIOTIC_GROUPS.map((g) => [g.id, g.labelEn]));
    return [
      ...customAntibiotics.map((val) => ({
        value: val,
        groupLabel: 'Saved Custom',
        isCustom: true,
      })),
      ...URINE_CULTURE_ANTIBIOTICS.map((a) => ({
        value: a.value,
        groupLabel: groupMap.get(a.group),
      })),
    ];
  }, [customAntibiotics]);

  const sensitiveItems = useMemo(
    () => sensitivities.filter((s) => s.antibiotic.trim() && s.status === 'S'),
    [sensitivities]
  );
  const resistantItems = useMemo(
    () => sensitivities.filter((s) => s.antibiotic.trim() && s.status === 'R'),
    [sensitivities]
  );

  const patch = (partial: Partial<UrineCultureData>) => {
    onChange({
      ...uc,
      ...partial,
    });
  };

  const handleSelectResult = (nextResult: UrineCultureResult) => {
    if (isPrintOnly) return;
    if (nextResult === '') {
      onChange(undefined);
      return;
    }
    const effectiveDate = uc.testDate || defaultDate || getClinicTodayDate();
    if (nextResult === 'negative') {
      onChange({
        id: uc.id || `uc_${Date.now()}`,
        testDate: effectiveDate,
        result: 'negative',
      });
    } else {
      onChange({
        ...uc,
        id: uc.id || `uc_${Date.now()}`,
        testDate: effectiveDate,
        result: 'positive',
        sensitivities: Array.isArray(uc.sensitivities) ? uc.sensitivities : [],
      });
    }
  };

  const handleAddAntibiotic = (nameRaw: string, status: AntibioticSensitivityStatus = 'S') => {
    const antibiotic = nameRaw.trim();
    if (!antibiotic || isPrintOnly) return;
    setCustomAntibiotics(saveCustomUrineAntibiotic(antibiotic));

    const key = antibiotic.toLowerCase();
    const existingIdx = sensitivities.findIndex(
      (s) => s.antibiotic.trim().toLowerCase() === key
    );
    if (existingIdx >= 0) {
      const next = [...sensitivities];
      next[existingIdx] = { ...next[existingIdx], status };
      patch({ sensitivities: next });
      return;
    }
    const newItem: UrineCultureSensitivityItem = {
      id: `abx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      antibiotic,
      status,
    };
    patch({ sensitivities: [...sensitivities, newItem] });
  };

  const handleAddDraftAntibiotic = (status: AntibioticSensitivityStatus) => {
    if (!antibioticQuery.trim()) return;
    handleAddAntibiotic(antibioticQuery, status);
    setAntibioticQuery('');
  };

  const handleUpdateSensitivity = (
    id: string,
    partial: Partial<UrineCultureSensitivityItem>
  ) => {
    if (isPrintOnly) return;
    patch({
      sensitivities: sensitivities.map((item) =>
        item.id === id ? { ...item, ...partial } : item
      ),
    });
  };

  const handleRemoveSensitivity = (id: string) => {
    if (isPrintOnly) return;
    patch({
      sensitivities: sensitivities.filter((item) => item.id !== id),
    });
  };

  const printCultures = useMemo(() => {
    const list: UrineCultureData[] = [];
    if (hasNonEmptyUrineCulture(value) && value) list.push(value);
    for (const item of archivedCultures) {
      if (hasNonEmptyUrineCulture(item)) list.push(item);
    }
    return list;
  }, [value, archivedCultures]);

  if (isPrintOnly && printCultures.length === 0) {
    return null;
  }

  if (isPrintOnly) {
    return (
      <div
        dir="ltr"
        className="rounded-none border border-black p-2 space-y-1.5 text-xs bg-white text-left"
      >
        <div className="font-black text-black border-b border-black/30 pb-1">
          B. Microbiology — Urine Culture &amp; Sensitivity (C/S)
        </div>
        {printCultures.map((c, idx) => (
          <PrintCultureBlock key={c.id || idx} culture={c} />
        ))}
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      className="rounded-xl border border-teal-200/90 bg-teal-50/20 overflow-visible text-left print:rounded-none print:border-black print:bg-white"
    >
      {/* Header Bar */}
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          className="flex-1 min-w-0 flex items-center gap-2 flex-wrap text-left cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 font-black text-teal-950 shrink-0">
            <Microscope className="w-3.5 h-3.5 text-teal-700" />
            <span>B. Microbiology</span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-teal-100/80 text-teal-900 border border-teal-200 text-[10px] font-bold shrink-0">
            Urine Culture &amp; C/S
          </span>

          {result === 'negative' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10.5px] font-black">
              <CheckCircle2 className="w-3 h-3" />
              <span>Negative · No Growth</span>
              {uc.testDate && (
                <span className="font-mono font-bold opacity-80">({uc.testDate})</span>
              )}
            </span>
          )}

          {result === 'positive' && (
            <>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 border border-rose-300 text-[10.5px] font-black">
                <ShieldAlert className="w-3 h-3" />
                <span>Positive</span>
                {uc.organism && <span className="font-mono">· {uc.organism}</span>}
              </span>
              {uc.colonyCount && (
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-300 text-[10px] font-mono font-black">
                  {uc.colonyCount}
                </span>
              )}
              {sensitiveItems.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black">
                  S: {sensitiveItems.length}
                </span>
              )}
              {resistantItems.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-black">
                  R: {resistantItems.length}
                </span>
              )}
            </>
          )}

          {hasHistory && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-black">
              <History className="w-3 h-3" />
              <span>History: {historyItems.length}</span>
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {onAddNewCulture && (hasData || isOpen) && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(true);
                onAddNewCulture();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-black cursor-pointer transition-colors"
              title="Archive current culture result and enter a new Urine Culture"
            >
              <Plus className="w-3 h-3 stroke-[2.5]" />
              <span>Add New Culture</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-teal-200 bg-white hover:bg-teal-50 text-[11px] font-bold text-teal-800 cursor-pointer"
          >
            <span>{isOpen ? 'Collapse' : 'Open'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="p-3 border-t border-teal-200/70 bg-white rounded-b-xl space-y-3 text-xs">
          {/* 1. Test Date + Result (Negative / Positive) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
            <label className="md:col-span-4 flex flex-col gap-1">
              <span className="text-[11px] font-black text-slate-700">Test Date</span>
              <input
                type="date"
                dir="ltr"
                value={uc.testDate || ''}
                onChange={(e) => patch({ testDate: e.target.value })}
                className="w-full h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/15"
              />
            </label>

            <div className="md:col-span-8 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-700">Culture Result</span>
                {hasData && (
                  <button
                    type="button"
                    onClick={() => handleSelectResult('')}
                    className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              <div
                role="radiogroup"
                aria-label="Urine Culture Result"
                className="grid grid-cols-2 gap-2"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={result === 'negative'}
                  onClick={() => handleSelectResult('negative')}
                  className={`h-9 px-3 rounded-xl border font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    result === 'negative'
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                      : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Negative (No Growth)</span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={result === 'positive'}
                  onClick={() => handleSelectResult('positive')}
                  className={`h-9 px-3 rounded-xl border font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    result === 'positive'
                      ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                      : 'bg-slate-50 hover:bg-rose-50 text-slate-700 border-slate-200 hover:border-rose-300'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Positive (Growth)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Negative: No extra fields */}
          {result === 'negative' && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-950 font-bold text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Negative (No Growth) — No bacterial growth isolated.</span>
            </div>
          )}

          {/* Positive: Organism + Colony Count + Sensitivity Test */}
          {result === 'positive' && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {/* Isolated Organism */}
                <div className="md:col-span-7 space-y-1.5">
                  <label
                    htmlFor="urine-culture-organism-input"
                    className="block text-[11px] font-black text-slate-800"
                  >
                    Isolated Organism
                  </label>

                  <SearchableCombobox
                    id="urine-culture-organism-input"
                    value={uc.organism || ''}
                    onChange={(val) => patch({ organism: val })}
                    onCommitCustom={(val) => setCustomOrganisms(saveCustomUrineOrganism(val))}
                    onDeleteCustom={(val) => setCustomOrganisms(removeCustomUrineOrganism(val))}
                    options={organismOptions}
                    placeholder="Type to filter (e.g. S, E. coli) or add new organism..."
                    addNewLabel="Add organism"
                  />

                  <div className="flex flex-wrap items-center gap-1">
                    {TOP_URINE_ORGANISM_VALUES.map((orgVal) => {
                      const meta = URINE_CULTURE_ORGANISMS.find((o) => o.value === orgVal);
                      const active = uc.organism === orgVal;
                      return (
                        <button
                          key={orgVal}
                          type="button"
                          onClick={() => patch({ organism: orgVal })}
                          title={orgVal}
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-rose-600 text-white border-rose-700'
                              : 'bg-slate-50 hover:bg-rose-50 text-slate-700 border-slate-200 hover:border-rose-300'
                          }`}
                        >
                          {meta?.shortLabel || orgVal}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Colony Count */}
                <div className="md:col-span-5 space-y-1.5">
                  <label
                    htmlFor="urine-culture-colony-input"
                    className="block text-[11px] font-black text-slate-800"
                  >
                    Colony Count (CFU/mL)
                  </label>

                  <SearchableCombobox
                    id="urine-culture-colony-input"
                    value={uc.colonyCount || ''}
                    onChange={(val) => patch({ colonyCount: val })}
                    onCommitCustom={(val) => setCustomColonies(saveCustomUrineColony(val))}
                    onDeleteCustom={(val) => setCustomColonies(removeCustomUrineColony(val))}
                    options={colonyOptions}
                    placeholder="Select or type colony count (CFU/mL)..."
                    addNewLabel="Add colony count"
                  />

                  <div className="flex flex-wrap items-center gap-1">
                    {TOP_COLONY_PRESETS.map((preset) => {
                      const active = uc.colonyCount === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => patch({ colonyCount: preset.value })}
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-slate-50 hover:bg-amber-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Antibiotic Sensitivity Test */}
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-teal-700" />
                    <span className="font-black text-slate-800 text-xs">
                      Antibiotic Sensitivity (Antibiogram)
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 text-[10px] font-bold">
                    <span className="inline-flex items-center gap-1 text-emerald-800">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />S = Sensitive
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-800">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />I = Intermediate
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-800">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />R = Resistant
                    </span>
                  </div>
                </div>

                {/* Add Antibiotic Combobox + S / I / R buttons */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-1.5 items-center">
                  <div className="md:col-span-6">
                    <SearchableCombobox
                      id="urine-culture-antibiotic-input"
                      value={antibioticQuery}
                      onChange={setAntibioticQuery}
                      onCommitCustom={(val) =>
                        setCustomAntibiotics(saveCustomUrineAntibiotic(val))
                      }
                      onDeleteCustom={(val) =>
                        setCustomAntibiotics(removeCustomUrineAntibiotic(val))
                      }
                      options={antibioticOptions}
                      placeholder="Type antibiotic to filter or add new..."
                      addNewLabel="Add antibiotic"
                      inputClassName="h-8"
                    />
                  </div>

                  <div className="md:col-span-6 flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!antibioticQuery.trim()}
                      onClick={() => handleAddDraftAntibiotic('S')}
                      className="flex-1 h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Sensitive (S)</span>
                    </button>
                    <button
                      type="button"
                      disabled={!antibioticQuery.trim()}
                      onClick={() => handleAddDraftAntibiotic('I')}
                      className="h-8 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-[11px] font-black cursor-pointer disabled:cursor-not-allowed"
                      title="Intermediate"
                    >
                      + I
                    </button>
                    <button
                      type="button"
                      disabled={!antibioticQuery.trim()}
                      onClick={() => handleAddDraftAntibiotic('R')}
                      className="flex-1 h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Resistant (R)</span>
                    </button>
                  </div>
                </div>

                {/* Compact single-row quick antibiotic chips */}
                <div className="flex flex-wrap items-center gap-1">
                  {TOP_URINE_ANTIBIOTIC_VALUES.map((abx) => {
                    const existing = sensitivities.find(
                      (s) => s.antibiotic.trim().toLowerCase() === abx.toLowerCase()
                    );
                    const alreadyAdded = Boolean(existing);
                    return (
                      <button
                        key={abx}
                        type="button"
                        onClick={() => {
                          if (existing) {
                            handleRemoveSensitivity(existing.id);
                          } else {
                            handleAddAntibiotic(abx, 'S');
                          }
                        }}
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold transition-all cursor-pointer ${
                          alreadyAdded
                            ? 'bg-teal-700 text-white border-teal-800'
                            : 'bg-white hover:bg-teal-50 text-slate-700 border-slate-200 hover:border-teal-400'
                        }`}
                      >
                        {alreadyAdded ? '✓ ' : '+ '}
                        {abx}
                      </button>
                    );
                  })}
                </div>

                {/* Added Antibiotics Table */}
                {sensitivities.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="divide-y divide-slate-100">
                      {sensitivities.map((item) => (
                        <div
                          key={item.id}
                          className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2"
                        >
                          <input
                            type="text"
                            dir="ltr"
                            value={item.antibiotic}
                            onChange={(e) =>
                              handleUpdateSensitivity(item.id, { antibiotic: e.target.value })
                            }
                            onBlur={(e) => {
                              if (e.target.value.trim()) {
                                setCustomAntibiotics(
                                  saveCustomUrineAntibiotic(e.target.value.trim())
                                );
                              }
                            }}
                            aria-label="Antibiotic name"
                            className="flex-1 min-w-[150px] bg-transparent font-mono font-black text-xs text-slate-900 focus:outline-none focus:bg-slate-50 rounded px-1 py-0.5"
                          />

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateSensitivity(item.id, { status: 'S' })}
                              className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-black transition-all cursor-pointer ${
                                item.status === 'S'
                                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800'
                              }`}
                            >
                              S · Sensitive
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateSensitivity(item.id, { status: 'I' })}
                              className={`px-2 py-1 rounded-lg border text-[10.5px] font-black transition-all cursor-pointer ${
                                item.status === 'I'
                                  ? 'bg-amber-500 text-white border-amber-600 shadow-2xs'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-800'
                              }`}
                            >
                              I · Interm.
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateSensitivity(item.id, { status: 'R' })}
                              className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-black transition-all cursor-pointer ${
                                item.status === 'R'
                                  ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-800'
                              }`}
                            >
                              R · Resistant
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveSensitivity(item.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Remove antibiotic"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Summary Strip */}
                {(sensitiveItems.length > 0 || resistantItems.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
                    {sensitiveItems.length > 0 && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/80 border border-emerald-200 text-[11px]">
                        <div className="flex items-center gap-1 font-black text-emerald-900 mb-0.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Sensitive (S):</span>
                        </div>
                        <div className="font-mono font-bold text-emerald-950">
                          {sensitiveItems.map((i) => i.antibiotic).join(' · ')}
                        </div>
                      </div>
                    )}
                    {resistantItems.length > 0 && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-rose-50/80 border border-rose-200 text-[11px]">
                        <div className="flex items-center gap-1 font-black text-rose-900 mb-0.5">
                          <ShieldAlert className="w-3.5 h-3.5 text-rose-700" />
                          <span>Resistant (R):</span>
                        </div>
                        <div className="font-mono font-bold text-rose-950">
                          {resistantItems.map((i) => i.antibiotic).join(' · ')}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Optional Clinical Notes */}
              <input
                id="urine-culture-notes"
                type="text"
                aria-label="Culture notes"
                value={uc.notes || ''}
                onChange={(e) => patch({ notes: e.target.value })}
                placeholder="Notes (optional): e.g. ESBL+, MRSA, Catheter specimen, Repeat C/S after course..."
                className="w-full h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
              />
            </div>
          )}

          {/* Previous Urine Cultures History (Current Visit Archived + All Previous Visits) */}
          {historyItems.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-700">
                  <History className="w-3.5 h-3.5 text-teal-700" />
                  <span>Previous Cultures History ({historyItems.length})</span>
                </div>
                <span className="text-[10px] font-bold text-slate-400">
                  Click any culture to view full details
                </span>
              </div>

              <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-slate-50/40 overflow-hidden">
                {historyItems.map((row) => {
                  const c = row.culture;
                  const isRowExpanded = Boolean(expandedHistoryIds[row.id]);
                  const sens = Array.isArray(c.sensitivities)
                    ? c.sensitivities.filter((s) => s.antibiotic?.trim())
                    : [];
                  const sList = sens.filter((s) => s.status === 'S');
                  const iList = sens.filter((s) => s.status === 'I');
                  const rList = sens.filter((s) => s.status === 'R');

                  return (
                    <div key={row.id} className="bg-white text-[11px]">
                      {/* Clickable Row Header */}
                      <div className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/90 transition-colors">
                        <button
                          type="button"
                          onClick={() => toggleHistoryRow(row.id)}
                          aria-expanded={isRowExpanded}
                          className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap text-left cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-teal-700 shrink-0 transition-transform duration-150 ${
                              isRowExpanded ? 'rotate-180' : '-rotate-90'
                            }`}
                          />
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700">
                            {row.badgeText}
                          </span>
                          <span className="font-mono font-bold text-slate-600">
                            {c.testDate || row.date || '—'}
                          </span>
                          {c.result === 'negative' ? (
                            <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-black">
                              Negative · No Growth
                            </span>
                          ) : (
                            <>
                              <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-900 border border-rose-200 text-[10px] font-black">
                                Positive
                              </span>
                              {c.organism && (
                                <span className="font-mono font-black text-slate-900">
                                  {c.organism}
                                </span>
                              )}
                              {c.colonyCount && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 font-mono font-bold text-[10px]">
                                  {c.colonyCount}
                                </span>
                              )}
                              {sList.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black">
                                  S: {sList.length}
                                </span>
                              )}
                              {rList.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-black">
                                  R: {rList.length}
                                </span>
                              )}
                            </>
                          )}
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleHistoryRow(row.id)}
                            className="px-2 py-0.5 rounded-md border border-teal-200 bg-teal-50/60 hover:bg-teal-100 text-teal-800 text-[10px] font-black cursor-pointer"
                          >
                            {isRowExpanded ? 'Hide Details' : 'Open Details'}
                          </button>

                          {row.isDeletable && row.archivedId && onEditArchivedCulture && (
                            <button
                              type="button"
                              onClick={() => onEditArchivedCulture(row.archivedId!)}
                              className="px-2 py-0.5 rounded-md border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-800 text-[10px] font-black cursor-pointer"
                              title="Load this culture back into the editor"
                            >
                              Edit
                            </button>
                          )}

                          {row.isDeletable && row.archivedId && onDeleteArchivedCulture && (
                            <button
                              type="button"
                              onClick={() => onDeleteArchivedCulture(row.archivedId!)}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete saved culture"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expanded Full Details Panel */}
                      {isRowExpanded && (
                        <div className="px-3 py-2.5 border-t border-slate-100 bg-slate-50/60 space-y-2 text-[11px]">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                              <div className="text-[10px] font-bold text-slate-400">Test Date</div>
                              <div className="font-mono font-black text-slate-900">
                                {c.testDate || row.date || '—'}
                              </div>
                            </div>
                            <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                              <div className="text-[10px] font-bold text-slate-400">Result</div>
                              <div
                                className={`font-black ${
                                  c.result === 'negative' ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {c.result === 'negative'
                                  ? 'Negative (No Growth)'
                                  : 'Positive (Growth)'}
                              </div>
                            </div>
                            {c.result !== 'negative' && (
                              <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                                <div className="text-[10px] font-bold text-slate-400">
                                  Colony Count
                                </div>
                                <div className="font-mono font-black text-slate-900">
                                  {c.colonyCount || '—'}
                                </div>
                              </div>
                            )}
                          </div>

                          {c.result === 'negative' ? (
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>No bacterial growth isolated.</span>
                            </div>
                          ) : (
                            <>
                              <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                                <div className="text-[10px] font-bold text-slate-400">
                                  Isolated Organism
                                </div>
                                <div className="font-mono font-black text-slate-950 text-xs">
                                  {c.organism || '—'}
                                </div>
                              </div>

                              {sens.length > 0 ? (
                                <div className="space-y-1.5">
                                  <div className="text-[10.5px] font-black text-slate-700">
                                    Antibiotic Sensitivity (Antibiogram)
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                                    <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/80 border border-emerald-200">
                                      <div className="text-[10px] font-black text-emerald-900 mb-1">
                                        Sensitive (S)
                                      </div>
                                      {sList.length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                          {sList.map((abx) => (
                                            <span
                                              key={abx.id || abx.antibiotic}
                                              className="px-1.5 py-0.5 rounded bg-white border border-emerald-300 text-emerald-950 font-mono font-bold text-[10px]"
                                            >
                                              {abx.antibiotic}
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="text-[10px] text-slate-400">None</span>
                                      )}
                                    </div>

                                    <div className="px-2.5 py-1.5 rounded-lg bg-amber-50/80 border border-amber-200">
                                      <div className="text-[10px] font-black text-amber-900 mb-1">
                                        Intermediate (I)
                                      </div>
                                      {iList.length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                          {iList.map((abx) => (
                                            <span
                                              key={abx.id || abx.antibiotic}
                                              className="px-1.5 py-0.5 rounded bg-white border border-amber-300 text-amber-950 font-mono font-bold text-[10px]"
                                            >
                                              {abx.antibiotic}
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="text-[10px] text-slate-400">None</span>
                                      )}
                                    </div>

                                    <div className="px-2.5 py-1.5 rounded-lg bg-rose-50/80 border border-rose-200">
                                      <div className="text-[10px] font-black text-rose-900 mb-1">
                                        Resistant (R)
                                      </div>
                                      {rList.length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                          {rList.map((abx) => (
                                            <span
                                              key={abx.id || abx.antibiotic}
                                              className="px-1.5 py-0.5 rounded bg-white border border-rose-300 text-rose-950 font-mono font-bold text-[10px]"
                                            >
                                              {abx.antibiotic}
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="text-[10px] text-slate-400">None</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="text-[10.5px] text-slate-400 italic">
                                  No sensitivity antibiotics recorded.
                                </div>
                              )}

                              {c.notes?.trim() && (
                                <div className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                                  <span className="text-[10px] font-black text-slate-500">
                                    Notes:{' '}
                                  </span>
                                  <span className="font-bold text-slate-800">{c.notes}</span>
                                </div>
                              )}
                            </>
                          )}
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
    </div>
  );
});
