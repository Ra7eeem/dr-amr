'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Trash2,
  Pill,
  HeartPulse,
  FlaskConical,
  Stethoscope,
  AlertTriangle,
  CheckCircle2,
  Waves,
  CalendarClock,
  FileText,
  ChevronDown,
  History,
  ExternalLink,
  Video,
  Image as ImageIcon,
  Play,
  X,
  Calendar,
} from 'lucide-react';
import { toast } from 'sonner';
import { getClinicTodayDate } from '@/shared/utils/clinic-date';
import { appConfirm } from '@/shared/components/confirm-dialog-provider';
import {
  DatedClinicalEntry,
  EntExaminationData,
  InternalMedNephrologyExam,
  InternalMedVitals,
  KidneyUltrasoundSide,
  NephrologyLabsData,
  PreviousVisitSummary,
  RadiologyOrderItem,
  RadiologyResultItem,
  RenalRiskHistory,
  SonarMediaAttachment,
  SystemicExamData,
  UltrasoundReportData,
} from '../types/ent-examination.types';
import {
  calculateBmi,
  calculateBpStatus,
  calculateEgfrCkdEpi2021,
  createDefaultInternalMedExam,
  getAlbuminuriaStage,
  getClinicalRedFlags,
  NORMAL_SYSTEMIC_EXAM,
  NORMAL_ULTRASOUND_REPORT,
  QUICK_SYMPTOM_CHIPS,
} from '../utils/nephrology-calculators';
import {
  getNonEmptyRequestedLabs,
  normalizeLabName,
} from '../utils/requested-labs';
import { SonarLiveHub } from './sonar-live-hub';
import { BodyExaminationDiagram } from './body-examination-diagram';
import { UrineCultureCard, type UrineCultureHistoryRow } from './urine-culture-card';
import {
  LabOrdersResultsCard,
  type LabResultHistoryRow,
  type PendingLabOrderRow,
} from './lab-orders-results-card';
import {
  formatUrineCultureSummary,
  hasNonEmptyUrineCulture,
} from '../utils/urine-culture-catalog';
import {
  RadiologyOrdersCard,
  type PendingRadiologyOrderRow,
  type RadiologyHistoryRow,
} from './radiology-orders-card';
import {
  hasNonEmptyRadiologyOrder,
  hasNonEmptyRadiologyResult,
} from '../utils/radiology-catalog';
import { SonarWatchFile, SonarWatchState } from '../hooks/use-sonar-watcher';

interface EntPaperSheetProps {
  examData: EntExaminationData;
  patient: any;
  doctor?: any;
  previousVisits?: PreviousVisitSummary[];
  receptionBp?: { bpSystolic?: string; bpDiastolic?: string };
  onChange: (updater: (prev: EntExaminationData) => EntExaminationData) => void;
  onFileNoCommit?: (nextFileNo: string) => void;
  onRequestQuickSave?: () => void;
  onGoToPrescription?: () => void;
  onJumpToSection?: (sectionId: string, focusSelector?: string) => void;
  patientRxHistory?: any[];
  currentVisitId?: string;
  currentAppointmentId?: string;
  isPrintOnly?: boolean;
  fontScale?: number;
  onFontScaleChange?: (scale: number) => void;
  sonarWatcher?: {
    isElectronAvailable: boolean;
    state: SonarWatchState;
    isLoading: boolean;
    newFileNames: string[];
    latestDetectedFile: SonarWatchFile | null;
    selectFolder: () => Promise<any>;
    setAutoAttach: (enabled: boolean) => Promise<void>;
    refreshState: () => Promise<void>;
    openFolderInExplorer: () => Promise<void>;
    openFileExternally: (fileName: string) => Promise<void>;
    deleteFilesFromSharing?: (
      fileKeys: string[]
    ) => Promise<{ deletedCount: number; deletedFolders: number; state: SonarWatchState } | null>;
    cleanupOldSharingFiles?: (
      olderThanDays: number
    ) => Promise<{ deletedCount: number; deletedFolders: number; state: SonarWatchState } | null>;
    markSeen: (fileName?: string) => void;
  };
}

const FontScaleContext = React.createContext<number>(100);

const TOP_DIAGNOSIS_CHIPS = [
  'CKD',
  'Essential HTN',
  'T2DM',
  'UTI',
  'Renal Stones',
  'Fatty Liver',
];

function hasNonEmptyVitals(vitals?: InternalMedVitals): boolean {
  if (!vitals) return false;
  return Object.values(vitals).some((v) => String(v || '').trim().length > 0);
}

function hasNonEmptyLabs(labs?: NephrologyLabsData): boolean {
  if (!labs) return false;
  if (hasNonEmptyUrineCulture(labs.urineCulture)) return true;
  if (Array.isArray(labs.urineCultures) && labs.urineCultures.some(hasNonEmptyUrineCulture)) {
    return true;
  }
  return Object.entries(labs).some(
    ([k, v]) =>
      k !== 'labDate' &&
      k !== 'urineCulture' &&
      k !== 'urineCultures' &&
      typeof v !== 'object' &&
      String(v || '').trim().length > 0
  );
}

function hasNonEmptyVitalsOrLabs(
  vitals?: InternalMedVitals,
  labs?: NephrologyLabsData
): boolean {
  return hasNonEmptyVitals(vitals) || hasNonEmptyLabs(labs);
}

function hasAnyClinicalTextOrNumbers(
  ex: EntExaminationData,
  im: InternalMedNephrologyExam
): boolean {
  if (hasNonEmptyVitalsOrLabs(im.vitals, im.labs)) return true;
  if (String(ex.complaint || '').trim()) return true;
  if (String(ex.historyOfPresentIllness || '').trim()) return true;
  if (String(im.systemic?.clinicalExamSummary || '').trim()) return true;
  if (
    String(im.systemic?.head || '').trim() ||
    String(im.systemic?.chest || '').trim() ||
    String(im.systemic?.abdomen || '').trim() ||
    String(im.systemic?.arms || '').trim() ||
    String(im.systemic?.legs || '').trim() ||
    String(im.systemic?.kidneysNotes || '').trim() ||
    Boolean(im.systemic?.bodyDrawing) ||
    Boolean(im.systemic?.markedKidneys?.rt || im.systemic?.markedKidneys?.lt)
  ) {
    return true;
  }
  if (
    String(im.ultrasound?.summary || '').trim() ||
    String(im.ultrasound?.rtKidney?.summary || '').trim() ||
    String(im.ultrasound?.ltKidney?.summary || '').trim()
  ) {
    return true;
  }
  if (
    (Array.isArray(im.radiologyOrders) && im.radiologyOrders.some(hasNonEmptyRadiologyOrder)) ||
    (Array.isArray(im.radiologyResults) && im.radiologyResults.some(hasNonEmptyRadiologyResult))
  ) {
    return true;
  }
  if (String(ex.diagnosis || '').trim()) return true;
  if (String(ex.treatmentNotes || '').trim()) return true;
  if (String(ex.followUpDate || '').trim()) return true;
  if (Array.isArray(ex.sonarMedia) && ex.sonarMedia.length > 0) return true;
  return false;
}

function extractExtraLabList(labs?: NephrologyLabsData): Array<{ label: string; value: string }> {
  if (!labs) return [];
  const mapping: Array<[keyof NephrologyLabsData, string]> = [
    ['na', 'Na+'],
    ['ca', 'Ca(T)'],
    ['po4', 'PO4'],
    ['cholesterol', 'Chol'],
    ['tg', 'TGs'],
    ['uricAcid', 'Uric'],
    ['bloodSugar', 'Blood Sugar'],
    ['fbs', 'FBS'],
    ['ppbs', 'PPBS'],
    ['creatinineClearance', 'Cr Cl'],
    ['ph', 'pH'],
    ['pco2', 'PCO2'],
    ['hco3', 'HCO3-'],
    ['wbc', 'WBCs'],
    ['platelets', 'Plt'],
    ['esr', 'ESR'],
    ['urineProtein', 'U.Protein'],
    ['urinePus', 'U.Pus'],
    ['urineRbc', 'U.RBCs'],
    ['protein24h', '24h Prot'],
    ['urineCasts', 'Casts'],
    ['urineCrystals', 'Crystals'],
    ['bilirubin', 'Bil'],
    ['totalProtein', 'Total Prot'],
    ['albumin', 'ALB'],
    ['alt', 'ALT'],
    ['ast', 'AST'],
    ['inr', 'INR'],
    ['ldl', 'LDL'],
    ['ferritin', 'Ferritin'],
    ['tsat', 'TSAT'],
    ['pth', 'iPTH'],
    ['vitD', 'Vit D'],
  ];
  const out: Array<{ label: string; value: string }> = [];
  for (const [k, label] of mapping) {
    const val = String(labs[k] || '').trim();
    if (val) out.push({ label, value: val });
  }
  if (hasNonEmptyUrineCulture(labs.urineCulture)) {
    const ucSummary = formatUrineCultureSummary(labs.urineCulture);
    if (ucSummary) out.push({ label: 'Urine C/S', value: ucSummary });
  }
  if (Array.isArray(labs.urineCultures)) {
    for (const archivedUc of labs.urineCultures) {
      if (!hasNonEmptyUrineCulture(archivedUc)) continue;
      const ucSummary = formatUrineCultureSummary(archivedUc);
      if (ucSummary) out.push({ label: 'Urine C/S', value: ucSummary });
    }
  }
  return out;
}

const PaperTextarea = React.memo(
  function PaperTextarea({
    value,
    onChange,
    onFocus,
    className = '',
    placeholder = '',
    rows = 1,
    readOnly = false,
    baseFontSize = 13,
    fillHeight = false,
  }: {
    value?: string;
    onChange?: (val: string) => void;
    onFocus?: () => void;
    className?: string;
    placeholder?: string;
    rows?: number;
    readOnly?: boolean;
    baseFontSize?: number;
    fillHeight?: boolean;
  }) {
    const ref = React.useRef<HTMLTextAreaElement>(null);
    const onChangeRef = React.useRef(onChange);
    const onFocusRef = React.useRef(onFocus);
    onChangeRef.current = onChange;
    onFocusRef.current = onFocus;

    const fontScale = React.useContext(FontScaleContext) || 100;
    const scale = fontScale / 100;

    const syncHeight = React.useCallback(() => {
      const el = ref.current;
      if (!el || el.offsetParent === null) return;
      if (fillHeight && !readOnly) {
        el.style.height = '';
        return;
      }
      el.style.height = 'auto';
      const minHeight = rows * Math.round(baseFontSize * 1.45 * scale);
      el.style.height = `${Math.max(el.scrollHeight, minHeight)}px`;
    }, [rows, baseFontSize, scale, fillHeight, readOnly]);

    React.useLayoutEffect(() => {
      syncHeight();
    }, [value, syncHeight]);

    React.useEffect(() => {
      if (readOnly || fillHeight) return;
      const el = ref.current;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(() => {
        syncHeight();
      });
      ro.observe(el);
      return () => ro.disconnect();
    }, [readOnly, fillHeight, syncHeight]);

    if (readOnly) {
      return (
        <div
          data-exam-value="true"
          style={{
            fontSize: `calc(${baseFontSize}px * ${scale})`,
            lineHeight: 1.45,
            minHeight: `${rows * Math.round(baseFontSize * 1.45 * scale)}px`,
          }}
          className={`w-full border-b border-dotted border-black bg-transparent px-1 py-0.5 font-bold text-slate-900 whitespace-pre-wrap break-words ${className}`}
        >
          {value || ''}
        </div>
      );
    }

    return (
      <textarea
        ref={ref}
        rows={rows}
        value={value || ''}
        readOnly={readOnly}
        placeholder={readOnly ? '' : placeholder}
        onFocus={() => onFocusRef.current?.()}
        onChange={(e) => {
          onChangeRef.current?.(e.target.value);
          if (fillHeight && !readOnly) return;
          e.target.style.height = 'auto';
          const minHeight = rows * Math.round(baseFontSize * 1.45 * scale);
          e.target.style.height = `${Math.max(e.target.scrollHeight, minHeight)}px`;
        }}
        style={{
          fontSize: `calc(${baseFontSize}px * ${scale})`,
          lineHeight: 1.45,
        }}
        className={`w-full rounded-xl border border-slate-200 bg-white focus:border-[#0B7B5E] focus:ring-2 focus:ring-emerald-500/15 px-2.5 py-1.5 font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none resize-none transition-colors print:rounded-none print:border-0 print:border-b print:border-dotted print:border-black print:bg-transparent print:px-1 print:py-0.5 print:placeholder:text-transparent ${
          fillHeight && !readOnly
            ? 'flex-1 h-full min-h-[115px] overflow-y-auto'
            : 'overflow-hidden'
        } ${className}`}
      />
    );
  },
  (prev, next) =>
    prev.value === next.value &&
    prev.readOnly === next.readOnly &&
    prev.rows === next.rows &&
    prev.placeholder === next.placeholder &&
    prev.className === next.className &&
    prev.baseFontSize === next.baseFontSize &&
    prev.fillHeight === next.fillHeight
);

const MetricBox = React.memo(function MetricBox({
  label,
  unit,
  hint,
  value,
  onChange,
  placeholder = '',
  highlight = false,
  readOnly = false,
  inputRef,
}: {
  label: string;
  unit?: string;
  hint?: string;
  value?: string;
  onChange: (val: string) => void;
  placeholder?: string;
  highlight?: boolean;
  readOnly?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <label
      className={`flex flex-col gap-0.5 px-2 py-1.5 rounded-xl border transition-all ${
        highlight
          ? 'bg-amber-50/70 border-amber-300 focus-within:border-amber-500'
          : 'bg-white border-slate-200 focus-within:border-[#0B7B5E]'
      } print:p-1 print:rounded-none print:bg-transparent print:border-slate-300`}
    >
      <div className="flex items-center justify-between gap-1">
        <span dir="ltr" className="text-[10.5px] font-black text-slate-700 leading-tight truncate">
          {label}
        </span>
        {unit && (
          <span dir="ltr" className="text-[9.5px] font-bold text-slate-400 font-mono">
            {unit}
          </span>
        )}
      </div>
      <input
        ref={inputRef}
        type="text"
        dir="ltr"
        readOnly={readOnly}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={readOnly ? '' : placeholder}
        className="w-full bg-transparent text-sm font-mono font-black text-slate-900 placeholder:font-normal placeholder:text-slate-300 focus:outline-none print:text-xs"
      />
      {hint && (
        <span className="text-[9.5px] font-mono font-bold text-slate-500 truncate print:hidden">
          {hint}
        </span>
      )}
    </label>
  );
});

interface DatedVitalsRow {
  id: string;
  date: string;
  time?: string;
  badgeText: string;
  vitals: InternalMedVitals;
  isDeletable: boolean;
}

interface DatedLabsRow {
  id: string;
  date: string;
  time?: string;
  badgeText: string;
  labs: NephrologyLabsData;
  isEditableDate: boolean;
  isDeletable: boolean;
}

interface UnifiedHistoryCard {
  id: string;
  date: string;
  time?: string;
  badgeText: string;
  badgeClass: string;
  complaint?: string;
  historyOfPresentIllness?: string;
  vitals?: InternalMedVitals;
  labs?: NephrologyLabsData;
  systemic?: SystemicExamData;
  ultrasound?: UltrasoundReportData;
  radiologyOrders?: RadiologyOrderItem[];
  radiologyResults?: RadiologyResultItem[];
  investigations?: EntExaminationData['investigations'];
  sonarMedia?: SonarMediaAttachment[];
  diagnosis?: string;
  treatmentNotes?: string;
  followUpDate?: string;
  prescriptionItems?: Array<{
    drugName: string;
    concentration?: string;
    dose?: string;
    frequency?: string;
    duration?: string;
  }>;
  additionalVisits?: Array<{ label?: string; date?: string; notes?: string }>;
}

/**
 * استمارة الكشف الملمومة والموحدة في صفحة واحدة لعيادة د. عمرو
 */
