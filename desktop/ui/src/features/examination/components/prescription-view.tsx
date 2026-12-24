'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Pill,
  Printer,
  Plus,
  Trash2,
  Sparkles,
  FlaskConical,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Save,
  FileCheck,
  FileText,
  Search,
  ChevronDown,
  Pencil,
  Stethoscope,
  History,
  Calendar,
  X,
  RotateCcw,
  Ruler,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppLocale } from '@/shared/hooks/use-app-locale';
import { appConfirm } from '@/shared/components/confirm-dialog-provider';
import {
  filterAndRankDrugs,
  filterAndRankClinicNotes,
  normalizeSearchText,
  emitClinicSyncEvent,
  subscribeClinicSyncEvent,
} from '@/shared/utils/search.utils';
import {
  SavedClinicNoteItem,
  loadCachedClinicNotesSync,
  fetchSavedClinicNotes,
  normalizeClinicNoteText,
  saveClinicNoteIfUntracked,
  syncUntrackedClinicNotes,
  deleteSavedClinicNote,
} from '../utils/saved-notes';
import { getPatientPrescriptionHistoryAction } from '../apis/examination.action';
import {
  PrescriptionMedicine,
  EntExaminationData,
} from '../types/ent-examination.types';
import {
  formatDose,
  formatFrequency,
  formatDuration,
  getDoseSuggestionsForForm,
  getDefaultDoseForForm,
  adaptDoseToNewForm,
  parseDoseShortcut,
  isCmLiquidForm,
} from '../utils/prescription-formatter';
import { RxLayout, DEFAULT_RX_LAYOUT } from '../hooks/use-prescription-layout';
import { usePrescriptionLayout as usePrescriptionLayoutHook } from '../hooks/use-prescription-layout';
import { PrescriptionLayoutPanel } from './prescription-layout-panel';
import { getClinicTodayDate } from '@/shared/utils/clinic-date';
import {
  QUICK_REQUESTED_LAB_PANELS,
  QUICK_REQUESTED_LAB_SHORTCUTS,
  RX_FRONT_PAGE_LIMIT,
  addRequestedLab,
  addRequestedLabPanel,
  getNonEmptyRequestedLabs,
  normalizeLabName,
  shouldShowNotesOnRxPage,
  shouldShowRequestedLabsOnRxPage,
  splitPrescriptionPages,
  syncInvestigationsNeedList,
  toggleRequestedLab,
} from '../utils/requested-labs';

export interface SavedDrugItem {
  id?: string;
  drugName: string;
  form?: string;
  concentration?: string;
  dose?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  usageCount?: number;
}

export interface DrugFormOption {
  id: string;
  labelEn: string;
  labelAr: string;
  defaultDose?: string;
  isCustom?: boolean;
}

export const DRUG_FORMS: DrugFormOption[] = [
  { id: 'Tablet', labelEn: 'Tablet', labelAr: 'أقراص' },
  { id: 'Capsule', labelEn: 'Capsule', labelAr: 'كبسولات' },
  { id: 'Injection', labelEn: 'Injection', labelAr: 'حقن' },
  { id: 'Ampoule', labelEn: 'Ampoule', labelAr: 'أمبول' },
  { id: 'Vial', labelEn: 'Vial', labelAr: 'فيال' },
  { id: 'Pre-filled Syringe', labelEn: 'Pre-filled Syringe', labelAr: 'سرنجة معبأة جاهزة (SC/IV)' },
  { id: 'Sachet', labelEn: 'Sachet', labelAr: 'أكياس فوار' },
  { id: 'Effervescent Tablet', labelEn: 'Effervescent Tablet', labelAr: 'أقراص فوارة' },
  { id: 'Granules', labelEn: 'Granules', labelAr: 'حبيبات فوارة' },
  { id: 'Powder', labelEn: 'Powder', labelAr: 'مسحوق / بودرة' },
  { id: 'Sublingual Tablet', labelEn: 'Sublingual Tablet', labelAr: 'أقراص تحت اللسان' },
  { id: 'ODT', labelEn: 'ODT (Orally Disintegrating Tablet)', labelAr: 'أقراص تذوب في الفم' },
  { id: 'ODF', labelEn: 'ODF (Oral Dissolving Film)', labelAr: 'شرائط تذوب في الفم' },
  { id: 'Chewable Tablet', labelEn: 'Chewable Tablet', labelAr: 'أقراص للمضغ' },
  { id: 'Syrup', labelEn: 'Syrup', labelAr: 'شراب' },
  { id: 'Suspension', labelEn: 'Suspension', labelAr: 'معلق' },
  { id: 'Oral Solution', labelEn: 'Oral Solution', labelAr: 'محلول فموي' },
  { id: 'Oral Drops', labelEn: 'Oral Drops', labelAr: 'نقط بالفم' },
  { id: 'IV Infusion', labelEn: 'IV Infusion', labelAr: 'محلول وريدي' },
  { id: 'Patch', labelEn: 'Patch', labelAr: 'لصقات جلدية' },
  { id: 'Inhaler', labelEn: 'Inhaler', labelAr: 'بخاخ استنشاق' },
  { id: 'Nebulizer Solution', labelEn: 'Nebulizer Solution', labelAr: 'محلول جلسات' },
  { id: 'Suppository', labelEn: 'Suppository', labelAr: 'لبوس' },
  { id: 'Cream', labelEn: 'Cream', labelAr: 'كريم موضعي' },
  { id: 'Ointment', labelEn: 'Ointment', labelAr: 'مرهم موضعي' },
  { id: 'Gel', labelEn: 'Gel', labelAr: 'جل موضعي' },
  { id: 'Lotion', labelEn: 'Lotion', labelAr: 'لوشن موضعي' },
  { id: 'Eye Drops', labelEn: 'Eye Drops', labelAr: 'نقط عين' },
  { id: 'Eye Ointment', labelEn: 'Eye Ointment', labelAr: 'مرهم عين' },
  { id: 'Mouthwash', labelEn: 'Mouthwash', labelAr: 'مضمضة وغسول فم' },
  { id: 'Vaginal Suppository', labelEn: 'Vaginal Suppository', labelAr: 'لبوس مهبلي' },
  { id: 'Vaginal Cream', labelEn: 'Vaginal Cream', labelAr: 'كريم مهبلي' },
];

export const CONCENTRATION_SUGGESTIONS = [
  '100mg',
  '250mg',
  '500mg',
  '1000mg',
  '1gm',
  '0.1%',
  '0.05%',
  '5mg',
  '10mg',
  '20mg',
  '50mg',
];

export const FREQUENCY_SUGGESTIONS = [
  'كل 24 ساعة',
  'مرتين في اليوم',
  '3 مرات في اليوم',
  '4 مرات في اليوم',
  'عند اللزوم',
  'قبل النوم',
  'كل 12 ساعة',
  'كل 8 ساعات',
];

export const DURATION_SUGGESTIONS = [
  'يومياً',
  '3 أيام',
  '5 أيام',
  'أسبوع',
  'أسبوعين',
  'شهر',
  'لحين انتهاء الأعراض',
];

interface NoteRowItem {
  id: string;
  text: string;
}

const createEmptyNoteRow = (): NoteRowItem => ({
  id: Math.random().toString(36).substring(2, 9),
  text: '',
});

const parseNotesToRows = (raw?: string): NoteRowItem[] => {
  const parsed = (raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text) => ({
      id: Math.random().toString(36).substring(2, 9),
      text,
    }));
  return parsed.length > 0 ? parsed : [createEmptyNoteRow()];
};

interface PrescriptionViewProps {
  examData: EntExaminationData;
  patient: any;
  doctor?: any;
  onChange: (updater: (prev: EntExaminationData) => EntExaminationData) => void;
  onBackToExam: () => void;
  onSave: () => void;
  onFinish: () => void;
  onPrintRx: (mode?: 'full' | 'plain', pageMode?: 'all' | 'front' | 'back', useDuplex?: boolean, layout?: RxLayout) => void;
  externalPrintRequest?: { seq: number; mode: 'full' | 'plain' } | null;
  isSaving: boolean;
  isFinishing: boolean;
  fontScale?: number;
}