export function EntPaperSheet({
  examData,
  patient,
  doctor,
  previousVisits = [],
  receptionBp,
  onChange,
  onFileNoCommit,
  onRequestQuickSave,
  onGoToPrescription,
  onJumpToSection,
  patientRxHistory = [],
  currentVisitId,
  currentAppointmentId,
  isPrintOnly = false,
  fontScale = 100,
  sonarWatcher,
}: EntPaperSheetProps) {
  const internalMed: InternalMedNephrologyExam = useMemo(() => {
    const def = createDefaultInternalMedExam();
    const cur = examData.internalMed;
    if (!cur) return def;
    return {
      vitals: { ...def.vitals, ...(cur.vitals || {}) },
      renalHistory: { ...def.renalHistory, ...(cur.renalHistory || {}) },
      systemic: { ...def.systemic, ...(cur.systemic || {}) },
      labs: { ...def.labs, ...(cur.labs || {}) },
      ultrasound: {
        ...def.ultrasound,
        ...(cur.ultrasound || {}),
        rtKidney: { ...(cur.ultrasound?.rtKidney || {}) },
        ltKidney: { ...(cur.ultrasound?.ltKidney || {}) },
      },
      radiologyOrders: Array.isArray(cur.radiologyOrders) ? cur.radiologyOrders : [],
      radiologyResults: Array.isArray(cur.radiologyResults) ? cur.radiologyResults : [],
      dietAndAdvice: Array.isArray(cur.dietAndAdvice) ? cur.dietAndAdvice : [],
    };
  }, [examData.internalMed]);

  const sonarMedia: SonarMediaAttachment[] = examData.sonarMedia || [];
  const datedEntries: DatedClinicalEntry[] = useMemo(
    () => (Array.isArray(examData.datedEntries) ? examData.datedEntries : []),
    [examData.datedEntries]
  );

  const currentVisitNum = previousVisits.length + 1;
  const activeEntryDate =
    examData.activeEntryDate ||
    internalMed.labs.labDate ||
    examData.date ||
    getClinicTodayDate();
  const isAddedNowMode = examData.activeEntryMode === 'added_now';

  const vitalsFirstInputRef = useRef<HTMLInputElement | null>(null);
  const creatinineInputRef = useRef<HTMLInputElement | null>(null);

  // إبقاء التفاصيل الثانوية مطوية افتراضياً حتى تظل الصفحة ملمومة وهادئة
  const [showExtraDemographics, setShowExtraDemographics] = useState(false);
  const [showExtraVitals, setShowExtraVitals] = useState(false);
  const [showDetailedHistory, setShowDetailedHistory] = useState(false);
  const [showSymptomChips, setShowSymptomChips] = useState(false);
  const [showDetailedExam, setShowDetailedExam] = useState(false);
  const [showExtraLabs, setShowExtraLabs] = useState(false);
  const [showLabsHistory, setShowLabsHistory] = useState(false);
  const [selectedLabHistoryId, setSelectedLabHistoryId] = useState<string>('ALL');
  const [showDetailedUs, setShowDetailedUs] = useState(false);
  const [collapsedHistoryIds, setCollapsedHistoryIds] = useState<Record<string, boolean>>({});
  const [showAllOlderCards, setShowAllOlderCards] = useState(false);
  const [showQuickAdditionalVisits, setShowQuickAdditionalVisits] = useState(() =>
    Boolean(
      examData.secondVisitNotes?.trim() ||
        examData.additionalVisits?.some((v) => String(v.notes || '').trim())
    )
  );
  const [previewHistorySonar, setPreviewHistorySonar] = useState<SonarMediaAttachment | null>(null);
  const [selectedSonarVideo, setSelectedSonarVideo] = useState<{
    key: string;
    title: string;
    subtitle?: string;
    attachedId?: string;
  } | null>(null);
  const [useGeneralSonarSummary, setUseGeneralSonarSummary] = useState(false);

  // اختيار أول فيديو مرفق تلقائياً إذا لم يُختر فيديو بعد
  useEffect(() => {
    if (!selectedSonarVideo && sonarMedia.length > 0) {
      const first = sonarMedia[0];
      setSelectedSonarVideo({
        key: first.originalFileName || first.id,
        title: first.label || first.fileName,
        subtitle: first.visitDate,
        attachedId: first.id,
      });
    }
  }, [sonarMedia, selectedSonarVideo]);

  const isEditingVideoSummary = Boolean(selectedSonarVideo && !useGeneralSonarSummary);
  const activeAttachedSonarItem = selectedSonarVideo
    ? sonarMedia.find(
        (m) =>
          m.id === selectedSonarVideo.attachedId ||
          (m.originalFileName || m.id) === selectedSonarVideo.key
      )
    : undefined;
  const activeSonarSummaryText =
    isEditingVideoSummary && selectedSonarVideo
      ? activeAttachedSonarItem?.notes ??
        internalMed.ultrasound.videoSummaries?.[selectedSonarVideo.key] ??
        ''
      : internalMed.ultrasound.summary || '';

  const handleActiveSonarSummaryChange = (val: string) => {
    if (isEditingVideoSummary && selectedSonarVideo) {
      const targetKey = selectedSonarVideo.key;
      const targetId = selectedSonarVideo.attachedId;
      onChange((prev) => {
        const baseIm = prev.internalMed
          ? {
              ...createDefaultInternalMedExam(),
              ...prev.internalMed,
              ultrasound: { ...(prev.internalMed.ultrasound || {}) },
            }
          : createDefaultInternalMedExam();
        const prevMap = baseIm.ultrasound.videoSummaries || {};
        const updatedMedia = Array.isArray(prev.sonarMedia)
          ? prev.sonarMedia.map((m) =>
              m.id === targetId || (m.originalFileName || m.id) === targetKey
                ? { ...m, notes: val }
                : m
            )
          : prev.sonarMedia;

        return {
          ...prev,
          sonarMedia: updatedMedia,
          internalMed: {
            ...baseIm,
            ultrasound: {
              ...baseIm.ultrasound,
              videoSummaries: {
                ...prevMap,
                [targetKey]: val,
              },
            },
          },
        };
      });
    } else {
      setUsField('summary', val);
    }
  };

  // الحسابات اللحظية للزيارة الحالية
  const egfrResult = useMemo(
    () => calculateEgfrCkdEpi2021(internalMed.labs.creatinine, patient?.age, patient?.gender),
    [internalMed.labs.creatinine, patient?.age, patient?.gender]
  );
  const bmiResult = useMemo(
    () => calculateBmi(internalMed.vitals.weightKg, internalMed.vitals.heightCm),
    [internalMed.vitals.weightKg, internalMed.vitals.heightCm]
  );
  const bpResult = useMemo(
    () => calculateBpStatus(internalMed.vitals.bpSystolic, internalMed.vitals.bpDiastolic),
    [internalMed.vitals.bpSystolic, internalMed.vitals.bpDiastolic]
  );
  const albuminuriaStage = useMemo(
    () => getAlbuminuriaStage(internalMed.labs.acr),
    [internalMed.labs.acr]
  );
  const redFlags = useMemo(
    () => getClinicalRedFlags(internalMed.vitals, internalMed.labs, egfrResult),
    [internalMed.vitals, internalMed.labs, egfrResult]
  );

  // سجل الأرقام الحيوية السابقة بالتاريخ (يظهر مباشرة داخل قسم العلامات الحيوية!)
  const vitalsHistoryRows: DatedVitalsRow[] = useMemo(() => {
    const rows: DatedVitalsRow[] = [];

    for (const entry of datedEntries) {
      if (!hasNonEmptyVitals(entry.vitals)) continue;
      rows.push({
        id: entry.id,
        date: entry.recordedDate || getClinicTodayDate(),
        time: entry.recordedTime,
        badgeText: 'قراءة مسجلة',
        vitals: entry.vitals!,
        isDeletable: true,
      });
    }

    for (const pv of previousVisits) {
      if (hasNonEmptyVitals(pv.vitals)) {
        rows.push({
          id: `pv_v_${pv.id}`,
          date: pv.activeEntryDate || pv.clinicDate || '',
          badgeText: `زيارة #${pv.visitNumber}`,
          vitals: pv.vitals!,
          isDeletable: false,
        });
      }
      if (Array.isArray(pv.datedEntries)) {
        for (const sub of pv.datedEntries) {
          if (!hasNonEmptyVitals(sub.vitals)) continue;
          rows.push({
            id: `pv_subv_${pv.id}_${sub.id}`,
            date: sub.recordedDate || pv.clinicDate || '',
            time: sub.recordedTime,
            badgeText: `زيارة #${pv.visitNumber} · قراءة`,
            vitals: sub.vitals!,
            isDeletable: false,
          });
        }
      }
    }

    return rows.sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') ||
        (b.time || '').localeCompare(a.time || '')
    );
  }, [datedEntries, previousVisits]);

  // سجل التحاليل السابقة بالتاريخ (يظهر مباشرة داخل قسم التحاليل!)
  const labsHistoryRows: DatedLabsRow[] = useMemo(() => {
    const rows: DatedLabsRow[] = [];

    for (const entry of datedEntries) {
      if (!hasNonEmptyLabs(entry.labs)) continue;
      rows.push({
        id: entry.id,
        date: entry.recordedDate || getClinicTodayDate(),
        time: entry.recordedTime,
        badgeText: 'تحاليل مسجلة',
        labs: entry.labs!,
        isEditableDate: true,
        isDeletable: true,
      });
    }

    for (const pv of previousVisits) {
      if (hasNonEmptyLabs(pv.labs)) {
        rows.push({
          id: `pv_l_${pv.id}`,
          date: pv.activeEntryDate || pv.clinicDate || '',
          badgeText: `زيارة #${pv.visitNumber}`,
          labs: pv.labs!,
          isEditableDate: false,
          isDeletable: false,
        });
      }
      if (Array.isArray(pv.datedEntries)) {
        for (const sub of pv.datedEntries) {
          if (!hasNonEmptyLabs(sub.labs)) continue;
          rows.push({
            id: `pv_subl_${pv.id}_${sub.id}`,
            date: sub.recordedDate || pv.clinicDate || '',
            time: sub.recordedTime,
            badgeText: `زيارة #${pv.visitNumber} · إضافة`,
            labs: sub.labs!,
            isEditableDate: false,
            isDeletable: false,
          });
        }
      }
    }

    return rows.sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') ||
        (b.time || '').localeCompare(a.time || '')
    );
  }, [datedEntries, previousVisits]);

  // سجل مزارع البول السابقة (المحفوظة في نفس الزيارة + الزيارات السابقة)
  const urineCultureHistoryRows: UrineCultureHistoryRow[] = useMemo(() => {
    const rows: UrineCultureHistoryRow[] = [];

    const currentArchived = Array.isArray(internalMed.labs.urineCultures)
      ? internalMed.labs.urineCultures
      : [];
    currentArchived.forEach((uc, idx) => {
      if (!hasNonEmptyUrineCulture(uc)) return;
      const archivedId = uc.id || `cur_uc_${idx}`;
      rows.push({
        id: `cur_archived_${archivedId}`,
        date: uc.testDate || activeEntryDate || '',
        badgeText: 'Saved',
        culture: uc,
        isDeletable: true,
        archivedId,
      });
    });

    for (const entry of datedEntries) {
      if (hasNonEmptyUrineCulture(entry.labs?.urineCulture)) {
        rows.push({
          id: `de_uc_${entry.id}`,
          date: entry.labs!.urineCulture!.testDate || entry.recordedDate || '',
          badgeText: 'Saved Lab',
          culture: entry.labs!.urineCulture!,
          isDeletable: false,
        });
      }
      if (Array.isArray(entry.labs?.urineCultures)) {
        entry.labs!.urineCultures.forEach((uc, idx) => {
          if (!hasNonEmptyUrineCulture(uc)) return;
          rows.push({
            id: `de_ucs_${entry.id}_${uc.id || idx}`,
            date: uc.testDate || entry.recordedDate || '',
            badgeText: 'Saved Lab',
            culture: uc,
            isDeletable: false,
          });
        });
      }
    }

    for (const pv of previousVisits) {
      const pvDate = pv.activeEntryDate || pv.clinicDate || '';
      if (hasNonEmptyUrineCulture(pv.labs?.urineCulture)) {
        rows.push({
          id: `pv_uc_${pv.id}`,
          date: pv.labs!.urineCulture!.testDate || pvDate,
          badgeText: `Visit #${pv.visitNumber}`,
          culture: pv.labs!.urineCulture!,
          isDeletable: false,
        });
      }
      if (Array.isArray(pv.labs?.urineCultures)) {
        pv.labs!.urineCultures.forEach((uc, idx) => {
          if (!hasNonEmptyUrineCulture(uc)) return;
          rows.push({
            id: `pv_ucs_${pv.id}_${uc.id || idx}`,
            date: uc.testDate || pvDate,
            badgeText: `Visit #${pv.visitNumber}`,
            culture: uc,
            isDeletable: false,
          });
        });
      }
      if (Array.isArray(pv.datedEntries)) {
        for (const sub of pv.datedEntries) {
          if (hasNonEmptyUrineCulture(sub.labs?.urineCulture)) {
            rows.push({
              id: `pv_sub_uc_${pv.id}_${sub.id}`,
              date: sub.labs!.urineCulture!.testDate || sub.recordedDate || pvDate,
              badgeText: `Visit #${pv.visitNumber}`,
              culture: sub.labs!.urineCulture!,
              isDeletable: false,
            });
          }
          if (Array.isArray(sub.labs?.urineCultures)) {
            sub.labs!.urineCultures.forEach((uc, idx) => {
              if (!hasNonEmptyUrineCulture(uc)) return;
              rows.push({
                id: `pv_sub_ucs_${pv.id}_${sub.id}_${uc.id || idx}`,
                date: uc.testDate || sub.recordedDate || pvDate,
                badgeText: `Visit #${pv.visitNumber}`,
                culture: uc,
                isDeletable: false,
              });
            });
          }
        }
      }
    }

    return rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [internalMed.labs.urineCultures, activeEntryDate, datedEntries, previousVisits]);

  // الأشعة المطلوبة في الزيارات السابقة (أو الإضافات المؤرخة) ولم يُسجّل لها نتيجة بعد (تظهر تلقائياً لإدخال ملخصها الآن)
  const pendingPreviousRadiologyOrders: PendingRadiologyOrderRow[] = useMemo(() => {
    const answeredInPriorEntries = new Set<string>();
    const collectAnswered = (resList?: RadiologyResultItem[]) => {
      if (!Array.isArray(resList)) return;
      for (const r of resList) {
        if (r?.orderId && hasNonEmptyRadiologyResult(r)) {
          answeredInPriorEntries.add(r.orderId);
        }
      }
    };

    for (const entry of datedEntries) {
      collectAnswered(entry.radiologyResults);
    }
    for (const pv of previousVisits) {
      collectAnswered(pv.radiologyResults);
      if (Array.isArray(pv.datedEntries)) {
        for (const sub of pv.datedEntries) collectAnswered(sub.radiologyResults);
      }
    }

    const pending: PendingRadiologyOrderRow[] = [];
    const seenOrderIds = new Set<string>();
    const addOrders = (
      ordList: RadiologyOrderItem[] | undefined,
      visitNumber: number,
      visitDate: string
    ) => {
      if (!Array.isArray(ordList)) return;
      for (const ord of ordList) {
        if (!hasNonEmptyRadiologyOrder(ord)) continue;
        if (!ord.id || seenOrderIds.has(ord.id) || answeredInPriorEntries.has(ord.id)) continue;
        seenOrderIds.add(ord.id);
        pending.push({ order: ord, visitNumber, visitDate });
      }
    };

    for (const entry of datedEntries) {
      addOrders(entry.radiologyOrders, currentVisitNum, entry.recordedDate || '');
    }
    for (const pv of previousVisits) {
      const pvDate = pv.activeEntryDate || pv.clinicDate || '';
      addOrders(pv.radiologyOrders, pv.visitNumber, pvDate);
      if (Array.isArray(pv.datedEntries)) {
        for (const sub of pv.datedEntries) {
          addOrders(sub.radiologyOrders, pv.visitNumber, sub.recordedDate || pvDate);
        }
      }
    }

    return pending.sort((a, b) =>
      (b.order.requestedDate || b.visitDate || '').localeCompare(
        a.order.requestedDate || a.visitDate || ''
      )
    );
  }, [datedEntries, previousVisits, currentVisitNum]);

  // سجل نتائج الأشعة السابقة عبر الزيارات والإضافات المؤرخة
  const radiologyHistoryRows: RadiologyHistoryRow[] = useMemo(() => {
    const rows: RadiologyHistoryRow[] = [];
    for (const entry of datedEntries) {
      if (!Array.isArray(entry.radiologyResults)) continue;
      entry.radiologyResults.forEach((r, idx) => {
        if (!hasNonEmptyRadiologyResult(r)) return;
        rows.push({
          id: `de_rad_${entry.id}_${r.id || idx}`,
          date: r.resultDate || entry.recordedDate || '',
          badgeText: 'Saved Entry',
          result: r,
        });
      });
    }
    for (const pv of previousVisits) {
      const pvDate = pv.activeEntryDate || pv.clinicDate || '';
      if (Array.isArray(pv.radiologyResults)) {
        pv.radiologyResults.forEach((r, idx) => {
          if (!hasNonEmptyRadiologyResult(r)) return;
          rows.push({
            id: `pv_rad_${pv.id}_${r.id || idx}`,
            date: r.resultDate || pvDate,
            badgeText: `Visit #${pv.visitNumber}`,
            result: r,
          });
        });
      }
      if (Array.isArray(pv.datedEntries)) {
        for (const sub of pv.datedEntries) {
          if (!Array.isArray(sub.radiologyResults)) continue;
          sub.radiologyResults.forEach((r, idx) => {
            if (!hasNonEmptyRadiologyResult(r)) return;
            rows.push({
              id: `pv_sub_rad_${pv.id}_${sub.id}_${r.id || idx}`,
              date: r.resultDate || sub.recordedDate || pvDate,
              badgeText: `Visit #${pv.visitNumber}`,
              result: r,
            });
          });
        }
      }
    }
    return rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [datedEntries, previousVisits]);

  // التحاليل المطلوبة في الزيارات السابقة ولم يُسجّل لها نتيجة بعد (تظهر تلقائياً لإدخال نتيجتها الآن)
  const pendingPreviousLabOrders: PendingLabOrderRow[] = useMemo(() => {
    // نبني قائمة زمنية من الأقدم للأحدث حتى لا يُلغي تحليل قديم (نفس الاسم) طلباً جديداً في زيارة أحدث
    const timeline: Array<{
      visitNumber: number;
      visitDate: string;
      inv?: EntExaminationData['investigations'];
    }> = [];

    // previousVisits مرتبة من الأحدث للأقدم، فنقرؤها بالعكس (من الأقدم للأحدث)
    for (let i = previousVisits.length - 1; i >= 0; i--) {
      const pv = previousVisits[i];
      const pvDate = pv.activeEntryDate || pv.clinicDate || '';
      if (Array.isArray(pv.datedEntries)) {
        for (let j = pv.datedEntries.length - 1; j >= 0; j--) {
          const sub = pv.datedEntries[j];
          timeline.push({
            visitNumber: pv.visitNumber,
            visitDate: sub.recordedDate || pvDate,
            inv: sub.investigations,
          });
        }
      }
      timeline.push({
        visitNumber: pv.visitNumber,
        visitDate: pvDate,
        inv: pv.investigations,
      });
    }

    // datedEntries للزيارة الحالية (من الأقدم للأحدث)
    for (let i = datedEntries.length - 1; i >= 0; i--) {
      const entry = datedEntries[i];
      timeline.push({
        visitNumber: currentVisitNum,
        visitDate: entry.recordedDate || '',
        inv: entry.investigations,
      });
    }

    const pendingMap = new Map<string, PendingLabOrderRow>();

    for (const step of timeline) {
      // 1. أي نتيجة مسجلة في هذه الخطوة تغلق الطلبات السابقة المطابقة لها فقط
      if (Array.isArray(step.inv?.presentList)) {
        for (const p of step.inv.presentList) {
          const hasVal =
            Boolean(String(p?.revealed || '').trim()) ||
            (Array.isArray(p?.attachments) && p.attachments.length > 0);
          if (!hasVal) continue;
          if (p.orderId) {
            for (const [k, row] of pendingMap.entries()) {
              if (row.item.id === p.orderId) pendingMap.delete(k);
            }
          }
          if (p.name?.trim()) {
            pendingMap.delete(normalizeLabName(p.name));
          }
        }
      }

      // 2. أي تحاليل مطلوبة في هذه الخطوة (ولم تُكتب لها نتيجة مباشرة في نفس السطر) تضاف كـ Pending
      const requested = getNonEmptyRequestedLabs(step.inv);
      for (const item of requested) {
        if (String(item.revealed || '').trim()) continue;
        const normName = normalizeLabName(item.name);
        if (!normName) continue;
        pendingMap.set(normName, {
          item,
          visitNumber: step.visitNumber,
          visitDate: step.visitDate,
        });
      }
    }

    return Array.from(pendingMap.values()).reverse();
  }, [datedEntries, previousVisits, currentVisitNum]);

  // سجل نتائج التحاليل السابقة (Present) عبر الزيارات
  const historyLabResults: LabResultHistoryRow[] = useMemo(() => {
    const rows: LabResultHistoryRow[] = [];
    const pushFromInv = (
      inv: EntExaminationData['investigations'] | undefined,
      prefix: string,
      badgeText: string,
      fallbackDate: string
    ) => {
      if (!Array.isArray(inv?.presentList)) return;
      inv.presentList.forEach((item, idx) => {
        const hasVal =
          Boolean(String(item?.revealed || '').trim()) ||
          (Array.isArray(item?.attachments) && item.attachments.length > 0);
        if (!item?.name?.trim() || !hasVal) return;
        rows.push({
          id: `${prefix}_${item.id || idx}`,
          date: item.date || fallbackDate,
          badgeText,
          item,
        });
      });
    };

    for (const entry of datedEntries) {
      pushFromInv(entry.investigations, `de_lab_${entry.id}`, 'Saved Entry', entry.recordedDate || '');
    }
    for (const pv of previousVisits) {
      const pvDate = pv.activeEntryDate || pv.clinicDate || '';
      pushFromInv(pv.investigations, `pv_lab_${pv.id}`, `Visit #${pv.visitNumber}`, pvDate);
      if (Array.isArray(pv.datedEntries)) {
        for (const sub of pv.datedEntries) {
          pushFromInv(
            sub.investigations,
            `pv_sub_lab_${pv.id}_${sub.id}`,
            `Visit #${pv.visitNumber}`,
            sub.recordedDate || pvDate
          );
        }
      }
    }

    return rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [datedEntries, previousVisits]);

  const latestPriorVitals = vitalsHistoryRows[0]?.vitals;
  const latestPriorLabs = labsHistoryRows[0]?.labs;

  // السجل الكامل الملموم لكل الزيارات والتفاصيل السابقة بالتاريخ
  const unifiedHistoryCards: UnifiedHistoryCard[] = useMemo(() => {
    const cards: UnifiedHistoryCard[] = [];

    for (const entry of datedEntries) {
      const hasClinical =
        entry.kind === 'full_visit_snapshot' ||
        Boolean(
          entry.complaint?.trim() ||
            entry.diagnosis?.trim() ||
            entry.clinicalExamSummary?.trim() ||
            entry.ultrasoundSummary?.trim() ||
            entry.treatmentNotes?.trim() ||
            (Array.isArray(entry.sonarMedia) && entry.sonarMedia.length > 0) ||
            hasNonEmptyVitalsOrLabs(entry.vitals, entry.labs)
        );
      if (!hasClinical) continue;
      cards.push({
        id: entry.id,
        date: entry.recordedDate || getClinicTodayDate(),
        time: entry.recordedTime,
        badgeText:
          entry.kind === 'full_visit_snapshot'
            ? 'تفاصيل مسجلة بالتاريخ'
            : entry.kind === 'vitals_only'
            ? 'قياسات حيوية بالتاريخ'
            : 'تحاليل بالتاريخ',
        badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
        complaint: entry.complaint,
        historyOfPresentIllness: entry.historyOfPresentIllness,
        vitals: entry.vitals,
        labs: entry.labs,
        systemic:
          entry.clinicalExamSummary || entry.bodyExam
            ? {
                clinicalExamSummary: entry.clinicalExamSummary,
                head: entry.bodyExam?.head,
                chest: entry.bodyExam?.chest,
                abdomen: entry.bodyExam?.abdomen,
                arms: entry.bodyExam?.arms,
                legs: entry.bodyExam?.legs,
                kidneysNotes: entry.bodyExam?.kidneysNotes,
                markedKidneys: entry.bodyExam?.markedKidneys,
                bodyDrawing: entry.bodyExam?.bodyDrawing,
              }
            : undefined,
        ultrasound:
          entry.ultrasoundSummary || entry.rtKidneySummary || entry.ltKidneySummary
            ? {
                summary: entry.ultrasoundSummary,
                rtKidney: entry.rtKidneySummary ? { summary: entry.rtKidneySummary } : undefined,
                ltKidney: entry.ltKidneySummary ? { summary: entry.ltKidneySummary } : undefined,
              }
            : undefined,
        sonarMedia: Array.isArray(entry.sonarMedia) ? entry.sonarMedia : undefined,
        diagnosis: entry.diagnosis,
        treatmentNotes: entry.treatmentNotes,
        followUpDate: entry.followUpDate,
      });
    }

    for (const pv of previousVisits) {
      cards.push({
        id: pv.id,
        date: pv.activeEntryDate || pv.clinicDate,
        badgeText: `زيارة #${pv.visitNumber}`,
        badgeClass: 'bg-[#E3F5EE] text-[#074C3A] border-[#B7E1D2]',
        complaint: pv.complaint,
        historyOfPresentIllness: pv.historyOfPresentIllness,
        vitals: pv.vitals,
        labs: pv.labs,
        systemic: pv.systemic,
        ultrasound: pv.ultrasound,
        radiologyOrders: pv.radiologyOrders,
        radiologyResults: pv.radiologyResults,
        investigations: pv.investigations,
        sonarMedia: pv.sonarMedia,
        diagnosis: pv.diagnosis,
        treatmentNotes: pv.treatmentNotes,
        followUpDate: pv.followUpDate,
        prescriptionItems: pv.prescriptionItems,
        additionalVisits: pv.additionalVisits,
      });

      if (Array.isArray(pv.datedEntries)) {
        for (const sub of pv.datedEntries) {
          const hasSubContent =
            sub.kind === 'full_visit_snapshot' ||
            Boolean(
              sub.complaint?.trim() ||
                sub.diagnosis?.trim() ||
                sub.clinicalExamSummary?.trim() ||
                sub.bodyExam?.head?.trim() ||
                sub.bodyExam?.chest?.trim() ||
                sub.bodyExam?.abdomen?.trim() ||
                sub.bodyExam?.arms?.trim() ||
                sub.bodyExam?.legs?.trim() ||
                sub.ultrasoundSummary?.trim() ||
                sub.rtKidneySummary?.trim() ||
                sub.ltKidneySummary?.trim() ||
                sub.treatmentNotes?.trim() ||
                (Array.isArray(sub.sonarMedia) && sub.sonarMedia.length > 0)
            );
          if (!hasSubContent) continue;
          cards.push({
            id: `${pv.id}_${sub.id}`,
            date: sub.recordedDate || pv.clinicDate,
            time: sub.recordedTime,
            badgeText: `زيارة #${pv.visitNumber} · إضافة بالتاريخ`,
            badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
            complaint: sub.complaint,
            historyOfPresentIllness: sub.historyOfPresentIllness,
            vitals: sub.vitals,
            labs: sub.labs,
            systemic:
              sub.clinicalExamSummary || sub.bodyExam
                ? {
                    clinicalExamSummary: sub.clinicalExamSummary,
                    head: sub.bodyExam?.head,
                    chest: sub.bodyExam?.chest,
                    abdomen: sub.bodyExam?.abdomen,
                    arms: sub.bodyExam?.arms,
                    legs: sub.bodyExam?.legs,
                    kidneysNotes: sub.bodyExam?.kidneysNotes,
                    markedKidneys: sub.bodyExam?.markedKidneys,
                    bodyDrawing: sub.bodyExam?.bodyDrawing,
                  }
                : undefined,
            ultrasound:
              sub.ultrasoundSummary || sub.rtKidneySummary || sub.ltKidneySummary
                ? {
                    summary: sub.ultrasoundSummary,
                    rtKidney: sub.rtKidneySummary ? { summary: sub.rtKidneySummary } : undefined,
                    ltKidney: sub.ltKidneySummary ? { summary: sub.ltKidneySummary } : undefined,
                  }
                : undefined,
            sonarMedia: Array.isArray(sub.sonarMedia) ? sub.sonarMedia : undefined,
            diagnosis: sub.diagnosis,
            treatmentNotes: sub.treatmentNotes,
            followUpDate: sub.followUpDate,
          });
        }
      }
    }

    return cards.sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') ||
        (b.time || '').localeCompare(a.time || '')
    );
  }, [datedEntries, previousVisits]);

  // الأدوية الموصوفة عبر الزيارات (اسم الدواء فقط في سطر واحد لكل تاريخ، بدون جرعات أو إرشادات)
  const formatTreatmentDate = (isoDate: string): string => {
    const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : isoDate;
  };

  const treatmentDrugsByDate = useMemo(() => {
    const byDate = new Map<string, { names: string[]; seen: Set<string> }>();
    const normalizeDateKey = (rawDate?: string | null): string => {
      const str = String(rawDate || '').trim();
      if (!str) return getClinicTodayDate();
      const isoMatch = str.match(/^\d{4}-\d{2}-\d{2}/);
      return isoMatch ? isoMatch[0] : str.slice(0, 10);
    };
    const addDrugForDate = (dateKey: string, it: any) => {
      const cleanName = String(it?.drugName || '').trim();
      if (!cleanName) return;
      const lower = cleanName.toLowerCase();
      let bucket = byDate.get(dateKey);
      if (!bucket) {
        bucket = { names: [], seen: new Set<string>() };
        byDate.set(dateKey, bucket);
      }
      if (!bucket.seen.has(lower)) {
        bucket.seen.add(lower);
        bucket.names.push(cleanName);
      }
    };

    for (const rx of patientRxHistory) {
      if (!rx || !Array.isArray(rx.items)) continue;
      const isCurrentVisit =
        (currentVisitId && rx.visitId && String(rx.visitId) === String(currentVisitId)) ||
        (currentAppointmentId &&
          rx.appointmentId &&
          String(rx.appointmentId) === String(currentAppointmentId));
      if (isCurrentVisit) continue;

      const dateKey = normalizeDateKey(rx.visitDate || rx.createdAt);
      for (const it of rx.items) {
        addDrugForDate(dateKey, it);
      }
    }

    const currentDateKey = normalizeDateKey(examData.date);
    for (const it of examData.prescriptionItems || []) {
      addDrugForDate(currentDateKey, it);
    }

    return Array.from(byDate.entries())
      .map(([date, bucket]) => ({ date, drugNames: bucket.names }))
      .filter((entry) => entry.drugNames.length > 0)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    patientRxHistory,
    currentVisitId,
    currentAppointmentId,
    examData.date,
    examData.prescriptionItems,
  ]);

  const setField = <K extends keyof EntExaminationData>(key: K, value: EntExaminationData[K]) => {
    onChange((prev) => ({ ...prev, [key]: value }));
  };

  const updateInternalMed = (
    updater: (cur: InternalMedNephrologyExam) => InternalMedNephrologyExam
  ) => {
    onChange((prev) => {
      const base = prev.internalMed
        ? {
            ...createDefaultInternalMedExam(),
            ...prev.internalMed,
            vitals: { ...(prev.internalMed.vitals || {}) },
            renalHistory: { ...(prev.internalMed.renalHistory || {}) },
            systemic: { ...(prev.internalMed.systemic || {}) },
            labs: { ...(prev.internalMed.labs || {}) },
            ultrasound: {
              ...(prev.internalMed.ultrasound || {}),
              rtKidney: { ...(prev.internalMed.ultrasound?.rtKidney || {}) },
              ltKidney: { ...(prev.internalMed.ultrasound?.ltKidney || {}) },
            },
          }
        : createDefaultInternalMedExam();
      return { ...prev, internalMed: updater(base) };
    });
  };

  const setVital = <K extends keyof InternalMedVitals>(key: K, val: InternalMedVitals[K]) => {
    updateInternalMed((cur) => ({ ...cur, vitals: { ...cur.vitals, [key]: val } }));
  };

  const setRenalHistory = <K extends keyof RenalRiskHistory>(
    key: K,
    val: RenalRiskHistory[K]
  ) => {
    updateInternalMed((cur) => ({ ...cur, renalHistory: { ...cur.renalHistory, [key]: val } }));
  };

  const setSystemic = <K extends keyof SystemicExamData>(key: K, val: SystemicExamData[K]) => {
    updateInternalMed((cur) => ({ ...cur, systemic: { ...cur.systemic, [key]: val } }));
  };

  const setLab = <K extends keyof NephrologyLabsData>(key: K, val: NephrologyLabsData[K]) => {
    updateInternalMed((cur) => ({ ...cur, labs: { ...cur.labs, [key]: val } }));
  };

  const setUsField = <K extends keyof UltrasoundReportData>(
    key: K,
    val: UltrasoundReportData[K]
  ) => {
    updateInternalMed((cur) => ({ ...cur, ultrasound: { ...cur.ultrasound, [key]: val } }));
  };

  const setKidneyUs = (
    side: 'rtKidney' | 'ltKidney',
    key: keyof KidneyUltrasoundSide,
    val: any
  ) => {
    updateInternalMed((cur) => ({
      ...cur,
      ultrasound: {
        ...cur.ultrasound,
        [side]: { ...(cur.ultrasound[side] || {}), [key]: val },
      },
    }));
  };

  const handleActiveDateChange = (nextDate: string) => {
    onChange((prev) => {
      const baseIm = prev.internalMed || createDefaultInternalMedExam();
      return {
        ...prev,
        activeEntryDate: nextDate,
        internalMed: {
          ...baseIm,
          labs: { ...(baseIm.labs || {}), labDate: nextDate },
        },
      };
    });
  };

  // زر داخل العلامات الحيوية: "+ قراءة حيوية جديدة"
  const handleAddNewVitalsEntry = () => {
    const today = getClinicTodayDate();
    const prevDate = activeEntryDate || today;
    const nowTime = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const hadVitals = hasNonEmptyVitals(internalMed.vitals);

    onChange((prev) => {
      const baseIm = prev.internalMed
        ? {
            ...createDefaultInternalMedExam(),
            ...prev.internalMed,
            vitals: { ...(prev.internalMed.vitals || {}) },
          }
        : createDefaultInternalMedExam();

      const existingEntries = Array.isArray(prev.datedEntries) ? prev.datedEntries : [];
      const nextEntries = hadVitals
        ? [
            {
              id: `entry_v_${Date.now()}`,
              recordedDate: prevDate,
              recordedTime: nowTime,
              kind: 'vitals_only' as const,
              vitals: { ...baseIm.vitals },
            },
            ...existingEntries,
          ]
        : existingEntries;

      return {
        ...prev,
        activeEntryDate: today,
        activeEntryMode: 'added_now',
        datedEntries: nextEntries,
        internalMed: {
          ...baseIm,
          vitals: hadVitals ? {} : baseIm.vitals,
        },
      };
    });

    if (hadVitals) {
      toast.success(`تم حفظ العلامات الحيوية السابقة بتاريخ ${prevDate} — أدخل القراءة الآن ✓`);
    } else {
      toast.info(`جاهز لإدخال العلامات الحيوية الجديدة (البيانات الآن · ${today})`);
    }
    onRequestQuickSave?.();
    setTimeout(() => vitalsFirstInputRef.current?.focus(), 80);
  };

  // زر داخل التحاليل: "+ تحاليل جديدة بالتاريخ"
  const handleAddNewLabsEntry = () => {
    const today = getClinicTodayDate();
    const prevDate = internalMed.labs.labDate || activeEntryDate || today;
    const nowTime = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const hadLabs = hasNonEmptyLabs(internalMed.labs);
    const hadInv =
      getNonEmptyRequestedLabs(examData.investigations).length > 0 ||
      (Array.isArray(examData.investigations?.presentList) &&
        examData.investigations!.presentList.some(
          (p) =>
            String(p?.revealed || '').trim().length > 0 ||
            (Array.isArray(p?.attachments) && p.attachments.length > 0)
        ));
    const shouldArchive = hadLabs || hadInv;

    onChange((prev) => {
      const baseIm = prev.internalMed
        ? {
            ...createDefaultInternalMedExam(),
            ...prev.internalMed,
            labs: { ...(prev.internalMed.labs || {}) },
          }
        : createDefaultInternalMedExam();

      const existingEntries = Array.isArray(prev.datedEntries) ? prev.datedEntries : [];
      const nextEntries = shouldArchive
        ? [
            {
              id: `entry_l_${Date.now()}`,
              recordedDate: prevDate,
              recordedTime: nowTime,
              kind: 'labs_only' as const,
              labs: { ...baseIm.labs },
              investigations: prev.investigations ? { ...prev.investigations } : undefined,
            },
            ...existingEntries,
          ]
        : existingEntries;

      return {
        ...prev,
        activeEntryDate: today,
        activeEntryMode: 'added_now',
        datedEntries: nextEntries,
        investigations: hadInv ? {} : prev.investigations,
        internalMed: {
          ...baseIm,
          labs: shouldArchive ? { labDate: today } : { ...baseIm.labs, labDate: today },
        },
      };
    });

    if (shouldArchive) {
      toast.success(`Previous labs saved (${prevDate}) — ready for new lab results ✓`);
    } else {
      toast.info(`Ready to enter new labs (${today})`);
    }
    onRequestQuickSave?.();
    setTimeout(() => creatinineInputRef.current?.focus(), 80);
  };

  // زر داخل B. Microbiology: "+ Add New Culture" (يحفظ المزرعة الحالية في السجل ويفتح مزرعة جديدة)
  const handleAddNewUrineCulture = () => {
    const today = getClinicTodayDate();
    const curUc = internalMed.labs.urineCulture;
    const hadCulture = hasNonEmptyUrineCulture(curUc);

    onChange((prev) => {
      const baseIm = prev.internalMed
        ? {
            ...createDefaultInternalMedExam(),
            ...prev.internalMed,
            labs: { ...(prev.internalMed.labs || {}) },
          }
        : createDefaultInternalMedExam();

      const existingArchived = Array.isArray(baseIm.labs.urineCultures)
        ? baseIm.labs.urineCultures
        : [];
      const archivedItem =
        hadCulture && curUc
          ? {
              ...curUc,
              id: curUc.id || `uc_${Date.now()}`,
              testDate: curUc.testDate || activeEntryDate || today,
            }
          : null;

      return {
        ...prev,
        internalMed: {
          ...baseIm,
          labs: {
            ...baseIm.labs,
            urineCultures: archivedItem
              ? [archivedItem, ...existingArchived]
              : existingArchived,
            urineCulture: {
              id: `uc_${Date.now()}_new`,
              testDate: today,
              result: '',
            },
          },
        },
      };
    });

    if (hadCulture) {
      toast.success('Previous Urine Culture saved to history — ready for new culture ✓');
    } else {
      toast.info(`Ready to enter new Urine Culture (${today})`);
    }
    onRequestQuickSave?.();
  };

  const handleEditArchivedUrineCulture = (archivedId: string) => {
    const today = getClinicTodayDate();
    onChange((prev) => {
      const baseIm = prev.internalMed
        ? {
            ...createDefaultInternalMedExam(),
            ...prev.internalMed,
            labs: { ...(prev.internalMed.labs || {}) },
          }
        : createDefaultInternalMedExam();

      const existingArchived = Array.isArray(baseIm.labs.urineCultures)
        ? baseIm.labs.urineCultures
        : [];
      const targetIdx = existingArchived.findIndex(
        (uc, idx) => (uc.id || `cur_uc_${idx}`) === archivedId
      );
      if (targetIdx < 0) return prev;

      const targetCulture = existingArchived[targetIdx];
      const remainingArchived = existingArchived.filter((_, idx) => idx !== targetIdx);
      const currentUc = baseIm.labs.urineCulture;
      const shouldPreserveCurrent = hasNonEmptyUrineCulture(currentUc);

      const nextArchived =
        shouldPreserveCurrent && currentUc
          ? [
              {
                ...currentUc,
                id: currentUc.id || `uc_${Date.now()}`,
                testDate: currentUc.testDate || activeEntryDate || today,
              },
              ...remainingArchived,
            ]
          : remainingArchived;

      return {
        ...prev,
        internalMed: {
          ...baseIm,
          labs: {
            ...baseIm.labs,
            urineCultures: nextArchived,
            urineCulture: { ...targetCulture },
          },
        },
      };
    });
    toast.info('Loaded saved Urine Culture for editing');
  };

  const handleDeleteArchivedUrineCulture = (archivedId: string) => {
    onChange((prev) => {
      const baseIm = prev.internalMed
        ? {
            ...createDefaultInternalMedExam(),
            ...prev.internalMed,
            labs: { ...(prev.internalMed.labs || {}) },
          }
        : createDefaultInternalMedExam();

      const existingArchived = Array.isArray(baseIm.labs.urineCultures)
        ? baseIm.labs.urineCultures
        : [];
      const nextArchived = existingArchived.filter(
        (uc, idx) => (uc.id || `cur_uc_${idx}`) !== archivedId
      );

      return {
        ...prev,
        internalMed: {
          ...baseIm,
          labs: {
            ...baseIm.labs,
            urineCultures: nextArchived,
          },
        },
      };
    });
    onRequestQuickSave?.();
  };

  // زر أعلى الصفحة: "+ إضافة تفاصيل جديدة بالتاريخ" (يحفظ كامل تفاصيل الزيارة الحالية ويفضّي الصفحة للبيانات الجديدة)
  const handleAddFullVisitEntry = () => {
    const today = getClinicTodayDate();
    const prevDate = activeEntryDate || today;
    const nowTime = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const hadAnyData = hasAnyClinicalTextOrNumbers(examData, internalMed);

    onChange((prev) => {
      const baseIm = prev.internalMed
        ? {
            ...createDefaultInternalMedExam(),
            ...prev.internalMed,
            vitals: { ...(prev.internalMed.vitals || {}) },
            renalHistory: { ...(prev.internalMed.renalHistory || {}) },
            systemic: { ...(prev.internalMed.systemic || {}) },
            labs: { ...(prev.internalMed.labs || {}) },
            ultrasound: {
              ...(prev.internalMed.ultrasound || {}),
              rtKidney: { ...(prev.internalMed.ultrasound?.rtKidney || {}) },
              ltKidney: { ...(prev.internalMed.ultrasound?.ltKidney || {}) },
            },
          }
        : createDefaultInternalMedExam();

      const existingEntries = Array.isArray(prev.datedEntries) ? prev.datedEntries : [];
      const nextEntries = hadAnyData
        ? [
            {
              id: `entry_full_${Date.now()}`,
              recordedDate: prevDate,
              recordedTime: nowTime,
              kind: 'full_visit_snapshot' as const,
              vitals: { ...baseIm.vitals },
              labs: { ...baseIm.labs },
              complaint: prev.complaint || '',
              historyOfPresentIllness: prev.historyOfPresentIllness || '',
              clinicalExamSummary: baseIm.systemic?.clinicalExamSummary || '',
              bodyExam: {
                head: baseIm.systemic?.head || '',
                chest: baseIm.systemic?.chest || '',
                abdomen: baseIm.systemic?.abdomen || '',
                arms: baseIm.systemic?.arms || '',
                legs: baseIm.systemic?.legs || '',
                kidneysNotes: baseIm.systemic?.kidneysNotes || '',
                markedKidneys: baseIm.systemic?.markedKidneys,
                bodyDrawing: baseIm.systemic?.bodyDrawing,
              },
              ultrasoundSummary: baseIm.ultrasound?.summary || '',
              rtKidneySummary: baseIm.ultrasound?.rtKidney?.summary || '',
              ltKidneySummary: baseIm.ultrasound?.ltKidney?.summary || '',
              radiologyOrders: Array.isArray(baseIm.radiologyOrders) ? [...baseIm.radiologyOrders] : [],
              radiologyResults: Array.isArray(baseIm.radiologyResults) ? [...baseIm.radiologyResults] : [],
              investigations: prev.investigations ? { ...prev.investigations } : undefined,
              diagnosis: prev.diagnosis || '',
              treatmentNotes: prev.treatmentNotes || '',
              followUpDate: prev.followUpDate || '',
              sonarMedia: Array.isArray(prev.sonarMedia)
                ? prev.sonarMedia.map((m) => ({
                    ...m,
                    visitDate: m.visitDate || prevDate,
                  }))
                : [],
            },
            ...existingEntries,
          ]
        : existingEntries;

      if (!hadAnyData) {
        return {
          ...prev,
          activeEntryDate: today,
          activeEntryMode: 'added_now',
          internalMed: {
            ...baseIm,
            labs: { ...baseIm.labs, labDate: today },
          },
        };
      }

      return {
        ...prev,
        complaint: '',
        historyOfPresentIllness: '',
        diagnosis: '',
        treatmentNotes: '',
        followUpDate: '',
        sonarMedia: [],
        investigations: {},
        activeEntryDate: today,
        activeEntryMode: 'added_now',
        datedEntries: nextEntries,
        internalMed: {
          ...baseIm,
          vitals: {},
          renalHistory: {
            ...baseIm.renalHistory,
            selectedSymptoms: [],
          },
          systemic: {
            edemaGrade: 'None',
            jvp: 'Normal',
            ascites: 'None',
            renalAngleTenderness: 'None',
            clinicalExamSummary: '',
            head: '',
            chest: '',
            abdomen: '',
            arms: '',
            legs: '',
            kidneysNotes: '',
            markedKidneys: {},
            bodyDrawing: '',
            bodyDrawingHistory: baseIm.systemic?.bodyDrawingHistory || [],
          },
          labs: { labDate: today },
          ultrasound: {
            ...baseIm.ultrasound,
            summary: '',
            rtKidney: { ...(baseIm.ultrasound?.rtKidney || {}), summary: '' },
            ltKidney: { ...(baseIm.ultrasound?.ltKidney || {}), summary: '' },
          },
          radiologyOrders: [],
          radiologyResults: [],
        },
      };
    });

    if (hadAnyData) {
      toast.success(`تم حفظ البيانات السابقة بتاريخ ${prevDate} — اكتب الآن البيانات الجديدة ✓`);
    } else {
      toast.info(`الصفحة جاهزة الآن لإدخال البيانات الجديدة (البيانات الآن · ${today})`);
    }
    onRequestQuickSave?.();
  };

  const handleUpdateDatedEntryDate = (entryId: string, nextDate: string) => {
    onChange((prev) => ({
      ...prev,
      datedEntries: (prev.datedEntries || []).map((entry) =>
        entry.id === entryId ? { ...entry, recordedDate: nextDate } : entry
      ),
    }));
    onRequestQuickSave?.();
  };

  const handleDeleteDatedEntry = async (entryId: string, dateLabel: string) => {
    const ok = await appConfirm({
      title: 'حذف السجل المؤرخ',
      message: `هل تريد حذف القراءة المسجلة بتاريخ ${dateLabel}؟`,
      confirmText: 'حذف السجل',
      variant: 'danger',
    });
    if (!ok) return;
    onChange((prev) => ({
      ...prev,
      datedEntries: (prev.datedEntries || []).filter((entry) => entry.id !== entryId),
    }));
    onRequestQuickSave?.();
  };

  const toggleSymptomChip = (chipId: string, chipAr: string) => {
    const current = internalMed.renalHistory.selectedSymptoms || [];
    const exists = current.includes(chipId);
    const next = exists ? current.filter((id) => id !== chipId) : [...current, chipId];
    setRenalHistory('selectedSymptoms', next);
    if (!exists) {
      const existingComplaint = (examData.complaint || '').trim();
      if (!existingComplaint.includes(chipAr)) {
        setField('complaint', existingComplaint ? `${existingComplaint}، ${chipAr}` : chipAr);
      }
    }
  };

  const applyNormalVitals = () => {
    updateInternalMed((cur) => ({
      ...cur,
      vitals: {
        ...cur.vitals,
        bpSystolic: cur.vitals.bpSystolic || '120',
        bpDiastolic: cur.vitals.bpDiastolic || '80',
        heartRate: cur.vitals.heartRate || '76',
        temperature: cur.vitals.temperature || '37.0',
      },
    }));
    toast.success('تمت تعبئة العلامات الحيوية الطبيعية ✓');
  };

  const applyNormalExam = () => {
    updateInternalMed((cur) => ({
      ...cur,
      systemic: {
        ...NORMAL_SYSTEMIC_EXAM,
        clinicalExamSummary:
          'Conscious, alert, no pallor/jaundice/edema. CVS: S1/S2 normal, no murmur. Chest: clear equal air entry, no crepitations. Abdomen: soft, lax, no organomegaly or ascites.',
        avfExam: cur.systemic.avfExam || '',
      },
    }));
    toast.success('تم تسجيل الفحص الطبيعي ✓');
  };

  const applyNormalUltrasound = () => {
    const normalText =
      'Normal abdominopelvic and renal ultrasound: Both kidneys normal size, echogenicity & preserved CMD, no stones or hydronephrosis. Normal liver, spleen, and bladder (PVR < 20ml).';
    if (isEditingVideoSummary && selectedSonarVideo) {
      const targetKey = selectedSonarVideo.key;
      const targetId = selectedSonarVideo.attachedId;
      onChange((prev) => {
        const baseIm = prev.internalMed
          ? {
              ...createDefaultInternalMedExam(),
              ...prev.internalMed,
            }
          : createDefaultInternalMedExam();
        const prevMap = baseIm.ultrasound?.videoSummaries || {};
        return {
          ...prev,
          sonarMedia: Array.isArray(prev.sonarMedia)
            ? prev.sonarMedia.map((m) =>
                m.id === targetId || (m.originalFileName || m.id) === targetKey
                  ? { ...m, notes: normalText }
                  : m
              )
            : prev.sonarMedia,
          internalMed: {
            ...baseIm,
            ultrasound: {
              ...NORMAL_ULTRASOUND_REPORT,
              examDate: baseIm.ultrasound?.examDate || examData.date || getClinicTodayDate(),
              summary: baseIm.ultrasound?.summary || normalText,
              videoSummaries: {
                ...prevMap,
                [targetKey]: normalText,
              },
            },
          },
        };
      });
      toast.success('تمت تعبئة ملخص السونار الطبيعي للفيديو المحدد ✓');
      return;
    }

    updateInternalMed((cur) => ({
      ...cur,
      ultrasound: {
        ...NORMAL_ULTRASOUND_REPORT,
        examDate: cur.ultrasound.examDate || examData.date || getClinicTodayDate(),
        summary: normalText,
        videoSummaries: cur.ultrasound.videoSummaries,
      },
    }));
    toast.success('تمت تعبئة تقرير السونار الطبيعي ✓');
  };

  const appendDiagnosis = (tpl: string) => {
    const existing = (examData.diagnosis || '').trim();
    if (existing.toLowerCase().includes(tpl.toLowerCase())) return;
    const withStage =
      tpl === 'CKD' && egfrResult
        ? `CKD Stage ${egfrResult.stage} (eGFR ${egfrResult.egfr})`
        : tpl;
    setField('diagnosis', existing ? `${existing} + ${withStage}` : withStage);
  };

  // اختصارات القفز السريع
  const onJumpToSectionRef = React.useRef(onJumpToSection);
  onJumpToSectionRef.current = onJumpToSection;

  useEffect(() => {
    if (isPrintOnly) return;
    const triggerJump = (sectionId: string, focusSelector?: string) => {
      if (onJumpToSectionRef.current) {
        onJumpToSectionRef.current(sectionId, focusSelector);
      } else {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName?.toUpperCase();
      const isInputFocused =
        targetTag === 'INPUT' ||
        targetTag === 'TEXTAREA' ||
        targetTag === 'SELECT' ||
        (e.target as HTMLElement)?.isContentEditable;

      const key = e.key.toUpperCase();
      const match = (letter: string) =>
        (e.altKey && key === letter) ||
        (!isInputFocused && !e.ctrlKey && !e.altKey && !e.metaKey && key === letter);

      if (match('V')) {
        e.preventDefault();
        triggerJump('section-vitals', 'input');
      } else if (match('H')) {
        e.preventDefault();
        triggerJump('section-history', 'textarea');
      } else if (match('E')) {
        e.preventDefault();
        triggerJump('section-examination', 'textarea');
      } else if (match('L')) {
        e.preventDefault();
        triggerJump('section-labs', 'input');
      } else if (match('S') && !e.altKey) {
        e.preventDefault();
        triggerJump('section-sonar', 'textarea, input');
      } else if (match('D')) {
        e.preventDefault();
        triggerJump('section-diagnosis', 'textarea, input');
      } else if (match('F')) {
        e.preventDefault();
        triggerJump('section-visits');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPrintOnly]);

  // ملاحظات متابعة سريعة
  const getOrdinalLabel = (n: number) =>
    n === 2 ? '2nd Visit:' : n === 3 ? '3rd Visit:' : `${n}th Visit:`;
  const getTodayVisitDate = () => {
    const iso = getClinicTodayDate();
    const [yyyy, mm, dd] = iso.split('-');
    return dd && mm && yyyy ? `${dd}/${mm}/${yyyy}` : iso;
  };
  const visitsList =
    examData.additionalVisits && examData.additionalVisits.length > 0
      ? examData.additionalVisits
      : [
          {
            id: 'v2',
            visitNumber: 2,
            label: '2nd Visit:',
            date: '',
            notes: examData.secondVisitNotes || '',
          },
        ];

  const updateAdditionalVisit = (index: number, field: 'date' | 'notes', val: string) => {
    const updated = [...visitsList];
    const cur = updated[index];
    updated[index] = {
      ...cur,
      [field]: val,
      ...(field === 'notes' && val.trim() && !cur?.date ? { date: getTodayVisitDate() } : {}),
    };
    onChange((prev) => ({
      ...prev,
      additionalVisits: updated,
      secondVisitNotes: updated[0]?.notes || '',
    }));
  };

  const addAdditionalVisit = () => {
    const nextNum = visitsList.length + 2;
    const updated = [
      ...visitsList,
      {
        id: 'v_' + Date.now(),
        visitNumber: nextNum,
        label: getOrdinalLabel(nextNum),
        date: getTodayVisitDate(),
        notes: '',
      },
    ];
    onChange((prev) => ({ ...prev, additionalVisits: updated }));
  };

  const removeAdditionalVisit = (index: number) => {
    const updated = visitsList
      .filter((_, i) => i !== index)
      .map((v, i) => ({
        ...v,
        visitNumber: i + 2,
        label: getOrdinalLabel(i + 2),
      }));
    onChange((prev) => ({
      ...prev,
      additionalVisits: updated,
      secondVisitNotes: updated[0]?.notes || '',
    }));
  };

  const renderKidneyInputs = (title: string, side: 'rtKidney' | 'ltKidney') => {
    const d = internalMed.ultrasound[side] || {};
    return (
      <div className="rounded-xl border border-cyan-200/80 bg-cyan-50/25 p-2 space-y-1.5">
        <span className="text-[11px] font-black text-cyan-950 block">{title}</span>
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] font-black text-slate-600">الحجم (Size):</span>
            <input
              type="text"
              dir="ltr"
              readOnly={isPrintOnly}
              value={d.sizeCm || ''}
              onChange={(e) => setKidneyUs(side, 'sizeCm', e.target.value)}
              placeholder="10.5 x 4.5 cm"
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono font-bold focus:outline-none focus:border-cyan-500"
            />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] font-black text-slate-600">الصدى (Echogenicity):</span>
            <select
              disabled={isPrintOnly}
              value={d.echogenicity || 'Grade 0 (Normal)'}
              onChange={(e) => setKidneyUs(side, 'echogenicity', e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 font-bold focus:outline-none focus:border-cyan-500"
            >
              <option value="Grade 0 (Normal)">Echo G-0 (Normal)</option>
              <option value="Grade I">Echo Grade I</option>
              <option value="Grade II">Echo Grade II</option>
              <option value="Grade III">Echo Grade III</option>
            </select>
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] font-black text-slate-600">الاحتقان (Hydro):</span>
            <select
              disabled={isPrintOnly}
              value={d.hydronephrosis || 'None'}
              onChange={(e) => setKidneyUs(side, 'hydronephrosis', e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 font-bold focus:outline-none focus:border-cyan-500"
            >
              <option value="None">No Backpressure</option>
              <option value="Mild (G1)">Mild Hydro (G1)</option>
              <option value="Moderate (G2)">Mod Hydro (G2)</option>
              <option value="Marked (G3-4)">Marked Hydro</option>
            </select>
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] font-black text-slate-600">حصوات / أكياس:</span>
            <input
              type="text"
              readOnly={isPrintOnly}
              value={d.stonesOrCysts || ''}
              onChange={(e) => setKidneyUs(side, 'stonesOrCysts', e.target.value)}
              placeholder="لا يوجد / وصف..."
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold focus:outline-none focus:border-cyan-500"
            />
          </label>
        </div>
      </div>
    );
  };

  const displayedHistoryCards = showAllOlderCards
    ? unifiedHistoryCards
    : unifiedHistoryCards.slice(0, 10);

  return (
    <FontScaleContext.Provider value={fontScale}>
      <div
        dir="rtl"
        style={{
          zoom: !isPrintOnly && fontScale && fontScale !== 100 ? `${fontScale}%` : undefined,
        }}
        className="w-full text-slate-900 select-text space-y-2.5 print:space-y-2 print:text-black"
      >
        {/* ترويسة الطباعة الرسمية (تظهر عند الطباعة فقط دون تكرار في الشاشة) */}
        <div className="hidden print:flex items-center justify-between border-b-2 border-black pb-2 mb-2">
          <div>
            <h1 className="text-lg font-black">عيادة د. عمرو — الباطنة العامة وأمراض الكلى</h1>
            <p className="text-xs font-bold">
              المريض: {patient?.fullName || '—'} ·{' '}
              {patient?.age ? `${patient.age} سنة` : ''}{' '}
              {patient?.gender === 'MALE' ? '· ذكر' : patient?.gender === 'FEMALE' ? '· أنثى' : ''}
              {patient?.phone ? ` · ${patient.phone}` : ''}
            </p>
          </div>
          <div className="text-left text-xs font-mono font-bold">
            <div>File #: {examData.fileNo || '—'}</div>
            <div>Date: {activeEntryDate}</div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* 0. شريط حالة الزيارة والتاريخ (بدون تكرار اسم المريض)          */}
        {/* ============================================================== */}
        <section className="bg-white rounded-2xl border border-slate-200 border-s-4 border-s-emerald-600 shadow-2xs px-3 py-2 space-y-1.5 print:rounded-none print:border print:border-black print:p-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0B7B5E] text-white font-black text-[11px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse print:hidden" />
                <span>
                  {isAddedNowMode
                    ? 'البيانات الآن'
                    : `الزيارة الحالية${currentVisitNum > 1 ? ` (#${currentVisitNum})` : ''} · البيانات الحالية`}
                </span>
              </span>

              <label className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                <span className="text-[11px] font-black text-emerald-800">رقم الملف:</span>
                <input
                  type="text"
                  dir="ltr"
                  readOnly={isPrintOnly}
                  value={examData.fileNo || ''}
                  onChange={(e) => setField('fileNo', e.target.value)}
                  onBlur={(e) => onFileNoCommit?.(e.target.value)}
                  className="w-14 bg-transparent font-mono font-black text-emerald-950 focus:outline-none"
                />
              </label>

              {!isPrintOnly ? (
                <label className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5 text-[11px] font-black text-slate-700">
                  <Calendar className="w-3 h-3 text-[#0B7B5E]" />
                  <span>تاريخ الكشف:</span>
                  <input
                    type="date"
                    dir="ltr"
                    value={activeEntryDate}
                    onChange={(e) => handleActiveDateChange(e.target.value)}
                    className="font-mono font-black text-slate-900 focus:outline-none bg-transparent"
                  />
                </label>
              ) : (
                <span dir="ltr" className="font-mono font-bold text-xs">
                  {activeEntryDate}
                </span>
              )}
            </div>

            {!isPrintOnly && (
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleAddFullVisitEntry}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#074C3A] hover:bg-[#0B7B5E] text-white text-[11px] font-black cursor-pointer"
                  title="حفظ بيانات الزيارة الحالية بالتاريخ وفتح صفحة إدخال جديدة (البيانات الآن)"
                >
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                  <span>+ زيارة / تفاصيل جديدة بالتاريخ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowExtraDemographics((v) => !v)}
                  className="text-[11px] font-bold text-slate-500 hover:text-[#0B7B5E] cursor-pointer"
                >
                  {showExtraDemographics ? 'إخفاء العنوان/العمل ▲' : '+ العنوان/العمل'}
                </button>
              </div>
            )}
          </div>

          {showExtraDemographics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs print:hidden">
              <label className="flex flex-col gap-0.5">
                <span className="text-[10.5px] font-black text-slate-600">العنوان:</span>
                <input
                  type="text"
                  value={examData.residence || ''}
                  onChange={(e) => setField('residence', e.target.value)}
                  placeholder="اكتب العنوان..."
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10.5px] font-black text-slate-600">الحالة الاجتماعية:</span>
                <input
                  type="text"
                  value={examData.maritalStatus || ''}
                  onChange={(e) => setField('maritalStatus', e.target.value)}
                  placeholder="متزوج / أعزب..."
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10.5px] font-black text-slate-600">العمل:</span>
                <input
                  type="text"
                  value={examData.work || ''}
                  onChange={(e) => setField('work', e.target.value)}
                  placeholder="الوظيفة..."
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10.5px] font-black text-slate-600">التدخين / العادات:</span>
                <input
                  type="text"
                  value={examData.habits || ''}
                  onChange={(e) => setField('habits', e.target.value)}
                  placeholder="غير مدخن / مدخن..."
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>
          )}

          {(examData.nb || '').trim().length > 0 && (
            <div
              id="section-nb"
              className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs"
            >
              <span className="font-black text-amber-900">NB ملاحظات الاستقبال: </span>
              <span className="font-bold text-amber-950">{examData.nb}</span>
            </div>
          )}
        </section>

        {/* تنبيهات الخطر */}
        {redFlags.length > 0 && (
          <div className="rounded-xl border border-rose-300 bg-rose-50/90 px-3 py-1.5 flex flex-wrap items-center gap-2 text-xs">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            {redFlags.map((flag) => (
              <span
                key={flag.id}
                className={`font-black px-2 py-0.5 rounded-md ${
                  flag.severity === 'critical'
                    ? 'bg-rose-600 text-white'
                    : 'bg-amber-100 text-amber-950'
                }`}
              >
                {flag.textAr}
              </span>
            ))}
          </div>
        )}

        {/* ============================================================== */}
        {/* 1. العلامات الحيوية (Rose) + الشكوى والتاريخ المرضي (Sky)      */}
        {/* ============================================================== */}
        <section
          id="section-vitals"
          className="bg-white rounded-2xl border border-rose-200/80 border-s-4 border-s-rose-500 shadow-2xs p-3 space-y-2.5 scroll-mt-24 print:rounded-none print:border print:border-black print:p-2.5"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900">
                  <HeartPulse className="w-3.5 h-3.5 text-rose-600 print:hidden" />
                  <h2 className="text-xs font-black">
                    1. العلامات الحيوية ({isAddedNowMode ? 'البيانات الآن' : 'البيانات الحالية'})
                  </h2>
                </span>
                {bpResult && (
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded-full border ${bpResult.badgeClass}`}
                  >
                    {bpResult.labelAr}
                  </span>
                )}
                {(receptionBp?.bpSystolic || receptionBp?.bpDiastolic) && (
                  <span
                    dir="ltr"
                    className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full bg-rose-100/80 text-rose-900 border border-rose-300"
                    title="تم قياس هذا الضغط في صالة الاستقبال أثناء الحجز"
                  >
                    ضغط الاستقبال: {receptionBp.bpSystolic || '?'}/{receptionBp.bpDiastolic || '?'}
                  </span>
                )}
                {bmiResult && (
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded-full border ${bmiResult.badgeClass}`}
                  >
                    BMI {bmiResult.bmi}
                  </span>
                )}
              </div>

              {!isPrintOnly && (
                <div className="flex items-center gap-1.5 flex-wrap print:hidden">
                  <button
                    type="button"
                    onClick={handleAddNewVitalsEntry}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-200 text-[11px] font-black cursor-pointer"
                    title="حفظ العلامات الحيوية الحالية بالتاريخ في السطر أدناه وإدخال قراءة جديدة الآن"
                  >
                    <Plus className="w-3 h-3 stroke-[2.5]" />
                    <span>+ قراءة حيوية جديدة</span>
                  </button>
                  <button
                    type="button"
                    onClick={applyNormalVitals}
                    className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-[11px] font-black cursor-pointer"
                  >
                    طبيعي ✓
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowExtraVitals((v) => !v)}
                    className="text-[11px] font-bold text-slate-500 hover:text-[#0B7B5E] cursor-pointer"
                  >
                    {showExtraVitals ? 'أقل ▲' : '+ الحرارة / الوزن الجاف / الطول'}
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              <MetricBox
                inputRef={vitalsFirstInputRef}
                label="الضغط (Sys)"
                unit="mmHg"
                hint={
                  latestPriorVitals?.bpSystolic
                    ? `السابق: ${latestPriorVitals.bpSystolic}`
                    : undefined
                }
                value={internalMed.vitals.bpSystolic}
                onChange={(v) => setVital('bpSystolic', v)}
                placeholder="120"
                highlight={Number(internalMed.vitals.bpSystolic) >= 140}
                readOnly={isPrintOnly}
              />
              <MetricBox
                label="الضغط (Dia)"
                unit="mmHg"
                hint={
                  latestPriorVitals?.bpDiastolic
                    ? `السابق: ${latestPriorVitals.bpDiastolic}`
                    : undefined
                }
                value={internalMed.vitals.bpDiastolic}
                onChange={(v) => setVital('bpDiastolic', v)}
                placeholder="80"
                highlight={Number(internalMed.vitals.bpDiastolic) >= 90}
                readOnly={isPrintOnly}
              />
              <MetricBox
                label="السكر (RBS)"
                unit="mg/dL"
                hint={latestPriorVitals?.rbs ? `السابق: ${latestPriorVitals.rbs}` : undefined}
                value={internalMed.vitals.rbs}
                onChange={(v) => setVital('rbs', v)}
                placeholder="110"
                highlight={Number(internalMed.vitals.rbs) >= 200}
                readOnly={isPrintOnly}
              />
              <MetricBox
                label="النبض (HR)"
                unit="bpm"
                hint={
                  latestPriorVitals?.heartRate
                    ? `السابق: ${latestPriorVitals.heartRate}`
                    : undefined
                }
                value={internalMed.vitals.heartRate}
                onChange={(v) => setVital('heartRate', v)}
                placeholder="76"
                readOnly={isPrintOnly}
              />
              <MetricBox
                label="الوزن"
                unit="kg"
                hint={
                  latestPriorVitals?.weightKg
                    ? `السابق: ${latestPriorVitals.weightKg}`
                    : undefined
                }
                value={internalMed.vitals.weightKg}
                onChange={(v) => setVital('weightKg', v)}
                placeholder="75"
                readOnly={isPrintOnly}
              />
              <MetricBox
                label="SpO2"
                unit="%"
                hint={latestPriorVitals?.spo2 ? `السابق: ${latestPriorVitals.spo2}` : undefined}
                value={internalMed.vitals.spo2}
                onChange={(v) => setVital('spo2', v)}
                placeholder="98"
                highlight={Boolean(internalMed.vitals.spo2) && Number(internalMed.vitals.spo2) < 94}
                readOnly={isPrintOnly}
              />
            </div>

            {showExtraVitals && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1">
                <MetricBox
                  label="الحرارة"
                  unit="°C"
                  hint={
                    latestPriorVitals?.temperature
                      ? `السابق: ${latestPriorVitals.temperature}`
                      : undefined
                  }
                  value={internalMed.vitals.temperature}
                  onChange={(v) => setVital('temperature', v)}
                  placeholder="37.0"
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="الوزن الجاف"
                  unit="kg"
                  value={internalMed.vitals.dryWeightKg}
                  onChange={(v) => setVital('dryWeightKg', v)}
                  placeholder="72"
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="الطول"
                  unit="cm"
                  value={internalMed.vitals.heightCm}
                  onChange={(v) => setVital('heightCm', v)}
                  placeholder="170"
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="البول 24h"
                  unit="mL"
                  value={internalMed.vitals.urineOutput24h}
                  onChange={(v) => setVital('urineOutput24h', v)}
                  placeholder="1500"
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="الضغط وقوفاً"
                  unit="mmHg"
                  value={internalMed.vitals.standingBp}
                  onChange={(v) => setVital('standingBp', v)}
                  placeholder="115/75"
                  readOnly={isPrintOnly}
                />
              </div>
            )}

            {/* الأرقام الحيوية السابقة بالتاريخ — ظاهرة مباشرة تحت العلامات الحيوية دون أي بحث أو تمرير */}
            {vitalsHistoryRows.length > 0 && (
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 space-y-1 text-[11px]">
                <span className="font-black text-slate-600 block">
                  الأرقام الحيوية السابقة بالتاريخ ({vitalsHistoryRows.length}):
                </span>
                <div className="space-y-0.5">
                  {vitalsHistoryRows.map((vr) => {
                    const parts: string[] = [];
                    if (vr.vitals.bpSystolic || vr.vitals.bpDiastolic) {
                      parts.push(
                        `الضغط ${vr.vitals.bpSystolic || '?'}/${vr.vitals.bpDiastolic || '?'}`
                      );
                    }
                    if (vr.vitals.heartRate) parts.push(`النبض ${vr.vitals.heartRate}`);
                    if (vr.vitals.temperature) parts.push(`الحرارة ${vr.vitals.temperature}`);
                    if (vr.vitals.rbs) parts.push(`السكر ${vr.vitals.rbs}`);
                    if (vr.vitals.weightKg) parts.push(`الوزن ${vr.vitals.weightKg}kg`);
                    if (vr.vitals.dryWeightKg) parts.push(`الجاف ${vr.vitals.dryWeightKg}kg`);
                    if (vr.vitals.spo2) parts.push(`SpO2 ${vr.vitals.spo2}%`);
                    if (vr.vitals.urineOutput24h) parts.push(`البول ${vr.vitals.urineOutput24h}`);
                    return (
                      <div
                        key={vr.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-slate-800"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.2 rounded bg-white border border-slate-200 font-black text-slate-700">
                            {vr.badgeText}
                          </span>
                          <span dir="ltr" className="font-mono font-black text-slate-700">
                            {vr.date || '—'}
                          </span>
                          {vr.time && (
                            <span dir="ltr" className="font-mono text-[10px] text-slate-400">
                              {vr.time}
                            </span>
                          )}
                          <span className="font-bold text-slate-900">
                            : {parts.join(' · ')}
                          </span>
                        </div>

                        {vr.isDeletable && !isPrintOnly && (
                          <button
                            type="button"
                            onClick={() => handleDeleteDatedEntry(vr.id, vr.date)}
                            className="text-slate-300 hover:text-rose-600 cursor-pointer print:hidden"
                            title="حذف القراءة"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* الشكوى الرئيسية + الأمراض المزمنة (Sky) */}
          <div
            id="section-history"
            className="pt-2.5 border-t border-slate-100 border-s-4 border-s-sky-500 ps-2.5 -ms-0.5 space-y-2 scroll-mt-24"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-xs font-black text-sky-950">
                الشكوى الرئيسية ({isAddedNowMode ? 'البيانات الآن' : 'الزيارة الحالية'}):
              </span>
              {!isPrintOnly && (
                <button
                  type="button"
                  onClick={() => setShowDetailedHistory((v) => !v)}
                  className="text-[11px] font-bold text-sky-700 hover:text-sky-900 cursor-pointer print:hidden"
                >
                  {showDetailedHistory ? 'طيّ التفاصيل ▲' : '+ أدوية مستمرة / تفاصيل التاريخ المرضي'}
                </button>
              )}
            </div>

            <PaperTextarea
              rows={1}
              value={examData.complaint || ''}
              readOnly={isPrintOnly}
              onChange={(val) => setField('complaint', val)}
              placeholder="اكتب شكوى المريض في هذه الزيارة..."
            />

            {/* سطر ملموم للأمراض المزمنة */}
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              <span className="font-black text-sky-900">الأمراض المزمنة:</span>
              {[
                { key: 'htn', label: 'ضغط HTN' },
                { key: 'dm', label: 'سكري DM' },
                { key: 'ckd', label: 'كلى CKD' },
                { key: 'ihdOrHf', label: 'قلب' },
                { key: 'cldOrHepatitis', label: 'كبد' },
                { key: 'stonesOrUti', label: 'حصوات' },
              ].map((item) => {
                const checked = Boolean((internalMed.renalHistory as any)[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={isPrintOnly}
                    onClick={() => setRenalHistory(item.key as any, !checked)}
                    className={`px-2 py-0.5 rounded-full font-black border transition-all cursor-pointer ${
                      checked
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-rose-300'
                    }`}
                  >
                    {checked ? '✓ ' : ''}
                    {item.label}
                  </button>
                );
              })}

              {!isPrintOnly && (
                <label className="ms-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-black text-slate-700">
                  <span>وضع الكلى:</span>
                  <select
                    value={internalMed.renalHistory.dialysisStatus || 'none'}
                    onChange={(e) => setRenalHistory('dialysisStatus', e.target.value as any)}
                    className="bg-transparent text-slate-900 font-black focus:outline-none"
                  >
                    <option value="none">عادي</option>
                    <option value="conservative">Conservative CKD</option>
                    <option value="hd">غسيل دموي (HD)</option>
                    <option value="pd">غسيل بريتوني (PD)</option>
                    <option value="transplant">زراعة كلى</option>
                  </select>
                </label>
              )}
            </div>

            {!showDetailedHistory &&
              (examData.drugs?.trim() ||
                examData.medicalProblems?.trim() ||
                internalMed.renalHistory.nephrotoxins?.trim()) && (
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 bg-slate-50/70 rounded-lg px-2.5 py-1 border border-slate-200/70">
                  {examData.drugs?.trim() && (
                    <span>
                      <strong className="text-slate-800">أدوية مستمرة:</strong> {examData.drugs}
                    </span>
                  )}
                  {examData.medicalProblems?.trim() && (
                    <span>
                      <strong className="text-slate-800">أمراض/عمليات:</strong>{' '}
                      {examData.medicalProblems}
                    </span>
                  )}
                  {internalMed.renalHistory.nephrotoxins?.trim() && (
                    <span>
                      <strong className="text-slate-800">حساسية/مسكنات:</strong>{' '}
                      {internalMed.renalHistory.nephrotoxins}
                    </span>
                  )}
                </div>
              )}

            {showDetailedHistory && (
              <div className="rounded-xl bg-sky-50/35 border border-sky-200/80 p-2.5 space-y-2 text-xs print:bg-white">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <span className="text-[10.5px] font-black text-slate-700 block">
                      تفاصيل الشكوى الحالية (HPI):
                    </span>
                    <PaperTextarea
                      rows={1}
                      value={examData.historyOfPresentIllness || ''}
                      readOnly={isPrintOnly}
                      onChange={(val) => setField('historyOfPresentIllness', val)}
                      placeholder="تفاصيل بداية الشكوى وتطورها..."
                      baseFontSize={12}
                    />
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10.5px] font-black text-slate-700 block">
                      الأدوية المستمرة (Current Drugs):
                    </span>
                    <PaperTextarea
                      rows={1}
                      value={examData.drugs || ''}
                      readOnly={isPrintOnly}
                      onChange={(val) => setField('drugs', val)}
                      placeholder="الأدوية التي يتناولها المريض باستمرار..."
                      baseFontSize={12}
                    />
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10.5px] font-black text-slate-700 block">
                      أمراض مزمنة / عمليات سابقة:
                    </span>
                    <PaperTextarea
                      rows={1}
                      value={examData.medicalProblems || ''}
                      readOnly={isPrintOnly}
                      onChange={(val) => setField('medicalProblems', val)}
                      placeholder="عمليات جراحية أو أمراض مزمنة أخرى..."
                      baseFontSize={12}
                    />
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10.5px] font-black text-slate-700 block">
                      حساسية دوائية / مسكنات / صبغات:
                    </span>
                    <PaperTextarea
                      rows={1}
                      value={internalMed.renalHistory.nephrotoxins || ''}
                      readOnly={isPrintOnly}
                      onChange={(val) => setRenalHistory('nephrotoxins', val)}
                      placeholder="حساسية من أدوية أو تناول مسكنات..."
                      baseFontSize={12}
                    />
                  </div>
                </div>

                {(internalMed.renalHistory.dialysisStatus === 'hd' ||
                  internalMed.renalHistory.dialysisStatus === 'pd') && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10.5px] font-black text-slate-700">
                        عدد جلسات الغسيل أسبوعياً:
                      </span>
                      <input
                        type="text"
                        readOnly={isPrintOnly}
                        value={internalMed.renalHistory.dialysisSessionsPerWeek || ''}
                        onChange={(e) => setRenalHistory('dialysisSessionsPerWeek', e.target.value)}
                        placeholder="مثال: 3 جلسات..."
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10.5px] font-black text-slate-700">
                        الوصلة الوعائية (AVF / Permcath):
                      </span>
                      <input
                        type="text"
                        readOnly={isPrintOnly}
                        value={internalMed.renalHistory.vascularAccess || ''}
                        onChange={(e) => setRenalHistory('vascularAccess', e.target.value)}
                        placeholder="مثال: Lt Radiocephalic AVF..."
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-bold focus:outline-none"
                      />
                    </label>
                  </div>
                )}

                {!isPrintOnly && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setShowSymptomChips((v) => !v)}
                      className="text-[11px] font-bold text-cyan-800 hover:underline cursor-pointer"
                    >
                      {showSymptomChips ? 'إخفاء أزرار الأعراض السريعة ▲' : '+ اختصارات أعراض سريعة'}
                    </button>
                    {showSymptomChips && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {QUICK_SYMPTOM_CHIPS.slice(0, 10).map((chip) => {
                          const active = (internalMed.renalHistory.selectedSymptoms || []).includes(
                            chip.id
                          );
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => toggleSymptomChip(chip.id, chip.ar)}
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border cursor-pointer ${
                                active
                                  ? 'bg-cyan-600 text-white border-cyan-700'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {chip.ar}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ============================================================== */}
        {/* ============================================================== */}
        {/* 2. Laboratory Investigations & Renal Function (Indigo)         */}
        {/* ============================================================== */}
        <section
          id="section-labs"
          className="bg-white rounded-2xl border border-indigo-200/80 border-s-4 border-s-indigo-600 shadow-2xs p-3 space-y-2.5 scroll-mt-24 print:rounded-none print:border print:border-black print:p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-950">
                <FlaskConical className="w-3.5 h-3.5 text-indigo-600 print:hidden" />
                <h2 className="text-xs font-black">
                  2. التحاليل الطبية ووظائف الكلى ({isAddedNowMode ? 'إضافة جديدة الآن' : 'الزيارة الحالية'})
                </h2>
              </span>
              {egfrResult && (
                <span
                  className={`text-[10.5px] font-black px-2 py-0.5 rounded-full border ${egfrResult.badgeClass}`}
                >
                  eGFR {egfrResult.egfr} · {egfrResult.stage}
                </span>
              )}
              {albuminuriaStage && (
                <span
                  className={`text-[10.5px] font-black px-2 py-0.5 rounded-full border ${albuminuriaStage.badgeClass}`}
                >
                  {albuminuriaStage.stage}
                </span>
              )}
            </div>

            {!isPrintOnly && (
              <div className="flex items-center gap-1.5 flex-wrap print:hidden">
                <label
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-indigo-200 bg-indigo-50/60 text-[10.5px] font-bold text-indigo-900"
                  title="تاريخ التحاليل الحالية"
                >
                  <span>تاريخ التحليل:</span>
                  <input
                    type="date"
                    dir="ltr"
                    value={internalMed.labs.labDate || activeEntryDate}
                    onChange={(e) => setLab('labDate', e.target.value)}
                    className="bg-transparent font-mono font-black text-indigo-950 focus:outline-none text-[11px]"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleAddNewLabsEntry}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black cursor-pointer"
                  title="حفظ أرقام التحاليل الحالية بالتاريخ وإدخال تحاليل جديدة الآن"
                >
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                  <span>+ تحاليل جديدة بالتاريخ</span>
                </button>

                {labsHistoryRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowLabsHistory((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-black cursor-pointer transition-colors ${
                      showLabsHistory
                        ? 'bg-indigo-700 text-white border-indigo-800'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-200'
                    }`}
                  >
                    <History className="w-3 h-3" />
                    <span>
                      {showLabsHistory
                        ? 'إخفاء سجل التحاليل ▲'
                        : `نتائج التحاليل السابقة (${labsHistoryRows.length})`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowExtraLabs((v) => !v)}
                  className="px-2 py-0.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 text-[11px] font-bold text-slate-600 hover:text-indigo-700 cursor-pointer"
                >
                  {showExtraLabs
                    ? 'إخفاء باقي التحاليل ▲'
                    : '+ باقي التحاليل (LFT / 24h Prot / iPTH / ESR)'}
                </button>
              </div>
            )}
          </div>

          {/* التحاليل الأساسية حسب ورقة كشف الدكتور (Chemistry · Urine · CBC · ABG) */}
          <div dir="ltr" className="space-y-2">
            {/* 1. Chemistry & Metabolic */}
            <div className="space-y-1">
              <div className="text-[10px] font-black text-indigo-800/80 uppercase tracking-wide px-0.5">
                Chemistry (Renal, Electrolytes, Lipids &amp; Sugar)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                <MetricBox
                  inputRef={creatinineInputRef}
                  label="Sr. Cr"
                  unit="mg/dL"
                  hint={
                    latestPriorLabs?.creatinine
                      ? `Prev: ${latestPriorLabs.creatinine}`
                      : undefined
                  }
                  value={internalMed.labs.creatinine}
                  onChange={(v) => setLab('creatinine', v)}
                  placeholder="0.9"
                  highlight={Number(internalMed.labs.creatinine) > 1.3}
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="Urea / BUN"
                  unit="mg/dL"
                  hint={latestPriorLabs?.urea ? `Prev: ${latestPriorLabs.urea}` : undefined}
                  value={internalMed.labs.urea}
                  onChange={(v) => setLab('urea', v)}
                  placeholder="30"
                  highlight={Number(internalMed.labs.urea) > 45}
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="Na+"
                  unit="mEq/L"
                  hint={latestPriorLabs?.na ? `Prev: ${latestPriorLabs.na}` : undefined}
                  value={internalMed.labs.na}
                  onChange={(v) => setLab('na', v)}
                  placeholder="138"
                  highlight={
                    Boolean(internalMed.labs.na) &&
                    (Number(internalMed.labs.na) < 135 || Number(internalMed.labs.na) > 145)
                  }
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="K+"
                  unit="mEq/L"
                  hint={latestPriorLabs?.k ? `Prev: ${latestPriorLabs.k}` : undefined}
                  value={internalMed.labs.k}
                  onChange={(v) => setLab('k', v)}
                  placeholder="4.2"
                  highlight={
                    Boolean(internalMed.labs.k) &&
                    (Number(internalMed.labs.k) >= 5.2 || Number(internalMed.labs.k) < 3.5)
                  }
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="Ca (T)"
                  unit="mg/dL"
                  hint={latestPriorLabs?.ca ? `Prev: ${latestPriorLabs.ca}` : undefined}
                  value={internalMed.labs.ca}
                  onChange={(v) => setLab('ca', v)}
                  placeholder="9.2"
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="PO4"
                  unit="mg/dL"
                  hint={latestPriorLabs?.po4 ? `Prev: ${latestPriorLabs.po4}` : undefined}
                  value={internalMed.labs.po4}
                  onChange={(v) => setLab('po4', v)}
                  placeholder="3.8"
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="Cholesterol"
                  unit="mg/dL"
                  hint={latestPriorLabs?.cholesterol ? `Prev: ${latestPriorLabs.cholesterol}` : undefined}
                  value={internalMed.labs.cholesterol}
                  onChange={(v) => setLab('cholesterol', v)}
                  placeholder="180"
                  highlight={Number(internalMed.labs.cholesterol) >= 200}
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="TGs"
                  unit="mg/dL"
                  hint={latestPriorLabs?.tg ? `Prev: ${latestPriorLabs.tg}` : undefined}
                  value={internalMed.labs.tg}
                  onChange={(v) => setLab('tg', v)}
                  placeholder="140"
                  highlight={Number(internalMed.labs.tg) >= 150}
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="Uric Acid"
                  unit="mg/dL"
                  hint={latestPriorLabs?.uricAcid ? `Prev: ${latestPriorLabs.uricAcid}` : undefined}
                  value={internalMed.labs.uricAcid}
                  onChange={(v) => setLab('uricAcid', v)}
                  placeholder="5.5"
                  highlight={Number(internalMed.labs.uricAcid) > 7}
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="Blood Sugar"
                  unit="mg/dL"
                  hint={
                    latestPriorLabs?.bloodSugar || latestPriorLabs?.fbs
                      ? `Prev: ${latestPriorLabs.bloodSugar || latestPriorLabs.fbs}`
                      : undefined
                  }
                  value={internalMed.labs.bloodSugar ?? internalMed.labs.fbs}
                  onChange={(v) => setLab('bloodSugar', v)}
                  placeholder="110"
                  highlight={Number(internalMed.labs.bloodSugar ?? internalMed.labs.fbs) >= 200}
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="HbA1c"
                  unit="%"
                  hint={latestPriorLabs?.hba1c ? `Prev: ${latestPriorLabs.hba1c}` : undefined}
                  value={internalMed.labs.hba1c}
                  onChange={(v) => setLab('hba1c', v)}
                  placeholder="6.5"
                  highlight={Number(internalMed.labs.hba1c) >= 7}
                  readOnly={isPrintOnly}
                />
                <MetricBox
                  label="Urine ACR"
                  unit="mg/g"
                  hint={latestPriorLabs?.acr ? `Prev: ${latestPriorLabs.acr}` : undefined}
                  value={internalMed.labs.acr}
                  onChange={(v) => setLab('acr', v)}
                  placeholder="< 30"
                  readOnly={isPrintOnly}
                />
              </div>
            </div>

            {/* 2. Urine + CBC + ABG */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
              {/* Urine */}
              <div className="lg:col-span-4 space-y-1">
                <div className="text-[10px] font-black text-teal-800/80 uppercase tracking-wide px-0.5">
                  Urine
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <MetricBox
                    label="Protein"
                    unit="Urine"
                    hint={latestPriorLabs?.urineProtein ? `Prev: ${latestPriorLabs.urineProtein}` : undefined}
                    value={internalMed.labs.urineProtein}
                    onChange={(v) => setLab('urineProtein', v)}
                    placeholder="Nil / +1"
                    readOnly={isPrintOnly}
                  />
                  <MetricBox
                    label="Pus"
                    unit="/HPF"
                    hint={latestPriorLabs?.urinePus ? `Prev: ${latestPriorLabs.urinePus}` : undefined}
                    value={internalMed.labs.urinePus}
                    onChange={(v) => setLab('urinePus', v)}
                    placeholder="2-4"
                    readOnly={isPrintOnly}
                  />
                  <MetricBox
                    label="RBCs"
                    unit="/HPF"
                    hint={latestPriorLabs?.urineRbc ? `Prev: ${latestPriorLabs.urineRbc}` : undefined}
                    value={internalMed.labs.urineRbc}
                    onChange={(v) => setLab('urineRbc', v)}
                    placeholder="1-2"
                    readOnly={isPrintOnly}
                  />
                </div>
              </div>

              {/* CBC */}
              <div className="lg:col-span-4 space-y-1">
                <div className="text-[10px] font-black text-rose-800/80 uppercase tracking-wide px-0.5">
                  CBC
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <MetricBox
                    label="HB"
                    unit="g/dL"
                    hint={latestPriorLabs?.hb ? `Prev: ${latestPriorLabs.hb}` : undefined}
                    value={internalMed.labs.hb}
                    onChange={(v) => setLab('hb', v)}
                    placeholder="12.5"
                    highlight={Boolean(internalMed.labs.hb) && Number(internalMed.labs.hb) < 11}
                    readOnly={isPrintOnly}
                  />
                  <MetricBox
                    label="WBCs"
                    unit="×10³"
                    hint={latestPriorLabs?.wbc ? `Prev: ${latestPriorLabs.wbc}` : undefined}
                    value={internalMed.labs.wbc}
                    onChange={(v) => setLab('wbc', v)}
                    placeholder="7.5"
                    highlight={Boolean(internalMed.labs.wbc) && Number(internalMed.labs.wbc) > 11}
                    readOnly={isPrintOnly}
                  />
                  <MetricBox
                    label="Plt"
                    unit="×10³"
                    hint={latestPriorLabs?.platelets ? `Prev: ${latestPriorLabs.platelets}` : undefined}
                    value={internalMed.labs.platelets}
                    onChange={(v) => setLab('platelets', v)}
                    placeholder="250"
                    highlight={
                      Boolean(internalMed.labs.platelets) &&
                      Number(internalMed.labs.platelets) < 150
                    }
                    readOnly={isPrintOnly}
                  />
                </div>
              </div>

              {/* ABG */}
              <div className="lg:col-span-4 space-y-1">
                <div className="text-[10px] font-black text-sky-800/80 uppercase tracking-wide px-0.5">
                  ABG
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <MetricBox
                    label="pH"
                    hint={latestPriorLabs?.ph ? `Prev: ${latestPriorLabs.ph}` : undefined}
                    value={internalMed.labs.ph}
                    onChange={(v) => setLab('ph', v)}
                    placeholder="7.40"
                    readOnly={isPrintOnly}
                  />
                  <MetricBox
                    label="HCO3-"
                    unit="mEq/L"
                    hint={latestPriorLabs?.hco3 ? `Prev: ${latestPriorLabs.hco3}` : undefined}
                    value={internalMed.labs.hco3}
                    onChange={(v) => setLab('hco3', v)}
                    placeholder="24"
                    highlight={Boolean(internalMed.labs.hco3) && Number(internalMed.labs.hco3) < 20}
                    readOnly={isPrintOnly}
                  />
                  <MetricBox
                    label="PCO2"
                    unit="mmHg"
                    hint={latestPriorLabs?.pco2 ? `Prev: ${latestPriorLabs.pco2}` : undefined}
                    value={internalMed.labs.pco2}
                    onChange={(v) => setLab('pco2', v)}
                    placeholder="40"
                    readOnly={isPrintOnly}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* باقي التحاليل التكميلية من ورقة الدكتور (LFT · 24h Prot · Cr Clearance · Bone/Iron · ESR) */}
          {showExtraLabs && (
            <div dir="ltr" className="pt-1.5 border-t border-slate-100">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-1.5">
                <MetricBox label="24 hr Prot" unit="mg/24h" value={internalMed.labs.protein24h} onChange={(v) => setLab('protein24h', v)} placeholder="< 150" readOnly={isPrintOnly} />
                <MetricBox label="Cr Clearance" unit="mL/min" value={internalMed.labs.creatinineClearance} onChange={(v) => setLab('creatinineClearance', v)} placeholder="95" readOnly={isPrintOnly} />
                <MetricBox label="Bil (LFT)" unit="mg/dL" value={internalMed.labs.bilirubin} onChange={(v) => setLab('bilirubin', v)} placeholder="0.8" readOnly={isPrintOnly} />
                <MetricBox label="Total Prot" unit="g/dL" value={internalMed.labs.totalProtein} onChange={(v) => setLab('totalProtein', v)} placeholder="7.0" readOnly={isPrintOnly} />
                <MetricBox label="ALB" unit="g/dL" value={internalMed.labs.albumin} onChange={(v) => setLab('albumin', v)} placeholder="4.0" readOnly={isPrintOnly} />
                <MetricBox label="ALT" unit="U/L" value={internalMed.labs.alt} onChange={(v) => setLab('alt', v)} placeholder="25" readOnly={isPrintOnly} />
                <MetricBox label="AST" unit="U/L" value={internalMed.labs.ast} onChange={(v) => setLab('ast', v)} placeholder="24" readOnly={isPrintOnly} />
                <MetricBox label="LDL" unit="mg/dL" value={internalMed.labs.ldl} onChange={(v) => setLab('ldl', v)} placeholder="100" readOnly={isPrintOnly} />
                <MetricBox label="Ferritin" unit="ng/mL" value={internalMed.labs.ferritin} onChange={(v) => setLab('ferritin', v)} placeholder="150" readOnly={isPrintOnly} />
                <MetricBox label="iPTH" unit="pg/mL" value={internalMed.labs.pth} onChange={(v) => setLab('pth', v)} placeholder="45" readOnly={isPrintOnly} />
                <MetricBox label="25-OH Vit D" unit="ng/mL" value={internalMed.labs.vitD} onChange={(v) => setLab('vitD', v)} placeholder="32" readOnly={isPrintOnly} />
                <MetricBox label="ESR" unit="mm/hr" value={internalMed.labs.esr} onChange={(v) => setLab('esr', v)} placeholder="12" readOnly={isPrintOnly} />
              </div>
            </div>
          )}

          {/* آخر نتيجة تحاليل سابقة (سطر مضغوط بخط صغير ظاهر دائماً) + زر فتح سجل كل التواريخ (مخفي افتراضياً) */}
          {labsHistoryRows.length > 0 && (() => {
            const latestRow = labsHistoryRows[0];
            const latestEgfr = latestRow.labs.creatinine
              ? calculateEgfrCkdEpi2021(latestRow.labs.creatinine, patient?.age, patient?.gender)
              : null;
            const latestSummaryParts: string[] = [];
            if (latestRow.labs.creatinine) {
              latestSummaryParts.push(
                `Sr.Cr ${latestRow.labs.creatinine}${latestEgfr ? ` (eGFR ${latestEgfr.egfr})` : ''}`
              );
            }
            if (latestRow.labs.urea) latestSummaryParts.push(`Urea ${latestRow.labs.urea}`);
            if (latestRow.labs.k) latestSummaryParts.push(`K+ ${latestRow.labs.k}`);
            if (latestRow.labs.hb) latestSummaryParts.push(`HB ${latestRow.labs.hb}`);
            if (latestRow.labs.hba1c) latestSummaryParts.push(`HbA1c ${latestRow.labs.hba1c}%`);
            if (latestRow.labs.acr) latestSummaryParts.push(`uACR ${latestRow.labs.acr}`);
            for (const x of extractExtraLabList(latestRow.labs)) {
              latestSummaryParts.push(`${x.label}: ${x.value}`);
            }

            const activeSelectedRow =
              selectedLabHistoryId !== 'ALL'
                ? labsHistoryRows.find((r) => r.id === selectedLabHistoryId) || null
                : null;

            const renderFullLabsSheet = (row: DatedLabsRow) => {
              const l = row.labs;
              const rEgfr = l.creatinine
                ? calculateEgfrCkdEpi2021(l.creatinine, patient?.age, patient?.gender)
                : null;
              const groups: Array<{
                title: string;
                color: string;
                items: Array<{ label: string; value?: string }>;
              }> = [
                {
                  title: 'Chemistry',
                  color: 'text-indigo-800 bg-indigo-50/70 border-indigo-200',
                  items: [
                    {
                      label: 'Sr. Cr',
                      value: l.creatinine
                        ? `${l.creatinine}${rEgfr ? ` (eGFR ${rEgfr.egfr} · ${rEgfr.stage})` : ''}`
                        : undefined,
                    },
                    { label: 'Urea / BUN', value: l.urea },
                    { label: 'Na+', value: l.na },
                    { label: 'K+', value: l.k },
                    { label: 'Ca (T)', value: l.ca },
                    { label: 'PO4', value: l.po4 },
                    { label: 'Cholesterol', value: l.cholesterol },
                    { label: 'TGs', value: l.tg },
                    { label: 'Uric Acid', value: l.uricAcid },
                    { label: 'Blood Sugar', value: l.bloodSugar || l.fbs },
                    { label: 'HbA1c', value: l.hba1c ? `${l.hba1c}%` : undefined },
                    { label: 'Urine ACR', value: l.acr },
                  ],
                },
                {
                  title: 'Urine',
                  color: 'text-teal-800 bg-teal-50/70 border-teal-200',
                  items: [
                    { label: 'Protein', value: l.urineProtein },
                    { label: 'Pus', value: l.urinePus },
                    { label: 'RBCs', value: l.urineRbc },
                    { label: '24 hr Prot', value: l.protein24h },
                  ],
                },
                {
                  title: 'CBC & ABG',
                  color: 'text-rose-800 bg-rose-50/70 border-rose-200',
                  items: [
                    { label: 'HB', value: l.hb },
                    { label: 'WBCs', value: l.wbc },
                    { label: 'Plt', value: l.platelets },
                    { label: 'pH', value: l.ph },
                    { label: 'HCO3-', value: l.hco3 },
                    { label: 'PCO2', value: l.pco2 },
                  ],
                },
                {
                  title: 'LFT / Additional',
                  color: 'text-slate-700 bg-slate-50 border-slate-200',
                  items: [
                    { label: 'Cr Clearance', value: l.creatinineClearance },
                    { label: 'Bil', value: l.bilirubin },
                    { label: 'Total Prot', value: l.totalProtein },
                    { label: 'ALB', value: l.albumin },
                    { label: 'ALT', value: l.alt },
                    { label: 'AST', value: l.ast },
                    { label: 'LDL', value: l.ldl },
                    { label: 'Ferritin', value: l.ferritin },
                    { label: 'iPTH', value: l.pth },
                    { label: '25-OH Vit D', value: l.vitD },
                    { label: 'ESR', value: l.esr },
                  ],
                },
              ];

              const cultureParts: string[] = [];
              if (hasNonEmptyUrineCulture(l.urineCulture)) {
                cultureParts.push(formatUrineCultureSummary(l.urineCulture));
              }
              if (Array.isArray(l.urineCultures)) {
                for (const uc of l.urineCultures) {
                  if (hasNonEmptyUrineCulture(uc)) {
                    cultureParts.push(formatUrineCultureSummary(uc));
                  }
                }
              }

              return (
                <div className="p-2.5 bg-white space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-950 font-black text-[10.5px]">
                        {row.badgeText}
                      </span>
                      {row.isEditableDate && !isPrintOnly ? (
                        <input
                          type="date"
                          dir="ltr"
                          value={row.date}
                          onChange={(e) => handleUpdateDatedEntryDate(row.id, e.target.value)}
                          className="font-mono font-black text-slate-900 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-[11px]"
                        />
                      ) : (
                        <span dir="ltr" className="font-mono font-black text-slate-900">
                          {row.date || '—'}
                        </span>
                      )}
                    </div>
                    {row.isDeletable && !isPrintOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          handleDeleteDatedEntry(row.id, row.date);
                          setSelectedLabHistoryId('ALL');
                        }}
                        className="inline-flex items-center gap-1 text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>حذف هذا التاريخ</span>
                      </button>
                    )}
                  </div>

                  <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {groups.map((grp) => {
                      const filled = grp.items.filter((it) => String(it.value || '').trim());
                      if (filled.length === 0) return null;
                      return (
                        <div
                          key={grp.title}
                          className={`rounded-lg border p-2 space-y-1 ${grp.color}`}
                        >
                          <div className="text-[10px] font-black uppercase tracking-wide opacity-80">
                            {grp.title}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {filled.map((it) => (
                              <span
                                key={it.label}
                                className="px-2 py-0.5 rounded bg-white border border-black/10 font-mono text-[10.5px] text-slate-900"
                              >
                                <strong className="text-slate-500">{it.label}:</strong>{' '}
                                <strong>{it.value}</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {cultureParts.length > 0 && (
                    <div
                      dir="ltr"
                      className="rounded-lg border border-teal-200 bg-teal-50/60 px-2.5 py-1.5 text-[10.5px] font-mono text-teal-950"
                    >
                      <strong>Urine C/S:</strong> {cultureParts.join(' | ')}
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div className="rounded-xl border border-indigo-200/75 bg-indigo-50/20 overflow-hidden print:rounded-none print:border-black print:bg-white">
                {/* سطر آخر تحاليل سابقة بخط صغير (ظاهر دائماً تحت خالص) + زر فتح سجل التواريخ */}
                <div className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] bg-slate-50/80">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
                    <span className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-950 font-black text-[10px] shrink-0">
                      آخر تحاليل ({latestRow.date || latestRow.badgeText})
                    </span>
                    <span
                      dir="ltr"
                      className="font-mono font-bold text-slate-600 text-[10px] truncate"
                      title={latestSummaryParts.join(' · ')}
                    >
                      {latestSummaryParts.length > 0 ? latestSummaryParts.join(' · ') : '—'}
                    </span>
                  </div>

                  {!isPrintOnly && (
                    <button
                      type="button"
                      onClick={() => setShowLabsHistory((v) => !v)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10.5px] font-black cursor-pointer shrink-0 print:hidden"
                    >
                      <History className="w-3 h-3" />
                      <span>
                        {showLabsHistory
                          ? 'إخفاء سجل التحاليل ▲'
                          : `الرجوع لنتائج التحاليل بالتاريخ (${labsHistoryRows.length}) ▼`}
                      </span>
                    </button>
                  )}
                </div>

                {/* سجل نتائج التحاليل السابقة بالتاريخ (مخفي افتراضياً — يفتح عند الضغط على الزرار) */}
                {(showLabsHistory || isPrintOnly) && (
                  <div className="border-t border-indigo-200/70 bg-white">
                    {/* شريط اختيار التاريخ السريع (مثل 15/11 أو الكل) */}
                    {!isPrintOnly && (
                      <div className="px-2.5 py-2 bg-indigo-50/40 border-b border-indigo-100 flex flex-wrap items-center gap-1.5 print:hidden">
                        <span className="text-[10.5px] font-black text-indigo-950 me-1">
                          اختر تاريخ التحليل:
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedLabHistoryId('ALL')}
                          className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-black cursor-pointer transition-colors ${
                            selectedLabHistoryId === 'ALL'
                              ? 'bg-indigo-700 text-white border-indigo-800'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                          }`}
                        >
                          عرض كل التواريخ ({labsHistoryRows.length})
                        </button>
                        {labsHistoryRows.map((row) => {
                          const active = selectedLabHistoryId === row.id;
                          return (
                            <button
                              key={row.id}
                              type="button"
                              dir="ltr"
                              onClick={() => setSelectedLabHistoryId(row.id)}
                              className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-mono font-black cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#0B7B5E] text-white border-[#074C3A]'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                              }`}
                            >
                              {row.date || row.badgeText}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* عرض تاريخ محدد بالكامل أو جدول المقارنة لكل التواريخ */}
                    {activeSelectedRow && !isPrintOnly ? (
                      renderFullLabsSheet(activeSelectedRow)
                    ) : (
                      <div dir="ltr" className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-indigo-50/80 border-b border-indigo-100 text-indigo-950 font-black">
                              <th className="py-1 px-2 whitespace-nowrap">Date / Visit</th>
                              <th className="py-1 px-2 whitespace-nowrap text-center">Sr.Cr (eGFR)</th>
                              <th className="py-1 px-2 whitespace-nowrap text-center">Urea</th>
                              <th className="py-1 px-2 whitespace-nowrap text-center">K+</th>
                              <th className="py-1 px-2 whitespace-nowrap text-center">HB</th>
                              <th className="py-1 px-2 whitespace-nowrap text-center">HbA1c</th>
                              <th className="py-1 px-2 whitespace-nowrap text-center">uACR</th>
                              <th className="py-1 px-2 whitespace-nowrap">All Other Labs / C&amp;S</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-indigo-100/70">
                            {labsHistoryRows.map((row) => {
                              const rowEgfr = row.labs.creatinine
                                ? calculateEgfrCkdEpi2021(
                                    row.labs.creatinine,
                                    patient?.age,
                                    patient?.gender
                                  )
                                : null;
                              const rowExtras = extractExtraLabList(row.labs);
                              return (
                                <tr
                                  key={row.id}
                                  className="bg-white hover:bg-indigo-50/30 transition-colors"
                                >
                                  <td className="py-1 px-2 whitespace-nowrap">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedLabHistoryId(row.id)}
                                        className="px-1.5 py-0.2 rounded bg-indigo-50 hover:bg-indigo-600 hover:text-white border border-indigo-200 text-[10px] font-black text-indigo-900 cursor-pointer print:hidden"
                                        title="فتح كامل تحاليل هذا التاريخ"
                                      >
                                        فتح
                                      </button>
                                      <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700">
                                        {row.badgeText}
                                      </span>
                                      {row.isEditableDate && !isPrintOnly ? (
                                        <input
                                          type="date"
                                          dir="ltr"
                                          value={row.date}
                                          onChange={(e) =>
                                            handleUpdateDatedEntryDate(row.id, e.target.value)
                                          }
                                          className="font-mono font-bold text-slate-700 bg-transparent focus:outline-none text-[11px]"
                                        />
                                      ) : (
                                        <span dir="ltr" className="font-mono font-bold text-slate-700">
                                          {row.date || '—'}
                                        </span>
                                      )}
                                      {row.isDeletable && !isPrintOnly && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteDatedEntry(row.id, row.date)}
                                          className="text-slate-300 hover:text-rose-600 cursor-pointer print:hidden"
                                          title="حذف"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                  <td dir="ltr" className="py-1 px-2 text-center font-mono font-bold">
                                    {row.labs.creatinine
                                      ? `${row.labs.creatinine}${rowEgfr ? ` (${rowEgfr.egfr})` : ''}`
                                      : '—'}
                                  </td>
                                  <td dir="ltr" className="py-1 px-2 text-center font-mono font-bold">
                                    {row.labs.urea || '—'}
                                  </td>
                                  <td dir="ltr" className="py-1 px-2 text-center font-mono font-bold">
                                    {row.labs.k || '—'}
                                  </td>
                                  <td dir="ltr" className="py-1 px-2 text-center font-mono font-bold">
                                    {row.labs.hb || '—'}
                                  </td>
                                  <td dir="ltr" className="py-1 px-2 text-center font-mono font-bold">
                                    {row.labs.hba1c || '—'}
                                  </td>
                                  <td dir="ltr" className="py-1 px-2 text-center font-mono font-bold">
                                    {row.labs.acr || row.labs.urineProtein || '—'}
                                  </td>
                                  <td className="py-1 px-2 text-[10px] font-bold text-slate-600">
                                    {rowExtras.length > 0
                                      ? rowExtras.map((x) => `${x.label}: ${x.value}`).join(' · ')
                                      : '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* B. Microbiology — Urine Culture & Sensitivity */}
          <UrineCultureCard
            value={internalMed.labs.urineCulture}
            archivedCultures={internalMed.labs.urineCultures}
            historyItems={urineCultureHistoryRows}
            defaultDate={activeEntryDate}
            onChange={(next) => setLab('urineCulture', next)}
            onAddNewCulture={handleAddNewUrineCulture}
            onEditArchivedCulture={handleEditArchivedUrineCulture}
            onDeleteArchivedCulture={handleDeleteArchivedUrineCulture}
            isPrintOnly={isPrintOnly}
          />

          {/* Lab Orders & Follow-Up Results (Present & Requested — Synced with Rx Back Page) */}
          <LabOrdersResultsCard
            investigations={examData.investigations}
            pendingPreviousLabOrders={pendingPreviousLabOrders}
            historyLabResults={historyLabResults}
            defaultDate={activeEntryDate}
            patientName={patient?.fullName || ''}
            onChangeInvestigations={(updater) =>
              onChange((prev) => ({
                ...prev,
                investigations: updater(prev.investigations),
              }))
            }
            isPrintOnly={isPrintOnly}
          />
        </section>

        {/* ============================================================== */}
        {/* 3. الفحص الإكلينيكي وخريطة الجسم التشريحية الواقعية (Emerald)  */}
        {/* ============================================================== */}
        <section
          id="section-examination"
          className="bg-white rounded-2xl border border-emerald-200/80 border-s-4 border-s-emerald-600 shadow-2xs p-3 space-y-2.5 scroll-mt-24 print:rounded-none print:border print:border-black print:p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950">
                <Stethoscope className="w-3.5 h-3.5 text-[#0B7B5E] print:hidden" />
                <h2 className="text-xs font-black">3. الفحص الإكلينيكي وخريطة الجسم</h2>
              </span>

              <button
                type="button"
                disabled={isPrintOnly}
                onClick={() => setSystemic('pallor', !internalMed.systemic.pallor)}
                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border cursor-pointer transition-colors ${
                  internalMed.systemic.pallor
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50'
                }`}
              >
                {internalMed.systemic.pallor ? '✓ ' : ''}شحوب
              </button>
              <button
                type="button"
                disabled={isPrintOnly}
                onClick={() => setSystemic('jaundice', !internalMed.systemic.jaundice)}
                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold border cursor-pointer transition-colors ${
                  internalMed.systemic.jaundice
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50'
                }`}
              >
                {internalMed.systemic.jaundice ? '✓ ' : ''}صفراء
              </button>
              <label
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-black ${
                  internalMed.systemic.edemaGrade && internalMed.systemic.edemaGrade !== 'None'
                    ? 'bg-rose-50 text-rose-800 border-rose-300'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                <span>التورم:</span>
                <select
                  disabled={isPrintOnly}
                  value={internalMed.systemic.edemaGrade || 'None'}
                  onChange={(e) => setSystemic('edemaGrade', e.target.value as any)}
                  className="bg-transparent font-black focus:outline-none"
                >
                  <option value="None">لا يوجد</option>
                  <option value="+1">+1</option>
                  <option value="+2">+2</option>
                  <option value="+3">+3</option>
                  <option value="+4">+4</option>
                </select>
              </label>
            </div>

            {!isPrintOnly && (
              <div className="flex items-center gap-1.5 print:hidden">
                <button
                  type="button"
                  onClick={applyNormalExam}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#0B7B5E] hover:bg-[#09634C] text-white text-[11px] font-black cursor-pointer"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>فحص طبيعي ✓</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDetailedExam((v) => !v)}
                  className="px-2 py-0.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 text-[11px] font-bold text-emerald-800 cursor-pointer"
                >
                  {showDetailedExam ? 'إخفاء التفاصيل ▲' : '+ CVS / AVF / CNS'}
                </button>
              </div>
            )}
          </div>

          {/* شبكة الفحص الإكلينيكي المنظمة: اليمين (الرأس/الصدر/البطن) — الوسط (الصورة الواقعية) — الشمال (الإيدين/الرجلين/الكلى) */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_272px_minmax(0,1fr)] gap-3 items-stretch">
            {/* العمود الأيمن (في RTL): الرأس + الصدر + البطن */}
            <div className="flex flex-col justify-between gap-2.5">
              <div className="flex-1 flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/45 p-2.5 gap-1.5">
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                    <span>الرأس والرقبة</span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Head &amp; Neck</span>
                </div>
                <PaperTextarea
                  rows={4}
                  fillHeight
                  value={internalMed.systemic.head || ''}
                  readOnly={isPrintOnly}
                  onChange={(v) => setSystemic('head', v)}
                  placeholder="الوجه، العينين، الشحوب، الجفون، وأوردة الرقبة (JVP)..."
                  baseFontSize={12}
                />
              </div>

              <div className="flex-1 flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/45 p-2.5 gap-1.5">
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                    <span>الصدر والقلب</span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Chest &amp; CVS</span>
                </div>
                <PaperTextarea
                  rows={4}
                  fillHeight
                  value={internalMed.systemic.chest || ''}
                  readOnly={isPrintOnly}
                  onChange={(v) => setSystemic('chest', v)}
                  placeholder="دخول الهواء، التنفس، الكريبتيشن، وأصوات القلب..."
                  baseFontSize={12}
                />
              </div>

              <div className="flex-1 flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/45 p-2.5 gap-1.5">
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span>البطن</span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Abdomen</span>
                </div>
                <PaperTextarea
                  rows={4}
                  fillHeight
                  value={internalMed.systemic.abdomen || ''}
                  readOnly={isPrintOnly}
                  onChange={(v) => setSystemic('abdomen', v)}
                  placeholder="ليونة البطن، الكبد، الطحال، الاستسقاء، أو مواضع الألم..."
                  baseFontSize={12}
                />
              </div>
            </div>

            {/* العمود الأوسط: صورة الجسم التشريحية الواقعية + الرسم + علامة الكلى */}
            <div className="flex justify-center">
              <BodyExaminationDiagram
                drawing={internalMed.systemic.bodyDrawing}
                onSaveDrawing={(dataUrl) => setSystemic('bodyDrawing', dataUrl)}
                drawingHistory={internalMed.systemic.bodyDrawingHistory || []}
                onAddSnapshot={(snapshot) =>
                  setSystemic('bodyDrawingHistory', [
                    ...(internalMed.systemic.bodyDrawingHistory || []),
                    snapshot,
                  ])
                }
                markedKidneys={internalMed.systemic.markedKidneys}
                onToggleKidney={(side) => {
                  const cur = internalMed.systemic.markedKidneys || {};
                  setSystemic('markedKidneys', { ...cur, [side]: !cur[side] });
                }}
                readOnly={isPrintOnly}
              />
            </div>

            {/* العمود الأيسر (في RTL): الإيدين + الرجلين + ملاحظات الكلى */}
            <div className="flex flex-col justify-between gap-2.5">
              <div className="flex-1 flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/45 p-2.5 gap-1.5">
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span>الإيدين (الأطراف العلوية)</span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Arms &amp; Hands</span>
                </div>
                <PaperTextarea
                  rows={4}
                  fillHeight
                  value={internalMed.systemic.arms || ''}
                  readOnly={isPrintOnly}
                  onChange={(v) => setSystemic('arms', v)}
                  placeholder="النبض الطرفي، التورم، الارتعاش، أو الوصلة الشريانية (AVF)..."
                  baseFontSize={12}
                />
              </div>

              <div className="flex-1 flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/45 p-2.5 gap-1.5">
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                    <span>الرجلين (الأطراف السفلية)</span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Legs &amp; Feet</span>
                </div>
                <PaperTextarea
                  rows={4}
                  fillHeight
                  value={internalMed.systemic.legs || ''}
                  readOnly={isPrintOnly}
                  onChange={(v) => setSystemic('legs', v)}
                  placeholder="تورم القدمين، النبض الطرفي، الأعصاب، أو القدم السكري..."
                  baseFontSize={12}
                />
              </div>

              <div className="flex-1 flex flex-col rounded-xl border border-rose-200/90 bg-rose-50/35 p-2.5 gap-1.5">
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-rose-950">
                    <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
                    <span>فحص الكلى والجنبين</span>
                  </span>
                  <span className="text-[10px] font-bold text-rose-400">Renal Angles</span>
                </div>
                <PaperTextarea
                  rows={4}
                  fillHeight
                  value={internalMed.systemic.kidneysNotes || ''}
                  readOnly={isPrintOnly}
                  onChange={(v) => setSystemic('kidneysNotes', v)}
                  placeholder="ألم الجنب الأيمن أو الأيسر، Renal angle tenderness..."
                  baseFontSize={12}
                />
              </div>
            </div>
          </div>

          <div className="pt-1 border-t border-slate-100 space-y-1">
            <span className="text-[10.5px] font-black text-slate-600 block">
              ملخص الفحص الإكلينيكي العام:
            </span>
            <PaperTextarea
              rows={1}
              value={internalMed.systemic.clinicalExamSummary || ''}
              readOnly={isPrintOnly}
              onChange={(val) => setSystemic('clinicalExamSummary', val)}
              placeholder="ملخص الفحص الإكلينيكي العام (أو اضغط فحص طبيعي ✓)..."
            />
          </div>

          {showDetailedExam && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-xs">
              <div className="space-y-0.5">
                <span className="text-[10.5px] font-black text-slate-700 block">القلب تفصيلاً (CVS):</span>
                <PaperTextarea
                  rows={1}
                  value={internalMed.systemic.cvs || ''}
                  readOnly={isPrintOnly}
                  onChange={(v) => setSystemic('cvs', v)}
                  placeholder="S1/S2, murmurs..."
                  baseFontSize={12}
                />
              </div>
              <div className="space-y-0.5">
                <span className="text-[10.5px] font-black text-slate-700 block">الوصلة الوعائية والأعصاب (AVF / CNS):</span>
                <PaperTextarea
                  rows={1}
                  value={internalMed.systemic.avfExam || ''}
                  readOnly={isPrintOnly}
                  onChange={(v) => setSystemic('avfExam', v)}
                  placeholder="AVF Thrill & Bruit / Foot..."
                  baseFontSize={12}
                />
              </div>
            </div>
          )}
        </section>

        {/* ============================================================== */}
        {/* 4. السونار المباشر وتقرير السونار (Cyan)                        */}
        {/* ============================================================== */}
        <section
          id="section-sonar"
          className="bg-white rounded-2xl border border-cyan-200/80 border-s-4 border-s-cyan-600 shadow-2xs p-3 space-y-2 scroll-mt-24 print:rounded-none print:border print:border-black print:p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-cyan-50 border border-cyan-200 text-cyan-950">
              <Waves className="w-3.5 h-3.5 text-cyan-600 print:hidden" />
              <h2 className="text-xs font-black">
                4. السونار وتقرير الموجات الصوتية
              </h2>
            </span>

            {!isPrintOnly && (
              <div className="flex items-center gap-1.5 print:hidden">
                <button
                  type="button"
                  onClick={applyNormalUltrasound}
                  className="px-2 py-0.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-900 border border-cyan-200 text-[11px] font-black cursor-pointer"
                >
                  سونار طبيعي ✓
                </button>
                <button
                  type="button"
                  onClick={() => setShowDetailedUs((v) => !v)}
                  className="text-[11px] font-bold text-cyan-800 hover:underline cursor-pointer"
                >
                  {showDetailedUs ? 'إخفاء القياسات ▲' : '+ قياسات الكلى والبطن'}
                </button>
              </div>
            )}
          </div>

          {!isPrintOnly && sonarWatcher && (
            <SonarLiveHub
              attachedMedia={sonarMedia}
              visitDate={activeEntryDate}
              patientName={patient?.fullName || ''}
              selectedVideoKey={selectedSonarVideo?.key || null}
              videoSummaries={internalMed.ultrasound.videoSummaries}
              onSelectVideo={(info) => {
                setSelectedSonarVideo(info);
                setUseGeneralSonarSummary(false);
              }}
              onChangeAttached={(next) => setField('sonarMedia', next)}
              onAfterAttach={onRequestQuickSave}
              isElectronAvailable={sonarWatcher.isElectronAvailable}
              watchState={sonarWatcher.state}
              isWatcherLoading={sonarWatcher.isLoading}
              newFileNames={sonarWatcher.newFileNames}
              latestDetectedFile={sonarWatcher.latestDetectedFile}
              onSelectFolder={sonarWatcher.selectFolder}
              onToggleAutoAttach={sonarWatcher.setAutoAttach}
              onRefreshWatcher={sonarWatcher.refreshState}
              onOpenFolder={sonarWatcher.openFolderInExplorer}
              onOpenExternal={sonarWatcher.openFileExternally}
              onDeleteSharingFiles={sonarWatcher.deleteFilesFromSharing}
              onCleanupOldSharing={sonarWatcher.cleanupOldSharingFiles}
              onMarkSeen={sonarWatcher.markSeen}
            />
          )}

          {/* ملخص الكلى اليمين والكلى الشمال بالسونار (ظاهر دائماً للكتابة السريعة) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-0.5">
            <div className="rounded-xl border border-cyan-200/80 bg-cyan-50/30 p-2 space-y-1">
              <span className="text-[10.5px] font-black text-cyan-950 block">
                ملخص الكلى اليمين (Rt Kidney Summary):
              </span>
              <PaperTextarea
                rows={2}
                value={internalMed.ultrasound.rtKidney?.summary || ''}
                readOnly={isPrintOnly}
                onChange={(val) => setKidneyUs('rtKidney', 'summary', val)}
                placeholder="اكتب ملخص سونار الكلى اليمين (الحجم، الصدى، الحصوات، الاحتقان)..."
                baseFontSize={12}
              />
            </div>

            <div className="rounded-xl border border-cyan-200/80 bg-cyan-50/30 p-2 space-y-1">
              <span className="text-[10.5px] font-black text-cyan-950 block">
                ملخص الكلى الشمال (Lt Kidney Summary):
              </span>
              <PaperTextarea
                rows={2}
                value={internalMed.ultrasound.ltKidney?.summary || ''}
                readOnly={isPrintOnly}
                onChange={(val) => setKidneyUs('ltKidney', 'summary', val)}
                placeholder="اكتب ملخص سونار الكلى الشمال (الحجم، الصدى، الحصوات، الاحتقان)..."
                baseFontSize={12}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10.5px] font-black text-slate-700">
                  {isEditingVideoSummary && selectedSonarVideo
                    ? 'ملخص الفيديو المحدد:'
                    : 'ملخص تقرير السونار العام:'}
                </span>
                {isEditingVideoSummary && selectedSonarVideo && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-50 border border-cyan-200 text-cyan-950 text-[10.5px] font-black">
                    <Video className="w-3 h-3 text-cyan-600" />
                    <span className="max-w-[240px] truncate">{selectedSonarVideo.title}</span>
                    {selectedSonarVideo.subtitle && (
                      <span dir="ltr" className="font-mono text-[10px] text-cyan-700">
                        ({selectedSonarVideo.subtitle})
                      </span>
                    )}
                  </span>
                )}
              </div>

              {!isPrintOnly && selectedSonarVideo && (
                <button
                  type="button"
                  onClick={() => setUseGeneralSonarSummary((v) => !v)}
                  className="text-[10.5px] font-bold text-cyan-700 hover:underline cursor-pointer print:hidden"
                >
                  {useGeneralSonarSummary
                    ? 'العودة لملخص الفيديو المحدد ↩'
                    : 'عرض/كتابة الملخص العام للسونار'}
                </button>
              )}
            </div>

            <PaperTextarea
              rows={1}
              value={activeSonarSummaryText}
              readOnly={isPrintOnly}
              onChange={handleActiveSonarSummaryChange}
              placeholder={
                isEditingVideoSummary && selectedSonarVideo
                  ? `اكتب ملخص الفيديو (${selectedSonarVideo.title})...`
                  : 'ملخص تقرير السونار (أو اضغط سونار طبيعي ✓)...'
              }
            />

            {isPrintOnly &&
              sonarMedia.some((m) => String(m.notes || '').trim().length > 0) && (
                <div className="space-y-0.5 pt-1 text-[11px]">
                  {sonarMedia
                    .filter((m) => String(m.notes || '').trim().length > 0)
                    .map((m) => (
                      <div key={m.id}>
                        <strong>{m.label || m.fileName}:</strong> {m.notes}
                      </div>
                    ))}
                </div>
              )}
          </div>

          {showDetailedUs && (
            <div className="space-y-1.5 pt-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                {renderKidneyInputs('الكلى اليمنى (Rt Kidney)', 'rtKidney')}
                {renderKidneyInputs('الكلى اليسرى (Lt Kidney)', 'ltKidney')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10.5px] font-black text-slate-600">الكبد (Liver):</span>
                  <input
                    type="text"
                    readOnly={isPrintOnly}
                    value={internalMed.ultrasound.liver || ''}
                    onChange={(e) => setUsField('liver', e.target.value)}
                    placeholder="Normal / Fatty Liver..."
                    className="rounded-lg border border-slate-200 px-2 py-1 font-bold focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10.5px] font-black text-slate-600">المثانة و PVR:</span>
                  <input
                    type="text"
                    readOnly={isPrintOnly}
                    value={internalMed.ultrasound.bladder || ''}
                    onChange={(e) => setUsField('bladder', e.target.value)}
                    placeholder="Normal / PVR..."
                    className="rounded-lg border border-slate-200 px-2 py-1 font-bold focus:outline-none focus:border-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10.5px] font-black text-slate-600">الطحال / المرارة / الاستسقاء:</span>
                  <input
                    type="text"
                    readOnly={isPrintOnly}
                    value={internalMed.ultrasound.spleen || ''}
                    onChange={(e) => setUsField('spleen', e.target.value)}
                    placeholder="Normal..."
                    className="rounded-lg border border-slate-200 px-2 py-1 font-bold focus:outline-none focus:border-cyan-500"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Radiology & Imaging — Orders & Follow-up Results */}
          <RadiologyOrdersCard
            orders={internalMed.radiologyOrders || []}
            results={internalMed.radiologyResults || []}
            pendingPreviousOrders={pendingPreviousRadiologyOrders}
            historyResults={radiologyHistoryRows}
            defaultDate={activeEntryDate}
            patientName={patient?.fullName || ''}
            onChangeOrders={(nextOrders) =>
              updateInternalMed((cur) => ({ ...cur, radiologyOrders: nextOrders }))
            }
            onChangeResults={(nextResults) =>
              updateInternalMed((cur) => ({ ...cur, radiologyResults: nextResults }))
            }
            isPrintOnly={isPrintOnly}
          />
        </section>

        {/* ============================================================== */}
        {/* 5. التشخيص وخطة العلاج والأدوية (Purple)                       */}
        {/* ============================================================== */}
        <section
          id="section-diagnosis"
          className="bg-white rounded-2xl border border-purple-200/80 border-s-4 border-s-purple-600 shadow-2xs p-3 space-y-2 scroll-mt-24 print:rounded-none print:border print:border-black print:p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-950">
                <FileText className="w-3.5 h-3.5 text-purple-600 print:hidden" />
                <h2 className="text-xs font-black">
                  5. التشخيص والعلاج ({isAddedNowMode ? 'البيانات الآن' : 'الزيارة الحالية'})
                </h2>
              </span>
              {!isPrintOnly && (
                <div className="flex flex-wrap gap-1 print:hidden">
                  {TOP_DIAGNOSIS_CHIPS.map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => appendDiagnosis(tpl)}
                      className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-purple-50 hover:bg-purple-600 hover:text-white text-purple-900 border border-purple-200 cursor-pointer transition-colors"
                    >
                      + {tpl}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!isPrintOnly && onGoToPrescription && (
              <button
                type="button"
                onClick={onGoToPrescription}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] text-white text-xs font-black cursor-pointer print:hidden"
              >
                <Pill className="w-3.5 h-3.5" />
                <span>الروشتة (Rx)</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
            <div className="md:col-span-3 space-y-0.5">
              <span className="text-[10.5px] font-black text-slate-600 block">
                التشخيص الطبي (Diagnosis):
              </span>
              <PaperTextarea
                rows={1}
                value={examData.diagnosis || ''}
                readOnly={isPrintOnly}
                onChange={(val) => setField('diagnosis', val)}
                placeholder="اكتب التشخيص الطبي لهذه الزيارة..."
                baseFontSize={14}
              />
            </div>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10.5px] font-black text-slate-600">موعد المتابعة القادمة:</span>
              <input
                type="text"
                readOnly={isPrintOnly}
                value={examData.followUpDate || ''}
                onChange={(e) => setField('followUpDate', e.target.value)}
                placeholder="مثال: بعد أسبوعين..."
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-bold focus:outline-none focus:border-[#0B7B5E]"
              />
            </label>
          </div>

          {treatmentDrugsByDate.length > 0 && (
            <div className="rounded-xl bg-emerald-50/45 border border-emerald-200 px-2.5 py-1.5 space-y-0.5">
              <span className="text-[10.5px] font-black text-emerald-950 block">
                العلاج (Treatment — أسماء الأدوية بالتاريخ):
              </span>
              {treatmentDrugsByDate.map((group) => (
                <div
                  key={group.date}
                  className="text-[11px] leading-snug font-bold text-slate-900 truncate"
                  title={`${formatTreatmentDate(group.date)}: ${group.drugNames.join(' • ')}`}
                >
                  <span dir="ltr" className="font-mono font-black text-[#074C3A] me-1.5">
                    {formatTreatmentDate(group.date)}:
                  </span>
                  <span>{group.drugNames.join(' • ')}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ============================================================== */}
        {/* 6. سجل الزيارات الكامل الملموم (Amber)                         */}
        {/* ============================================================== */}
        <section
          id="section-visits"
          className="bg-white rounded-2xl border border-amber-200/80 border-s-4 border-s-amber-500 shadow-2xs p-3 space-y-2 scroll-mt-24 print:rounded-none print:border print:border-black print:p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950">
              <CalendarClock className="w-3.5 h-3.5 text-amber-700 print:hidden" />
              <h2 className="text-xs font-black">
                6. سجل المريض الكامل بالتاريخ ({unifiedHistoryCards.length})
              </h2>
            </span>

            {!isPrintOnly && (
              <div className="flex items-center gap-2 print:hidden">
                {unifiedHistoryCards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const anyOpen = displayedHistoryCards.some((c) => !collapsedHistoryIds[c.id]);
                      const nextMap: Record<string, boolean> = {};
                      if (anyOpen) {
                        for (const c of displayedHistoryCards) nextMap[c.id] = true;
                      }
                      setCollapsedHistoryIds(nextMap);
                    }}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {displayedHistoryCards.some((c) => !collapsedHistoryIds[c.id])
                      ? 'طيّ الكل ▲'
                      : 'عرض الكل ▼'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowQuickAdditionalVisits((v) => !v)}
                  className="text-[11px] font-bold text-slate-500 hover:text-[#0B7B5E] cursor-pointer"
                >
                  {showQuickAdditionalVisits ? 'إخفاء المتابعة ▲' : '+ ملاحظات متابعة'}
                </button>
              </div>
            )}
          </div>

          {unifiedHistoryCards.length === 0 ? (
            <p className="text-[11px] text-slate-400">
              هذه أول زيارة مسجلة للمريض. كل زيارة قادمة أو قراءة جديدة تُضاف بالتاريخ ستظهر هنا ملمومة في نفس الصفحة.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 overflow-hidden">
              {displayedHistoryCards.map((card) => {
                const isCollapsed = !isPrintOnly && Boolean(collapsedHistoryIds[card.id]);
                const cardEgfr = card.labs?.creatinine
                  ? calculateEgfrCkdEpi2021(
                      card.labs.creatinine,
                      patient?.age,
                      patient?.gender
                    )
                  : null;
                const extraLabs = extractExtraLabList(card.labs);

                const vitalsTextParts: string[] = [];
                if (card.vitals?.bpSystolic || card.vitals?.bpDiastolic) {
                  vitalsTextParts.push(
                    `BP ${card.vitals.bpSystolic || '?'}/${card.vitals.bpDiastolic || '?'}`
                  );
                }
                if (card.vitals?.heartRate) vitalsTextParts.push(`HR ${card.vitals.heartRate}`);
                if (card.vitals?.temperature) vitalsTextParts.push(`T ${card.vitals.temperature}`);
                if (card.vitals?.rbs) vitalsTextParts.push(`RBS ${card.vitals.rbs}`);
                if (card.vitals?.weightKg) vitalsTextParts.push(`Wt ${card.vitals.weightKg}kg`);

                const labsTextParts: string[] = [];
                if (card.labs?.creatinine) {
                  labsTextParts.push(
                    `Cr ${card.labs.creatinine}${cardEgfr ? ` (eGFR ${cardEgfr.egfr})` : ''}`
                  );
                }
                if (card.labs?.urea) labsTextParts.push(`Urea ${card.labs.urea}`);
                if (card.labs?.k) labsTextParts.push(`K+ ${card.labs.k}`);
                if (card.labs?.hb) labsTextParts.push(`Hb ${card.labs.hb}`);
                if (card.labs?.hba1c) labsTextParts.push(`HbA1c ${card.labs.hba1c}%`);
                if (card.labs?.acr || card.labs?.urineProtein) {
                  labsTextParts.push(`ACR ${card.labs.acr || card.labs.urineProtein}`);
                }
                for (const xl of extraLabs) labsTextParts.push(`${xl.label}: ${xl.value}`);

                return (
                  <div key={card.id} className="bg-white text-[11.5px] clinic-perf-card print:[content-visibility:visible]">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedHistoryIds((prev) => ({ ...prev, [card.id]: !isCollapsed }))
                      }
                      className="w-full px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-start bg-slate-50/80 hover:bg-slate-100/80 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`font-black px-1.5 py-0.2 rounded border text-[10.5px] ${card.badgeClass}`}
                        >
                          {card.badgeText}
                        </span>
                        <span dir="ltr" className="font-mono font-black text-slate-800">
                          {card.date || '—'}
                        </span>
                        {card.time && (
                          <span dir="ltr" className="font-mono text-[10px] text-slate-400">
                            {card.time}
                          </span>
                        )}
                        {card.diagnosis && (
                          <span className="font-black text-purple-900">• {card.diagnosis}</span>
                        )}
                      </div>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform print:hidden ${
                          !isCollapsed ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {!isCollapsed && (
                      <div className="px-3 py-1.5 space-y-1 text-slate-800 leading-snug">
                        {card.complaint && (
                          <div>
                            <strong className="text-slate-600">الشكوى:</strong> {card.complaint}
                            {card.historyOfPresentIllness ? ` — ${card.historyOfPresentIllness}` : ''}
                          </div>
                        )}
                        {vitalsTextParts.length > 0 && (
                          <div>
                            <strong className="text-rose-800">الحيوية:</strong>{' '}
                            <span dir="ltr" className="font-mono font-bold">
                              {vitalsTextParts.join(' · ')}
                            </span>
                          </div>
                        )}
                        {labsTextParts.length > 0 && (
                          <div>
                            <strong className="text-indigo-800">التحاليل:</strong>{' '}
                            <span dir="ltr" className="font-mono font-bold">
                              {labsTextParts.join(' · ')}
                            </span>
                          </div>
                        )}
                        {(card.systemic?.clinicalExamSummary ||
                          card.systemic?.head ||
                          card.systemic?.chest ||
                          card.systemic?.abdomen ||
                          card.systemic?.arms ||
                          card.systemic?.legs ||
                          card.systemic?.kidneysNotes ||
                          card.systemic?.markedKidneys?.rt ||
                          card.systemic?.markedKidneys?.lt ||
                          card.systemic?.pallor ||
                          card.systemic?.jaundice ||
                          (card.systemic?.edemaGrade && card.systemic.edemaGrade !== 'None')) && (
                          <div>
                            <strong className="text-emerald-800">الفحص:</strong>{' '}
                            {[
                              card.systemic?.pallor ? 'شحوب' : '',
                              card.systemic?.jaundice ? 'صفراء' : '',
                              card.systemic?.edemaGrade && card.systemic.edemaGrade !== 'None'
                                ? `Edema ${card.systemic.edemaGrade}`
                                : '',
                              card.systemic?.head ? `الرأس: ${card.systemic.head}` : '',
                              card.systemic?.chest ? `الصدر: ${card.systemic.chest}` : '',
                              card.systemic?.abdomen ? `البطن: ${card.systemic.abdomen}` : '',
                              card.systemic?.arms ? `الإيدين: ${card.systemic.arms}` : '',
                              card.systemic?.legs ? `الرجلين: ${card.systemic.legs}` : '',
                              card.systemic?.markedKidneys?.rt || card.systemic?.markedKidneys?.lt
                                ? `تأشير الكلى: ${[
                                    card.systemic?.markedKidneys?.rt ? 'اليمنى' : '',
                                    card.systemic?.markedKidneys?.lt ? 'اليسرى' : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' + ')}`
                                : '',
                              card.systemic?.kidneysNotes ? `الكلى: ${card.systemic.kidneysNotes}` : '',
                              card.systemic?.clinicalExamSummary || '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {(card.ultrasound?.summary ||
                          card.ultrasound?.rtKidney?.summary ||
                          card.ultrasound?.ltKidney?.summary ||
                          (card.sonarMedia?.length || 0) > 0) && (
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <strong className="text-cyan-900">السونار:</strong>
                              {card.ultrasound?.rtKidney?.summary && (
                                <span>
                                  <strong>الكلى اليمين:</strong> {card.ultrasound.rtKidney.summary}
                                </span>
                              )}
                              {card.ultrasound?.ltKidney?.summary && (
                                <span>
                                  <strong>الكلى الشمال:</strong> {card.ultrasound.ltKidney.summary}
                                </span>
                              )}
                              {card.ultrasound?.summary && <span>{card.ultrasound.summary}</span>}
                              {(card.sonarMedia?.length || 0) > 0 &&
                                !isPrintOnly &&
                                card.sonarMedia!.map((m) => (
                                  <button
                                    key={m.id || m.fileName}
                                    type="button"
                                    onClick={() => setPreviewHistorySonar(m)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-cyan-900 text-[10.5px] font-bold cursor-pointer print:hidden"
                                    title={m.notes || m.fileName}
                                  >
                                    {m.kind === 'video' ? (
                                      <Play className="w-2.5 h-2.5" />
                                    ) : (
                                      <ImageIcon className="w-2.5 h-2.5" />
                                    )}
                                    <span className="max-w-[180px] truncate">{m.fileName}</span>
                                    {m.notes && (
                                      <span className="text-emerald-700 font-black">· {m.notes}</span>
                                    )}
                                  </button>
                                ))}
                            </div>
                          </div>
                        )}
                        {(card.investigations?.presentList?.some(
                          (p) =>
                            String(p?.revealed || '').trim() ||
                            (Array.isArray(p?.attachments) && p.attachments.length > 0)
                        ) ||
                          getNonEmptyRequestedLabs(card.investigations).length > 0) && (
                          <div dir="ltr" className="text-left text-[11px] space-y-0.5">
                            {card.investigations?.presentList?.some(
                              (p) =>
                                String(p?.revealed || '').trim() ||
                                (Array.isArray(p?.attachments) && p.attachments.length > 0)
                            ) && (
                              <div>
                                <strong className="text-emerald-900">Lab Results:</strong>{' '}
                                <span className="font-mono font-bold">
                                  {card.investigations.presentList
                                    .filter(
                                      (p) =>
                                        String(p?.revealed || '').trim() ||
                                        (Array.isArray(p?.attachments) && p.attachments.length > 0)
                                    )
                                    .map(
                                      (p) =>
                                        `${p.name}: ${p.revealed?.trim() || `${p.attachments?.length || 0} file(s)`}`
                                    )
                                    .join(' · ')}
                                </span>
                              </div>
                            )}
                            {getNonEmptyRequestedLabs(card.investigations).length > 0 && (
                              <div>
                                <strong className="text-indigo-900">Labs Ordered:</strong>{' '}
                                <span className="font-mono font-bold">
                                  {getNonEmptyRequestedLabs(card.investigations)
                                    .map((it) =>
                                      it.revealed?.trim()
                                        ? `${it.name} (${it.revealed.trim()})`
                                        : it.name
                                    )
                                    .join(' · ')}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                        {(card.radiologyOrders?.some(hasNonEmptyRadiologyOrder) ||
                          card.radiologyResults?.some(hasNonEmptyRadiologyResult)) && (
                          <div dir="ltr" className="text-left text-[11px] space-y-0.5">
                            {card.radiologyOrders?.some(hasNonEmptyRadiologyOrder) && (
                              <div>
                                <strong className="text-cyan-900">Radiology Ordered:</strong>{' '}
                                <span className="font-mono font-bold">
                                  {card.radiologyOrders
                                    .filter(hasNonEmptyRadiologyOrder)
                                    .map((o) => o.studyName)
                                    .join(' · ')}
                                </span>
                              </div>
                            )}
                            {card.radiologyResults?.some(hasNonEmptyRadiologyResult) && (
                              <div>
                                <strong className="text-teal-900">Radiology Results:</strong>{' '}
                                <span className="font-mono font-bold">
                                  {card.radiologyResults
                                    .filter(hasNonEmptyRadiologyResult)
                                    .map(
                                      (r) =>
                                        `${r.studyName}: ${r.summary?.trim() || `${r.attachments?.length || 0} file(s)`}`
                                    )
                                    .join(' · ')}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                        {(card.prescriptionItems?.length || 0) > 0 && (
                          <div className="text-[11px]">
                            <strong className="text-emerald-900">العلاج:</strong>{' '}
                            {card.prescriptionItems!
                              .map((it) => String(it?.drugName || '').trim())
                              .filter(Boolean)
                              .join(' • ')}
                          </div>
                        )}
                        {card.followUpDate && (
                          <div className="text-slate-600 text-[11px]">
                            <span>المتابعة: {card.followUpDate}</span>
                          </div>
                        )}
                        {card.additionalVisits &&
                          card.additionalVisits.some((av) => String(av.notes || '').trim()) &&
                          card.additionalVisits
                            .filter((av) => String(av.notes || '').trim())
                            .map((av, idx) => (
                              <div key={idx} className="text-slate-700">
                                <strong className="text-purple-900">
                                  {av.label || 'متابعة'} ({av.date || '—'}):
                                </strong>{' '}
                                {av.notes}
                              </div>
                            ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {!isPrintOnly && unifiedHistoryCards.length > 10 && (
                <div className="p-2 flex justify-center bg-slate-50 print:hidden">
                  <button
                    type="button"
                    onClick={() => setShowAllOlderCards((v) => !v)}
                    className="px-3 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-black cursor-pointer"
                  >
                    {showAllOlderCards
                      ? 'إخفاء الزيارات الأقدم ▲'
                      : `عرض جميع السجلات (${unifiedHistoryCards.length}) ▼`}
                  </button>
                </div>
              )}
            </div>
          )}

          {showQuickAdditionalVisits && (
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-700">ملاحظات متابعة إضافية:</span>
                {!isPrintOnly && (
                  <button
                    type="button"
                    onClick={addAdditionalVisit}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-950 text-[11px] font-bold border border-amber-200 cursor-pointer print:hidden"
                  >
                    <Plus className="w-3 h-3" />
                    <span>+ سطر متابعة</span>
                  </button>
                )}
              </div>

              {visitsList.map((v, idx) => (
                <div
                  key={v.id || idx}
                  className="flex flex-col gap-1 border-b border-dotted border-slate-200 pb-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span dir="ltr" className="text-xs font-black text-purple-900">
                      {v.label || getOrdinalLabel(v.visitNumber || idx + 2)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex items-center gap-1">
                        <span className="text-[10px] font-black text-slate-600">التاريخ:</span>
                        <input
                          type="text"
                          dir="ltr"
                          readOnly={isPrintOnly}
                          value={v.date || ''}
                          onChange={(e) => updateAdditionalVisit(idx, 'date', e.target.value)}
                          placeholder="DD/MM/YYYY"
                          className="w-24 rounded-lg border border-slate-200 px-2 py-0.5 text-xs font-mono font-bold focus:outline-none"
                        />
                      </label>
                      {!isPrintOnly && visitsList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeAdditionalVisit(idx)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer print:hidden"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-black text-slate-600 block">
                      ملاحظات المتابعة:
                    </span>
                    <PaperTextarea
                      rows={1}
                      value={v.notes || ''}
                      readOnly={isPrintOnly}
                      onChange={(val) => updateAdditionalVisit(idx, 'notes', val)}
                      placeholder="اكتب ملاحظات المتابعة..."
                      baseFontSize={12}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* توقيع الطبيب عند الطباعة */}
          <div className="hidden print:flex pt-2 border-t border-black items-center justify-between text-xs font-bold">
            <span>التاريخ: {examData.date}</span>
            <span>توقيع الطبيب: {doctor?.name || 'د. عمرو · استشاري الباطنة والكلى'}</span>
          </div>
        </section>

        {/* معاينة فيديوهات/صور السونار السابقة داخل نفس الصفحة */}
        {!isPrintOnly && previewHistorySonar && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
            onClick={() => setPreviewHistorySonar(null)}
          >
            <div
              className="relative max-w-4xl w-full bg-slate-900 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 bg-slate-950/80 border-b border-slate-800 text-white text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-black truncate">{previewHistorySonar.fileName}</span>
                  {(previewHistorySonar.visitDate || previewHistorySonar.capturedAt) && (
                    <span dir="ltr" className="font-mono text-[11px] bg-cyan-900/70 text-cyan-200 px-2 py-0.5 rounded">
                      {previewHistorySonar.visitDate || String(previewHistorySonar.capturedAt).slice(0, 10)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={previewHistorySonar.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح منفصل</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewHistorySonar(null)}
                    className="p-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-3 flex items-center justify-center bg-black min-h-[320px] max-h-[75vh]">
                {previewHistorySonar.kind === 'video' ? (
                  <video
                    src={previewHistorySonar.url}
                    controls
                    autoPlay
                    className="max-h-[70vh] w-full rounded-xl"
                  />
                ) : (
                  <img
                    src={previewHistorySonar.url}
                    alt={previewHistorySonar.fileName}
                    className="max-h-[70vh] w-auto object-contain rounded-xl"
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </FontScaleContext.Provider>
  );
}