const QUICK_INTERNAL_MED_DRUGS: Array<Omit<PrescriptionMedicine, 'id'>> = [
  { drugName: 'Controloc 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { drugName: 'Nexium 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { drugName: 'Glucophage 1000mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: '', instructions: 'بعد الأكل مباشرة' },
  { drugName: 'Concor 5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'بانتظام في نفس الموعد يومياً' },
  { drugName: 'Forxiga 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'صباحاً يومياً مع شرب ماء كافٍ' },
  { drugName: 'Lasix 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'صباحاً باكراً لتجنب الأرق الليلي' },
  { drugName: 'Ketosteril', form: 'Tablet', concentration: '', dose: '4 أقراص', frequency: '3 مرات في اليوم', duration: 'شهر', instructions: 'مع الوجبات (وسط الأكل)' },
  { drugName: 'Renvela 800mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'شهر', instructions: 'وسط الأكل مباشرة' },
  { drugName: 'Zyloric 300mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بعد الأكل مع شرب ماء كثير' },
  { drugName: 'Epokine 4000 IU', form: 'Pre-filled Syringe', concentration: '', dose: 'حقنة تحت الجلد', frequency: 'مرتين في الأسبوع', duration: '', instructions: 'يحفظ في الثلاجة ولا يُرج' },
];

const QUICK_NEPHRO_NOTE_SHORTCUTS: Array<{ shortLabel: string; text: string }> = [
  {
    shortLabel: 'منع المسكنات (NSAIDs)',
    text: 'الامتناع التام عن المسكنات (مثل الفولتارين والكتافلام والبروفين) والأدوية مجهولة المصدر حفاظاً على الكلى',
  },
  {
    shortLabel: 'تقليل الملح',
    text: 'تقليل ملح الطعام والابتعاد عن المخللات والأطعمة المملحة واللحوم المصنعة (< 2 جم صوديوم يومياً)',
  },
  {
    shortLabel: 'تقليل البوتاسيوم',
    text: 'تجنب الأطعمة الغنية بالبوتاسيوم (الموز، البرتقال، الطماطم المركزة، البطاطس، المانجو، التمر) والمشروبات الغازية الداكنة',
  },
  {
    shortLabel: 'شرب المياه (2.5-3 لتر)',
    text: 'الإكثار من شرب المياه النظيفة (2.5 - 3 لتر يومياً) — ما لم يوصِ الطبيب بتحديد السوائل',
  },
  {
    shortLabel: 'جدول ضغط يومي',
    text: 'قياس ضغط الدم وتسجيله يومياً في جدول منتظم (صباحاً ومساءً) وإحضاره في المتابعة',
  },
  {
    shortLabel: 'متابعة السكر',
    text: 'متابعة قياس السكر (صائم وبعد الأكل بساعتين) وتسجيل القراءات بانتظام',
  },
  {
    shortLabel: 'تحاليل وظائف كلى وأملاح',
    text: 'مطلوب تحاليل وظائف كلى وأملاح: S. Creatinine, Urea, eGFR, Na, K, Ca, PO4, Uric Acid',
  },
  {
    shortLabel: 'تحليل بول + زلال ACR',
    text: 'مطلوب تحليل بول كامل ونسبة الزلال بالبول: Urine Analysis + Urine ACR',
  },
  {
    shortLabel: 'تحاليل باطنة + أنيميا',
    text: 'مطلوب تحاليل باطنة شاملة: CBC, Ferritin, TSAT, HbA1c, FBS/PPBS, Lipid Profile',
  },
  {
    shortLabel: 'سونار كلى وبطن + PVR',
    text: 'مطلوب سونار على البطن والحوض والكليتين مع قياس البول المتبقي (Abdominopelvic & Renal US + PVR)',
  },
  {
    shortLabel: 'تحذير الصبغات',
    text: 'تجنب صبغات الأشعة المقطعية أو القسطرة قبل استشارة طبيب الكلى',
  },
  {
    shortLabel: 'حماية الوصلة الوعائية (AVF)',
    text: 'عدم قياس الضغط أو سحب عينات دم أو تركيب كانيولا بالذراع الذي به الوصلة الوعائية للغسيل (AVF)',
  },
];

export function PrescriptionView({
  examData,
  patient,
  doctor,
  onChange,
  onBackToExam,
  onSave,
  onFinish,
  onPrintRx,
  externalPrintRequest,
  isSaving,
  isFinishing,
}: PrescriptionViewProps) {
  const { isAr, dir, tr } = useAppLocale();
  const items = examData.prescriptionItems || [];
  const [savedDrugs, setSavedDrugs] = useState<SavedDrugItem[]>([]);
  const [savedNotes, setSavedNotes] = useState<SavedClinicNoteItem[]>(() =>
    loadCachedClinicNotesSync()
  );
  const [noteRows, setNoteRows] = useState<NoteRowItem[]>(() =>
    parseNotesToRows(examData.treatmentNotes)
  );
  const [activeNoteDropdownRowId, setActiveNoteDropdownRowId] = useState<string | null>(null);
  const [isNoteSearchFiltering, setIsNoteSearchFiltering] = useState(false);
  const lastEmittedNotesRef = useRef<string>((examData.treatmentNotes || '').trim());
  const [drugSearchQuery, setDrugSearchQuery] = useState('');
  const [activeDropdownRowId, setActiveDropdownRowId] = useState<string | null>(null);
  const [activeFormRowId, setActiveFormRowId] = useState<string | null>(null);
  const [isFormSearchFiltering, setIsFormSearchFiltering] = useState(false);
  const [expandedManualEditRows, setExpandedManualEditRows] = useState<Record<string, boolean>>({});
  const [showShortcutHelp, setShowShortcutHelp] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
  const [showPrintGuides, setShowPrintGuides] = useState(true);
  const [showLayoutPanel, setShowLayoutPanel] = useState(false);

  // إعدادات الطباعة القابلة للتعديل والحفظ
  const rxLayoutHook = usePrescriptionLayoutHook();
  const [previewScale, setPreviewScale] = useState<'fit' | '100' | '80'>('fit');
  const [twoSidedPrintState, setTwoSidedPrintState] = useState<{
    isOpen: boolean;
    mode: 'full' | 'plain';
    frontPrinted: boolean;
  }>({ isOpen: false, mode: 'plain', frontPrinted: false });
  const [newRequestedLabInput, setNewRequestedLabInput] = useState('');
  const [focusedLabRowId, setFocusedLabRowId] = useState<string | null>(null);

  const requestedLabs = useMemo(
    () => getNonEmptyRequestedLabs(examData.investigations),
    [examData.investigations]
  );

  const editableRequestedLabRows = useMemo(() => {
    const rawList =
      Array.isArray(examData.investigations?.needList) &&
      examData.investigations.needList.length > 0
        ? examData.investigations.needList
        : requestedLabs;
    return rawList.filter(
      (row) => String(row.name || '').trim().length > 0 || row.id === focusedLabRowId
    );
  }, [examData.investigations, requestedLabs, focusedLabRowId]);

  const selectedRequestedLabKeys = useMemo(
    () => new Set(requestedLabs.map((item) => normalizeLabName(item.name))),
    [requestedLabs]
  );

  const handleAddCustomRequestedLab = () => {
    const trimmed = newRequestedLabInput.trim();
    if (!trimmed) return;
    onChange((prev) => ({
      ...prev,
      investigations: addRequestedLab(prev.investigations, trimmed),
    }));
    setNewRequestedLabInput('');
  };

  const updateRequestedLabRow = (rowId: string, nextValue: string) => {
    onChange((prev) => {
      const base =
        Array.isArray(prev.investigations?.needList) &&
        prev.investigations.needList.length > 0
          ? prev.investigations.needList
          : getNonEmptyRequestedLabs(prev.investigations);
      const updated = base.map((r) => (r.id === rowId ? { ...r, name: nextValue } : r));
      return {
        ...prev,
        investigations: syncInvestigationsNeedList(prev.investigations, updated),
      };
    });
  };

  const finalizeRequestedLabRow = (rowId: string) => {
    setFocusedLabRowId((curr) => (curr === rowId ? null : curr));
    onChange((prev) => {
      const base =
        Array.isArray(prev.investigations?.needList) &&
        prev.investigations.needList.length > 0
          ? prev.investigations.needList
          : getNonEmptyRequestedLabs(prev.investigations);
      const cleaned = base.filter((r) => String(r.name || '').trim().length > 0);
      return {
        ...prev,
        investigations: syncInvestigationsNeedList(prev.investigations, cleaned),
      };
    });
  };

  const removeRequestedLabRow = (rowId: string) => {
    onChange((prev) => {
      const base =
        Array.isArray(prev.investigations?.needList) &&
        prev.investigations.needList.length > 0
          ? prev.investigations.needList
          : getNonEmptyRequestedLabs(prev.investigations);
      const filtered = base.filter(
        (r) => r.id !== rowId && String(r.name || '').trim().length > 0
      );
      return {
        ...prev,
        investigations: syncInvestigationsNeedList(prev.investigations, filtered),
      };
    });
  };

  const clearAllRequestedLabs = () => {
    onChange((prev) => ({
      ...prev,
      investigations: syncInvestigationsNeedList(prev.investigations, []),
    }));
  };

  const hasBackPage = useMemo(
    () =>
      splitPrescriptionPages(items, examData.treatmentNotes, requestedLabs).length > 1,
    [items, examData.treatmentNotes, requestedLabs]
  );

  // مزامنة سطور الملاحظات عندما تتغير من مصدر خارجي (تحميل كشف / نسخ روشتة / مسح)
  useEffect(() => {
    const incoming = (examData.treatmentNotes || '').trim();
    if (incoming !== lastEmittedNotesRef.current) {
      lastEmittedNotesRef.current = incoming;
      setNoteRows(parseNotesToRows(incoming));
    }
  }, [examData.treatmentNotes]);

  const handleSmartPrintClick = (mode: 'full' | 'plain') => {
    void handleAutoSaveUntrackedDrugs();
    void handleAutoSaveUntrackedNotes();
    if (hasBackPage) {
      setTwoSidedPrintState({ isOpen: true, mode, frontPrinted: false });
    } else {
      onPrintRx(mode, 'all', false, rxLayoutHook.layout);
    }
  };

  useEffect(() => {
    if (externalPrintRequest?.seq) {
      handleSmartPrintClick(externalPrintRequest.mode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPrintRequest?.seq]);

  // 1. أشكال الأدوية من قاعدة البيانات والمخصصة والمحذوفة
  const [dbForms, setDbForms] = useState<DrugFormOption[]>([]);
  const [customForms, setCustomForms] = useState<DrugFormOption[]>([]);
  const [deletedFormIds, setDeletedFormIds] = useState<string[]>([]);

  // 2. الاقتراحات المخصصة والمحذوفة (الجرعة، التركيز، التكرار، المدة)
  const [customSuggestions, setCustomSuggestions] = useState<{
    dose: string[];
    concentration: string[];
    frequency: string[];
    duration: string[];
  }>({
    dose: [],
    concentration: [],
    frequency: [],
    duration: [],
  });

  const [deletedSuggestions, setDeletedSuggestions] = useState<{
    dose: string[];
    concentration: string[];
    frequency: string[];
    duration: string[];
  }>({
    dose: [],
    concentration: [],
    frequency: [],
    duration: [],
  });

  // قراءة الاقتراحات والمحذوفات من LocalStorage
  useEffect(() => {
    try {
      const savedCustomForms = localStorage.getItem('clinic_rx_custom_forms');
      if (savedCustomForms) {
        const parsed = JSON.parse(savedCustomForms);
        if (Array.isArray(parsed)) setCustomForms(parsed);
      }

      const savedDeletedForms = localStorage.getItem('clinic_rx_deleted_forms');
      if (savedDeletedForms) {
        const parsed = JSON.parse(savedDeletedForms);
        if (Array.isArray(parsed)) setDeletedFormIds(parsed);
      }

      const savedCustom = localStorage.getItem('clinic_rx_custom_suggestions');
      if (savedCustom) {
        const parsed = JSON.parse(savedCustom);
        if (parsed && typeof parsed === 'object') {
          setCustomSuggestions({
            dose: Array.isArray(parsed.dose) ? parsed.dose : [],
            concentration: Array.isArray(parsed.concentration) ? parsed.concentration : [],
            frequency: Array.isArray(parsed.frequency) ? parsed.frequency : [],
            duration: Array.isArray(parsed.duration) ? parsed.duration : [],
          });
        }
      }

      const savedDeleted = localStorage.getItem('clinic_rx_deleted_suggestions');
      if (savedDeleted) {
        const parsed = JSON.parse(savedDeleted);
        if (parsed && typeof parsed === 'object') {
          setDeletedSuggestions({
            dose: Array.isArray(parsed.dose) ? parsed.dose : [],
            concentration: Array.isArray(parsed.concentration) ? parsed.concentration : [],
            frequency: Array.isArray(parsed.frequency) ? parsed.frequency : [],
            duration: Array.isArray(parsed.duration) ? parsed.duration : [],
          });
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // حالة نافذة إضافة الاقتراحات أو أشكال الأدوية البديلة لـ window.prompt (تعمل بكفاءة 100% في Electron)
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    type: 'suggestion' | 'form';
    field?: 'dose' | 'concentration' | 'frequency' | 'duration';
    title: string;
    label: string;
    placeholder: string;
    formEnglish: string;
    formArabic: string;
    inputValue: string;
  }>({
    isOpen: false,
    type: 'suggestion',
    title: '',
    label: '',
    placeholder: '',
    formEnglish: '',
    formArabic: '',
    inputValue: '',
  });

  const openAddFormModal = () => {
    setModalState({
      isOpen: true,
      type: 'form',
      title: tr('إضافة شكل / نوع دواء جديد (Drug Form)', 'Add New Drug Form'),
      label: tr('اسم شكل الدواء بالإنجليزي', 'Drug Form Name (English)'),
      placeholder: tr(
        'مثال: Sachet, Ampoule, Sublingual Tablet...',
        'e.g. Sachet, Ampoule, Sublingual Tablet...'
      ),
      formEnglish: '',
      formArabic: '',
      inputValue: '',
    });
  };

  const openAddSuggestionModal = (
    field: 'dose' | 'concentration' | 'frequency' | 'duration',
    titleAr: string,
    placeholder = ''
  ) => {
    setModalState({
      isOpen: true,
      type: 'suggestion',
      field,
      title: tr(`إضافة اقتراح جديد - ${titleAr}`, `Add New Suggestion - ${titleAr}`),
      label: tr(`نص الاقتراح المراد إضافته لـ (${titleAr})`, `Suggestion text for (${titleAr})`),
      placeholder: placeholder || tr('اكتب الاقتراح الجديد هنا...', 'Type new suggestion here...'),
      formEnglish: '',
      formArabic: '',
      inputValue: '',
    });
  };

  const handleSaveModal = () => {
    if (modalState.type === 'form') {
      const en = (modalState.formEnglish || '').trim();
      const ar = (modalState.formArabic || '').trim() || en;
      if (!en) {
        toast.error(tr('يرجى إدخال اسم شكل الدواء بالإنجليزي', 'Please enter English drug form name'));
        return;
      }
      const id = en.toLowerCase().replace(/\s+/g, '-');
      if (allDrugForms.some((f) => f.id === id || f.labelEn.toLowerCase() === en.toLowerCase())) {
        toast.info(tr(`"${en}" موجود بالفعل في القائمة`, `"${en}" already exists in the list`));
        setModalState((prev) => ({ ...prev, isOpen: false }));
        return;
      }
      const newForm: DrugFormOption = {
        id,
        labelEn: en,
        labelAr: ar,
        isCustom: true,
      };

      setCustomForms((prev) => {
        const next = [...prev, newForm];
        try {
          localStorage.setItem('clinic_rx_custom_forms', JSON.stringify(next));
        } catch {}
        return next;
      });

      // حفظ في قاعدة البيانات أيضاً ليتزامن مع صفحة إدارة أنواع الأدوية
      fetch('/api/drugs/forms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: en, nameAr: ar }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((resData) => {
          const saved = resData?.payload || resData;
          if (saved?.id) {
            setDbForms((prev) => [
              ...prev.filter((f) => f.labelEn.toLowerCase() !== en.toLowerCase()),
              {
                id: saved.id,
                labelEn: saved.name,
                labelAr: saved.nameAr,
                defaultDose: saved.defaultDose || '',
                isCustom: Boolean(saved.isCustom),
              },
            ]);
          }
        if (resData?.payload || resData) {
          emitClinicSyncEvent('drug-forms');
        }
        })
        .catch(() => {});

      setDeletedFormIds((prev) => {
        const next = prev.filter((x) => x !== id);
        try {
          localStorage.setItem('clinic_rx_deleted_forms', JSON.stringify(next));
        } catch {}
        return next;
      });

      toast.success(
        tr(`تمت إضافة "${en}" بنجاح إلى أشكال الأدوية`, `Added "${en}" to drug forms successfully`)
      );
      setModalState((prev) => ({ ...prev, isOpen: false }));
    } else if (modalState.field) {
      const field = modalState.field;
      const clean = (modalState.inputValue || '').trim();
      if (!clean) {
        toast.error(tr('يرجى كتابة نص الاقتراح', 'Please enter suggestion text'));
        return;
      }

      setDeletedSuggestions((prev) => {
        const next = { ...prev, [field]: prev[field].filter((x) => x !== clean) };
        try {
          localStorage.setItem('clinic_rx_deleted_suggestions', JSON.stringify(next));
        } catch {}
        return next;
      });

      setCustomSuggestions((prev) => {
        if (prev[field].includes(clean)) {
          toast.info(tr(`"${clean}" موجود بالفعل في الاقتراحات`, `"${clean}" already exists in suggestions`));
          return prev;
        }
        const next = { ...prev, [field]: [...prev[field], clean] };
        try {
          localStorage.setItem('clinic_rx_custom_suggestions', JSON.stringify(next));
        } catch {}
        return next;
      });

      toast.success(tr(`تمت إضافة "${clean}" إلى الاقتراحات بنجاح`, `Added "${clean}" to suggestions`));
      setModalState((prev) => ({ ...prev, isOpen: false }));
    }
  };

  // إغلاق أي قائمة منسدلة تلقائياً عند الضغط في أي مكان خارجها أو Escape
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest('[data-combobox-root]')) {
        setActiveFormRowId(null);
        setIsFormSearchFiltering(false);
        setActiveDropdownRowId(null);
        setActiveNoteDropdownRowId(null);
        setIsNoteSearchFiltering(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveFormRowId(null);
        setIsFormSearchFiltering(false);
        setActiveDropdownRowId(null);
        setActiveNoteDropdownRowId(null);
        setIsNoteSearchFiltering(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const updateFollowUpDate = (nextVal: string) => {
    onChange((prev) => ({ ...prev, followUpDate: nextVal }));
  };

  const computeFollowUpDate = (daysOffset: number, monthsOffset = 0): string => {
    const d = new Date(`${getClinicTodayDate()}T12:00:00Z`);
    if (monthsOffset > 0) d.setUTCMonth(d.getUTCMonth() + monthsOffset);
    if (daysOffset > 0) d.setUTCDate(d.getUTCDate() + daysOffset);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy}`;
  };

  const nextVisitPresets = [
    { id: '3d', label: tr('بعد 3 أيام', 'In 3 days'), date: computeFollowUpDate(3) },
    { id: '5d', label: tr('بعد 5 أيام', 'In 5 days'), date: computeFollowUpDate(5) },
    { id: '1w', label: tr('بعد أسبوع', 'In 1 week'), date: computeFollowUpDate(7) },
    { id: '10d', label: tr('بعد 10 أيام', 'In 10 days'), date: computeFollowUpDate(10) },
    { id: '2w', label: tr('بعد أسبوعين', 'In 2 weeks'), date: computeFollowUpDate(14) },
    { id: '3w', label: tr('بعد 3 أسابيع', 'In 3 weeks'), date: computeFollowUpDate(21) },
    { id: '1m', label: tr('بعد شهر', 'In 1 month'), date: computeFollowUpDate(0, 1) },
  ];

  const followUpPickerIso = (() => {
    const raw = String(examData.followUpDate || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return '';
  })();

  const handleDeleteForm = async (id: string, label: string) => {
    const confirmed = await appConfirm(
      tr(`هل تريد حذف "${label}" من قائمة أشكال الأدوية؟`, `Delete "${label}" from drug forms?`)
    );
    if (!confirmed) return;
    setDeletedFormIds((prev) => {
      const next = Array.from(new Set([...prev, id]));
      try {
        localStorage.setItem('clinic_rx_deleted_forms', JSON.stringify(next));
      } catch {}
      return next;
    });
    setCustomForms((prev) => {
      const next = prev.filter((f) => f.id !== id);
      try {
        localStorage.setItem('clinic_rx_custom_forms', JSON.stringify(next));
      } catch {}
      return next;
    });
    toast.success(tr(`تم حذف "${label}" من القائمة`, `Removed "${label}" from the list`));
  };

  const allDrugForms = useMemo(() => {
    const baseList = dbForms.length > 0 ? dbForms : DRUG_FORMS;
    const seen = new Set(baseList.map((f) => f.labelEn.toLowerCase()));
    const extras = customForms.filter((cf) => !seen.has(cf.labelEn.toLowerCase()));
    const combined = [...baseList, ...extras];
    return combined.filter((f) => !deletedFormIds.includes(f.id));
  }, [dbForms, customForms, deletedFormIds]);

  const handleRemoveSuggestion = (
    field: 'dose' | 'concentration' | 'frequency' | 'duration',
    val: string
  ) => {
    // 1. الحذف من الاقتراحات المخصصة إن وجدت
    setCustomSuggestions((prev) => {
      const next = { ...prev, [field]: prev[field].filter((x) => x !== val) };
      try {
        localStorage.setItem('clinic_rx_custom_suggestions', JSON.stringify(next));
      } catch {}
      return next;
    });
    // 2. الإضافة إلى قائمة المحذوفات لتختفي حتى لو كانت افتراضية
    setDeletedSuggestions((prev) => {
      const next = { ...prev, [field]: Array.from(new Set([...prev[field], val])) };
      try {
        localStorage.setItem('clinic_rx_deleted_suggestions', JSON.stringify(next));
      } catch {}
      return next;
    });
    toast.success(tr(`تم حذف "${val}" من الاقتراحات`, `Removed "${val}" from suggestions`));
  };

  const allConcentrationList = useMemo(
    () =>
      Array.from(new Set([...CONCENTRATION_SUGGESTIONS, ...customSuggestions.concentration])).filter(
        (x) => !deletedSuggestions.concentration.includes(x)
      ),
    [customSuggestions.concentration, deletedSuggestions.concentration]
  );

  const allFrequencyList = useMemo(
    () =>
      Array.from(new Set([...FREQUENCY_SUGGESTIONS, ...customSuggestions.frequency])).filter(
        (x) => !deletedSuggestions.frequency.includes(x)
      ),
    [customSuggestions.frequency, deletedSuggestions.frequency]
  );

  const allDurationList = useMemo(
    () =>
      Array.from(new Set([...DURATION_SUGGESTIONS, ...customSuggestions.duration])).filter(
        (x) => !deletedSuggestions.duration.includes(x)
      ),
    [customSuggestions.duration, deletedSuggestions.duration]
  );

  // مزامنة سطور الملاحظات والإرشادات مع بيانات الكشف وحفظها التلقائي في قاعدة البيانات
  const syncNoteRowsToExam = (rows: NoteRowItem[]) => {
    const joined = rows
      .map((r) => r.text.replace(/\r?\n/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
    lastEmittedNotesRef.current = joined;
    onChange((prev) =>
      (prev.treatmentNotes || '').trim() === joined
        ? prev
        : { ...prev, treatmentNotes: joined }
    );
  };

  const addQuickNoteText = (noteText: string) => {
    const clean = normalizeClinicNoteText(noteText);
    if (!clean) return;
    setNoteRows((prev) => {
      const alreadyExists = prev.some(
        (r) => normalizeSearchText(r.text) === normalizeSearchText(clean)
      );
      if (alreadyExists) {
        toast.info(tr('هذه الملاحظة مضافة بالفعل في الروشتة', 'This instruction is already added'));
        return prev;
      }
      const next =
        prev.length === 1 && !prev[0].text.trim()
          ? [{ ...prev[0], text: clean }]
          : [...prev, { id: Math.random().toString(36).substring(2, 9), text: clean }];
      syncNoteRowsToExam(next);
      return next;
    });
    void persistNoteIfNew(clean);
  };

  const persistNoteIfNew = async (rawText: string) => {
    const clean = normalizeClinicNoteText(rawText);
    if (clean.length < 2) return;
    const saved = await saveClinicNoteIfUntracked(clean, savedNotes);
    if (saved) {
      setSavedNotes((prev) => {
        const exists = prev.some(
          (n) => normalizeSearchText(n.text) === normalizeSearchText(saved.text)
        );
        return exists ? prev : [saved, ...prev];
      });
    }
  };

  const handleAutoSaveUntrackedNotes = async () => {
    const textForSync = noteRows
      .map((r) => r.text.trim())
      .filter(Boolean)
      .join('\n');
    const newlySaved = await syncUntrackedClinicNotes(
      textForSync || examData.treatmentNotes,
      savedNotes
    );
    if (newlySaved.length > 0) {
      setSavedNotes((prev) => {
        const existingNorms = new Set(prev.map((n) => normalizeSearchText(n.text)));
        const uniqueNew = newlySaved.filter(
          (n) => !existingNorms.has(normalizeSearchText(n.text))
        );
        return uniqueNew.length > 0 ? [...uniqueNew, ...prev] : prev;
      });
    }
  };

  const addNoteRow = () => {
    const newRow = createEmptyNoteRow();
    setNoteRows((prev) => [...prev, newRow]);
    setActiveNoteDropdownRowId(newRow.id);
    setIsNoteSearchFiltering(false);

    setTimeout(() => {
      const el = document.getElementById(`note-row-${newRow.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const input = el.querySelector<HTMLInputElement>('input[data-note-input="text"]');
        if (input) input.focus();
      }
    }, 80);
  };

  const updateNoteRowText = (rowId: string, newText: string) => {
    setNoteRows((prev) => {
      const next = prev.map((r) => (r.id === rowId ? { ...r, text: newText } : r));
      syncNoteRowsToExam(next);
      return next;
    });
  };

  const selectSavedNoteForRow = (rowId: string, noteText: string) => {
    updateNoteRowText(rowId, noteText);
    setActiveNoteDropdownRowId(null);
    setIsNoteSearchFiltering(false);
  };

  const removeNoteRow = (rowId: string) => {
    setNoteRows((prev) => {
      const filtered = prev.filter((r) => r.id !== rowId);
      const next = filtered.length > 0 ? filtered : [createEmptyNoteRow()];
      syncNoteRowsToExam(next);
      return next;
    });
    if (activeNoteDropdownRowId === rowId) {
      setActiveNoteDropdownRowId(null);
      setIsNoteSearchFiltering(false);
    }
  };

  const clearAllNoteRows = () => {
    lastEmittedNotesRef.current = '';
    setNoteRows([createEmptyNoteRow()]);
    setActiveNoteDropdownRowId(null);
    setIsNoteSearchFiltering(false);
    onChange((prev) => ({ ...prev, treatmentNotes: '' }));
  };

  const handleDeleteSavedNote = async (noteId?: string, noteText?: string) => {
    await deleteSavedClinicNote(noteId, noteText);
    setSavedNotes((prev) =>
      prev.filter(
        (n) =>
          (noteId ? n.id !== noteId : true) &&
          (noteText ? normalizeSearchText(n.text) !== normalizeSearchText(noteText) : true)
      )
    );
    toast.success(
      tr(
        `تم حذف "${noteText || 'الملاحظة'}" من الإرشادات المحفوظة`,
        `Removed "${noteText || 'instruction'}" from saved list`
      )
    );
  };

  // حساب اقتراحات الجرعات المخصصة لكل سطر حسب شكل الدواء المختار (حقنة، قرص، بخة، نقط...)
  const getDoseListForRow = (form?: string) => {
    const contextual = getDoseSuggestionsForForm(form);
    const combined = Array.from(new Set([...contextual, ...customSuggestions.dose]));
    return combined.filter((x) => !deletedSuggestions.dose.includes(x));
  };

  // 1. جلب الأدوية وأشكال الأدوية المسجلة مسبقاً من الخادم والمزامنة الفورية مع التعديلات
  useEffect(() => {
    let isMounted = true;
    const fetchDrugForms = () => {
      fetch('/api/drugs/forms')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!isMounted || !data) return;
          const list = Array.isArray(data.payload)
            ? data.payload
            : Array.isArray(data)
            ? data
            : [];
          if (list.length > 0) {
            setDbForms(
              list.map((f: any) => ({
                id: f.id || f.name,
                labelEn: f.name,
                labelAr: f.nameAr,
                defaultDose: f.defaultDose || '',
                isCustom: Boolean(f.isCustom),
              }))
            );
          }
        })
        .catch(() => {});
    };

    const fetchSavedDrugs = () => {
      fetch('/api/drugs?limit=1000')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!isMounted || !data) return;
          const list = Array.isArray(data.payload)
            ? data.payload
            : Array.isArray(data.data)
            ? data.data
            : Array.isArray(data)
            ? data
            : [];
          setSavedDrugs(
            list.map((d: any) => ({
              id: d.id || d._id,
              drugName: d.name || d.drugName,
              form: d.form || 'Tablet',
              concentration: d.concentration || '',
              dose: d.dose || '',
              frequency: d.frequency || '',
              duration: d.duration || '',
              instructions: d.instructions || '',
              usageCount: d.usageCount || 0,
            }))
          );
        })
        .catch((e) => console.warn('Failed to load saved drugs', e));
    };

    const fetchSavedNotes = () => {
      fetchSavedClinicNotes()
        .then((list) => {
          if (!isMounted) return;
          setSavedNotes(list);
        })
        .catch(() => {});
    };

    const handleWindowFocus = () => {
      fetchDrugForms();
      fetchSavedDrugs();
      fetchSavedNotes();
    };

    fetchDrugForms();
    fetchSavedDrugs();
    fetchSavedNotes();
    const unsubscribe = subscribeClinicSyncEvent(
      fetchSavedDrugs,
      fetchDrugForms,
      fetchSavedNotes
    );
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      isMounted = false;
      unsubscribe();
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, []);

  // 2. حذف دواء من الاقتراحات
  const handleDeleteDrug = async (drugId?: string, drugName?: string) => {
    if (!drugId) return;
    try {
      const res = await fetch(`/api/drugs/${encodeURIComponent(drugId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSavedDrugs((prev) => prev.filter((d) => d.id !== drugId));
        toast.success(
          tr(
            `تم حذف "${drugName || 'الدواء'}" من الاقتراحات`,
            `Removed "${drugName || 'medication'}" from suggestions`
          )
        );
      } else {
        toast.error(tr('فشل حذف الدواء من الاقتراحات', 'Failed to remove medication from suggestions'));
      }
    } catch {
      toast.error(tr('حدث خطأ أثناء حذف الدواء', 'An error occurred while deleting medication'));
    }
  };

  // 3. قائمة الاقتراحات من قاعدة البيانات، مع الرجوع للقائمة الأساسية فقط عند خلو القاعدة
  const combinedSuggestions: SavedDrugItem[] = useMemo(() => {
    if (savedDrugs.length > 0) {
      return savedDrugs;
    }
    return QUICK_INTERNAL_MED_DRUGS.map((quick) => ({ ...quick }));
  }, [savedDrugs]);

  // 4. فلترة وترتيب الأدوية في الشريط العلوي حسب دقة التطابق
  const filteredChips = useMemo(() => {
    return filterAndRankDrugs(combinedSuggestions, drugSearchQuery);
  }, [combinedSuggestions, drugSearchQuery]);

  // 5. اختيار دواء مقترح لتعبئة حقول السطر المحدد بضغطة واحدة
  const selectSuggestionForRow = (rowId: string, drug: SavedDrugItem) => {
    onChange((prev) => ({
      ...prev,
      prescriptionItems: (prev.prescriptionItems || []).map((it) =>
        it.id === rowId
          ? {
              ...it,
              drugName: drug.drugName,
              form: drug.form || it.form || 'Tablet',
              concentration: drug.concentration || it.concentration || '',
              dose: drug.dose || it.dose || '',
              frequency: drug.frequency || it.frequency || '',
              duration: drug.duration || it.duration || '',
              instructions: drug.instructions || it.instructions || '',
            }
          : it
      ),
    }));
    setActiveDropdownRowId(null);
  };

  // 6. اختيار شكل دواء جديد مع تحديث وحدة الجرعة تلقائياً وفوراً
  const resolveNextDoseForForm = (currentDose: string | undefined, newForm: string) => {
    const matchedForm = allDrugForms.find(
      (f) => f.labelEn.toLowerCase() === newForm.toLowerCase() || f.id.toLowerCase() === newForm.toLowerCase()
    );
    const cmForm = isCmLiquidForm(newForm, matchedForm?.defaultDose);
    if (cmForm && currentDose && /^[0-9.]+\s*(سم|مل|ملي)\b/.test(currentDose.trim())) {
      return currentDose.trim();
    }
    if (matchedForm?.defaultDose && matchedForm.defaultDose.trim()) {
      return matchedForm.defaultDose.trim();
    }
    return adaptDoseToNewForm(currentDose, newForm);
  };

  const handleSelectFormForRow = (itemId: string, newForm: string) => {
    onChange((prev) => ({
      ...prev,
      prescriptionItems: (prev.prescriptionItems || []).map((it) =>
        it.id === itemId
          ? {
              ...it,
              form: newForm,
              dose: resolveNextDoseForForm(it.dose, newForm),
            }
          : it
      ),
    }));
    setActiveFormRowId(null);
    setIsFormSearchFiltering(false);
  };

  const addItem = () => {
    const newId = Math.random().toString(36).substring(2, 9);
    const newItem: PrescriptionMedicine = {
      id: newId,
      drugName: '',
      form: 'Tablet',
      concentration: '',
      dose: '',
      frequency: '',
      duration: '',
      instructions: '',
    };
    onChange((prev) => ({
      ...prev,
      prescriptionItems: [...(prev.prescriptionItems || []), newItem],
    }));

    // التمرير السلس والتركيز المباشر على حقل اسم الدواء المضاف حديثاً
    setTimeout(() => {
      const el = document.getElementById(`drug-row-${newId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const input = el.querySelector<HTMLInputElement>('input[data-drug-input="name"]');
        if (input) input.focus();
      }
    }, 100);
  };

  const handleAutoSaveUntrackedDrugs = async () => {
    const normalizeForm = (f?: string | null) => (f || 'Tablet').trim().toLowerCase();
    for (const item of items) {
      const name = item.drugName?.trim();
      if (!name) continue;
      const itemForm = (item.form || '').trim() || 'Tablet';
      const alreadySaved = savedDrugs.some(
        (d) =>
          d.drugName.trim().toLowerCase() === name.toLowerCase() &&
          normalizeForm(d.form) === normalizeForm(itemForm)
      );
      if (!alreadySaved) {
        try {
          const res = await fetch('/api/drugs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name,
              form: itemForm,
              concentration: item.concentration || '',
              dose: item.dose || '',
              frequency: item.frequency || '',
              duration: item.duration || '',
              instructions: item.instructions || '',
              incrementUsage: false,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const saved = data?.payload || data;
            if (saved) {
              setSavedDrugs((prev) => [
                ...prev,
                {
                  id: saved.id || saved._id,
                  drugName: saved.name || name,
                  form: saved.form || itemForm,
                  concentration: saved.concentration || item.concentration || '',
                  dose: saved.dose || item.dose || '',
                  frequency: saved.frequency || item.frequency || '',
                  duration: saved.duration || item.duration || '',
                  instructions: saved.instructions || item.instructions || '',
                  usageCount: saved.usageCount ?? 0,
                },
              ]);
            }
          }
        } catch (e) {
          console.warn('Auto-save drug failed:', e);
        }
      }
    }
  };

  const updateItem = (id: string, field: keyof PrescriptionMedicine, value: string) => {
    onChange((prev) => ({
      ...prev,
      prescriptionItems: (prev.prescriptionItems || []).map((it) =>
        it.id === id ? { ...it, [field]: value } : it
      ),
    }));
  };

  const removeItem = (id: string) => {
    onChange((prev) => ({
      ...prev,
      prescriptionItems: (prev.prescriptionItems || []).filter((it) => it.id !== id),
    }));
  };

  const clearAllItems = () => {
    setActiveDropdownRowId(null);
    setActiveFormRowId(null);
    setIsFormSearchFiltering(false);
    setExpandedManualEditRows({});
    onChange((prev) => ({
      ...prev,
      prescriptionItems: [],
    }));
    toast.success(
      tr(
        'تم مسح الأدوية السابقة — يمكنك الآن كتابة روشتة جديدة',
        'Cleared previous medications — you can now write a new prescription'
      )
    );
  };

  const addQuickDrug = (drug: SavedDrugItem | Omit<PrescriptionMedicine, 'id'>) => {
    const newItem: PrescriptionMedicine = {
      id: Math.random().toString(36).substring(2, 9),
      drugName: drug.drugName || '',
      form: (drug.form as any) || 'Tablet',
      concentration: drug.concentration || '',
      dose: drug.dose || '',
      frequency: drug.frequency || '',
      duration: drug.duration || '',
      instructions: drug.instructions || '',
    };
    onChange((prev) => ({
      ...prev,
      prescriptionItems: [...(prev.prescriptionItems || []), newItem],
    }));
  };

  const handleCopyEntireRx = (oldItems: any[]) => {
    if (!oldItems || !Array.isArray(oldItems) || oldItems.length === 0) return;
    const mapped: PrescriptionMedicine[] = oldItems.map((item) => ({
      id: Math.random().toString(36).substring(2, 9),
      drugName: item.drugName || '',
      form: (item.form as any) || 'Tablet',
      concentration: item.concentration || '',
      dose: item.dose || '',
      frequency: item.frequency || '',
      duration: item.duration || '',
      instructions: item.instructions || '',
    }));

    onChange((prev) => ({
      ...prev,
      prescriptionItems: [...(prev.prescriptionItems || []), ...mapped],
    }));
    toast.success(
      tr(
        `تم نسخ ${mapped.length} أصناف من الروشتة السابقة بنجاح`,
        `Copied ${mapped.length} items from previous prescription`
      )
    );
    setIsHistoryModalOpen(false);
  };

  return (
    <div className="space-y-3.5 select-none" dir={dir}>
      {/* التشخيص الطبي للحالة (Diagnosis) - شريط سريع وأنيق في سطر واحد ومريح للعين */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-2.5 shadow-2xs flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-[#074C3A] shrink-0">
          <Stethoscope className="w-4 h-4 text-[#0B7B5E]" />
          <span>{tr('التشخيص (Diagnosis):', 'Diagnosis:')}</span>
        </div>
        <input
          type="text"
          value={examData.diagnosis || ''}
          onChange={(e) =>
            onChange((prev) => ({ ...prev, diagnosis: e.target.value }))
          }
          placeholder={tr(
            'اكتب التشخيص الطبي للحالة هنا (مثال: CKD Stage 3 / Essential HTN / T2DM / UTI)...',
            'Enter clinical diagnosis (e.g. CKD Stage 3 / Essential HTN / T2DM / UTI)...'
          )}
          className="flex-1 bg-slate-50/80 hover:bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200 text-sm sm:text-[15px] font-bold text-black placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#0B7B5E] focus:bg-white focus:ring-1 focus:ring-[#0B7B5E] transition-all"
        />
      </div>

      {/* 4. جدول إدخال الأدوية والجرعات والتكرار والمدة */}
      <div className="p-4 sm:p-5 bg-white border border-slate-200 rounded-3xl shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Pill className="w-5 h-5 text-[#0B7B5E]" />
            <div>
              <h4 className="font-black text-sm text-[#074C3A]">
                {tr('قائمة الأدوية الموصوفة', 'Prescribed Medications')}
              </h4>
              <p className="text-[11px] text-slate-500">
                {tr('إجمالي الأصناف:', 'Total items:')}{' '}
                <strong className="text-[#0B7B5E]">{items.length}</strong>{' '}
                {tr('دواء', items.length === 1 ? 'medication' : 'medications')}
              </p>
            </div>
          </div>

          {/* خيارات الإضافة والسجل */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* زر سجل الروشتات السابقة للمريض */}
            <button
              type="button"
              onClick={() => setIsHistoryModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-black transition-all shadow-2xs cursor-pointer"
              title={tr(
                'عرض سجل الروشتات السابقة المكتوبة لهذا المريض في زياراته السابقة وإمكانية نسخها',
                'View past prescriptions for this patient and copy items'
              )}
            >
              <History className="w-4 h-4 text-sky-600" />
              <span>{tr('الروشتات السابقة 📋', 'Past Prescriptions 📋')}</span>
            </button>

            {/* زر دليل رموز الاختصارات السريعة */}
            <button
              type="button"
              onClick={() => setShowShortcutHelp(!showShortcutHelp)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all shadow-2xs cursor-pointer ${
                showShortcutHelp
                  ? 'bg-amber-100 border-amber-300 text-amber-900 font-black'
                  : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
              }`}
              title={tr(
                'عرض دليل رموز وتوقيت الجرعات السريعة',
                'Show quick dosage and meal-timing shortcut guide'
              )}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>{tr('دليل رموز الاختصارات ⚡', 'Shortcut Guide ⚡')}</span>
            </button>

            {items.length > 0 && (
              <button
                type="button"
                onClick={clearAllItems}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 active:scale-95 text-rose-700 text-xs font-black transition-all shadow-2xs cursor-pointer"
                title={tr(
                  'مسح جميع الأدوية الظاهرة لكتابة روشتة جديدة (مع الاحتفاظ بالروشتات السابقة في السجل)',
                  'Clear all current medications to write a fresh prescription (past prescriptions remain in history)'
                )}
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>{tr('مسح الأدوية (روشتة جديدة)', 'Clear Rx (New Prescription)')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={addItem}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('إضافة صنف دواء', 'Add Medication')}</span>
            </button>
          </div>
        </div>

        {/* صندوق دليل رموز الاختصارات السريعة */}
        {showShortcutHelp && (
          <div className="p-4 bg-gradient-to-br from-amber-50/80 to-emerald-50/80 rounded-2xl border border-amber-200 text-xs space-y-2.5 animate-in fade-in-50">
            <div className="flex items-center justify-between">
              <span className="font-black text-[#074C3A] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>
                  {tr(
                    'دليل الرموز السريعة لترجمة الجرعات وتوقيت الطعام:',
                    'Quick Shortcut Guide for Dosage & Meal Timing:'
                  )}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowShortcutHelp(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
              >
                {tr('إغلاق ✕', 'Close ✕')}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">
                  {tr('* أو r', '* or r')}
                </strong>
                <span className="block text-slate-700">
                  {tr('على الريق فور الاستيقاظ', 'On empty stomach upon waking')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">
                  {tr('~ أو s', '~ or s')}
                </strong>
                <span className="block text-slate-700">
                  {tr('مساءً قبل النوم مباشرة', 'At bedtime')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">
                  {tr('0 أو with', '0 or with')}
                </strong>
                <span className="block text-slate-700">
                  {tr('مع الأكل / وسط الطعام', 'With meals / during food')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">
                  {tr('! أو sos', '! or sos')}
                </strong>
                <span className="block text-slate-700">
                  {tr('عند اللزوم / عند الألم', 'As needed (PRN / for pain)')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">-30</strong>
                <span className="block text-slate-700">
                  {tr('قبل الأكل بنصف ساعة', '30 mins before meals')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">+30</strong>
                <span className="block text-slate-700">
                  {tr('بعد الأكل بنصف ساعة', '30 mins after meals')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">-60</strong>
                <span className="block text-slate-700">
                  {tr('قبل الأكل بساعة', '1 hour before meals')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">
                  {tr('+120 أو 120', '+120 or 120')}
                </strong>
                <span className="block text-slate-700">
                  {tr('بعد الأكل بساعتين', '2 hours after meals')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">-120</strong>
                <span className="block text-slate-700">
                  {tr('قبل الأكل بساعتين', '2 hours before meals')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">
                  {tr('+180 أو 180', '+180 or 180')}
                </strong>
                <span className="block text-slate-700">
                  {tr('بعد الأكل بثلاث ساعات', '3 hours after meals')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">bw</strong>
                <span className="block text-slate-700">
                  {tr('بين الوجبات', 'Between meals')}
                </span>
              </div>
              <div className="p-2 bg-white rounded-xl border border-amber-200 shadow-2xs">
                <strong className="text-amber-800 font-mono font-black text-xs">h2o</strong>
                <span className="block text-slate-700">
                  {tr('مع كوب ماء كامل', 'With a full glass of water')}
                </span>
              </div>
            </div>

            <div className="p-2 bg-white/80 rounded-xl border border-slate-200 text-slate-600 text-[11px] leading-relaxed">
              {isAr ? (
                <>
                  💡 <strong>صيغة الاختصار:</strong> اكتب{' '}
                  <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[#074C3A]">
                    1/3/5/-30
                  </code>{' '}
                  (قرص / 3 مرات / 5 أيام / قبل الأكل بنصف ساعة) أو{' '}
                  <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[#074C3A]">
                    1/1/7/*
                  </code>{' '}
                  (على الريق) أو{' '}
                  <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[#074C3A]">
                    1/1/10/~
                  </code>{' '}
                  (قبل النوم) واضغط <kbd className="bg-slate-200 px-1 rounded font-mono">Enter</kbd>{' '}
                  للترجمة الفورية.
                </>
              ) : (
                <>
                  💡 <strong>Shortcut Format:</strong> Type{' '}
                  <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[#074C3A]">
                    1/3/5/-30
                  </code>{' '}
                  (dose / frequency / days / 30m before meals) or{' '}
                  <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[#074C3A]">
                    1/1/7/*
                  </code>{' '}
                  (fasting) or{' '}
                  <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[#074C3A]">
                    1/1/10/~
                  </code>{' '}
                  (bedtime) and press <kbd className="bg-slate-200 px-1 rounded font-mono">Enter</kbd>{' '}
                  to auto-format.
                </>
              )}
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <div
            onClick={addItem}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                addItem();
              }
            }}
            className="text-center py-10 bg-slate-50/60 hover:bg-[#E3F5EE]/30 rounded-2xl border border-dashed border-slate-200 hover:border-[#0B7B5E]/60 space-y-2.5 cursor-pointer transition-colors"
          >
            <Pill className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-600">
              {tr('لم تتم إضافة أي أدوية حتى الآن.', 'No medications added yet.')}
            </p>
            <p className="text-[11px] text-slate-500">
              {tr(
                'اضغط هنا أو على "إضافة صنف دواء" لبدء كتابة الروشتة الجديدة.',
                'Click here or "Add Medication" above to start writing the prescription.'
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item, index) => (
              <div
                key={item.id}
                id={`drug-row-${item.id}`}
                className="p-3.5 bg-white hover:bg-[#E3F5EE]/20 rounded-2xl border border-slate-200 hover:border-[#0B7B5E]/50 transition-all shadow-2xs space-y-2.5"
              >
                {/* السطر الأول: رقم الصنف، اسم الدواء، الشكل، التركيز، اختصار الجرعة، وحذف */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
                  {/* شارة الترقيم */}
                  <span className="w-7 h-7 rounded-lg bg-[#074C3A] text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
                    #{index + 1}
                  </span>

                  {/* 1. اسم الدواء مع الإكمال التلقائي الذكي */}
                  <div className="relative flex-1 min-w-[190px]" data-combobox-root="drug">
                    <input
                      type="text"
                      data-drug-input="name"
                      value={item.drugName}
                      onFocus={() => setActiveDropdownRowId(item.id)}
                      onChange={(e) => {
                        updateItem(item.id, 'drugName', e.target.value);
                        setActiveDropdownRowId(item.id);
                      }}
                      placeholder={tr(
                        'اسم الدواء (Controloc, Glucophage, Concor...)*',
                        'Drug Name (Controloc, Glucophage, Concor...)*'
                      )}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white font-bold text-sm text-black placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#0B7B5E] focus:ring-1 focus:ring-[#0B7B5E]"
                    />

                    {/* قائمة الاقتراحات المنسدلة لاسم الدواء */}
                    {activeDropdownRowId === item.id && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 max-h-56 overflow-y-auto divide-y divide-slate-100 animate-in fade-in-50">
                        {filterAndRankDrugs(combinedSuggestions, item.drugName)
                          .slice(0, 12)
                          .map((sug, sIdx) => (
                            <div
                              key={sug.id || `${sug.drugName}-${sIdx}`}
                              className="px-3 py-2 hover:bg-[#E3F5EE] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                selectSuggestionForRow(item.id, sug);
                              }}
                            >
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-black text-xs text-[#074C3A]">
                                  {sug.drugName}
                                </span>
                                {sug.concentration && (
                                  <span className="text-[10px] text-slate-500 font-mono font-bold">
                                    ({sug.concentration})
                                  </span>
                                )}
                                {sug.form && (
                                  <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                    {sug.form}
                                  </span>
                                )}
                                {sug.dose && (
                                  <span className="text-[11px] text-slate-500">
                                    · {sug.dose}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}

                        <div
                          className="px-3 py-1.5 bg-slate-50 text-[10px] text-slate-400 font-medium text-center cursor-pointer hover:bg-slate-100"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setActiveDropdownRowId(null);
                          }}
                        >
                          {tr('إغلاق الاقتراحات ✕', 'Close suggestions ✕')}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. نوع / شكل الدواء (Form) */}
                  <div className="relative w-full sm:w-40 shrink-0" data-combobox-root="form">
                    <input
                      type="text"
                      value={item.form || ''}
                      onFocus={() => {
                        setActiveFormRowId(item.id);
                        setIsFormSearchFiltering(false);
                      }}
                      onChange={(e) => {
                        const newForm = e.target.value;
                        const trimmed = newForm.trim();
                        const matchedForm = trimmed
                          ? allDrugForms.find(
                              (f) =>
                                f.labelEn.toLowerCase() === trimmed.toLowerCase() ||
                                f.id.toLowerCase() === trimmed.toLowerCase() ||
                                f.labelAr.trim() === trimmed
                            )
                          : undefined;
                        const resolvedFormName = matchedForm ? matchedForm.labelEn : newForm;
                        onChange((prev) => ({
                          ...prev,
                          prescriptionItems: (prev.prescriptionItems || []).map((it) => {
                            if (it.id !== item.id) return it;
                            const nextDose = matchedForm
                              ? resolveNextDoseForForm(it.dose, resolvedFormName)
                              : it.dose;
                            return {
                              ...it,
                              form: resolvedFormName,
                              dose: nextDose || it.dose,
                            };
                          }),
                        }));
                        setActiveFormRowId(item.id);
                        setIsFormSearchFiltering(true);
                      }}
                      placeholder={tr('الشكل (Tablet...)', 'Form (Tablet...)')}
                      className="w-full h-10 ps-3 pe-7 rounded-xl border border-slate-200 bg-white text-sm font-bold text-black focus:outline-none focus:border-[#0B7B5E]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setIsFormSearchFiltering(false);
                        setActiveFormRowId(activeFormRowId === item.id ? null : item.id);
                      }}
                      className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>

                    {/* قائمة خيارات شكل الدواء */}
                    {activeFormRowId === item.id && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 max-h-56 overflow-y-auto divide-y divide-slate-100 animate-in fade-in-50">
                        {allDrugForms
                          .filter((f) => {
                            if (!isFormSearchFiltering) return true;
                            const q = (item.form || '').toLowerCase().trim();
                            if (!q) return true;
                            return (
                              f.labelEn.toLowerCase().includes(q) ||
                              f.labelAr.toLowerCase().includes(q) ||
                              f.id.toLowerCase().includes(q)
                            );
                          })
                          .map((f) => {
                            const isCurrent = (item.form || '').toLowerCase() === f.labelEn.toLowerCase() || (item.form || '').toLowerCase() === f.id.toLowerCase();
                            return (
                            <div
                              key={f.id}
                              className={`px-3 py-1.5 hover:bg-[#E3F5EE] flex items-center justify-between gap-2 cursor-pointer transition-colors text-xs ${
                                isCurrent ? 'bg-emerald-50' : ''
                              }`}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectFormForRow(item.id, f.labelEn);
                              }}
                            >
                              <span className="font-bold text-[#074C3A]">{f.labelEn}</span>
                              <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                {f.labelAr}
                              </span>
                            </div>
                            );
                          })}
                        <div
                          className="px-3 py-1.5 bg-slate-50 text-[10px] text-slate-400 font-medium text-center cursor-pointer hover:bg-slate-100"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setActiveFormRowId(null);
                          }}
                        >
                          {tr('إغلاق ✕', 'Close ✕')}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. التركيز (Concentration) */}
                  <div className="w-full sm:w-28 shrink-0">
                    <input
                      type="text"
                      value={item.concentration || ''}
                      onChange={(e) => updateItem(item.id, 'concentration', e.target.value)}
                      placeholder={tr('التركيز (500mg)', 'Strength (500mg)')}
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white font-mono text-sm font-bold text-black placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:border-[#0B7B5E]"
                    />
                  </div>

                  {/* 4. حقل اختصار الجرعة السريع (⚡ 1/3/5/-30 أو 1/1/7/* ثم Enter) */}
                  <div className="relative flex-1 min-w-[200px]">
                    <input
                      type="text"
                      placeholder={tr(
                        '⚡ اختصار: 1/3/5/-30 أو 1/1/7/* ثم Enter',
                        '⚡ Shortcut: 1/3/5/-30 or 1/1/7/* + Enter'
                      )}
                      title={tr(
                        'اكتب اختصار الجرعة مثل 1/3/5/-30 أو 1/1/7/* (على الريق) أو 1/1/10/~ (قبل النوم) واضغط Enter',
                        'Type a dose shortcut like 1/3/5/-30, 1/1/7/* (fasting), or 1/1/10/~ (bedtime) and press Enter'
                      )}
                      className="w-full h-10 ps-3 pe-2 rounded-xl border border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 focus:bg-white font-mono text-sm font-bold text-[#074C3A] placeholder:text-emerald-700/60 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#0B7B5E] transition-all"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const matchedForm = allDrugForms.find(
                            (f) =>
                              f.labelEn.toLowerCase() === (item.form || '').toLowerCase() ||
                              f.id.toLowerCase() === (item.form || '').toLowerCase()
                          );
                          const parsed = parseDoseShortcut(
                            e.currentTarget.value,
                            item.form,
                            matchedForm?.defaultDose
                          );
                          if (parsed) {
                            onChange((prev) => ({
                              ...prev,
                              prescriptionItems: (prev.prescriptionItems || []).map((it) =>
                                it.id === item.id
                                  ? {
                                      ...it,
                                      dose: parsed.dose,
                                      frequency: parsed.frequency,
                                      duration: parsed.duration,
                                      instructions: parsed.instructions || it.instructions,
                                    }
                                  : it
                              ),
                            }));
                            toast.success(
                              tr(`✓ تمت ترجمة الاختصار: ${parsed.summary}`, `✓ Shortcut parsed: ${parsed.summary}`)
                            );
                          } else {
                            toast.info(
                              tr(
                                'اكتب الاختصار بالشكل: 1/3/5/-30 أو 1/1/7/* (جرعة / تكرار / مدة / رمز التوقيت)',
                                'Enter format: 1/3/5/-30 or 1/1/7/* (dose / frequency / days / timing)'
                              )
                            );
                          }
                        }
                      }}
                    />
                  </div>

                  {/* زر حذف الصنف */}
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title={tr('حذف هذا الدواء', 'Delete medication')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* السطر الثاني: الفقرة التلخيصية للجرعة وزر التعديل اليدوي */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 bg-slate-50/80 rounded-xl border border-slate-200/70 text-xs">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-black text-[#074C3A] flex items-center gap-1 shrink-0">
                      {tr('💊 الجرعة المحددة:', '💊 Selected Regimen:')}
                    </span>
                    {item.dose || item.frequency || item.duration || item.instructions ? (
                      <span className="font-bold text-slate-800">
                        {[
                          item.dose,
                          item.frequency,
                          item.duration,
                          item.instructions,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-medium italic">
                        {tr(
                          'لم يتم تحديد الجرعة بعد — اكتب اختصاراً في خانة (⚡ اختصار) واضغط Enter، أو اضغط "تعديل التفاصيل".',
                          'No dosage set yet — type a shortcut in (⚡ Shortcut) and press Enter, or click "Edit Details".'
                        )}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedManualEditRows((prev) => ({
                        ...prev,
                        [item.id]: !prev[item.id],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-[#074C3A] font-bold text-[11px] border border-slate-200 hover:border-emerald-300 shadow-2xs transition-all cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    <Pencil className="w-3 h-3 text-[#0B7B5E]" />
                    <span>
                      {expandedManualEditRows[item.id]
                        ? tr('إخفاء التعديل ✕', 'Hide Details ✕')
                        : tr('تعديل التفاصيل ✏️', 'Edit Details ✏️')}
                    </span>
                  </button>
                </div>

                {/* الدرج المنسدل للتعديل اليدوي إن رغب الطبيب في إدخال القيم يدوياً */}
                {expandedManualEditRows[item.id] && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 pb-1 border-t border-slate-100 animate-in fade-in-50 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {tr('الجرعة (Dose):', 'Dose:')}
                      </label>
                      <input
                        type="text"
                        value={item.dose}
                        onChange={(e) => updateItem(item.id, 'dose', e.target.value)}
                        placeholder={tr('قرص واحد، 5 سم...', '1 tablet, 5 ml...')}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white font-bold text-sm text-black focus:outline-none focus:border-[#0B7B5E]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {tr('التكرار (Frequency):', 'Frequency:')}
                      </label>
                      <input
                        type="text"
                        value={item.frequency}
                        onChange={(e) => updateItem(item.id, 'frequency', e.target.value)}
                        onBlur={(e) => {
                          const formatted = formatFrequency(e.target.value);
                          if (formatted !== e.target.value) {
                            updateItem(item.id, 'frequency', formatted);
                          }
                        }}
                        placeholder={tr('3 مرات في اليوم...', '3 times daily...')}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white font-bold text-sm text-black focus:outline-none focus:border-[#0B7B5E]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {tr('المدة (Duration):', 'Duration:')}
                      </label>
                      <input
                        type="text"
                        value={item.duration}
                        onChange={(e) => updateItem(item.id, 'duration', e.target.value)}
                        onBlur={(e) => {
                          const formatted = formatDuration(e.target.value);
                          if (formatted !== e.target.value) {
                            updateItem(item.id, 'duration', formatted);
                          }
                        }}
                        placeholder={tr('لمدة 5 أيام...', 'For 5 days...')}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white font-bold text-sm text-black focus:outline-none focus:border-[#0B7B5E]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {tr('التعليمات (Instructions):', 'Instructions:')}
                      </label>
                      <input
                        type="text"
                        value={item.instructions || ''}
                        onChange={(e) => updateItem(item.id, 'instructions', e.target.value)}
                        placeholder={tr('قبل الأكل بنصف ساعة...', '30 mins before meals...')}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white font-bold text-sm text-black focus:outline-none focus:border-[#0B7B5E]"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* التحاليل والأشعة المطلوبة (تُطبع في ظهر الورقة ومتزامنة مع خانة Need بالكشف) */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
                <FlaskConical className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-black text-sm text-[#074C3A]">
                    {tr(
                      'التحاليل المطلوبة للمريض (تُطبع في ظهر الورقة)',
                      'Requested Labs & Investigations (Printed on Back Page)'
                    )}
                  </h4>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10.5px] font-black">
                    {tr(
                      `${requestedLabs.length} فحص`,
                      `${requestedLabs.length} requested`
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {tr(
                    'تُطبع في ظهر الروشتة بعنوان «التحاليل المطلوبة:» مرقمة (1، 2، 3...) وتحت أي أدوية زائدة، ومتزامنة تلقائياً مع خانة Need بالكشف',
                    'Printed on back sheet under «التحاليل المطلوبة:» numbered below overflow drugs, synced with Exam Need'
                  )}
                </p>
              </div>
            </div>

            {requestedLabs.length > 0 && (
              <button
                type="button"
                onClick={clearAllRequestedLabs}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{tr('مسح التحاليل', 'Clear Labs')}</span>
              </button>
            )}
          </div>

          {/* شريط إضافة تحليل مخصص سريع */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              dir="auto"
              value={newRequestedLabInput}
              onChange={(e) => setNewRequestedLabInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomRequestedLab();
                }
              }}
              placeholder={tr(
                'اكتب اسم التحليل أو الأشعة المطلوبة (مثل: S. Creatinine أو صورة دم كاملة) واضغط Enter...',
                'Type lab or imaging name and press Enter...'
              )}
              className="flex-1 h-10 px-3.5 rounded-xl border border-indigo-200 bg-white font-bold text-sm text-black placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={handleAddCustomRequestedLab}
              disabled={!newRequestedLabInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-black transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('إضافة للروشتة', 'Add Lab')}</span>
            </button>
          </div>

          {/* اختصارات مشهورة لتحاليل تخصص الكلى والباطنة */}
          <div className="p-3 rounded-2xl bg-indigo-50/45 border border-indigo-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-[11px] font-black text-indigo-950">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>
                  {tr(
                    'اختصارات مشهورة لتحاليل الكلى والباطنة (اضغط للإضافة / الإزالة):',
                    'Popular Internal Medicine & Nephrology Lab Shortcuts:'
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {QUICK_REQUESTED_LAB_PANELS.map((panel) => (
                  <button
                    key={panel.id}
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        investigations: addRequestedLabPanel(prev.investigations, panel.labs),
                      }))
                    }
                    title={panel.labs.join(' + ')}
                    className="px-2.5 py-1 rounded-xl bg-[#074C3A] hover:bg-[#0B7B5E] text-white text-[10.5px] font-black transition-colors cursor-pointer"
                  >
                    + {panel.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_REQUESTED_LAB_SHORTCUTS.map((sc) => {
                const isSelected = selectedRequestedLabKeys.has(normalizeLabName(sc.value));
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        investigations: toggleRequestedLab(prev.investigations, sc.value),
                      }))
                    }
                    title={`${sc.value} — ${sc.hintAr}`}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                      isSelected
                        ? 'bg-indigo-700 text-white border-indigo-700 shadow-2xs'
                        : 'bg-white hover:bg-indigo-50 text-slate-800 border-indigo-200/80'
                    }`}
                  >
                    <span>{isSelected ? '✓' : '+'}</span>
                    <span>{sc.label}</span>
                    <span
                      className={`text-[9.5px] hidden sm:inline ${
                        isSelected ? 'text-indigo-100' : 'text-slate-500 font-normal'
                      }`}
                    >
                      ({sc.hintAr})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* قائمة التحاليل المطلوبة الفعلية (تسمع من وإلى الـ Need في الكشف) */}
          {editableRequestedLabRows.length > 0 && (
            <div className="space-y-1.5">
              {editableRequestedLabRows.map((lab, idx) => (
                <div
                  key={lab.id || idx}
                  className="flex items-center gap-2 p-2 rounded-2xl bg-white border border-indigo-100 hover:border-indigo-300 shadow-2xs transition-colors"
                >
                  <span className="w-7 h-7 rounded-lg bg-indigo-700 text-white font-black text-xs font-mono flex items-center justify-center shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    dir="auto"
                    value={lab.name}
                    onFocus={() => setFocusedLabRowId(lab.id)}
                    onChange={(e) => updateRequestedLabRow(lab.id, e.target.value)}
                    onBlur={() => finalizeRequestedLabRow(lab.id)}
                    placeholder={tr('اسم التحليل المطلوب...', 'Requested lab name...')}
                    className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white font-bold text-sm text-black focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => removeRequestedLabRow(lab.id)}
                    className="w-8 h-8 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title={tr('حذف التحليل', 'Remove lab')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ملاحظات وإرشادات عامة للمريض (بنفس طريقة كتابة الأدوية والحفظ التلقائي للمرة القادمة) */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#0B7B5E]" />
              <div>
                <h4 className="font-black text-sm text-[#074C3A]">
                  {tr(
                    'ملاحظات وإرشادات عامة للمريض (Treatment Notes)',
                    'General Patient Notes & Instructions'
                  )}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {tr('إجمالي الملاحظات:', 'Total notes:')}{' '}
                  <strong className="text-[#0B7B5E]">
                    {noteRows.filter((r) => r.text.trim().length > 0).length}
                  </strong>{' '}
                  {tr(
                    '• أي إرشاد تكتبه مرة واحدة يُحفظ تلقائياً في القائمة للمرات القادمة',
                    '• Any note typed once is automatically saved for future visits'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {noteRows.some((r) => r.text.trim().length > 0) && (
                <button
                  type="button"
                  onClick={clearAllNoteRows}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                  title={tr('مسح جميع الملاحظات من هذه الروشتة', 'Clear all notes from this prescription')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr('مسح الكل', 'Clear All')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={addNoteRow}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{tr('إضافة ملاحظة / إرشاد', 'Add Note / Instruction')}</span>
              </button>
            </div>
          </div>

          {/* أزرار إضافة سريعة لإرشادات وتحاليل الباطنة والكلى بضغطة واحدة */}
          <div className="p-2.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-black text-[#074C3A]">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {tr(
                  'إرشادات وطلبات باطنة وكلى سريعة (اضغط للإضافة المباشرة في الروشتة):',
                  'Quick Internal Med & Nephrology Instructions (click to add):'
                )}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_NEPHRO_NOTE_SHORTCUTS.map((sc) => {
                const isAdded = noteRows.some(
                  (r) => normalizeSearchText(r.text) === normalizeSearchText(sc.text)
                );
                return (
                  <button
                    key={sc.shortLabel}
                    type="button"
                    onClick={() => addQuickNoteText(sc.text)}
                    title={sc.text}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      isAdded
                        ? 'bg-[#074C3A] text-white border-[#074C3A] shadow-2xs'
                        : 'bg-white hover:bg-emerald-50 text-[#074C3A] border-emerald-200'
                    }`}
                  >
                    {isAdded ? '✓ ' : '+ '}
                    {sc.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            {noteRows.map((row, index) => {
              const isAlreadySavedNote =
                row.text.trim().length >= 2 &&
                savedNotes.some(
                  (n) => normalizeSearchText(n.text) === normalizeSearchText(row.text)
                );
              const matchingSavedNotes = isNoteSearchFiltering
                ? filterAndRankClinicNotes(savedNotes, row.text)
                : savedNotes;

              return (
                <div
                  key={row.id}
                  id={`note-row-${row.id}`}
                  className="p-2.5 bg-white hover:bg-[#E3F5EE]/20 rounded-2xl border border-slate-200 hover:border-[#0B7B5E]/50 transition-all shadow-2xs flex items-center gap-2"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#074C3A] text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
                    #{index + 1}
                  </span>

                  <div className="relative flex-1" data-combobox-root="note">
                    <input
                      type="text"
                      data-note-input="text"
                      value={row.text}
                      onFocus={() => {
                        setActiveNoteDropdownRowId(row.id);
                        setIsNoteSearchFiltering(false);
                      }}
                      onChange={(e) => {
                        updateNoteRowText(row.id, e.target.value);
                        setActiveNoteDropdownRowId(row.id);
                        setIsNoteSearchFiltering(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void persistNoteIfNew(row.text);
                          setActiveNoteDropdownRowId(null);
                          setIsNoteSearchFiltering(false);
                        }
                      }}
                      onBlur={(e) => {
                        const val = e.target.value;
                        window.setTimeout(() => {
                          void persistNoteIfNew(val);
                        }, 120);
                      }}
                      placeholder={tr(
                        'اكتب هنا لتظهر لك اقتراحات الإرشادات في القائمة أو اختر مباشرة...',
                        'Type here to see saved instruction suggestions or select from list...'
                      )}
                      className="w-full h-10 ps-3 pe-9 rounded-xl border border-slate-200 bg-white font-bold text-sm text-black placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#0B7B5E] focus:ring-1 focus:ring-[#0B7B5E]"
                    />

                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        const isCurrentlyOpen = activeNoteDropdownRowId === row.id;
                        if (isCurrentlyOpen) {
                          setActiveNoteDropdownRowId(null);
                          setIsNoteSearchFiltering(false);
                        } else {
                          setActiveNoteDropdownRowId(row.id);
                          setIsNoteSearchFiltering(false);
                        }
                      }}
                      className="absolute inset-y-0 end-0 px-2.5 flex items-center justify-center text-slate-400 hover:text-[#0B7B5E] cursor-pointer"
                      title={tr('عرض قائمة الإرشادات المقترحة', 'Show saved instruction suggestions')}
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-150 ${
                          activeNoteDropdownRowId === row.id ? 'rotate-180 text-[#0B7B5E]' : ''
                        }`}
                      />
                    </button>

                    {/* قائمة الاقتراحات المنسدلة (Select) أثناء الكتابة أو الضغط على الحقل */}
                    {activeNoteDropdownRowId === row.id && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 max-h-64 overflow-y-auto divide-y divide-slate-100 animate-in fade-in-50">
                        <div className="px-3 py-1.5 bg-slate-50/90 flex items-center justify-between text-[10px] font-black text-slate-500 sticky top-0 z-10 border-b border-slate-100">
                          <span>
                            {isNoteSearchFiltering && row.text.trim()
                              ? tr(
                                  `اقتراحات مطابقة (${matchingSavedNotes.length})`,
                                  `Matching suggestions (${matchingSavedNotes.length})`
                                )
                              : tr(
                                  `الإرشادات المحفوظة (${matchingSavedNotes.length})`,
                                  `Saved instructions (${matchingSavedNotes.length})`
                                )}
                          </span>
                          {isNoteSearchFiltering && row.text.trim() && (
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setIsNoteSearchFiltering(false);
                              }}
                              className="text-[#0B7B5E] hover:underline cursor-pointer"
                            >
                              {tr('عرض الكل', 'Show all')}
                            </button>
                          )}
                        </div>

                        {matchingSavedNotes.length === 0 ? (
                          <div className="px-3 py-2.5 text-xs text-slate-500 font-medium flex items-center justify-between gap-2">
                            <span>
                              {tr(
                                'إرشاد جديد — سيُحفظ تلقائياً في القائمة بمجرد الانتهاء من كتابته',
                                'New instruction — will be saved automatically once entered'
                              )}
                            </span>
                          </div>
                        ) : (
                          matchingSavedNotes.slice(0, 20).map((sug, sIdx) => (
                            <div
                              key={sug.id || `${sug.text}-${sIdx}`}
                              className="px-3 py-2 hover:bg-[#E3F5EE] flex items-center justify-between gap-2 cursor-pointer transition-colors group"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                selectSavedNoteForRow(row.id, sug.text);
                              }}
                            >
                              <span className="font-bold text-xs text-[#074C3A] leading-relaxed flex-1 text-start">
                                {sug.text}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    void handleDeleteSavedNote(sug.id, sug.text);
                                  }}
                                  className="p-1 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title={tr('حذف من الإرشادات المحفوظة', 'Remove from saved instructions')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}

                        {row.text.trim().length >= 2 && !isAlreadySavedNote && (
                          <div
                            className="px-3 py-2 bg-emerald-50/70 hover:bg-emerald-100 text-[11px] text-[#074C3A] font-black flex items-center justify-between gap-2 cursor-pointer transition-colors"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              void persistNoteIfNew(row.text);
                              setActiveNoteDropdownRowId(null);
                              setIsNoteSearchFiltering(false);
                            }}
                          >
                            <span>
                              + {tr(`حفظ "${row.text.trim()}" الآن في الإرشادات الدائمة`, `Save "${row.text.trim()}" to saved notes now`)}
                            </span>
                          </div>
                        )}

                        <div
                          className="px-3 py-1.5 bg-slate-50 text-[10px] text-slate-400 font-medium text-center cursor-pointer hover:bg-slate-100"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setActiveNoteDropdownRowId(null);
                            setIsNoteSearchFiltering(false);
                          }}
                        >
                          {tr('إغلاق الاقتراحات ✕', 'Close suggestions ✕')}
                        </div>
                      </div>
                    )}
                  </div>

                  {isAlreadySavedNote && (
                    <span
                      className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#E3F5EE] text-[#0B7B5E] text-[10px] font-black shrink-0"
                      title={tr('محفوظة في قائمة الإرشادات الدائمة', 'Saved in clinic instructions library')}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{tr('محفوظة', 'Saved')}</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => removeNoteRow(row.id)}
                    className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title={tr('حذف هذا السطر', 'Delete this note')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* تاريخ الزيارة القادمة للمريض باختيارات جاهزة سريعة */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#0B7B5E]" />
              <div>
                <h4 className="font-black text-sm text-[#074C3A]">
                  {tr('تاريخ الزيارة القادمة (Next Visit)', 'Next Visit / Follow-up Date')}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {tr(
                    'اختر مدة الزيارة ليتم حساب التاريخ تلقائياً وطباعته في أسفل الروشتة',
                    'Choose a quick interval to calculate the date automatically and print it on the prescription'
                  )}
                </p>
              </div>
            </div>

            {examData.followUpDate && examData.followUpDate.trim() && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E3F5EE] text-[#074C3A] border border-emerald-200 text-xs font-black self-start sm:self-auto">
                <span>{tr('الزيارة القادمة:', 'Next visit:')}</span>
                <span dir="ltr" className="font-mono">{examData.followUpDate.trim()}</span>
                <button
                  type="button"
                  onClick={() => updateFollowUpDate('')}
                  className="text-slate-500 hover:text-rose-600 cursor-pointer"
                  title={tr('مسح التاريخ', 'Clear date')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {nextVisitPresets.map((preset) => {
              const isSelected = String(examData.followUpDate || '').trim() === preset.date;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.date}
                  onClick={() => updateFollowUpDate(preset.date)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[#074C3A] text-white border-[#074C3A] shadow-xs'
                      : 'bg-slate-50 hover:bg-[#E3F5EE] text-[#074C3A] border-slate-200 hover:border-[#0B7B5E]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              dir="auto"
              value={examData.followUpDate || ''}
              onChange={(e) => updateFollowUpDate(e.target.value)}
              placeholder={tr('أو اكتب التاريخ يدوياً مثل: 27/12/2026', 'Or type date manually e.g. 27/12/2026')}
              className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 bg-white font-bold text-sm text-black placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#0B7B5E] focus:ring-1 focus:ring-[#0B7B5E]"
            />
            <input
              type="date"
              value={followUpPickerIso}
              onChange={(e) => {
                const iso = e.target.value;
                if (!iso) {
                  updateFollowUpDate('');
                  return;
                }
                const [y, m, d] = iso.split('-');
                updateFollowUpDate(y && m && d ? `${d}/${m}/${y}` : iso);
              }}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs font-bold text-[#074C3A] focus:outline-none focus:border-[#0B7B5E] cursor-pointer"
              title={tr('اختر التاريخ من التقويم', 'Pick date from calendar')}
            />
          </div>
        </div>
      </div>

      {/* 5. شريط الإجراءات السفلي */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-white rounded-3xl border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={onBackToExam}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all cursor-pointer"
        >
          {isAr ? (
            <ArrowRight className="w-4 h-4 text-slate-600" />
          ) : (
            <ArrowLeft className="w-4 h-4 text-slate-600" />
          )}
          <span>{tr('العودة لتعديل استمارة الكشف الطبي', 'Back to Examination Form')}</span>
        </button>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={async () => {
              await handleAutoSaveUntrackedDrugs();
              await handleAutoSaveUntrackedNotes();
              onSave();
            }}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4 text-slate-600" />
            <span>{isSaving ? tr('جاري الحفظ...', 'Saving...') : tr('حفظ التعديلات', 'Save Changes')}</span>
          </button>

          {/* معاينة */}
          <button
            type="button"
            onClick={() => setIsPrintPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-black transition-all cursor-pointer shadow-2xs"
            title={tr(
              'معاينة الروشتة والتأكد من المقاسات قبل الطباعة',
              'Preview Rx layout before printing'
            )}
          >
            <Eye className="w-4 h-4 text-amber-700" />
            <span>{tr('معاينة', 'Preview')}</span>
          </button>

          {/* طباعة */}
          <button
            type="button"
            onClick={() => handleSmartPrintClick('plain')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-400 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-black transition-all cursor-pointer shadow-2xs"
            title={tr(
              'طباعة الروشتة على ورق العيادة',
              'Print prescription on clinic paper'
            )}
          >
            <Printer className="w-4 h-4 text-emerald-700" />
            <span>{tr('طباعة', 'Print')}</span>
            {hasBackPage && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-200 text-amber-950 text-[10px] font-black">
                {tr('وجه + ظهر', 'Front + Back')}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={async () => {
              await handleAutoSaveUntrackedDrugs();
              await handleAutoSaveUntrackedNotes();
              onFinish();
            }}
            disabled={isFinishing}
            className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md transition-all cursor-pointer disabled:opacity-60"
          >
            <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
            <span>
              {isFinishing
                ? tr('جاري إنهاء الكشف...', 'Finishing...')
                : tr('إنهاء الكشف وتسليم للاستقبال', 'Finish & Send to Reception')}
            </span>
          </button>
        </div>
      </div>

      {/* نافذة إضافة شكل دواء أو اقتراح جديد داخل التطبيق (بديل موثوق لـ window.prompt في بيئة Electron) */}
      {modalState.isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
            dir={dir}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-base text-[#074C3A]">
                {modalState.title}
              </h3>
              <button
                type="button"
                onClick={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            {modalState.type === 'form' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {tr('اسم شكل الدواء بالإنجليزي (English Name):', 'Drug Form Name (English):')}
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={modalState.formEnglish || ''}
                    onChange={(e) =>
                      setModalState((prev) => ({ ...prev, formEnglish: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveModal();
                      }
                    }}
                    placeholder={tr(
                      'مثال: Sachet, Ampoule, Sublingual Tablet...',
                      'e.g. Sachet, Ampoule, Sublingual Tablet...'
                    )}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-[#0B7B5E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {tr('الاسم بالعربي (اختياري):', 'Arabic Name (Optional):')}
                  </label>
                  <input
                    type="text"
                    value={modalState.formArabic || ''}
                    onChange={(e) =>
                      setModalState((prev) => ({ ...prev, formArabic: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveModal();
                      }
                    }}
                    placeholder={tr(
                      'مثال: أكياس فوار، أمبول، أقراص تحت اللسان...',
                      'e.g. أكياس فوار، أمبول، أقراص تحت اللسان...'
                    )}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-[#0B7B5E]"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {modalState.label}:
                </label>
                <input
                  type="text"
                  autoFocus
                  value={modalState.inputValue || ''}
                  onChange={(e) =>
                    setModalState((prev) => ({ ...prev, inputValue: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveModal();
                    }
                  }}
                  placeholder={modalState.placeholder}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-[#0B7B5E]"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {tr('إلغاء', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveModal}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#0B7B5E] hover:bg-[#09634C] transition-colors cursor-pointer shadow-xs"
              >
                {tr('حفظ وإضافة للقائمة', 'Save & Add to List')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة سجل الروشتات السابقة للمريض */}
      <PatientPrescriptionHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        patientId={
          patient?.id ||
          patient?._id ||
          (patient as any)?.patientId ||
          (patient as any)?.patient?.id ||
          (patient as any)?.patient?._id ||
          ''
        }
        patientName={patient?.fullName}
        onSelectDrug={addQuickDrug}
        onCopyEntireRx={handleCopyEntireRx}
      />

      {/* نافذة معاينة المقاسات والمسافات بالمسطرة بالسنتيمتر */}
      {isPrintPreviewOpen && (
        <div
          className="fixed inset-0 z-[110] bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:hidden animate-in fade-in duration-150 overflow-hidden"
          dir={dir}
          onClick={() => setIsPrintPreviewOpen(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-6xl mx-auto flex flex-col h-[90vh] max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* رأس نافذة المعاينة */}
            <div className="shrink-0 p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/90">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                  <Ruler className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base text-[#074C3A]">
                    {tr(
                      'معاينة الطباعة والتحقق من المسافات بالسنتيمتر (16.5cm × 24cm)',
                      'Print Preview & CM Ruler Calibration (16.5cm × 24cm)'
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-bold">
                    {tr(
                      'تحقق من موضع الاسم (6.00cm / يمين 0.5cm) والسن والتاريخ العربي والكود (شمال 2.1cm) والأدوية (شمال 3.5cm) والهامش السفلي (1.5cm)',
                      'Verify positions: Name (6.00cm / R 0.5cm), Age, Arabic Date, Code (L 2.1cm), Drugs (L 3.5cm), Bottom Margin (1.5cm)'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* مفاتيح التحكم في حجم المعاينة لضمان ظهور كامل الأدوية */}
                <div className="flex items-center gap-1 bg-slate-200/90 p-0.5 rounded-xl border border-slate-300">
                  <button
                    type="button"
                    onClick={() => setPreviewScale('fit')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      previewScale === 'fit'
                        ? 'bg-white text-[#074C3A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title={tr('احتواء كامل الورقة في الشاشة لعرض جميع الأدوية', 'Fit sheet to screen to view all medications')}
                  >
                    {tr('احتواء الشاشة', 'Fit to screen')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewScale('100')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      previewScale === '100'
                        ? 'bg-white text-[#074C3A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title={tr('الحجم الحقيقي 100% مع التمرير السلس', 'Actual size 100% with smooth scrolling')}
                  >
                    100%
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewScale('80')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      previewScale === '80'
                        ? 'bg-white text-[#074C3A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title={tr('تصغير 80%', 'Zoom 80%')}
                  >
                    80%
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPrintGuides((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    showPrintGuides
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {showPrintGuides
                      ? tr('إخفاء خطوط القياس', 'Hide Ruler Guides')
                      : tr('إظهار خطوط القياس', 'Show Ruler Guides')}
                  </span>
                </button>

                {/* زر إعدادات الطباعة */}
                <button
                  type="button"
                  onClick={() => setShowLayoutPanel((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    showLayoutPanel
                      ? 'bg-[#E3F5EE] border-[#0B7B5E] text-[#074C3A]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>{tr('إعدادات الطباعة', 'Layout Settings')}</span>
                  {rxLayoutHook.isUsingTemp && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const currentLayout = { ...rxLayoutHook.layout };
                    const wasTemp = rxLayoutHook.isUsingTemp;
                    if (!wasTemp) {
                      rxLayoutHook.savePersistent();
                    } else {
                      window.addEventListener(
                        'afterprint',
                        () => rxLayoutHook.cancelOneTime(),
                        { once: true }
                      );
                    }
                    setIsPrintPreviewOpen(false);
                    onPrintRx('plain', 'all', false, currentLayout);
                  }}
                  className="px-4 py-1.5 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] text-white text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{tr('طباعة الآن / حفظ PDF', 'Print Now / Save PDF')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPrintPreviewOpen(false)}
                  className="w-8 h-8 rounded-xl hover:bg-slate-200 text-slate-500 flex items-center justify-center font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* الجسم: ورقة المعاينة + panel الإعدادات جنباً لجنب */}
            <div className="flex-1 min-h-0 flex overflow-hidden">
              {/* منطقة عرض الورقة */}
              <div
                className="flex-1 min-h-0 overflow-y-scroll overscroll-contain bg-slate-200/90 p-4 sm:p-6 flex flex-col items-center gap-6"
                style={{ scrollbarWidth: 'thin', scrollbarColor: '#0B7B5E #E2E8F0' }}
              >
                <div className="text-xs font-bold text-slate-700 bg-white/95 px-4 py-2 rounded-xl border border-slate-300 shadow-2xs text-center shrink-0">
                  {isAr ? (
                    <>
                      💡 نصيحة للتجربة العملية: اضغط <strong>&quot;طباعة الآن&quot;</strong> واطبع على{' '}
                      <strong>ورقة بيضاء عادية A4</strong> (أو احفظها PDF) ثم ضع الورقة المطبوعة فوق الروشتة الأصلية أمام الإضاءة للتأكد 100% من تطابق السنتيمترات.
                    </>
                  ) : (
                    <>
                      💡 Calibration tip: Click <strong>&quot;Print Now&quot;</strong> on plain{' '}
                      <strong>A4 white paper</strong> (or Save as PDF), then hold it over the pre-printed Rx sheet against light to verify exact cm alignment.
                    </>
                  )}
                </div>

                <div
                  className="shadow-2xl rounded-sm border border-slate-400 bg-white transition-all duration-200 mb-20 origin-top shrink-0"
                  style={{
                    zoom: previewScale === 'fit' ? 0.72 : previewScale === '80' ? 0.82 : 1,
                  }}
                >
                  <PrintablePrescriptionSlip
                    examData={examData}
                    patient={patient}
                    doctor={doctor}
                    printMode="plain"
                    showGuides={showPrintGuides}
                    layout={rxLayoutHook.layout}
                    isEditMode={showLayoutPanel}
                    onLayoutChange={rxLayoutHook.setField}
                  />
                </div>
              </div>

              {/* panel إعدادات الطباعة */}
              {showLayoutPanel && (
                <div className="w-72 shrink-0 border-r border-slate-200 overflow-hidden flex flex-col bg-white">
                  <PrescriptionLayoutPanel
                    layout={rxLayoutHook.layout}
                    isUsingTemp={rxLayoutHook.isUsingTemp}
                    onFieldChange={rxLayoutHook.setField}
                    onSavePersistent={() => rxLayoutHook.savePersistent()}
                    onStartOneTime={rxLayoutHook.startOneTime}
                    onCancelOneTime={rxLayoutHook.cancelOneTime}
                    onPromoteToPersistent={rxLayoutHook.promoteOneTimeToPersistent}
                    onResetDefaults={rxLayoutHook.resetToDefaults}
                    onPrintNow={() => {
                      const currentLayout = { ...rxLayoutHook.layout };
                      const wasTemp = rxLayoutHook.isUsingTemp;
                      if (wasTemp) {
                        window.addEventListener(
                          'afterprint',
                          () => rxLayoutHook.cancelOneTime(),
                          { once: true }
                        );
                      }
                      setIsPrintPreviewOpen(false);
                      onPrintRx('plain', 'all', false, currentLayout);
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* نافذة خيارات الطباعة على الوجهين (وجه أول ثم ظهر نفس الورقة) عند زيادة الأدوية عن 8 */}
      {twoSidedPrintState.isOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 print:hidden animate-in fade-in duration-150"
          dir={dir}
          onClick={() => setTwoSidedPrintState((prev) => ({ ...prev, isOpen: false }))}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-[#0B7B5E] flex items-center justify-center font-bold">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-[#074C3A]">
                    {tr(
                      requestedLabs.length > 0 && items.length <= RX_FRONT_PAGE_LIMIT
                        ? `الروشتة تتطلب وجهين (وجه + ظهر: ${requestedLabs.length} تحاليل مطلوبة)`
                        : requestedLabs.length > 0
                        ? `الروشتة تتطلب وجهين (${items.length} أصناف + ${requestedLabs.length} تحاليل مطلوبة في الظهر)`
                        : `الروشتة تتطلب وجهين (وجه + ظهر نفس الورقة — ${items.length} أصناف)`,
                      requestedLabs.length > 0 && items.length <= RX_FRONT_PAGE_LIMIT
                        ? `Two-Sided Prescription Required (Front + Back: ${requestedLabs.length} requested labs)`
                        : requestedLabs.length > 0
                        ? `Two-Sided Prescription Required (${items.length} drugs + ${requestedLabs.length} requested labs on back)`
                        : `Two-Sided Prescription Required (Front + Back — ${items.length} items)`
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 font-bold">
                    {tr(
                      'لمنع الطابعة من سحب ورقة ثانية جديدة، اطبع الوجه الأول أولاً ثم اقلب نفس الورقة لطباعة الظهر',
                      'To prevent pulling a second sheet, print the front first, flip the same sheet, then print the back'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTwoSidedPrintState((prev) => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* الطريقة 1: طباعة الوجه الأول ثم قلب الورقة لطباعة الظهر (للطابعات العادية) */}
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#074C3A]">
                  {tr(
                    '1. الطريقة المضمونة (اقلب نفس الورقة يدوياً — تعمل مع جميع الطابعات):',
                    '1. Manual Flip Method (works with all printers):'
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onPrintRx(twoSidedPrintState.mode, 'front', false, rxLayoutHook.layout);
                    setTwoSidedPrintState((prev) => ({ ...prev, frontPrinted: true }));
                  }}
                  className="px-4 py-3 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] text-white text-xs font-black shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>{tr('1️⃣ طباعة الوجه الأول فقط (1/2)', '1️⃣ Print Front Only (1/2)')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onPrintRx(twoSidedPrintState.mode, 'back', false, rxLayoutHook.layout);
                  }}
                  className={`px-4 py-3 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    twoSidedPrintState.frontPrinted
                      ? 'bg-amber-500 hover:bg-amber-600 text-white animate-pulse'
                      : 'bg-white hover:bg-amber-50 text-amber-900 border border-amber-300'
                  }`}
                >
                  <span>
                    {tr('2️⃣ طباعة الظهر على نفس الورقة (2/2)', '2️⃣ Print Back on Same Sheet (2/2)')}
                  </span>
                </button>
              </div>

              {twoSidedPrintState.frontPrinted && (
                <p className="text-[11px] font-black text-amber-900 bg-amber-100 px-3 py-2 rounded-xl border border-amber-300 text-center">
                  {tr(
                    '⚠️ اقلب نفس الورقة التي خرجت الآن وأعد إدخالها في الطابعة ثم اضغط "طباعة الظهر على نفس الورقة (2/2)"',
                    '⚠️ Flip the printed sheet, re-insert it into the printer, then click "Print Back on Same Sheet (2/2)"'
                  )}
                </p>
              )}
            </div>

            {/* الطريقة 2: طباعة الوجهين أوتوماتيكياً معاً */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600 font-bold">
                {tr(
                  '2. للطابعات المزوّدة بوحدة قلب أوتوماتيك (Auto-Duplex) فقط أو حفظ PDF (الطابعات العادية ستسحب ورقة ثانية):',
                  '2. Auto-Duplex printers or Save as PDF only (standard printers will feed a second sheet):'
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setTwoSidedPrintState((prev) => ({ ...prev, isOpen: false }));
                  onPrintRx(twoSidedPrintState.mode, 'all', true, rxLayoutHook.layout);
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                {tr('طباعة الوجهين معاً ⚡', 'Print Both Sides ⚡')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * نموذج الروشتة الطبية الجاهز للطباعة المباشرة على ورقة A5 / A4
 * يدعم نمطين:
 * 1. 'full': روشتة كاملة مع ترويسة العيادة واسم الطبيب وتوقيعه
 * 2. 'plain': طباعة فقط أسماء الأدوية والجرعات والإرشادات (للورق المطبوع مسبقاً) بخلفية بيضاء نقية وتنسيق مرتب
 */
/**
 * نموذج الروشتة الطبية الجاهز للطباعة الدقيقة على ورق العيادة المطبوع مسبقاً
 * المقاسات المعتمدة لطابعة العيادة (ورق الروشتة 16.5cm × 24cm):
 * - طول الورقة: 24cm
 * - إزالة الخط الأخضر الجانبي بالكامل عند الطباعة
 * - طباعة الاسم (top: 6.00cm, right: 0.5cm, 12.5px)، السن (top: 6.02cm, left: 8.95cm)، التاريخ العربي ٢٥ / ١١ / ٢٠٢٦ (top: 6.00cm)، والكود (top: 6.02cm, left: 2.1cm)
 * - هامش الأدوية الأيسر: 3.5cm بالضبط
 * - هامش سفلي: 1.5cm فقط لاستيعاب حتى 8 أدوية في الوجه الأول
 * - ظهر الورقة (الصفحة الثانية): يبدأ من الأعلى بهامش علوي 3cm وهامش أيسر 3.5cm ويدعم الطباعة اليدوية والآلية
 * - التعليمات الإضافية: هامش أيمن 2cm
 */
function toArabicDigits(value: string): string {
  const map = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(value).replace(/\d/g, (d) => map[Number(d)] ?? d);
}

export function PrintablePrescriptionSlip({
  examData,
  patient,
  doctor,
  printMode = 'full',
  showGuides = false,
  pageMode = 'all',
  fontScale = 100,
  layout: layoutProp,
  isEditMode = false,
  onLayoutChange,
}: {
  examData: EntExaminationData;
  patient: any;
  doctor?: any;
  printMode?: 'full' | 'plain';
  showGuides?: boolean;
  pageMode?: 'all' | 'front' | 'back';
  fontScale?: number;
  layout?: RxLayout;
  isEditMode?: boolean;
  onLayoutChange?: (key: keyof RxLayout, value: number) => void;
}) {
  const L = layoutProp ?? DEFAULT_RX_LAYOUT;
  const frontPageRef = useRef<HTMLDivElement>(null);

  const startDrag = (
    e: React.PointerEvent<HTMLElement>,
    kind: 'name' | 'age' | 'date' | 'code' | 'diagnosis'
  ) => {
    if (!isEditMode || !onLayoutChange || !frontPageRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const rect = frontPageRef.current.getBoundingClientRect();
    const cmPerPx = rect.width > 0 ? 16.5 / rect.width : 16.5 / 623;
    const startLayout = { ...L };

    const snap = (v: number) => Math.round(v * 20) / 20;
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

    const applyDelta = (clientX: number, clientY: number, shouldSnap: boolean) => {
      const dxCm = (clientX - startX) * cmPerPx;
      const dyCm = (clientY - startY) * cmPerPx;
      const fmt = (v: number, min: number, max: number) =>
        clamp(shouldSnap ? snap(v) : Number(v.toFixed(2)), min, max);

      if (kind === 'name') {
        onLayoutChange('nameTop', fmt(startLayout.nameTop + dyCm, 0, 15));
        onLayoutChange('nameRight', fmt(startLayout.nameRight - dxCm, 0, 12));
      } else if (kind === 'age') {
        onLayoutChange('nameTop', fmt(startLayout.nameTop + dyCm, 0, 15));
        onLayoutChange('ageLeft', fmt(startLayout.ageLeft + dxCm, 0, 15));
      } else if (kind === 'date') {
        onLayoutChange('nameTop', fmt(startLayout.nameTop + dyCm, 0, 15));
        onLayoutChange('dateYearLeft', fmt(startLayout.dateYearLeft + dxCm, 0, 15));
        onLayoutChange('dateMonthLeft', fmt(startLayout.dateMonthLeft + dxCm, 0, 15));
        onLayoutChange('dateDayLeft', fmt(startLayout.dateDayLeft + dxCm, 0, 15));
      } else if (kind === 'code') {
        onLayoutChange('nameTop', fmt(startLayout.nameTop + dyCm, 0, 15));
        onLayoutChange('codeLeft', fmt(startLayout.codeLeft + dxCm, 0, 15));
      } else if (kind === 'diagnosis') {
        onLayoutChange('diagTop', fmt(startLayout.diagTop + dyCm, 0, 15));
        onLayoutChange('diagLeft', fmt(startLayout.diagLeft + dxCm, 0, 15));
      }
    };

    const onMove = (ev: PointerEvent) => applyDelta(ev.clientX, ev.clientY, false);
    const onUp = (ev: PointerEvent) => {
      applyDelta(ev.clientX, ev.clientY, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const dragClass = isEditMode
    ? 'cursor-grab active:cursor-grabbing ring-1 ring-dashed ring-[#0B7B5E]/70 bg-emerald-50/40 rounded px-0.5 select-none'
    : '';
  const items = examData.prescriptionItems || [];
  const requestedLabs = getNonEmptyRequestedLabs(examData.investigations);

  // تقسيم الأدوية: الوجه الأول يستوعب حتى 8 أدوية (من 10cm حتى 1.5cm من الأسفل)
  // وما يزيد (أو التعليمات مع 8 أدوية أو التحاليل المطلوبة) يُطبع في ظهر الورقة
  const pages = splitPrescriptionPages(items, examData.treatmentNotes, requestedLabs);

  const visiblePages = pages
    .map((pageItems, originalIndex) => ({ pageItems, originalIndex }))
    .filter(({ originalIndex }) => {
      if (pageMode === 'front') return originalIndex === 0;
      if (pageMode === 'back') return originalIndex > 0;
      return true;
    });

  // تنسيق الاسم والسن والتاريخ العربي (٢٥  ١١  ٢٦) والكود للطباعة على الوجه الأول
  const patientNameText = patient?.fullName || '';
  const patientAgeText = (() => {
    const rawAge = patient?.age;
    let resolved = '';
    if (
      rawAge !== undefined &&
      rawAge !== null &&
      String(rawAge).trim() !== '' &&
      Number(rawAge) !== 0
    ) {
      resolved = String(rawAge).trim();
    } else {
      const dobRaw = patient?.dateOfBirth || patient?.birthDate;
      if (dobRaw) {
        const dob = new Date(dobRaw);
        if (!Number.isNaN(dob.getTime())) {
          const today = new Date();
          let years = today.getFullYear() - dob.getFullYear();
          const mDiff = today.getMonth() - dob.getMonth();
          if (mDiff < 0 || (mDiff === 0 && today.getDate() < dob.getDate())) {
            years -= 1;
          }
          if (years > 0) {
            resolved = String(years);
          } else if (years === 0) {
            const months = Math.max(
              1,
              (today.getFullYear() - dob.getFullYear()) * 12 + (today.getMonth() - dob.getMonth())
            );
            return `${toArabicDigits(String(months))} شهر`;
          }
        }
      }
    }
    if (!resolved) return '';
    return /[a-zA-Z\u0600-\u06FF]/.test(resolved)
      ? toArabicDigits(resolved)
      : `${toArabicDigits(resolved)} سنة`;
  })();
  const patientCodeText = patient?.fileNumber || examData.fileNo || '';
  const rawDate = examData.date || new Date().toISOString().slice(0, 10);
  const dateParts = (() => {
    const m = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      return {
        year2Ar: toArabicDigits(m[1].slice(-2)),
        monthAr: toArabicDigits(m[2]),
        dayAr: toArabicDigits(m[3]),
        fallbackAr: '',
      };
    }
    return {
      year2Ar: '',
      monthAr: '',
      dayAr: '',
      fallbackAr: toArabicDigits(rawDate),
    };
  })();

  return (
    <>
      {/* ستايل الطباعة الدقيق لمقاسات ورق روشتة عيادة د. عمرو ومنع أي خطوط جانبية أو ورق فارغ */}
      <style dangerouslySetInnerHTML={{ __html: `
        @page {
          size: 16.5cm 24cm;
          margin: 0;
        }
        @media print {
          html, body {
            width: auto !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            background-color: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            overflow: visible !important;
          }
          [data-slot="sidebar"],
          [data-slot="sidebar-container"],
          [data-slot="sidebar-gap"],
          [data-slot="sidebar-rail"],
          aside {
            display: none !important;
            width: 0 !important;
          }
          .rx-print-wrapper {
            width: 16.5cm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          .rx-print-page {
            position: relative !important;
            width: 16.5cm !important;
            height: 23.9cm !important;
            max-height: 23.9cm !important;
            box-sizing: border-box !important;
            padding-bottom: 1.5cm !important;
            padding-left: ${L.drugPaddingLeft}cm !important;
            padding-right: 0 !important;
            margin: 0 !important;
            border: none !important;
            background: #ffffff !important;
            overflow: hidden !important;
          }
          .rx-print-page-front {
            padding-top: 9.8cm !important;
          }
          .rx-print-page-back {
            padding-top: 4.5cm !important;
          }
          .rx-print-page:not(:last-child) {
            page-break-after: always !important;
            break-after: page !important;
          }
          .rx-print-page:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
        }
      `}} />

      <div className="rx-print-wrapper" dir="ltr">
        {visiblePages.map(({ pageItems, originalIndex }, renderIdx) => {
          const isFirstPage = originalIndex === 0;
          const showNotesHere = shouldShowNotesOnRxPage(
            items.length,
            originalIndex,
            pages.length
          );
          const showRequestedLabsHere = shouldShowRequestedLabsOnRxPage(
            requestedLabs.length,
            originalIndex,
            pages.length
          );
          const isLastRenderedPage = renderIdx === visiblePages.length - 1;

          return (
            <div
              key={originalIndex}
              ref={isFirstPage ? frontPageRef : undefined}
              dir="ltr"
              className={`rx-print-page ${isFirstPage ? 'rx-print-page-front' : 'rx-print-page-back'} bg-white text-black font-sans relative box-border`}
              style={{
                width: '16.5cm',
                height: '23.9cm',
                maxHeight: '23.9cm',
                boxSizing: 'border-box',
                paddingTop: isFirstPage ? '9.8cm' : '4.5cm',
                paddingBottom: '1.5cm',
                paddingLeft: `${L.drugPaddingLeft}cm`,
                paddingRight: '0',
                pageBreakAfter: isLastRenderedPage ? 'avoid' : 'always',
                breakAfter: isLastRenderedPage ? 'avoid' : 'page',
                overflow: 'hidden',
              }}
            >
              {!isFirstPage && (
                <div
                  dir="rtl"
                  className="print:hidden pointer-events-none select-none absolute top-2 left-4 right-4 text-center"
                >
                  <span className="inline-block px-3 py-0.5 rounded-full bg-indigo-100 text-indigo-900 border border-indigo-300 text-[10px] font-black">
                    ظهر الورقة (صفحة {originalIndex + 1} من {pages.length})
                  </span>
                </div>
              )}

              {/* بيانات المريض في الوجه الأول فقط حسب الإحداثيات المليمترية الدقيقة */}
              {showGuides && (
                <div className="print:hidden pointer-events-none select-none">
                  {/* شريط الهامش الأيسر 3.5cm */}
                  <div
                    style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '3.5cm' }}
                    className="bg-sky-400/15 border-r-2 border-dashed border-sky-500 flex items-center justify-center"
                  >
                    <span className="bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded -rotate-90 whitespace-nowrap">
                      هامش أيسر 3.5cm
                    </span>
                  </div>

                  {/* شريط الهامش السفلي 1.5cm */}
                  <div
                    style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '1.5cm' }}
                    className="bg-rose-400/15 border-t-2 border-dashed border-rose-500 flex items-center justify-center"
                  >
                    <span className="bg-rose-600 text-white text-[9px] font-bold px-2 py-0.5 rounded">
                      هامش سفلي 1.5cm
                    </span>
                  </div>

                  {/* شريط هامش التعليمات الأيمن 2cm */}
                  <div
                    style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: '2cm' }}
                    className="bg-amber-400/10 border-l border-dashed border-amber-500"
                  >
                    <span
                      style={{ position: 'absolute', bottom: '2cm', right: '0.1cm' }}
                      className="bg-amber-600 text-white text-[8px] font-bold px-1 py-0.5 rounded whitespace-nowrap"
                    >
                      يمين 2cm
                    </span>
                  </div>

                  {isFirstPage ? (
                    <>
                      {/* خط سطر الاسم والتاريخ والكود 6.02cm */}
                      <div
                        style={{ position: 'absolute', top: '6.02cm', left: 0, right: 0 }}
                        className="border-t-2 border-dashed border-rose-500"
                      >
                        <span className="bg-rose-600 text-white text-[8px] font-bold px-1.5 py-0.5 rounded">
                          سطر البيانات 6.02cm
                        </span>
                      </div>

                      {/* خط بداية الأدوية 9.8cm */}
                      <div
                        style={{ position: 'absolute', top: '9.8cm', left: 0, right: 0 }}
                        className="border-t-2 border-dashed border-emerald-500"
                      >
                        <span className="bg-emerald-600 text-white text-[8px] font-bold px-1.5 py-0.5 rounded">
                          بداية الأدوية ~10cm
                        </span>
                      </div>
                    </>
                  ) : (
                    /* خط بداية ظهر الورقة 3cm */
                    <div
                      style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3cm' }}
                      className="bg-emerald-400/15 border-b-2 border-dashed border-emerald-500 flex items-end justify-center pb-1"
                    >
                      <span className="bg-emerald-600 text-white text-[9px] font-bold px-2 py-0.5 rounded">
                        ظهر الورقة: هامش علوي 3cm
                      </span>
                    </div>
                  )}
                </div>
              )}

              {isFirstPage && (
                <>
                  {/* الاسم: مضبوط على خط الاسم (من فوق 5.65cm ومن اليمين 0.9cm) */}
                  {patientNameText && (
                    <div
                      dir="rtl"
                      onPointerDown={(e) => startDrag(e, 'name')}
                      style={{
                        position: 'absolute',
                        top: `${L.nameTop}cm`,
                        right: `${L.nameRight}cm`,
                        maxWidth: `${L.nameMaxWidth}cm`,
                        fontSize: `${L.nameFontSize}px`,
                      }}
                      className={`font-black text-black text-right leading-none whitespace-nowrap overflow-hidden text-ellipsis ${dragClass}`}
                    >
                      {patientNameText}
                    </div>
                  )}

                  {/* السن: في خانة السن بين (السن :) و(التاريخ :) */}
                  {patientAgeText && (
                    <div
                      dir="rtl"
                      onPointerDown={(e) => startDrag(e, 'age')}
                      style={{
                        position: 'absolute',
                        top: `${L.nameTop + 0.02}cm`,
                        left: `${L.ageLeft}cm`,
                        width: '1.55cm',
                        fontSize: `${L.ageFontSize}px`,
                      }}
                      className={`font-black text-black text-center leading-none whitespace-nowrap ${dragClass}`}
                    >
                      {patientAgeText}
                    </div>
                  )}

                  {/* التاريخ العربي (٢٥ / ١١ / ٢٠٢٦): على سطر التاريخ ٢٠ / / مضبوط بالتمام */}
                  {dateParts.year2Ar ? (
                    <>
                      <div
                        dir="ltr"
                        onPointerDown={(e) => startDrag(e, 'date')}
                        style={{
                          position: 'absolute',
                          top: `${L.nameTop}cm`,
                          left: `${L.dateYearLeft}cm`,
                          fontSize: `${L.dateFontSize}px`,
                        }}
                        className={`font-bold text-black leading-none whitespace-nowrap ${dragClass}`}
                      >
                        {dateParts.year2Ar}
                      </div>
                      <div
                        dir="ltr"
                        onPointerDown={(e) => startDrag(e, 'date')}
                        style={{
                          position: 'absolute',
                          top: `${L.nameTop}cm`,
                          left: `${L.dateMonthLeft}cm`,
                          width: '0.6cm',
                          fontSize: `${L.dateFontSize}px`,
                        }}
                        className={`font-bold text-black text-center leading-none whitespace-nowrap ${dragClass}`}
                      >
                        {dateParts.monthAr}
                      </div>
                      <div
                        dir="ltr"
                        onPointerDown={(e) => startDrag(e, 'date')}
                        style={{
                          position: 'absolute',
                          top: `${L.nameTop}cm`,
                          left: `${L.dateDayLeft}cm`,
                          width: '0.6cm',
                          fontSize: `${L.dateFontSize}px`,
                        }}
                        className={`font-bold text-black text-center leading-none whitespace-nowrap ${dragClass}`}
                      >
                        {dateParts.dayAr}
                      </div>
                    </>
                  ) : (
                    dateParts.fallbackAr && (
                      <div
                        dir="ltr"
                        onPointerDown={(e) => startDrag(e, 'date')}
                        style={{
                          position: 'absolute',
                          top: `${L.nameTop}cm`,
                          left: `${L.dateYearLeft}cm`,
                          fontSize: `${L.dateFontSize}px`,
                        }}
                        className={`font-bold text-black leading-none whitespace-nowrap ${dragClass}`}
                      >
                        {dateParts.fallbackAr}
                      </div>
                    )
                  )}

                  {/* الكود: مضبوط على خط الرقم (من فوق 5.67cm ومن الشمال 2.1cm) */}
                  {patientCodeText && (
                    <div
                      dir="ltr"
                      onPointerDown={(e) => startDrag(e, 'code')}
                      style={{
                        position: 'absolute',
                        top: `${L.nameTop + 0.02}cm`,
                        left: `${L.codeLeft}cm`,
                        fontSize: `${L.codeFontSize}px`,
                      }}
                      className={`font-black font-mono text-black leading-none whitespace-nowrap ${dragClass}`}
                    >
                      {patientCodeText}
                    </div>
                  )}

                  {/* التشخيص: يُطبع قصاد كلمة Diagnosis بمسافة 1cm إضافية من اليسار مع نزول تلقائي للسطر التالي */}
                  {examData.diagnosis && examData.diagnosis.trim() && (
                    <div
                      dir="auto"
                      onPointerDown={(e) => startDrag(e, 'diagnosis')}
                      style={{
                        position: 'absolute',
                        top: `${L.diagTop}cm`,
                        left: `${L.diagLeft}cm`,
                        right: '0.6cm',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        fontSize: `${L.diagFontSize}px`,
                      }}
                      className={`font-black text-black leading-snug ${dragClass}`}
                    >
                      {examData.diagnosis.trim()}
                    </div>
                  )}
                </>
              )}

              {/* قائمة الأدوية الموصوفة بنقاط (•) مع هامش أيسر 3.5cm لاستغلال المساحة حتى 1.5cm أسفل الورقة */}
              {pageItems.length > 0 ? (
                <div
                  style={{
                    paddingRight: `${L.drugPaddingRight}cm`,
                    zoom: fontScale && fontScale !== 100 ? `${fontScale}%` : undefined,
                  }}
                  dir="ltr"
                >
                  <div className="space-y-2 text-left">
                    {pageItems.map((item, idx) => {
                      const formObj = DRUG_FORMS.find(
                        (f) => f.id.toLowerCase() === (item.form || '').toLowerCase()
                      );
                      const formEnglish = formObj ? formObj.labelEn : (item.form || 'Tablet');

                      // ترجمة الجرعة والتكرار والمدة للصياغة الطبية المطلوبة
                      const displayDose = formatDose(item.dose, item.form);
                      const displayFrequency = formatFrequency(item.frequency);
                      const rawDuration = formatDuration(item.duration);
                      const displayDuration = rawDuration
                        ? (rawDuration.startsWith('لمدة') ? rawDuration : `لمدة ${rawDuration}`)
                        : '';

                      return (
                        <div key={item.id || idx} className="space-y-0.5 text-left leading-tight">
                          {/* السطر الأول: نقطة (•) + اسم الدواء (خط Serif مائل عريض أكبر 2px) + التركيز + الشكل */}
                          <div className="flex items-baseline gap-1.5 flex-wrap font-black text-black">
                            <span className="text-base font-black min-w-[10px] text-slate-900">•</span>
                            <span
                              style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: `${L.drugFontSize}px` }}
                              className="tracking-wide font-bold italic text-blue-700"
                            >
                              {item.drugName}
                            </span>
                            {item.concentration && (
                              <span className="font-mono font-bold text-[11px] px-1 py-0 rounded border border-black/40 text-black">
                                {item.concentration}
                              </span>
                            )}
                            {formEnglish && (
                              <span className="font-bold text-[11px] px-1 py-0 rounded border border-black/40 text-black">
                                {formEnglish}
                              </span>
                            )}
                          </div>

                          {/* السطر الثاني: الجرعة والتكرار والمدة معكوسة الاتجاه (RTL) تحت اسم الدواء: لمدة أسبوع ▪ 3 مرات في اليوم ▪ قرص واحد */}
                          <div className="pl-4 space-y-0 text-left" dir="ltr">
                            <div
                              dir="rtl"
                              className="text-[11px] font-bold flex flex-row items-center gap-1.5 flex-wrap text-black justify-end text-right"
                            >
                              {displayDose && (
                                <span className="font-black whitespace-nowrap">{displayDose}</span>
                              )}
                              {displayFrequency && (
                                <>
                                  {displayDose && (
                                    <span className="font-bold text-slate-800 select-none">▪</span>
                                  )}
                                  <span className="font-bold whitespace-nowrap">{displayFrequency}</span>
                                </>
                              )}
                              {displayDuration && (
                                <>
                                  {(displayDose || displayFrequency) && (
                                    <span className="font-bold text-slate-800 select-none">▪</span>
                                  )}
                                  <span className="font-black whitespace-nowrap">{displayDuration}</span>
                                </>
                              )}
                            </div>

                            {/* سطر الإرشادات والتعليمات الخاصة بالدواء إن وجد أسفل الجرعة مباشرة وسهم يشير لليمين باتجاه الجملة (►) */}
                            {item.instructions && (
                              <div dir="ltr" className="text-[10.5px] font-semibold text-slate-800 text-left">
                                <span dir="rtl">► {item.instructions}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : isFirstPage && requestedLabs.length === 0 ? (
                <div style={{ paddingRight: '1.2cm' }} dir="ltr">
                  <p className="text-sm text-slate-400 italic">No medications prescribed.</p>
                </div>
              ) : isFirstPage && requestedLabs.length > 0 ? (
                <div style={{ paddingRight: '2cm' }} dir="rtl" className="print:hidden">
                  <p className="text-xs text-slate-400 font-bold">
                    لا توجد أدوية بالوجه الأول — التحاليل المطلوبة ستُطبع في ظهر الورقة.
                  </p>
                </div>
              ) : null}

              {/* التحاليل المطلوبة في ظهر الورقة: تلي الأدوية المطبوعة في الظهر مباشرة وتُرقم بالعربية */}
              {showRequestedLabsHere && (
                <div
                  dir="rtl"
                  style={{
                    paddingRight: '2cm',
                    zoom: fontScale && fontScale !== 100 ? `${fontScale}%` : undefined,
                  }}
                  className={`${
                    pageItems.length > 0
                      ? 'mt-4 pt-2.5 border-t border-dotted border-black'
                      : ''
                  } text-right font-bold`}
                >
                  <div className="font-black text-black mb-1.5 text-[13.5px] underline underline-offset-4">
                    التحاليل المطلوبة:
                  </div>
                  <ol className="space-y-1 list-none m-0 p-0">
                    {requestedLabs.map((lab, labIdx) => (
                      <li
                        key={lab.id || `${lab.name}-${labIdx}`}
                        className="flex items-baseline gap-1.5 text-right text-[12.5px] leading-5"
                      >
                        <span className="font-black text-black shrink-0 font-mono">
                          {labIdx + 1}.
                        </span>
                        <span dir="auto" className="font-bold text-black">
                          {lab.name}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* ملاحظات العلاج الإضافية إن وجدت (تظهر في الوجه الأول إن اتسع، وإلا في ظهر الورقة) */}
              {showNotesHere && examData.treatmentNotes && (
                <div
                  dir="rtl"
                  style={{
                    paddingRight: '2cm',
                    zoom: fontScale && fontScale !== 100 ? `${fontScale}%` : undefined,
                  }}
                  className="mt-4 pt-2.5 border-t border-dotted border-black text-[12.5px] text-right font-bold"
                >
                  <span className="font-black text-black block mb-1 text-[13px]">تعليمات إضافية:</span>
                  <p className="text-black font-bold whitespace-pre-line leading-5 text-[12px]">
                    {examData.treatmentNotes}
                  </p>
                </div>
              )}

              {/* موعد الزيارة القادمة في أسفل الروشتة عند تحديده */}
              {showNotesHere && examData.followUpDate && examData.followUpDate.trim() && (
                <div
                  dir="rtl"
                  style={{
                    paddingRight: '2cm',
                    zoom: fontScale && fontScale !== 100 ? `${fontScale}%` : undefined,
                  }}
                  className="mt-2.5 pt-2 border-t border-dotted border-black/60 text-[12.5px] text-right font-bold flex items-center gap-2"
                >
                  <span className="font-black text-black">موعد الزيارة القادمة:</span>
                  <span dir="ltr" className="font-black font-mono text-black underline underline-offset-4">
                    {examData.followUpDate.trim()}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

interface PatientPrescriptionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientId?: string;
  patientName?: string;
  onSelectDrug: (drug: any) => void;
  onCopyEntireRx: (items: any[]) => void;
}

export function PatientPrescriptionHistoryModal({
  isOpen,
  onClose,
  patientId,
  patientName,
  onSelectDrug,
  onCopyEntireRx,
}: PatientPrescriptionHistoryModalProps) {
  const { isAr, dir, tr } = useAppLocale();
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // حالة الروشتات المطوية (افتراضياً مفتوحة - open by default)
  const [collapsedRxIds, setCollapsedRxIds] = useState<Record<string, boolean>>({});

  const toggleRxCollapse = (id: string) => {
    setCollapsedRxIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  useEffect(() => {
    if (!isOpen || !patientId) return;
    setIsLoading(true);
    getPatientPrescriptionHistoryAction(patientId)
      .then((res) => {
        if (res && res.status && res.payload) {
          const list = Array.isArray(res.payload)
            ? res.payload
            : Array.isArray((res.payload as any).data)
            ? (res.payload as any).data
            : [];
          setPrescriptions(list);
        } else {
          setPrescriptions([]);
        }
      })
      .catch((e) => {
        console.warn('Failed to load patient Rx history:', e);
        setPrescriptions([]);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [isOpen, patientId]);

  // ترتيب الروشتات من الأحدث إلى الأقدم (Newest First)
  const sortedPrescriptions = useMemo(() => {
    if (!prescriptions || !Array.isArray(prescriptions)) return [];
    return [...prescriptions].sort((a: any, b: any) => {
      const dateA = new Date(a.visitDate || a.createdAt || 0).getTime();
      const dateB = new Date(b.visitDate || b.createdAt || 0).getTime();
      return dateB - dateA;
    });
  }, [prescriptions]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in-50">
      <div
        className="bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
        dir={dir}
      >
        {/* رأس النافذة */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50/90 to-white">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-[#074C3A]">
                  {tr('سجل الروشتات السابقة للمريض', 'Patient Prescription History')}
                </h3>
                {sortedPrescriptions.length > 0 && (
                  <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                    {tr(
                      `${sortedPrescriptions.length} روشتات مسجلة`,
                      `${sortedPrescriptions.length} Prescriptions`
                    )}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-bold mt-0.5">
                {tr('المريض:', 'Patient:')}{' '}
                <strong className="text-slate-800">
                  {patientName || tr('المريض الحالي', 'Current Patient')}
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* محتوى النافذة */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {isLoading ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-sky-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-500">
                {tr('جاري استرجاع روشتات الزيارات السابقة...', 'Loading past visit prescriptions...')}
              </p>
            </div>
          ) : sortedPrescriptions.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <History className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="font-bold text-sm text-slate-700">
                {tr('لا توجد روشتات سابقة مسجلة', 'No previous prescriptions recorded')}
              </h4>
              <p className="text-xs text-slate-400">
                {tr(
                  'هذا المريض ليس لديه روشتات محفوظة من زيارات سابقة حتى الآن.',
                  'This patient has no saved prescriptions from earlier visits yet.'
                )}
              </p>
            </div>
          ) : (
            sortedPrescriptions.map((rx, idx) => {
              const rxKey = String(rx.id || rx._id || idx);
              const isCollapsed = Boolean(collapsedRxIds[rxKey]);
              const rxNumber = sortedPrescriptions.length - idx;
              const rxDate = rx.visitDate
                ? rx.visitDate
                : rx.createdAt
                ? new Date(rx.createdAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })
                : tr('زيارة سابقة', 'Previous Visit');
              const itemsList = Array.isArray(rx.items) ? rx.items : [];

              return (
                <div
                  key={rxKey}
                  className="rounded-2xl border-2 border-slate-200/80 bg-white shadow-xs hover:border-[#D0E5DC] transition-all overflow-hidden"
                >
                  {/* رأس الروشتة القابل للطي (افتراضياً مفتوح) */}
                  <div
                    onClick={() => toggleRxCollapse(rxKey)}
                    className="p-3.5 sm:p-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-slate-50/80 to-white hover:bg-slate-50 cursor-pointer select-none transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {/* زر السهم الدوار */}
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center transition-all ${
                          isCollapsed
                            ? 'bg-slate-100 text-slate-400'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            isCollapsed ? (isAr ? 'rotate-90' : '-rotate-90') : 'rotate-0'
                          }`}
                        />
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-sm text-[#074C3A]">
                            {tr(`روشتة زيارة #${rxNumber}`, `Prescription Visit #${rxNumber}`)}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold text-[11px] border border-emerald-200">
                            <span>{tr('تاريخ الزيارة:', 'Visit Date:')}</span>
                            <strong className="font-mono" dir="ltr">
                              {rxDate}
                            </strong>
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            {tr(
                              `${itemsList.length} أصناف`,
                              `${itemsList.length} ${itemsList.length === 1 ? 'item' : 'items'}`
                            )}
                          </span>
                        </div>
                        {rx.doctorName && (
                          <p className="text-[11px] text-slate-500 font-bold">
                            {tr('الطبيب المعالج:', 'Attending Doctor:')}{' '}
                            <strong className="text-slate-700">{rx.doctorName}</strong>
                            {rx.diagnosis && (
                              <span className="ms-2 text-slate-600">
                                {tr('· التشخيص:', '· Diagnosis:')}{' '}
                                <strong className="text-[#074C3A]">{rx.diagnosis}</strong>
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2 self-end sm:self-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onCopyEntireRx(itemsList);
                          toast.success(
                            tr(
                              `تم نسخ ${itemsList.length} أصناف إلى الروشتة الحالية بنجاح`,
                              `Copied ${itemsList.length} medications to current prescription`
                            )
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B7B5E] hover:bg-[#09634C] active:scale-95 text-white text-xs font-black transition-all cursor-pointer shadow-xs"
                        title={tr(
                          'نسخ جميع أصناف هذه الروشتة إلى الروشتة الحالية بضغطة واحدة',
                          'Copy all medications from this prescription to current visit'
                        )}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{tr('نسخ الروشتة بالكامل', 'Copy Entire Rx')}</span>
                      </button>
                    </div>
                  </div>

                  {/* جسم الروشتة: جدول الأدوية التفاعلي المنظم (يفتح افتراضياً) */}
                  {!isCollapsed && (
                    <div className="p-3.5 sm:p-4.5 pt-0 space-y-3 border-t border-slate-100">
                      <div className="overflow-x-auto rounded-xl border border-slate-100">
                        <table className="w-full text-start text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 text-slate-600 font-black border-b border-slate-200/80">
                              <th className="py-2.5 px-3 text-center w-10">#</th>
                              <th className="py-2.5 px-3 text-start">{tr('اسم الدواء', 'Medication')}</th>
                              <th className="py-2.5 px-3 text-center">{tr('النوع (Form)', 'Form')}</th>
                              <th className="py-2.5 px-3 text-center">{tr('التركيز', 'Strength')}</th>
                              <th className="py-2.5 px-3 text-center">{tr('الجرعة', 'Dose')}</th>
                              <th className="py-2.5 px-3 text-center">{tr('التكرار', 'Frequency')}</th>
                              <th className="py-2.5 px-3 text-center">{tr('المدة', 'Duration')}</th>
                              <th className="py-2.5 px-3 text-start">{tr('التعليمات', 'Instructions')}</th>
                              <th className="py-2.5 px-3 text-center w-24">{tr('إجراء', 'Action')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {itemsList.length === 0 ? (
                              <tr>
                                <td colSpan={9} className="py-4 text-center text-slate-400 text-xs">
                                  {tr('لا توجد أدوية مسجلة في هذه الروشتة', 'No medications recorded in this prescription')}
                                </td>
                              </tr>
                            ) : (
                              itemsList.map((it: any, iIdx: number) => (
                                <tr key={it.id || iIdx} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="py-2 px-3 text-center font-bold text-slate-400 font-mono text-[11px]">{iIdx + 1}</td>
                                  <td className="py-2 px-3 font-black text-[#074C3A] font-mono text-sm">{it.drugName}</td>
                                  <td className="py-2 px-3 text-center text-slate-700 font-bold">{it.form || '—'}</td>
                                  <td className="py-2 px-3 text-center font-mono font-bold text-slate-800">{it.concentration || '—'}</td>
                                  <td className="py-2 px-3 text-center font-bold text-slate-700">{it.dose || '—'}</td>
                                  <td className="py-2 px-3 text-center text-slate-600">{it.frequency || '—'}</td>
                                  <td className="py-2 px-3 text-center text-slate-600">{it.duration || '—'}</td>
                                  <td className="py-2 px-3 text-slate-600 font-bold">{it.instructions || '—'}</td>
                                  <td className="py-2 px-3 text-center">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSelectDrug(it);
                                        toast.success(
                                          tr(
                                            `تمت إضافة "${it.drugName}" إلى الروشتة الحالية`,
                                            `Added "${it.drugName}" to current prescription`
                                          )
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E3F5EE] hover:bg-[#D0E5DC] text-[#074C3A] font-bold text-[11px] transition-all cursor-pointer shadow-2xs active:scale-95"
                                      title={tr(
                                        'إضافة هذا الصنف منفرداً للروشتة الحالية',
                                        'Add this medication to current prescription'
                                      )}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>{tr('إضافة', 'Add')}</span>
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      {rx.notes && (
                        <div className="bg-slate-50 p-2.5 rounded-xl text-xs text-slate-600 border border-slate-100">
                          <span className="font-bold text-slate-800">{tr('ملاحظات الطبيب: ', 'Doctor Notes: ')}</span>
                          <span>{rx.notes}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* ذيل النافذة */}
        <div className="p-3 sm:p-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
          <span className="text-xs text-slate-500 font-bold">
            {sortedPrescriptions.length > 0 &&
              tr(
                'يمكنك نسخ أي روشتة بالكامل أو إضافة أدوية معينة بضغطة واحدة',
                'You can copy entire prescriptions or add single medications'
              )}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            {tr('إغلاق', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
